import { edge, joined, lap, match, places, solid, up, wt } from './geometry';
import { stairCalc, type StairQuantities } from './stairs';
import type { FreeWall, PlanSettings, PlateType, Room, Side, Stair } from './types';
import { effectiveLength, wallPlaces } from './walls';
import { enclosedRegions } from './regions';
import { SIDES } from './types';

export type MaterialKey =
  | 'plaque_std'
  | 'plaque_hyd'
  | 'plaque_feu'
  | 'montant'
  | 'rail'
  | 'fourrure'
  | 'corniere'
  | 'suspente'
  | 'vis'
  | 'bande'
  | 'enduit'
  | 'isolant';

export interface MaterialLine {
  key: MaterialKey;
  /** Turkish label for the UI */
  label: string;
  qty: number;
  /** Turkish unit for the UI */
  unit: string;
}

export interface PlanQuantities {
  rooms: number;
  /** net wall surface to cover with plates, both faces counted (m²) */
  wallNet: number;
  /** ceiling surface (m²) */
  ceiling: number;
  /** net lining (doublage) surface (m²) */
  doublage: number;
  /** net partition (cloison) surface, one face (m²) */
  cloison: number;
  /** net insulation surface without waste (m²) */
  isolation: number;
  /** plate surface by type, walls + ceiling, without waste (m²) */
  plates: Record<PlateType, number>;
  /** gross floor area (m²) */
  floor: number;
  /** areas closed off by pen walls outside the rooms (m² each) */
  areas: number[];
  openings: number;
  overlap: boolean;
  stairs: StairQuantities;
  materials: MaterialLine[];
}

