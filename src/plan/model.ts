import { edge, lap, match, places } from './geometry';
import type { ViewBox } from './render';
import { enclosedRegions } from './regions';
import { stairRect } from './stairs';
import type { FreeWall, JoinRef, Opening, Project, Pt, Room, Side, Stair, Stroke, WallOpening } from './types';
import { dist, endsAt, followEnd, joinHalf, openSpan, samePoint, type Snap } from './walls';
import { uid } from '../lib/format';
import { SIDES } from './types';

export interface Drag {
  /** pen press position (screen px) */
  pen?: [number, number];
  pinch?: number;
  z0?: number;
  mid?: [number, number];
  pan?: [number, number];
  px?: number;
  py?: number;
  ink?: Stroke;
  op?: Opening;
  r?: Room;
  s?: Side;
  d?: number;
  move?: Room;
  moveS?: Stair;
  dx?: number;
  dy?: number;
  list?: [Room, Side][];
  v?: 0 | 1;
  /** end of a pen wall being dragged, with the other walls' ends sitting on it */
  wEnd?: { w: FreeWall; end: 'a' | 'b'; others: EndRef[]; at: Pt };
  /** pen wall being moved, with the other walls' ends sitting on each of its ends */
  wMove?: { w: FreeWall; from: Pt; a0: Pt; b0: Pt; fa: EndRef[]; fb: EndRef[] };
  /** pointer start (screen px) and whether it travelled far enough to count as a drag */
  c0?: [number, number];
  moved?: boolean;
  /** wall end under a touch that is not yet held long enough to drag it */
  tap?: Pt;
  /** door or window of a pen wall being slid along it; d = grab offset from its start (m) */
  wOp?: { w: FreeWall; o: WallOpening; d: number };
  /** screen point where a stair was pressed: releasing there without a hold opens its panel */
  stairTap?: [number, number];
}

export type EndRef = [FreeWall, 'a' | 'b'];

/** Mutable editor state. Mutated in place by pointer handlers, then re-rendered. */
export type Clip = { k: 'room'; v: Room } | { k: 'wall'; v: FreeWall } | { k: 'stair'; v: Stair };

export interface PlanModel {
  p: Project;
  c: number;
  sel: Side | null;
  pen: boolean;
  /** pen draws at any angle instead of only horizontal / vertical */
  free: boolean;
  /** pen wall thickness (cm) */
  penTh: number;
  /** first point of the wall being drawn */
  penStart: Snap | null;
  /** snapped pointer position while drawing */
  penHover: Snap | null;
  /** selected free wall id */
  selW: string | null;
  /** selected stair id */
  selS: string | null;
  /** copied object, pasted with an offset */
  clip: Clip | null;
  hist: string[];
  last: string;
  z: number;
  px: number;
  py: number;
  base: ViewBox | null;
  drag: Drag | null;
  fingers: Map<number, [number, number]>;
}

export function createModel(p: Project): PlanModel {
  const copy = structuredClone(p);
  copy.W = copy.W || [];
  copy.S = copy.S || [];
  return {
    p: copy,
    c: -1,
    sel: null,
    pen: false,
    free: false,
    penTh: 7,
    penStart: null,
    penHover: null,
    selW: null,
    selS: null,
    clip: null,
    hist: [],
    last: snapshot(copy),
    z: 1,
    px: 0,
    py: 0,
    base: null,
    drag: null,
    fingers: new Map(),
  };
}

const snapshot = (p: Project) => JSON.stringify({ R: p.R, K: p.K, W: p.W || [], S: p.S || [] });

/** Records an undo step if the geometry changed. Returns true when something changed. */
export function recordHistory(m: PlanModel): boolean {
  if (m.drag) return false;
  const cur = snapshot(m.p);
  if (cur === m.last) return false;
  if (m.last) {
    m.hist.push(m.last);
    if (m.hist.length > 60) m.hist.shift();
  }
  m.last = cur;
  return true;
}

