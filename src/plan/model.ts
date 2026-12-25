import { edge, lap, match, places } from './geometry';
import type { ViewBox } from './render';
import type { FreeWall, JoinRef, Opening, Project, Pt, Room, Side, Stroke } from './types';
import { dist, joinHalf, samePoint, type Snap } from './walls';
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
  dx?: number;
  dy?: number;
  list?: [Room, Side][];
  v?: 0 | 1;
}

/** Mutable editor state. Mutated in place by pointer handlers, then re-rendered. */
export interface PlanModel {
  p: Project;
  c: number;
  sel: Side | null;
  pen: boolean;
  /** pen wall thickness (cm) */
  penTh: number;
  /** first point of the wall being drawn */
  penStart: Snap | null;
  /** snapped pointer position while drawing */
  penHover: Snap | null;
  /** selected free wall id */
  selW: string | null;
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
  return {
    p: copy,
    c: 0,
    sel: null,
    pen: false,
    penTh: 7,
    penStart: null,
    penHover: null,
    selW: null,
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

const snapshot = (p: Project) => JSON.stringify({ R: p.R, K: p.K, W: p.W || [] });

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
  const { R, K, W } = JSON.parse(prev);
  m.p.R = R;
  m.p.K = K;
  m.p.W = W || [];
  m.c = Math.min(m.c, R.length - 1);
  m.sel = null;
  m.selW = null;
  m.penStart = null;
  m.drag = null;
}

export function addRoom(m: PlanModel) {
  const R = m.p.R;
  m.sel = null;
  const x = Math.max(...R.map((r) => r.x + r.w)),
    y = Math.min(...R.map((r) => r.y));
  R.push({ n: 'Oda ' + (R.length + 1), x, y, w: 3, l: 3, o: [] });
  m.c = R.length - 1;
}

export function deleteRoom(m: PlanModel) {
  m.sel = null;
  if (m.p.R.length > 1) {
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
        moves.push([w, end, joinHalf(R, W, ref) + 0.02]);
        delete w[key];
      }
    }
  for (const [w, end, back] of moves) {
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
  const cur = dist(w.a, w.b) || 1;
  w.b = [+(w.a[0] + ((w.b[0] - w.a[0]) * L) / cur).toFixed(3), +(w.a[1] + ((w.b[1] - w.a[1]) * L) / cur).toFixed(3)];
  delete w.jb;
}
