import { edge, lap, match, places } from './geometry';
import type { ViewBox } from './render';
import type { Opening, Project, Room, Side, Stroke } from './types';
import { SIDES } from './types';

export interface Drag {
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
  return {
    p: copy,
    c: 0,
    sel: null,
    pen: false,
    hist: [],
    last: JSON.stringify({ R: copy.R, K: copy.K }),
    z: 1,
    px: 0,
    py: 0,
    base: null,
    drag: null,
    fingers: new Map(),
  };
}

/** Records an undo step if the geometry changed. Returns true when something changed. */
export function recordHistory(m: PlanModel): boolean {
  if (m.drag) return false;
  const cur = JSON.stringify({ R: m.p.R, K: m.p.K });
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
  const { R, K } = JSON.parse(prev);
  m.p.R = R;
  m.p.K = K;
  m.c = Math.min(m.c, R.length - 1);
  m.sel = null;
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
    m.p.R.splice(m.c, 1);
    m.c = 0;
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
