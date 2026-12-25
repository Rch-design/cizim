import type { Opening, Room, Side, WallType } from './types';
import { SIDES } from './types';

/** [horizontal ? 1 : 0, fixed coordinate, start, end] */
export type Edge = [0 | 1, number, number, number];

export const snap = (v: number) => Math.round(v * 20) / 20;
export const up = (v: number) => Math.ceil(v - 1e-9);

export const len = (r: Room, s: Side) => (s === 'A' || s === 'C' ? r.w : r.l);

export const edge = (r: Room, s: Side): Edge =>
  s === 'A'
    ? [1, r.y, r.x, r.x + r.w]
    : s === 'C'
      ? [1, r.y + r.l, r.x, r.x + r.w]
      : s === 'D'
        ? [0, r.x, r.y, r.y + r.l]
        : [0, r.x + r.w, r.y, r.y + r.l];

/** Overlap length of two collinear edges. */
export const lap = (a: Edge, b: Edge) =>
  a[0] === b[0] && Math.abs(a[1] - b[1]) < 0.03
    ? Math.max(0, Math.min(a[3], b[3]) - Math.max(a[2], b[2]))
    : 0;

export interface Placed {
  o: Opening;
  s: Side;
  e: Edge;
}

export function places(r: Room): Placed[] {
  const out: Placed[] = [];
  for (const s of SIDES) {
    const a = r.o.filter((o) => o.s === s);
    const gap = Math.max(0, len(r, s) - a.reduce((t, o) => t + o.w, 0)) / (a.length + 1);
    const e = edge(r, s);
    let q = e[2] + gap;
    for (const o of a) {
      const st = o.p === undefined ? q : e[2] + Math.max(0, Math.min(o.p, len(r, s) - o.w));
      out.push({ o, s, e: [e[0], e[1], st, st + o.w] });
      q += o.w + gap;
    }
  }
  return out;
}

/** Walls of other rooms that touch wall `sd` of room `r`. */
export const match = (R: Room[], r: Room, sd: Side): [Room, Side][] => {
  const out: [Room, Side][] = [];
  for (const q of R)
    if (q !== r) for (const b of SIDES) if (lap(edge(r, sd), edge(q, b))) out.push([q, b]);
  return out;
};

/** Wall thickness in cm (7 for interior, 20 for exterior unless overridden). */
export const cm = (R: Room[], r: Room, sd: Side) =>
  (r.th && r.th[sd]) || (match(R, r, sd).length ? 7 : 20);

/** Offset of the wall axis for exterior walls (drawn outside the room). */
export const out = (R: Room[], r: Room, d: Side) =>
  match(R, r, d).length ? 0 : ((d === 'A' || d === 'D' ? -1 : 1) * cm(R, r, d)) / 200;

/**
 * How far room wall `d` runs past the room corner at its start and at its end: through the full thickness of
 * a neighbouring wall drawn outside the room, or half of one centred on the edge, so corners close even when
 * the two walls differ in thickness.
 */
export const cornerExt = (R: Room[], r: Room, d: Side): [number, number] => {
  const [s0, s1]: Side[] = d === 'A' || d === 'C' ? ['D', 'B'] : ['A', 'C'];
  const ext = (q: Side) => cm(R, r, q) / (out(R, r, q) ? 100 : 200);
  return [ext(s0), ext(s1)];
};

export const joined = (r: Room, q: Room) => !!r.g && r.g === q.g;

/** Solid wall segments (removing parts shared with merged rooms). */
export const segs = (R: Room[], r: Room, d: Side): [number, number][] => {
  const E = edge(r, d);
  const cut: [number, number][] = [];
  for (const q of R)
    if (q !== r && joined(r, q))
      for (const b of SIDES) {
        const F = edge(q, b);
        if (lap(E, F)) cut.push([Math.max(E[2], F[2]), Math.min(E[3], F[3])]);
      }
  let a = E[2];
  const res: [number, number][] = [];
  for (const [x, y] of cut.sort((p, q) => p[0] - q[0])) {
    if (x - a > 0.02) res.push([a, x]);
    a = Math.max(a, y);
  }
  if (E[3] - a > 0.02) res.push([a, E[3]]);
  return res;
};

export const solid = (R: Room[], r: Room, d: Side) =>
  segs(R, r, d).reduce((t, [a, b]) => t + b - a, 0);

export const wt = (R: Room[], r: Room, d: Side): WallType =>
  (r.ty && r.ty[d]) || (match(R, r, d).length ? 'clo' : 'dbl');