export function undo(m: PlanModel) {
  const prev = m.hist.pop();
  if (!prev) return;
  m.last = prev;
  const { R, K, W, S } = JSON.parse(prev);
  m.p.R = R;
  m.p.K = K;
  m.p.W = W || [];
  m.p.S = S || [];
  m.c = Math.min(m.c, R.length - 1);
  m.sel = null;
  m.selW = null;
  m.selS = null;
  m.penStart = null;
  m.drag = null;
}

export function addRoom(m: PlanModel) {
  const R = m.p.R;
  m.sel = null;
  const x = R.length ? Math.max(...R.map((r) => r.x + r.w)) : 0,
    y = R.length ? Math.min(...R.map((r) => r.y)) : 0;
  R.push({ n: 'Oda ' + (R.length + 1), x, y, w: 3, l: 3, o: [] });
  m.c = R.length - 1;
}

export function deleteRoom(m: PlanModel) {
  m.sel = null;
  if (m.p.R[m.c]) {
    const gone = m.c;
    m.p.R.splice(gone, 1);
    m.c = 0;
    const remap = (ref?: JoinRef): JoinRef | undefined =>
      !ref || 'w' in ref ? ref : ref.r === gone ? undefined : { r: ref.r > gone ? ref.r - 1 : ref.r, s: ref.s };
    for (const w of m.p.W || []) {
      w.ja = remap(w.ja);
      w.jb = remap(w.jb);
    }
  }
}

export function setThickness(m: PlanModel, v: number) {
  const R = m.p.R,
    r = R[m.c];
  if (!(v > 0) || !m.sel) return;
  for (const [q, d] of [[r, m.sel] as [Room, Side], ...match(R, r, m.sel)]) (q.th = q.th || {})[d] = v;
}

export function setWallType(m: PlanModel, v: 'dbl' | 'clo' | 'none') {
  const R = m.p.R,
    r = R[m.c];
  if (!m.sel) return;
  (r.ty = r.ty || {})[m.sel] = v;
  for (const [q, d] of match(R, r, m.sel)) (q.ty = q.ty || {})[d] = v === 'clo' ? 'clo' : 'none';
}

/** Merges (or splits) the selected room with the rooms behind the selected wall. */
export function toggleMerge(m: PlanModel) {
  const R = m.p.R;
  if (!m.sel) return;
  const r = R[m.c],
    sel = m.sel,
    near = match(R, r, sel);
  if (!near.length) return;
  if (near.some(([q]) => !!r.g && r.g === q.g)) {
    const g = r.g;
    R.forEach((q) => {
      if (q.g === g) delete q.g;
    });
  } else {
    const g = r.g || 'g' + Date.now().toString(36);
    for (const [q, d] of near) {
      const old = q.g;
      R.forEach((x) => {
        if (x === q || (old && x.g === old)) x.g = g;
      });
      r.g = g;
      for (const [x, y] of [
        [r, edge(q, d)],
        [q, edge(r, sel)],
      ] as const) {
        const gone = places(x)
          .filter((h) => lap(h.e, y) > h.o.w / 2)
          .map((h) => h.o);
        x.o = x.o.filter((o) => !gone.includes(o));
      }
    }
  }
  m.sel = null;
}

/** Applies a typed dimension (cm) to a wall length or to the gap before/after an opening. */
export function applyDimension(
  m: PlanModel,
  edit: { k: string; s: Side; room: Room; op: Opening | null; end: boolean; from: number },
  cmValue: number,
) {
  const R = m.p.R;
  const v = cmValue / 100,
    { k, s: d, room: r, op } = edit;
  if (!R.includes(r)) return;
  if (k === 'w') {
    if (v < 0.6) return;
    const wide = d === 'A' || d === 'C',
      side: Side = wide ? 'B' : 'C',
      g = edge(r, side),
      nv = (wide ? r.x : r.y) + v,
      list: [Room, Side][] = [[r, side]];
    for (const q of R) if (q !== r) for (const t of SIDES) if (lap(g, edge(q, t))) list.push([q, t]);
    for (const [q, t] of list) {
      if (t === 'B') q.w = +Math.max(0.6, nv - q.x).toFixed(3);
      if (t === 'C') q.l = +Math.max(0.6, nv - q.y).toFixed(3);
      if (t === 'D') {
        q.w = +Math.max(0.6, q.x + q.w - nv).toFixed(3);
        q.x = nv;
      }
      if (t === 'A') {
        q.l = +Math.max(0.6, q.y + q.l - nv).toFixed(3);
        q.y = nv;
      }
    }
  } else if (op) {
    const L = d === 'A' || d === 'C' ? r.w : r.l;
    const p = edit.end ? L - v - op.w : edit.from + v;
    op.p = Math.max(0, Math.min(p, L - op.w));
  }
}