export function computeQuantities(R: Room[], s: PlanSettings, W: FreeWall[] = [], S: Stair[] = []): PlanQuantities {
  const h = Math.max(0, s.h || 0);
  const sp = s.sp || 0.6;
  const f = 1 + Math.max(0, s.f || 0) / 100;
  const pbLen = s.pb || 2.5;
  const M = s.mur;
  const P = s.pla;
  const pl: Record<PlateType, number> = { std: 0, hyd: 0, feu: 0 };
  const face = { dbl: 0, clo: 0 };
  const k = (r: Room): PlateType => r.pl || 'std';
  const on = (r: Room, d: Side) => wt(R, r, d) !== 'none';
  const two = (r: Room, d: Side) => (wt(R, r, d) === 'clo' && !match(R, r, d).length ? 2 : 1);
  const addFace = (r: Room, d: Side, v: number) => {
    const t = wt(R, r, d);
    if (t !== 'none') face[t] += v;
  };

  let frame = 0,
    st = 0,
    open = 0,
    frameDoor = 0,
    ceil = 0,
    four = 0,
    corn = 0,
    hang = 0,
    floor = 0,
    openings = 0,
    over = false;

  R.forEach((r, i) => {
    floor += r.w * r.l;
    for (const d of SIDES)
      if (on(r, d) && solid(R, r, d)) {
        const L = solid(R, r, d);
        if (M) {
          pl[k(r)] += L * h * two(r, d);
          addFace(r, d, L * h * two(r, d));
        }
        frame += L;
        st += up(L / sp) + 1;
      }
    R.slice(i + 1).forEach((q) => {
      for (const a of SIDES)
        for (const b of SIDES) {
          const v = lap(edge(r, a), edge(q, b));
          if (v && !joined(r, q) && on(r, a) && on(q, b)) {
            frame -= v;
            st -= Math.floor(v / sp);
          }
        }
      if (
        Math.min(r.x + r.w, q.x + q.w) - Math.max(r.x, q.x) > 0.05 &&
        Math.min(r.y + r.l, q.y + q.l) - Math.max(r.y, q.y) > 0.05
      )
        over = true;
    });
    for (const { o, s: d, e } of places(r)) {
      const area = o.w * o.h;
      let faces = 0;
      openings++;
      if (on(r, d)) {
        faces++;
        if (M) {
          pl[k(r)] -= area * two(r, d);
          addFace(r, d, -area * two(r, d));
        }
      }
      for (const q of R)
        if (q !== r)
          for (const b of SIDES)
            if (lap(e, edge(q, b)) > o.w / 2 && on(q, b)) {
              faces++;
              if (M) {
                pl[k(q)] -= area;
                addFace(q, b, -area);
              }
            }
      if (faces) {
        st += 2;
        open += area;
        if (o.t === 'Kapı') frameDoor += o.w;
      }
    }
    if (P) {
      const a = Math.min(r.w, r.l),
        b = Math.max(r.w, r.l),
        c2 = Math.max(0, up(b / sp) - 1);
      ceil += r.w * r.l;
      pl[k(r)] += r.w * r.l;
      four += c2 * a;
      corn += SIDES.reduce((t, d) => t + solid(R, r, d), 0);
      hang += c2 * Math.max(0, up(a / 1.2) - 1);
    }
  });

  // areas closed off by pen walls count like rooms for the floor and the ceiling
  const areas = enclosedRegions(R, W);
  for (const a of areas) {
    floor += a.area;
    if (P) {
      ceil += a.area;
      pl.std += a.area;
      four += a.area / sp;
      corn += a.perim;
      hang += a.area / (sp * 1.2);
    }
  }

  for (const w of W) {
    const L = effectiveLength(R, W, w);
    if (L <= 0) continue;
    const faces = w.ty === 'dbl' ? 1 : 2;
    if (M) {
      pl.std += L * h * faces;
      face[w.ty] += L * h * faces;
    }
    frame += L;
    st += up(L / sp) + 1;
    for (const { o } of wallPlaces(R, W, w)) {
      const area = o.w * o.h;
      openings++;
      st += 2;
      open += area;
      if (o.t === 'Kapı') frameDoor += o.w;
      if (M) {
        pl.std -= area * faces;
        face[w.ty] -= area * faces;
      }
    }
  }

  const stairs: StairQuantities = { count: S.length, tremie: 0, lining: 0, soffit: 0, sides: 0 };
  let stairRail = 0;
  for (const z of S) {
    const c = stairCalc(z);
    if (z.tr) {
      if (P) {
        const a = z.wd * c.tremie;
        stairs.tremie += a;
        ceil -= a;
        pl.std -= a;
      }
      const per = 2 * (z.wd + c.tremie);
      stairs.lining += (per * Math.max(0, z.trH || 0)) / 100;
      corn += per;
    }
    if (z.soffit) {
      stairs.soffit += z.wd * c.flight;
      four += (up(c.flight / 0.5) + 1) * z.wd;
    }
    if (z.side) {
      stairs.sides += (z.side * z.rn * z.H) / 2;
      st += z.side * (up(z.rn / sp) + 1);
      stairRail += z.side * (z.rn + c.flight);
    }
  }
  pl.std += stairs.lining + stairs.soffit + stairs.sides;

  const A = Math.max(0, pl.std + pl.hyd + pl.feu);
  const wall = Math.max(0, A - ceil);
  const isolationNet = (M ? Math.max(0, frame * h - open) : 0) + ceil;

  const m: MaterialLine[] = [];
  const plateNames: [PlateType, MaterialKey, string][] = [
    ['std', 'plaque_std', 'Alçıpan BA13 standart'],
    ['hyd', 'plaque_hyd', 'Alçıpan BA13 hydro (yeşil)'],
    ['feu', 'plaque_feu', 'Alçıpan BA13 yangın (pembe)'],
  ];
  for (const [t, key, label] of plateNames)
    if (pl[t] > 0.01) m.push({ key, label, qty: up((pl[t] * f) / (1.2 * pbLen)), unit: 'adet' });
  if (M || stairRail)
    m.push(
      {
        key: 'montant',
        label: 'Duvar dikmesi (montant)',
        qty: up(Math.max(0, st) * f * Math.max(1, up(h / 3))),
        unit: 'boy',
      },
      { key: 'rail', label: 'Alt ve üst ray (rail)', qty: up((Math.max(0, (M ? 2 * frame - frameDoor : 0) + stairRail) * f) / 3), unit: 'boy' },
    );
  if (four > 0) m.push({ key: 'fourrure', label: 'Tavan profili (fourrure)', qty: up((four * f) / 3), unit: 'boy' });
  if (corn > 0) m.push({ key: 'corniere', label: 'Kenar profili (cornière)', qty: up((corn * f) / 3), unit: 'boy' });
  if (P) m.push({ key: 'suspente', label: 'Askı (suspente)', qty: up(hang * f), unit: 'adet' });
  m.push(
    { key: 'vis', label: 'Vida (vis 25 mm)', qty: up((wall * 12 + ceil * 17) * f), unit: 'adet' },
    { key: 'bande', label: 'Derz bandı (bande)', qty: up(A * 1.5 * f), unit: 'm' },
    { key: 'enduit', label: 'Derz alçısı (enduit)', qty: up(A * 0.4 * f), unit: 'kg' },
  );
  if (s.iso) m.push({ key: 'isolant', label: 'Yalıtım (isolant)', qty: up(isolationNet * f), unit: 'm²' });

  return {
    rooms: R.length,
    wallNet: wall,
    ceiling: Math.max(0, ceil),
    doublage: Math.max(0, face.dbl),
    cloison: Math.max(0, face.clo / 2),
    isolation: s.iso ? isolationNet : 0,
    plates: { std: Math.max(0, pl.std), hyd: Math.max(0, pl.hyd), feu: Math.max(0, pl.feu) },
    floor,
    areas: areas.map((a) => a.area),
    openings,
    overlap: over,
    stairs,
    materials: m,
  };
}

export interface SlopeInput {
  /** room length along the slope direction (m) */
  L: number;
  W: number;
  /** knee wall height */
  a: number;
  /** flat ceiling height */
  b: number;
  /** horizontal run of the slope */
  p: number;
  /** number of sloped sides (1 or 2) */
  k: number;
}

export interface SlopeResult {
  ok: boolean;
  run: number;
  angle: number;
  oblique: number;
  flat: number;
  walls: number;
  gable: number;
  total: number;
}

export function computeSlope({ L, W, a, b, p, k }: SlopeInput): SlopeResult {
  if (!(L && W && p) || b < a || p * k > W)
    return { ok: false, run: 0, angle: 0, oblique: 0, flat: 0, walls: 0, gable: 0, total: 0 };
  const run = Math.hypot(p, b - a);
  const oblique = run * L * k;
  const flat = (W - p * k) * L;
  const walls = k === 2 ? 2 * a * L : (a + b) * L;
  const gable = 2 * (W * b - (k * p * (b - a)) / 2);
  return {
    ok: true,
    run,
    angle: (Math.atan2(b - a, p) * 180) / Math.PI,
    oblique,
    flat,
    walls,
    gable,
    total: oblique + flat + walls + gable,
  };
}
