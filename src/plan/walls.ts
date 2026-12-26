import { cm, cornerExt, edge, out } from './geometry';
import type { FreeWall, JoinRef, Pt, Room, WallOpening } from './types';
import { SIDES } from './types';

export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const wallLength = (w: FreeWall) => dist(w.a, w.b);
export const samePoint = (a: Pt, b: Pt) => dist(a, b) < 0.005;

const round = (v: number) => Math.round(v * 1000) / 1000;
const gridSnap = (v: number) => Math.round(v * 20) / 20;

function projectOnSegment(p: Pt, a: Pt, b: Pt): { q: Pt; d: number } {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  const q: Pt = [a[0] + t * dx, a[1] + t * dy];
  return { q, d: dist(p, q) };
}

/** Axis segment and half thickness of a room wall, as it is drawn. */
function roomWallAxis(R: Room[], r: Room, s: (typeof SIDES)[number]): { a: Pt; b: Pt; half: number } {
  const E = edge(r, s),
    at = E[1] + out(R, r, s),
    half = cm(R, r, s) / 200,
    [e0, e1] = cornerExt(R, r, s);
  return E[0] ? { a: [E[2] - e0, at], b: [E[3] + e1, at], half } : { a: [at, E[2] - e0], b: [at, E[3] + e1], half };
}

const lineDist = (p: Pt, a: Pt, b: Pt) => {
  const L = dist(a, b);
  return L ? Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L : dist(p, a);
};

/**
 * How far (m) a wall end at `p` reaches inside whatever its join points to: half its thickness for an
 * end on the axis, nothing for an end on its face. Without `p` the end is taken to be on the axis.
 */
export function joinHalf(R: Room[], W: FreeWall[], ref?: JoinRef, p?: Pt): number {
  if (!ref) return 0;
  let half = 0,
    a: Pt | null = null,
    b: Pt | null = null,
    room = false;
  if ('w' in ref) {
    const w = W.find((x) => x.id === ref.w);
    if (w) [half, a, b] = [w.th / 200, w.a, w.b];
  } else {
    const r = R[ref.r];
    if (r) {
      const ax = roomWallAxis(R, r, ref.s);
      [half, a, b, room] = [ax.half, ax.a, ax.b, true];
    }
  }
  if (!p || !a || !b) return half;
  if (room) {
    // a wall carrying a room wall straight on starts at its end, not inside it
    const l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1,
      t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2;
    if (t < 1e-3 || t > 1 - 1e-3) return 0;
  }
  return Math.max(0, half - lineDist(p, a, b));
}

export interface Snap {
  p: Pt;
  join?: JoinRef;
}

/**
 * Snaps a pen point: with `ortho` the line from `start` is kept horizontal or vertical, otherwise only
 * near-horizontal/vertical lines are straightened; then joins to the nearest free wall end, free wall
 * or room wall within `tol` (plan units). A straightened line only joins where it crosses a wall.
 */
