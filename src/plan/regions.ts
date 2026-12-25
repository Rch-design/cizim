import { cm, cornerExt, edge, out, segs } from './geometry';
import type { FreeWall, Room } from './types';
import { SIDES } from './types';
import { endsMeet } from './walls';

/** A floor area closed off by walls that is not a room: area (m²), boundary length (m) and a label point. */
export interface Region {
  area: number;
  perim: number;
  x: number;
  y: number;
}

/** Wall footprint: a band of half width `h` around segment a-b, running `e0` / `e1` past its ends. */
type Band = { ax: number; ay: number; ux: number; uy: number; L: number; h: number; e0: number; e1: number };

const MIN_AREA = 0.25;
const MAX_CELLS = 1_500_000;
let cache: { key: string; out: Region[] } | null = null;

/**
 * Areas fully enclosed by pen walls and room walls, outside every room. The plan is rasterised on a fine
 * grid; cells the outside cannot reach without crossing a wall, and that no room covers, form the regions.
 */
export function enclosedRegions(R: Room[], W: FreeWall[]): Region[] {
  if (!W.length) return [];
  const key = JSON.stringify([R.map((r) => [r.x, r.y, r.w, r.l, r.g, r.th]), W.map((w) => [w.a, w.b, w.th])]);
  if (cache?.key === key) return cache.out;

  const bands: Band[] = [];
  const band = (ax: number, ay: number, bx: number, by: number, h: number, e0: number, e1: number) => {
    const L = Math.hypot(bx - ax, by - ay);
    if (L > 1e-6) bands.push({ ax, ay, ux: (bx - ax) / L, uy: (by - ay) / L, L, h, e0, e1 });
  };
  for (const w of W) {
    const h = w.th / 200;
    band(w.a[0], w.a[1], w.b[0], w.b[1], h, endsMeet(W, w, w.a) ? h : 0, endsMeet(W, w, w.b) ? h : 0);
  }
  for (const r of R)
    for (const d of SIDES) {
      const E = edge(r, d),
        h = cm(R, r, d) / 200,
        at = E[1] + out(R, r, d),
        [c0, c1] = cornerExt(R, r, d);
      for (const [x, y] of segs(R, r, d)) {
        const e0 = Math.abs(x - E[2]) < 1e-6 ? c0 : h,
          e1 = Math.abs(y - E[3]) < 1e-6 ? c1 : h;
        if (E[0]) band(x, at, y, at, h, e0, e1);
        else band(at, x, at, y, h, e0, e1);
      }
    }

  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const b of bands) {
    const r = b.h + Math.max(b.e0, b.e1);
    for (const [px, py] of [
      [b.ax, b.ay],
      [b.ax + b.ux * b.L, b.ay + b.uy * b.L],
    ]) {
      x0 = Math.min(x0, px - r);
      y0 = Math.min(y0, py - r);
      x1 = Math.max(x1, px + r);
      y1 = Math.max(y1, py + r);
    }
  }
  let c = 0.02;
  if (((x1 - x0) / c) * ((y1 - y0) / c) > MAX_CELLS) c = Math.sqrt(((x1 - x0) * (y1 - y0)) / MAX_CELLS);
  x0 -= 2 * c;
  y0 -= 2 * c;
  const nx = Math.ceil((x1 - x0) / c) + 2,
    ny = Math.ceil((y1 - y0) / c) + 2;
  // 0 free, 1 wall, 2 room, 3 outside
  const g = new Uint8Array(nx * ny);
  const cx = (i: number) => x0 + (i + 0.5) * c,
    cy = (j: number) => y0 + (j + 0.5) * c;
  for (const r of R) {
    const i0 = Math.max(0, Math.floor((r.x - x0) / c)),
      i1 = Math.min(nx - 1, Math.ceil((r.x + r.w - x0) / c)),
      j0 = Math.max(0, Math.floor((r.y - y0) / c)),
      j1 = Math.min(ny - 1, Math.ceil((r.y + r.l - y0) / c));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const px = cx(i),
          py = cy(j);
        if (px > r.x && px < r.x + r.w && py > r.y && py < r.y + r.l) g[j * nx + i] = 2;
      }
  }
  for (const b of bands) {
    const r = b.h + Math.max(b.e0, b.e1),
      bx = b.ax + b.ux * b.L,
      by = b.ay + b.uy * b.L;
    const i0 = Math.max(0, Math.floor((Math.min(b.ax, bx) - r - x0) / c)),
      i1 = Math.min(nx - 1, Math.ceil((Math.max(b.ax, bx) + r - x0) / c)),
      j0 = Math.max(0, Math.floor((Math.min(b.ay, by) - r - y0) / c)),
      j1 = Math.min(ny - 1, Math.ceil((Math.max(b.ay, by) + r - y0) / c));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = cx(i) - b.ax,
          dy = cy(j) - b.ay,
          t = dx * b.ux + dy * b.uy,
          n = Math.abs(dy * b.ux - dx * b.uy);
        if (t >= -b.e0 && t <= b.L + b.e1 && n <= b.h) g[j * nx + i] = 1;
      }
  }

  const queue = new Int32Array(nx * ny);
  const fill = (start: number, from: number, to: number, cells?: number[]) => {
    let head = 0,
      tail = 0;
    queue[tail++] = start;
    g[start] = to;
    while (head < tail) {
      const k = queue[head++];
      cells?.push(k);
      const i = k % nx;
      for (const q of [k - nx, k + nx, i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1])
        if (q >= 0 && q < g.length && g[q] === from) {
          g[q] = to;
          queue[tail++] = q;
        }
    }
  };
  for (let i = 0; i < nx; i++) {
    if (!g[i]) fill(i, 0, 3);
    if (!g[(ny - 1) * nx + i]) fill((ny - 1) * nx + i, 0, 3);
  }
  for (let j = 0; j < ny; j++) {
    if (!g[j * nx]) fill(j * nx, 0, 3);
    if (!g[j * nx + nx - 1]) fill(j * nx + nx - 1, 0, 3);
  }

  const res: Region[] = [];
  for (let k = 0; k < g.length; k++) {
    if (g[k]) continue;
    const cells: number[] = [];
    fill(k, 0, 4, cells);
    const area = cells.length * c * c;
    if (area < MIN_AREA) continue;
    let sx = 0,
      sy = 0,
      edges = 0;
    for (const q of cells) {
      const i = q % nx;
      sx += i;
      sy += (q - i) / nx;
      for (const n of [q - nx, q + nx, q - 1, q + 1]) if (g[n] !== 4) edges++;
    }
    let li = Math.round(sx / cells.length),
      lj = Math.round(sy / cells.length);
    if (g[lj * nx + li] !== 4) {
      // an L-shaped area can have its centre outside itself: label the nearest cell inside
      let best = Infinity;
      for (const q of cells) {
        const i = q % nx,
          j = (q - i) / nx,
          d = (i - sx / cells.length) ** 2 + (j - sy / cells.length) ** 2;
        if (d < best) [best, li, lj] = [d, i, j];
      }
    }
    for (const q of cells) g[q] = 5;
    res.push({ area: Math.round(area * 100) / 100, perim: edges * c, x: cx(li), y: cy(lj) });
  }
  cache = { key, out: res };
  return res;
}
