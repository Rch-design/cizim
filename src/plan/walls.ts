import { cm, edge, out } from './geometry';
import type { FreeWall, JoinRef, Pt, Room } from './types';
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
    half = cm(R, r, s) / 200;
  return E[0]
    ? { a: [E[2] - half, at], b: [E[3] + half, at], half }
    : { a: [at, E[2] - half], b: [at, E[3] + half], half };
}

/** Half thickness (m) of whatever a join points to. */
export function joinHalf(R: Room[], W: FreeWall[], ref?: JoinRef): number {
  if (!ref) return 0;
  if ('w' in ref) {
    const w = W.find((x) => x.id === ref.w);
    return w ? w.th / 200 : 0;
  }
  const r = R[ref.r];
  return r ? cm(R, r, ref.s) / 200 : 0;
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
export function snapPoint(R: Room[], W: FreeWall[], raw: Pt, tol: number, start?: Pt, ortho = false): Snap {
  let p: Pt = [raw[0], raw[1]];
  let lockX = false,
    lockY = false;
  if (start) {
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
  for (const w of W)
    for (const e of [w.a, w.b])
      if (onAxis(e) && dist(p, e) <= tol * 1.3) return { p: [e[0], e[1]], join: { w: w.id } };

  let best: { p: Pt; join: JoinRef; d: number } | null = null;
  for (const w of W) {
    const h = hit(w.a, w.b);
    if (h && h.d <= w.th / 200 + tol && (!best || h.d < best.d)) best = { p: h.q, join: { w: w.id }, d: h.d };
  }
  R.forEach((r, i) => {
    for (const s of SIDES) {
      const ax = roomWallAxis(R, r, s);
      const h = hit(ax.a, ax.b);
      if (h && h.d <= ax.half + tol && (!best || h.d < best.d)) best = { p: h.q, join: { r: i, s }, d: h.d };
    }
  });
  if (best) {
    const b = best as { p: Pt; join: JoinRef };
    return { p: [round(b.p[0]), round(b.p[1])], join: b.join };
  }
  return { p: [lockX ? p[0] : gridSnap(p[0]), lockY ? p[1] : gridSnap(p[1])] };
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
  return Math.round(((a % 360) + 360) % 360 * 10) / 10;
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
  return Math.max(0, wallLength(w) - joinHalf(R, W, w.ja) - joinHalf(R, W, w.jb));
}

/** True when another free wall ends at point p (used to square off L corners). */
export const endsMeet = (W: FreeWall[], self: FreeWall, p: Pt) =>
  W.some((o) => o !== self && (samePoint(o.a, p) || samePoint(o.b, p)));

/** Ends of other unlocked pen walls that sit exactly on point p. */
export function endsAt(W: FreeWall[], p: Pt, skip: FreeWall): [FreeWall, 'a' | 'b'][] {
  const r: [FreeWall, 'a' | 'b'][] = [];
  for (const w of W) if (w !== skip && !w.lk) for (const e of ['a', 'b'] as const) if (samePoint(w[e], p)) r.push([w, e]);
  return r;
}