export function snapPoint(R: Room[], W: FreeWall[], raw: Pt, tol: number, start?: Pt, ortho = false, free = false): Snap {
  let p: Pt = [raw[0], raw[1]];
  let lockX = false,
    lockY = false;
  if (start && !free) {
    const dx = Math.abs(p[0] - start[0]),
      dy = Math.abs(p[1] - start[1]),
      k = Math.tan((7 * Math.PI) / 180);
    if (ortho ? dx >= dy : dy < dx * k) {
      p[1] = start[1];
      lockY = true;
    } else if (ortho || dx < dy * k) {
      p[0] = start[0];
      lockX = true;
    }
  }
  const locked = lockX || lockY;
  const onAxis = (e: Pt) => (lockY ? Math.abs(e[1] - p[1]) < 0.005 : lockX ? Math.abs(e[0] - p[0]) < 0.005 : true);
  // where segment a-b crosses the locked axis, and how far that is from p along the axis
  const cross = (a: Pt, b: Pt): { q: Pt; d: number } | null => {
    const i = lockY ? 1 : 0,
      den = b[i] - a[i];
    if (Math.abs(den) < 1e-9) return null;
    const t = (p[i] - a[i]) / den;
    if (t < -1e-6 || t > 1 + 1e-6) return null;
    const q: Pt = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    return { q, d: dist(p, q) };
  };
  const hit = (a: Pt, b: Pt) => (locked ? cross(a, b) : projectOnSegment(p, a, b));
  // how far along a-b the pointer lies (0 = a, 1 = b); outside 0..1 it is past an end
  const along = (a: Pt, b: Pt) => {
    const l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1;
    return ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2;
  };
  // carrying a wall straight on from its end keeps the end point itself, so the corner closes
  for (const w of W)
    for (const e of [w.a, w.b]) {
      const t = along(w.a, w.b),
        off = lineDist(start || raw, w.a, w.b);
      if (onAxis(e) && dist(p, e) <= tol * 1.3 && (t < 0 || t > 1) && off < (start ? 0.01 : 0.02)) return { p: [e[0], e[1]], join: { w: w.id } };
    }
  // the same for a room wall: a wall drawn on from its end lines up with both of its faces
  for (const [i, r] of R.entries())
    for (const s of SIDES) {
      const ax = roomWallAxis(R, r, s),
        t = along(ax.a, ax.b),
        off = lineDist(start || raw, ax.a, ax.b);
      for (const e of [ax.a, ax.b])
        if (onAxis(e) && dist(p, e) <= tol * 1.3 + ax.half && (t < 0 || t > 1) && off < (start ? 0.01 : ax.half))
          return { p: [round(e[0]), round(e[1])], join: { r: i, s } };
    }
  // otherwise the point lands on the face of the wall on the side being drawn from, not on its axis
  const faceHit = (a: Pt, b: Pt, half: number) => {
    const h0 = hit(a, b),
      L = dist(a, b);
    if (!h0 || L < 1e-6) return h0;
    const nx = -(b[1] - a[1]) / L,
      ny = (b[0] - a[0]) / L,
      side = (q: Pt) => (q[0] - h0.q[0]) * nx + (q[1] - h0.q[1]) * ny,
      s0 = start ? side(start) : 0,
      s1 = side(raw),
      s = Math.abs(s0) > 0.01 ? Math.sign(s0) : Math.abs(s1) > 0.005 ? Math.sign(s1) : 0;
    if (!s) return h0;
    const ox = nx * s * half,
      oy = ny * s * half,
      h1 = hit([a[0] + ox, a[1] + oy], [b[0] + ox, b[1] + oy]);
    return h1 ? { q: h1.q, d: Math.min(h0.d, h1.d) } : h0;
  };

  let best: { p: Pt; join: JoinRef; d: number } | null = null;
  for (const w of W) {
    const h = faceHit(w.a, w.b, w.th / 200);
    if (h && h.d <= w.th / 200 + tol && (!best || h.d < best.d)) best = { p: h.q, join: { w: w.id }, d: h.d };
  }
  R.forEach((r, i) => {
    for (const s of SIDES) {
      const ax = roomWallAxis(R, r, s);
      const h = faceHit(ax.a, ax.b, ax.half);
      if (h && h.d <= ax.half + tol && (!best || h.d < best.d)) best = { p: h.q, join: { r: i, s }, d: h.d };
    }
  });
  if (best) {
    const b = best as { p: Pt; join: JoinRef };
    return { p: [round(b.p[0]), round(b.p[1])], join: b.join };
  }
  // a free angle is not pulled onto the 5 cm grid, which would make the wall turn in jumps
  if (free) return { p: [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100] };
  return { p: [lockX ? p[0] : gridSnap(p[0]), lockY ? p[1] : gridSnap(p[1])] };
}

/** End points a wall end can be carried onto: the ends of pen walls and of the room walls' axes. */
export function endPoints(R: Room[], W: FreeWall[]): Snap[] {
  const out: Snap[] = [];
  for (const w of W) for (const e of [w.a, w.b]) out.push({ p: [e[0], e[1]], join: { w: w.id } });
  R.forEach((r, i) => {
    for (const s of SIDES) {
      const ax = roomWallAxis(R, r, s);
      for (const e of [ax.a, ax.b]) out.push({ p: [round(e[0]), round(e[1])], join: { r: i, s } });
    }
  });
  return out;
}