/** Adds a pen wall from `a` to `b`. Returns false when it is too short. */
export function addFreeWall(m: PlanModel, a: Snap, b: Snap): boolean {
  if (dist(a.p, b.p) < 0.1) return false;
  const w: FreeWall = { id: uid('w'), a: a.p, b: b.p, th: m.penTh > 0 ? m.penTh : 7, ty: 'clo' };
  if (a.join) w.ja = a.join;
  if (b.join) w.jb = b.join;
  if (m.free) w.fa = true;
  (m.p.W = m.p.W || []).push(w);
  return true;
}

export function deleteFreeWall(m: PlanModel, id: string) {
  const W = (m.p.W = (m.p.W || []).filter((w) => w.id !== id));
  for (const w of W) {
    if (w.ja && 'w' in w.ja && w.ja.w === id) delete w.ja;
    if (w.jb && 'w' in w.jb && w.jb.w === id) delete w.jb;
  }
  if (m.selW === id) m.selW = null;
}

/** Removes every join at point p and pulls the joined wall ends back so the walls stand apart. */
export function separateAt(m: PlanModel, p: Pt) {
  const R = m.p.R,
    W = m.p.W || [];
  const moves: [FreeWall, 'a' | 'b', number][] = [];
  for (const w of W)
    for (const end of ['a', 'b'] as const) {
      const key = end === 'a' ? 'ja' : 'jb';
      const ref = w[key];
      if (ref && samePoint(w[end], p)) {
        moves.push([w, end, joinHalf(R, W, ref, w[end]) + 0.02]);
        delete w[key];
      }
    }
  for (const [w, end, back] of moves) {
    if (w.lk) continue;
    const from = w[end],
      to = end === 'a' ? w.b : w.a,
      L = dist(from, to);
    if (L <= back + 0.1) continue;
    const k = back / L;
    w[end] = [+(from[0] + (to[0] - from[0]) * k).toFixed(3), +(from[1] + (to[1] - from[1]) * k).toFixed(3)];
  }
}

/** Sets a pen wall's length (m) by moving its end point b; b loses its join. */
export function setFreeWallLength(m: PlanModel, id: string, L: number) {
  const w = (m.p.W || []).find((x) => x.id === id);
  if (!w || L < 0.1) return;
  const cur = dist(w.a, w.b) || 1,
    W = m.p.W || [];
  // walls ending on the moving end come along, so the corner stays closed
  const follow = endsAt(W, w.b, w);
  w.b = [+(w.a[0] + ((w.b[0] - w.a[0]) * L) / cur).toFixed(3), +(w.a[1] + ((w.b[1] - w.a[1]) * L) / cur).toFixed(3)];
  for (const [o, e] of follow) followEnd(o, e, w.b);
  if (!follow.length) delete w.jb;
}

/** Turns a pen wall to `deg` degrees (0 = right, 90 = up) around its start; the end keeps the length. */
export function setFreeWallAngle(m: PlanModel, id: string, deg: number) {
  const w = (m.p.W || []).find((x) => x.id === id);
  if (!w) return;
  const L = dist(w.a, w.b),
    W = m.p.W || [],
    follow = endsAt(W, w.b, w),
    r = (deg * Math.PI) / 180;
  w.b = [+(w.a[0] + Math.cos(r) * L).toFixed(3), +(w.a[1] - Math.sin(r) * L).toFixed(3)];
  for (const [o, e] of follow) followEnd(o, e, w.b);
  if (!follow.length) delete w.jb;
}

