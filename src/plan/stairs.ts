import type { Stair } from './types';

/** Minimum clear height above any step (m). */
export const HEADROOM = 2;
const RISER_TARGET = 0.175;

export interface StairCalc {
  /** number of risers */
  n: number;
  riser: number;
  /** tread depth (m) */
  going: number;
  /** 2 × riser + going (m); comfortable between 0.60 and 0.65 */
  blondel: number;
  angle: number;
  /** length of the flight along the slope (m) */
  flight: number;
  /** shortest stairwell that keeps HEADROOM above every step (m) */
  tremieMin: number;
  /** stairwell length used for the drawing and the quantities (m) */
  tremie: number;
  /** run that gives a Blondel value of 0.63 with the same risers (m) */
  idealRun: number;
  riserOk: boolean;
  goingOk: boolean;
  blondelOk: boolean;
}

export function stairCalc(s: Stair): StairCalc {
  const H = Math.max(0.3, s.H || 0),
    rn = Math.max(0.3, s.rn || 0);
  const n = Math.max(2, Math.round(H / RISER_TARGET));
  const riser = H / n,
    going = rn / (n - 1),
    blondel = 2 * riser + going;
  const tremieMin = Math.min(rn, (rn * ((s.e || 0) / 100 + HEADROOM)) / H);
  const tremie = s.tl && s.tl > 0 ? Math.min(s.tl, rn) : tremieMin;
  return {
    n,
    riser,
    going,
    blondel,
    angle: (Math.atan2(H, rn) * 180) / Math.PI,
    flight: Math.hypot(rn, H),
    tremieMin,
    tremie,
    idealRun: Math.max(0.3, (n - 1) * (0.63 - 2 * riser)),
    riserOk: riser >= 0.16 && riser <= 0.2,
    goingOk: going >= 0.22,
    blondelOk: blondel >= 0.6 && blondel <= 0.65,
  };
}

const vertical = (s: Stair) => s.dir === 'A' || s.dir === 'C';

/** Footprint as [x, y, width along x, length along y]. */
export function stairRect(s: Stair): [number, number, number, number] {
  return vertical(s) ? [s.x, s.y, s.wd, s.rn] : [s.x, s.y, s.rn, s.wd];
}

/** Stairwell rectangle, at the top end of the flight. */
export function tremieRect(s: Stair, tl: number): [number, number, number, number] {
  const [x, y, w, l] = stairRect(s);
  if (s.dir === 'A') return [x, y, w, tl];
  if (s.dir === 'C') return [x, y + l - tl, w, tl];
  if (s.dir === 'D') return [x, y, tl, l];
  return [x + w - tl, y, tl, l];
}

/** Point at distance t (m) from the bottom of the flight, at offset k (m) across it from its centre line. */
export function stairPoint(s: Stair, t: number, k = 0): [number, number] {
  const [x, y, w, l] = stairRect(s);
  if (s.dir === 'A') return [x + w / 2 + k, y + l - t];
  if (s.dir === 'C') return [x + w / 2 + k, y + t];
  if (s.dir === 'D') return [x + w - t, y + l / 2 + k];
  return [x + t, y + l / 2 + k];
}

export const insideStair = (s: Stair, x: number, y: number) => {
  const [a, b, w, l] = stairRect(s);
  return x >= a && x <= a + w && y >= b && y <= b + l;
};

export interface StairQuantities {
  count: number;
  /** stairwell area removed from the ceiling (m²) */
  tremie: number;
  /** plasterboard around the stairwell edge (m²) */
  lining: number;
  /** plasterboard under the flight (m²) */
  soffit: number;
  /** closed triangular sides under the flight (m²) */
  sides: number;
}