/**
 * Moves end `oe` of wall o to `to`. A wall without a free angle keeps its direction: the part of the
 * move across the wall shifts the whole wall, and its far end leaves what it was joined to.
 */
export function followEnd(o: FreeWall, oe: 'a' | 'b', to: Pt) {
  const far = oe === 'a' ? 'b' : 'a',
    L = dist(o.a, o.b),
    d: Pt = [to[0] - o[oe][0], to[1] - o[oe][1]];
  o[oe] = [to[0], to[1]];
  if (o.fa || L < 1e-6) return;
  const ux = (o[far][0] - to[0] + d[0]) / L,
    uy = (o[far][1] - to[1] + d[1]) / L,
    along = d[0] * ux + d[1] * uy,
    px = d[0] - along * ux,
    py = d[1] - along * uy;
  if (Math.hypot(px, py) < 1e-6) return;
  o[far] = [+(o[far][0] + px).toFixed(3), +(o[far][1] + py).toFixed(3)];
  delete o[far === 'a' ? 'ja' : 'jb'];
}

/** Direction of wall w in degrees: 0 = towards the right, 90 = up the screen. */
export function wallAngle(w: FreeWall): number {
  const a = (Math.atan2(-(w.b[1] - w.a[1]), w.b[0] - w.a[0]) * 180) / Math.PI;
  return Math.round((((a % 360) + 360) % 360) * 10) / 10;
}

export interface Joint {
  p: Pt;
}

/** Distinct points where a free wall end is joined to something. */
export function joints(W: FreeWall[]): Joint[] {
  const list: Joint[] = [];
  for (const w of W)
    for (const [ref, p] of [
      [w.ja, w.a],
      [w.jb, w.b],
    ] as const)
      if (ref && !list.some((j) => samePoint(j.p, p))) list.push({ p });
  return list;
}

/** Wall length without the parts hidden inside the walls it is joined to. */
export function effectiveLength(R: Room[], W: FreeWall[], w: FreeWall) {
  return Math.max(0, wallLength(w) - joinHalf(R, W, w.ja, w.a) - joinHalf(R, W, w.jb, w.b));
}

export interface WallPlaced {
  o: WallOpening;
  /** start and end, in m from end a */
  s0: number;
  s1: number;
}

/** Visible span of a pen wall in m from end a, without the parts hidden inside the walls it is joined to. */
export function openSpan(R: Room[], W: FreeWall[], w: FreeWall): [number, number] {
  const L = wallLength(w),
    a = Math.min(joinHalf(R, W, w.ja, w.a), L / 2);
  return [a, Math.max(a, L - Math.min(joinHalf(R, W, w.jb, w.b), L / 2))];
}

/** Doors and windows of a pen wall; the ones without a position are spread evenly. */
export function wallPlaces(R: Room[], W: FreeWall[], w: FreeWall): WallPlaced[] {
  const list = w.o || [];
  if (!list.length) return [];
  const [a, b] = openSpan(R, W, w),
    gap = Math.max(0, b - a - list.reduce((t, o) => t + o.w, 0)) / (list.length + 1);
  let q = a + gap;
  return list.map((o) => {
    const s0 = o.p === undefined ? q : a + Math.max(0, Math.min(o.p, b - a - o.w));
    q += o.w + gap;
    return { o, s0, s1: s0 + o.w };
  });
}

/** True when another free wall ends at point p (used to square off L corners). */
export const endsMeet = (W: FreeWall[], self: FreeWall, p: Pt) => W.some((o) => o !== self && (samePoint(o.a, p) || samePoint(o.b, p)));

/** Ends of other unlocked pen walls that sit exactly on point p. */
export function endsAt(W: FreeWall[], p: Pt, skip: FreeWall): [FreeWall, 'a' | 'b'][] {
  const r: [FreeWall, 'a' | 'b'][] = [];
  for (const w of W) if (w !== skip && !w.lk) for (const e of ['a', 'b'] as const) if (samePoint(w[e], p)) r.push([w, e]);
  return r;
}