/**
 * Adds a stair and selects it. With a pen wall selected it runs along that wall, against the face looking
 * into the closed area next to it. Otherwise, with `at` (a plan point), it is centred there, kept inside the
 * room under that point if any; without either it goes in the selected room, against its top-left corner.
 */
export function addStair(m: PlanModel, at?: Pt): Stair {
  const wall = (m.p.W || []).find((q) => q.id === m.selW);
  if (wall) at = undefined;
  const r = wall
    ? undefined
    : at
      ? m.p.R.find((q) => at[0] > q.x && at[0] < q.x + q.w && at[1] > q.y && at[1] < q.y + q.l)
      : m.p.R[m.c] || m.p.R[0];
  const z: Stair = {
    id: uid('s'),
    x: r ? r.x : 0,
    y: r ? r.y : 0,
    wd: 0.9,
    rn: 3.5,
    dir: 'A',
    H: Math.round(((m.p.h || 2.5) + 0.2) * 100) / 100,
    e: 20,
    tr: true,
    trH: 30,
    soffit: false,
    side: 0,
  };
  z.rn = Math.round((Math.max(2, Math.round(z.H / 0.175)) - 1) * 0.25 * 100) / 100;
  if (r) {
    const along = r.l >= z.rn || r.l >= r.w;
    if (!along) z.dir = 'B';
    z.wd = Math.min(z.wd, along ? r.w : r.l);
    z.rn = Math.min(z.rn, along ? r.l : r.w);
  }
  if (wall) {
    const L = dist(wall.a, wall.b) || 1,
      ux = (wall.b[0] - wall.a[0]) / L,
      uy = (wall.b[1] - wall.a[1]) / L,
      [s0, s1] = openSpan(m.p.R, m.p.W || [], wall),
      mid: Pt = [wall.a[0] + (ux * (s0 + s1)) / 2, wall.a[1] + (uy * (s0 + s1)) / 2],
      area = enclosedRegions(m.p.R, m.p.W || []).sort((p, q) => dist([p.x, p.y], mid) - dist([q.x, q.y], mid))[0],
      side = area && (area.x - mid[0]) * uy - (area.y - mid[1]) * ux < 0 ? -1 : 1;
    z.dir = Math.abs(ux) >= Math.abs(uy) ? 'B' : 'A';
    z.rn = Math.min(z.rn, Math.max(1, Math.floor((s1 - s0) * 100) / 100));
    const [, , w, l] = stairRect(z),
      off = wall.th / 200 + z.wd / 2,
      c: Pt = [mid[0] + uy * off * side, mid[1] - ux * off * side];
    z.x = Math.round((c[0] - w / 2) * 100) / 100;
    z.y = Math.round((c[1] - l / 2) * 100) / 100;
  } else if (at) {
    const [, , w, l] = stairRect(z),
      g = (v: number) => Math.round(v * 20) / 20;
    z.x = g(at[0] - w / 2);
    z.y = g(at[1] - l / 2);
    if (r) {
      z.x = Math.max(r.x, Math.min(z.x, r.x + r.w - w));
      z.y = Math.max(r.y, Math.min(z.y, r.y + r.l - l));
    }
  }
  (m.p.S = m.p.S || []).push(z);
  m.selS = z.id;
  m.sel = null;
  m.selW = null;
  return z;
}

/** Turns a stair a quarter turn clockwise (up → right → down → left) around its centre. */
export function rotateStair(m: PlanModel, id: string) {
  const z = (m.p.S || []).find((s) => s.id === id);
  if (!z || z.lk) return;
  const [x, y, w, l] = stairRect(z);
  z.dir = ({ A: 'B', B: 'C', C: 'D', D: 'A' } as const)[z.dir];
  const [, , w2, l2] = stairRect(z);
  z.x = Math.round((x + (w - w2) / 2) * 100) / 100;
  z.y = Math.round((y + (l - l2) / 2) * 100) / 100;
}

export function deleteStair(m: PlanModel, id: string) {
  m.p.S = (m.p.S || []).filter((z) => z.id !== id);
  if (m.selS === id) m.selS = null;
}

export type SelectionKind = 'room' | 'wall' | 'stair';

/** What copy / duplicate / delete act on: the selected pen wall or stair, otherwise the current room. */
export function selection(m: PlanModel): Clip | null {
  const w = (m.p.W || []).find((x) => x.id === m.selW);
  if (w) return { k: 'wall', v: w };
  const z = (m.p.S || []).find((x) => x.id === m.selS);
  if (z) return { k: 'stair', v: z };
  const r = m.p.R[m.c];
  return r ? { k: 'room', v: r } : null;
}

export function canDelete(m: PlanModel): boolean {
  const s = selection(m);
  return !!s && !s.v.lk;
}

export function toggleLock(m: PlanModel): boolean {
  const s = selection(m);
  if (!s) return false;
  s.v.lk = !s.v.lk || undefined;
  return true;
}

export function deleteSelection(m: PlanModel) {
  const s = selection(m);
  if (!s || s.v.lk) return;
  if (s.k === 'wall') deleteFreeWall(m, s.v.id);
  else if (s.k === 'stair') deleteStair(m, s.v.id);
  else deleteRoom(m);
}

export function copySelection(m: PlanModel): boolean {
  const s = selection(m);
  if (!s) return false;
  m.clip = structuredClone(s);
  return true;
}

/** Inserts a copy of `c` next to the original and selects it. */
function insertCopy(m: PlanModel, c: Clip) {
  const v = structuredClone(c.v);
  delete v.lk;
  m.sel = null;
  m.selW = null;
  m.selS = null;
  if (c.k === 'room') {
    const r = v as Room,
      R = m.p.R;
    delete r.g;
    r.x = R.length ? Math.max(...R.map((q) => q.x + q.w)) : r.x;
    r.n = nextRoomName(R, r.n);
    R.push(r);
    m.c = R.length - 1;
  } else if (c.k === 'wall') {
    const w = v as FreeWall,
      W = (m.p.W = m.p.W || []);
    let d = 0.3;
    while (W.some((x) => samePoint(x.a, [w.a[0] + d, w.a[1] + d]))) d += 0.3;
    w.id = uid('w');
    delete w.ja;
    delete w.jb;
    w.a = [+(w.a[0] + d).toFixed(3), +(w.a[1] + d).toFixed(3)];
    w.b = [+(w.b[0] + d).toFixed(3), +(w.b[1] + d).toFixed(3)];
    W.push(w);
    m.selW = w.id;
  } else {
    const z = v as Stair,
      S = (m.p.S = m.p.S || []);
    z.id = uid('s');
    const vert = z.dir === 'A' || z.dir === 'C',
      step = z.wd + 0.1;
    do {
      if (vert) z.x = +(z.x + step).toFixed(2);
      else z.y = +(z.y + step).toFixed(2);
    } while (S.some((q) => Math.abs(q.x - z.x) < 0.01 && Math.abs(q.y - z.y) < 0.01));
    S.push(z);
    m.selS = z.id;
  }
}

function nextRoomName(R: Room[], base: string) {
  const stem = base.replace(/ \(\d+\)$/, '');
  for (let i = 2; ; i++) {
    const n = `${stem} (${i})`;
    if (!R.some((r) => r.n === n)) return n;
  }
}

export function pasteClip(m: PlanModel): boolean {
  if (!m.clip) return false;
  insertCopy(m, m.clip);
  return true;
}

export function duplicateSelection(m: PlanModel): boolean {
  const s = selection(m);
  if (!s) return false;
  insertCopy(m, s);
  return true;
}
