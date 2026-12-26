import { cm, cornerExt, edge, joined, len, match, out, places, segs, solid, wt } from './geometry';
import { stairCalc, stairPoint, stairRect, tremieRect } from './stairs';
import type { FreeWall, Pt, Room, Side, Stair, Stroke } from './types';
import { endsMeet, wallLength, wallPlaces } from './walls';
import { enclosedRegions, type Region } from './regions';
import { SIDES } from './types';
import { esc, fmNum } from '../lib/format';

export type ViewBox = [number, number, number, number];

/** Bounding box of all rooms with a margin, used as the "fit" view. */
/** `pad` is the empty border around the drawing, as a share of its largest side. */
export function fitBase(R: Room[], FW: FreeWall[] = [], pad = 0.32, S: Stair[] = []): ViewBox {
  const SR = S.map(stairRect);
  const xs = [...R.flatMap((r) => [r.x, r.x + r.w]), ...FW.flatMap((w) => [w.a[0], w.b[0]]), ...SR.flatMap((q) => [q[0], q[0] + q[2]])],
    ys = [...R.flatMap((r) => [r.y, r.y + r.l]), ...FW.flatMap((w) => [w.a[1], w.b[1]]), ...SR.flatMap((q) => [q[1], q[1] + q[3]])];
  if (!xs.length) (xs.push(0, 6), ys.push(0, 4));
  const a = Math.min(...xs),
    b = Math.min(...ys),
    W = Math.max(...xs) - a,
    L = Math.max(...ys) - b,
    m = Math.max(W, L, 4) * pad;
  return [a - m, b - m, W + 2 * m, L + 2 * m];
}

export function viewBox(base: ViewBox, z: number, px: number, py: number): ViewBox {
  return [base[0] + px + (base[2] * (1 - 1 / z)) / 2, base[1] + py + (base[3] * (1 - 1 / z)) / 2, base[2] / z, base[3] / z];
}

interface RenderOpts {
  R: Room[];
  K: Stroke[];
  /** selected room index (-1 for none) */
  c: number;
  sel: Side | null;
  vb: ViewBox;
  /** plan units per screen pixel */
  u: number;
  title: string;
  /** walls drawn with the pen */
  W?: FreeWall[];
  /** selected pen wall */
  selW?: string | null;
  /** wall being drawn: start point, current pointer point and thickness (cm) */
  preview?: { a: Pt; b?: Pt; th: number; snapped: boolean } | null;
  S?: Stair[];
  selS?: string | null;
  /** show lock badges (locked objects, and the open lock of the selection) */
  locks?: boolean;
  /** areas closed off by pen walls, labelled like rooms */
  areas?: Region[];
  /** prefix for pattern ids, so several plans can live in one document */
  idPrefix?: string;
}

/** Builds the inner markup of the plan SVG. */
export function buildPlanSvg({
  R,
  K,
  c,
  sel,
  vb,
  u,
  title,
  W = [],
  selW,
  S = [],
  selS,
  preview,
  locks,
  areas = [],
  idPrefix = '',
}: RenderOpts): string {
  const gr = idPrefix + 'gr',
    hx = idPrefix + 'hx';
  const tk = (r: Room, sd: Side) => Math.max(cm(R, r, sd) / 100, 3 * u);
  const isH = (d: Side) => d === 'A' || d === 'D';
  let g =
    `<defs><pattern id="${gr}" width=".5" height=".5" patternUnits="userSpaceOnUse"><path d="M.5 0H0V.5" fill="none" stroke="#d5d9dc" stroke-width="${u}"/></pattern>` +
    `<pattern id="${hx}" width="${5 * u}" height="${5 * u}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="${5 * u}" height="${5 * u}" fill="#fff"/><path d="M0 0V${5 * u}" stroke="#333" stroke-width="${2 * u}"/></pattern></defs>` +
    `<rect x="${vb[0] - 20}" y="${vb[1] - 20}" width="${vb[2] + 40}" height="${vb[3] + 40}" fill="url(#${gr})"/>` +
    R.map((r, i) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.l}" fill="#1f6f8b" fill-opacity="${i === c ? 0.12 : 0}"/>`).join('');

  const wl = (r: Room, sd: Side, sw: number, col: string) => {
    const E = edge(r, sd),
      h = tk(r, sd) / 2,
      [e0, e1] = cornerExt(R, r, sd),
      at = E[1] + out(R, r, sd);
    return segs(R, r, sd)
      .map(([x, y]) => {
        const a = x - (Math.abs(x - E[2]) < 1e-6 ? Math.max(e0, 3 * u) : h),
          b = y + (Math.abs(y - E[3]) < 1e-6 ? Math.max(e1, 3 * u) : h);
        return `<line x1="${E[0] ? a : at}" y1="${E[0] ? at : a}" x2="${E[0] ? b : at}" y2="${E[0] ? at : b}" stroke="${col}" stroke-width="${sw}"/>`;
      })
      .join('');
  };
  // pen walls: ends meeting another pen wall are extended by half the thickness to square the corner
  const fw = (w: FreeWall, extra: number, col: string) => {
    const L = wallLength(w) || 1,
      ux = (w.b[0] - w.a[0]) / L,
      uy = (w.b[1] - w.a[1]) / L,
      h = Math.max(w.th / 100, 3 * u) / 2,
      ea = endsMeet(W, w, w.a) ? h : 0,
      eb = endsMeet(W, w, w.b) ? h : 0;
    return `<line x1="${w.a[0] - ux * ea}" y1="${w.a[1] - uy * ea}" x2="${w.b[0] + ux * eb}" y2="${w.b[1] + uy * eb}" stroke="${col}" stroke-width="${Math.max(w.th / 100, 3 * u) + extra}"/>`;
  };
  for (const r of R) for (const d of SIDES) g += wl(r, d, tk(r, d) + 2 * u, 'currentColor');
  for (const w of W) g += fw(w, 2 * u, 'currentColor');
  for (const r of R) for (const d of SIDES) g += wl(r, d, tk(r, d), wt(R, r, d) === 'none' ? '#c4c9cc' : `url(#${hx})`);
  for (const w of W) g += fw(w, 0, w.ty === 'dbl' ? '#dfe6ea' : `url(#${hx})`);
  for (const w of W) if (w.id === selW) g += fw(w, 0, 'rgba(232,113,10,.55)');
  // doors and windows of pen walls; doors swing to the left of the a→b direction
  for (const w of W) {
    const L = wallLength(w);
    if (L < 0.05) continue;
    const ux = (w.b[0] - w.a[0]) / L,
      uy = (w.b[1] - w.a[1]) / L,
      T = Math.max(w.th / 100, 3 * u),
      P = (s: number, off: number): Pt => [w.a[0] + ux * s + uy * off, w.a[1] + uy * s - ux * off],
      ln = (p: Pt, q: Pt, sw: number, col = 'currentColor') =>
        `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${col}" stroke-width="${sw}"/>`;
    let ang = (Math.atan2(uy, ux) * 180) / Math.PI;
    if (ang > 90) ang -= 180;
    if (ang <= -90) ang += 180;
    for (const { o, s0, s1 } of wallPlaces(R, W, w)) {
      g += ln(P(s0, 0), P(s1, 0), T + 4 * u, '#fff') + ln(P(s0, -T / 2), P(s0, T / 2), 2 * u) + ln(P(s1, -T / 2), P(s1, T / 2), 2 * u);
      if (o.t === 'Kapı') {
        const hg = o.r ? s1 : s0,
          A = P(hg, 0),
          Lf = P(hg, o.w),
          B = P(o.r ? s0 : s1, 0),
          sw = (Lf[0] - A[0]) * (B[1] - A[1]) - (Lf[1] - A[1]) * (B[0] - A[0]) > 0 ? 1 : 0;
        g += ln(A, Lf, 2 * u) + `<path d="M${Lf} A${o.w} ${o.w} 0 0 ${sw} ${B}" fill="none" stroke="currentColor" stroke-width="${u}"/>`;
      } else for (const d of [-T / 3, T / 3]) g += ln(P(s0, d), P(s1, d), 1.5 * u);
      const [X, Y] = P((s0 + s1) / 2, -(T / 2 + 9 * u));
      g += `<text x="${X}" y="${Y}" text-anchor="middle" dominant-baseline="middle" font-size="${8 * u}" fill="#1f5f9a" transform="rotate(${ang} ${X} ${Y})">${Math.round(o.w * 100)}×${Math.round(o.h * 100)}</text>`;
    }
  }
  for (const z of S) g += stairSvg(z, u, z.id === selS);
  if (sel && R[c]) g += wl(R[c], sel, 3 * u, '#e8710a');
  for (const w of W) {
    const L = wallLength(w);
    if (L < 0.05) continue;
    let ang = (Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]) * 180) / Math.PI;
    if (ang > 90) ang -= 180;
    if (ang <= -90) ang += 180;
    const rad = (ang * Math.PI) / 180,
      off = w.th / 200 + 7 * u,
      X = (w.a[0] + w.b[0]) / 2 + Math.sin(rad) * off,
      Y = (w.a[1] + w.b[1]) / 2 - Math.cos(rad) * off;
    g += `<text data-k="fw" data-w="${w.id}" stroke="transparent" stroke-width="${7 * u}" pointer-events="all" x="${X}" y="${Y}" text-anchor="middle" font-size="${(w.id === selW ? 10 : 8) * u}" font-weight="${w.id === selW ? 700 : 400}" fill="${w.id === selW ? '#e8710a' : '#1f5f9a'}" transform="rotate(${ang} ${X} ${Y})">${Math.round(L * 100)}</text>`;
  }

  for (const r of R) {
    const ri = R.indexOf(r);
    const pl = places(r);
    // inner wall lengths (editable)
    for (const d of SIDES) {
      if (solid(R, r, d) < len(r, d) - 0.02) continue;
      const E = edge(r, d),
        m = (E[2] + E[3]) / 2,
        k = isH(d) ? 1 : -1,
        off =
          E[1] + k * ((match(R, r, d).length ? tk(r, d) / 2 : 0) + ((d === 'C' || d === 'B' ? 3 : 9) + (r.o.some((o) => o.s === d) ? 11 : 0)) * u),
        X = E[0] ? m : off,
        Y = E[0] ? off : m;
      g += `<text data-k="w" data-r="${ri}" data-s="${d}" stroke="transparent" stroke-width="${7 * u}" pointer-events="all" x="${X}" y="${Y}" text-anchor="middle" font-size="${8 * u}" fill="currentColor" ${E[0] ? '' : `transform="rotate(-90 ${X} ${Y})"`}>${Math.round(len(r, d) * 100)}</text>`;
    }
    // openings
    for (const { o, s: sd, e } of pl) {
      const T = tk(r, sd);
      const h = e[0],
        w = e[3] - e[2];
      const P = (a: number, off: number): [number, number] => {
        const k = isH(sd) ? 1 : -1;
        const c0 = e[1] + out(R, r, sd) + k * off;
        return h ? [a, c0] : [c0, a];
      };
      const ln = (p: number[], q: number[], sw: number, col?: string) =>
        `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${col || 'currentColor'}" stroke-width="${sw}"/>`;
      g += ln(P(e[2], 0), P(e[3], 0), T + 4 * u, '#fff') + ln(P(e[2], -T / 2), P(e[2], T / 2), 2 * u) + ln(P(e[3], -T / 2), P(e[3], T / 2), 2 * u);
      if (o.t === 'Kapı') {
        const hg = o.r ? e[3] : e[2],
          A = P(hg, 0),
          L = P(hg, w),
          B = P(o.r ? e[2] : e[3], 0),
          sw = (L[0] - A[0]) * (B[1] - A[1]) - (L[1] - A[1]) * (B[0] - A[0]) > 0 ? 1 : 0;
        g += ln(A, L, 2 * u) + `<path d="M${L} A${w} ${w} 0 0 ${sw} ${B}" fill="none" stroke="currentColor" stroke-width="${u}"/>`;
      } else for (const d of [-T / 3, T / 3]) g += ln(P(e[2], d), P(e[3], d), 1.5 * u);
      {
        const q = isH(sd) ? 1 : -1,
          off = match(R, r, sd).length
            ? e[1] + q * (T / 2 + (sd === 'C' || sd === 'B' ? 14 : 20) * u)
            : e[1] - q * (cm(R, r, sd) / 100 + (sd === 'C' || sd === 'B' ? 9 : 3) * u),
          door = o.t === 'Kapı',
          m = e[2] + w * (door ? (o.r ? 0.58 : 0.42) : 0.5),
          at = door ? e[1] + out(R, r, sd) + q * w * 0.38 : off,
          X = h ? m : at,
          Y = h ? at : m;
        g += `<text x="${X}" y="${Y}" text-anchor="middle" font-size="${8 * u}" fill="#1f5f9a" ${h ? '' : `transform="rotate(-90 ${X} ${Y})"`}>${Math.round(o.w * 100)}×${Math.round(o.h * 100)}</text>`;
      }
    }
    // distances between openings (editable)
    for (const sd of SIDES) {
      const list = pl.filter((x) => x.s === sd).sort((a, b) => a.e[2] - b.e[2]);
      if (!list.length) continue;
      const T = tk(r, sd),
        E = edge(r, sd);
      let from = E[2];
      const spans: [number, number][] = [...list.map((x): [number, number] => [x.e[2], x.e[3]]), [E[3], E[3]]];
      spans.forEach(([a, b], j) => {
        const gap = a - from,
          m = (a + from) / 2,
          k = isH(sd) ? 1 : -1,
          off = E[1] + k * ((match(R, r, sd).length ? T / 2 : 0) + (sd === 'C' || sd === 'B' ? 3 : 9) * u),
          X = E[0] ? m : off,
          Y = E[0] ? off : m;
        if (gap > 0.005)
          g += `<text data-k="g" data-r="${ri}" data-s="${sd}" data-o="${r.o.indexOf(list[Math.min(j, list.length - 1)].o)}" data-end="${j < list.length ? '' : 1}" data-from="${from - E[2]}" stroke="transparent" stroke-width="${7 * u}" pointer-events="all" x="${X}" y="${Y}" text-anchor="middle" font-size="${8 * u}" fill="#b4232a" ${E[0] ? '' : `transform="rotate(-90 ${X} ${Y})"`}>${Math.round(gap * 100)}</text>`;
        from = Math.max(from, b);
      });
    }
  }

  // room labels + wall letters of the selected room
  R.forEach((r) => {
    const grp = R.filter((q) => q === r || joined(r, q)),
      area = grp.reduce((t, q) => t + q.w * q.l, 0);
    if (grp[0] !== r) return;
    const t = (y: number, v: string) =>
      `<text x="${r.x + r.w / 2}" y="${r.y + r.l / 2 + y * u}" text-anchor="middle" font-size="${8 * u}" fill="currentColor">${v}</text>`;
    g += t(-3, esc(r.n)) + t(12, fmNum(area) + ' m²') + (r.pl && r.pl !== 'std' ? t(24, r.pl === 'hyd' ? 'hydro' : 'yangın') : '');
  });
  areas.forEach((a, i) => {
    const t = (y: number, v: string, fill: string) =>
      `<text x="${a.x}" y="${a.y + y * u}" text-anchor="middle" font-size="${8 * u}" fill="${fill}">${v}</text>`;
    g += t(-3, `Alan ${i + 1}`, '#1f5f9a') + t(12, fmNum(a.area) + ' m²', 'currentColor');
  });
  if (sel && R[c]) {
    const r = R[c];
    for (const s of SIDES) {
      const e = edge(r, s),
        m = (e[2] + e[3]) / 2,
        X = e[0] ? m : e[1],
        Y = e[0] ? e[1] : m;
      g += `<circle cx="${X}" cy="${Y}" r="${10 * u}" fill="#fff" stroke="#1f6f8b" stroke-width="${3 * u}"/><text x="${X}" y="${Y + 4 * u}" text-anchor="middle" font-size="${8 * u}" fill="currentColor">${s}</text>`;
    }
  }

  // exterior dimension chains
  if (R.length) {
    const half = (r: Room, d: Side) => cm(R, r, d) / 100,
      lo = { D: Math.min(...R.map((r) => r.x - half(r, 'D'))), A: Math.min(...R.map((r) => r.y - half(r, 'A'))) },
      hi = { B: Math.max(...R.map((r) => r.x + r.w + half(r, 'B'))), C: Math.max(...R.map((r) => r.y + r.l + half(r, 'C'))) };
    for (const d of SIDES) {
      const h = d === 'A' || d === 'C',
        k = isH(d) ? -1 : 1,
        face = d === 'A' ? lo.A : d === 'D' ? lo.D : d === 'B' ? hi.B : hi.C,
        from = h ? lo.D : lo.A,
        to = h ? hi.B : hi.C;
      const cuts: number[] = [];
      for (const r of R)
        if (!match(R, r, d).length) {
          const E = edge(r, d);
          cuts.push(E[2], E[3]);
        }
      cuts.sort((a, b) => a - b);
      const pts = [from];
      for (const v of cuts) if (v - pts[pts.length - 1] > 0.25 && to - v > 0.25) pts.push(v);
      pts.push(to);
      const P = (a: number, o: number) => (h ? [a, face + k * o] : [face + k * o, a]),
        ln = (a: number[], b: number[]) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="currentColor" stroke-width="${u}"/>`;
      const tw = (v: number) => {
        const d2: Side = h ? 'B' : 'C',
          r = R.find((r) => Math.abs(edge(r, d2)[1] - v) < 0.03 && match(R, r, d2).some(([q]) => !joined(r, q)));
        return r ? cm(R, r, d2) / 100 : 0;
      };
      const Tl = h ? lo.D : lo.A,
        il = Math.min(...R.map((r) => (h ? r.x : r.y))),
        ih = Math.max(...R.map((r) => (h ? r.x + r.w : r.y + r.l)));
      const mid = pts.slice(1, -1).filter((v) => v - il > 0.25 && ih - v > 0.25),
        marks = [Tl, il],
        lab: [number, number][] = [[il - Tl, 1]];
      let prev = il,
        sum = 0;
      for (const v of mid) {
        const t = tw(v);
        lab.push([v - prev, 0]);
        marks.push(v - t / 2);
        if (t) {
          lab.push([t, 1]);
          marks.push(v + t / 2);
        }
        prev = v;
        sum += t;
      }
      lab.push([ih - prev, 0], [to - ih, 1]);
      marks.push(ih, to);
      const chain = (m: number[], lb: [number, number][], off: number) => {
        g += ln(P(m[0], off), P(m[m.length - 1], off));
        for (const v of m) g += ln(P(v, off - 4 * u), P(v, off + 4 * u));
        lb.forEach(([val, wall], i) => {
          const [X, Y] = P((m[i] + m[i + 1]) / 2, off + (k < 0 ? 3 : 10) * u + (wall ? k * 9 * u : 0));
          g += `<text x="${X}" y="${Y}" text-anchor="middle" font-size="${8 * u}" fill="${wall ? '#b4232a' : 'currentColor'}" ${h ? '' : `transform="rotate(-90 ${X} ${Y})"`}>${Math.round(val * 100)}</text>`;
        });
      };
      chain(marks, lab, 22 * u);
      chain([Tl, to], [[to - Tl + sum, 0]], 50 * u);
    }
  }

  const sw = W.find((w) => w.id === selW);
  if (sw && !sw.lk)
    for (const p of [sw.a, sw.b])
      g += `<circle cx="${p[0]}" cy="${p[1]}" r="${8 * u}" fill="#fff" stroke="#e8710a" stroke-width="${3 * u}"/><circle cx="${p[0]}" cy="${p[1]}" r="${3 * u}" fill="#e8710a"/>`;
  if (locks) {
    const badge = (X: number, Y: number, on: boolean, active: boolean, ref: string) =>
      `<g transform="translate(${X} ${Y}) scale(${u})" style="cursor:pointer">` +
      `<circle data-k="lock" data-ref="${ref}" r="11" fill="${on ? '#1f5f9a' : '#fff'}" stroke="${active ? '#e8710a' : '#1f5f9a'}" stroke-width="${active ? 3 : 2}" pointer-events="all"/>` +
      `<path d="${on ? 'M-3.5 -1V-4a3.5 3.5 0 0 1 7 0V-1' : 'M-3.5 -5.5a3.5 3.5 0 0 1 7 0V-1'}" fill="none" stroke="${on ? '#fff' : '#1f5f9a'}" stroke-width="1.8" pointer-events="none"/>` +
      `<rect x="-5" y="-1.5" width="10" height="7.5" rx="1.5" fill="${on ? '#fff' : '#1f5f9a'}" pointer-events="none"/></g>`;
    R.forEach((r, i) => {
      const active = i === c && !selW && !selS;
      if (r.lk || active) g += badge(r.x + r.w - 18 * u, r.y + 18 * u, !!r.lk, active, 'r:' + i);
    });
    for (const w of W) {
      const active = w.id === selW;
      if (!w.lk && !active) continue;
      const L = wallLength(w) || 1,
        off = w.th / 200 + 22 * u,
        nx = -(w.b[1] - w.a[1]) / L,
        ny = (w.b[0] - w.a[0]) / L,
        // the length label sits on the side given by the angle folded into (-90°, 90°]; the badge goes opposite
        rad = ny === 0 ? Math.PI / 2 : Math.atan(-nx / ny),
        s = nx * Math.sin(rad) - ny * Math.cos(rad) > 0 ? -1 : 1;
      g += badge((w.a[0] + w.b[0]) / 2 + s * nx * off, (w.a[1] + w.b[1]) / 2 + s * ny * off, !!w.lk, active, 'w:' + w.id);
    }
    for (const z of S) {
      const active = z.id === selS;
      if (!z.lk && !active) continue;
      const [x, y, w] = stairRect(z);
      g += badge(x + w - 14 * u, y + 14 * u, !!z.lk, active, 's:' + z.id);
    }
  }
  if (preview) {
    const { a, b, th, snapped } = preview;
    g += `<circle cx="${a[0]}" cy="${a[1]}" r="${5 * u}" fill="#e8710a"/>`;
    if (b) {
      g += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#e8710a" stroke-opacity=".45" stroke-width="${Math.max(th / 100, 3 * u)}"/>`;
      g += `<circle cx="${b[0]}" cy="${b[1]}" r="${(snapped ? 7 : 4) * u}" fill="${snapped ? 'none' : '#e8710a'}" stroke="#e8710a" stroke-width="${2 * u}"/>`;
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      g += `<text x="${(a[0] + b[0]) / 2}" y="${(a[1] + b[1]) / 2 - 10 * u}" text-anchor="middle" font-size="${10 * u}" font-weight="700" fill="#e8710a">${Math.round(L * 100)} cm</text>`;
    }
  }
  for (const k of K)
    g += `<polyline points="${k.join(' ')}" fill="none" stroke="currentColor" stroke-width="${2 * u}" stroke-linecap="round" stroke-linejoin="round"/>`;
  g += `<text x="${vb[0] + vb[2] / 2}" y="${vb[1] + 16 * u}" text-anchor="middle" font-size="${13 * u}" fill="currentColor">${esc(title)}</text>`;
  if (!R.length && !W.length && !S.length && !preview && !idPrefix)
    g += `<text x="${vb[0] + vb[2] / 2}" y="${vb[1] + vb[3] / 2}" text-anchor="middle" font-size="${12 * u}" fill="#8a979e">Boş plan: başlamak için + Oda ekle veya ✎ Kalem ile duvar çiz</text>`;
  return g;
}

/** Standalone SVG string (for print), fitted to the plan. */
export function planSvgStandalone(R: Room[], K: Stroke[], W: FreeWall[], S: Stair[], title: string, width = 720, height = 620): string {
  const vb = fitBase(R, W, 0.32, S);
  const u = Math.max(vb[2] / width, vb[3] / height);
  const inner = buildPlanSvg({ R, K, W, S, c: -1, sel: null, vb, u, title, areas: enclosedRegions(R, W), idPrefix: 'print-' });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" color="#222" font-family="system-ui,sans-serif" style="width:100%;height:auto;background:#fff">${inner}</svg>`;
}

/** Stair footprint with treads, climbing arrow and the stairwell above it (dashed, crossed). */
function stairSvg(z: Stair, u: number, selected: boolean): string {
  const c = stairCalc(z),
    [x, y, w, l] = stairRect(z),
    ln = (a: number[], b: number[], sw: number, extra = '') =>
      `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="currentColor" stroke-width="${sw}"${extra}/>`;
  let g = `<rect x="${x}" y="${y}" width="${w}" height="${l}" fill="#fff" stroke="currentColor" stroke-width="${1.5 * u}"/>`;
  for (let k = 1; k < c.n - 1; k++) g += ln(stairPoint(z, k * c.going, -z.wd / 2), stairPoint(z, k * c.going, z.wd / 2), u);
  if (z.tr) {
    const [a, b, tw, th] = tremieRect(z, c.tremie),
      dash = ` stroke-dasharray="${6 * u} ${4 * u}" stroke="#b4232a"`;
    g += `<rect x="${a}" y="${b}" width="${tw}" height="${th}" fill="none" stroke="#b4232a" stroke-width="${1.5 * u}" stroke-dasharray="${6 * u} ${4 * u}"/>`;
    g += ln([a, b], [a + tw, b + th], u, dash) + ln([a + tw, b], [a, b + th], u, dash);
  }
  const s0 = stairPoint(z, c.going / 2),
    s1 = stairPoint(z, z.rn - c.going / 2),
    L = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) || 1,
    dx = (s1[0] - s0[0]) / L,
    dy = (s1[1] - s0[1]) / L;
  g += `<circle cx="${s0[0]}" cy="${s0[1]}" r="${3 * u}" fill="currentColor"/>` + ln(s0, s1, 1.5 * u);
  g += `<path d="M${s1[0]} ${s1[1]}L${s1[0] - dx * 9 * u - dy * 5 * u} ${s1[1] - dy * 9 * u + dx * 5 * u}L${s1[0] - dx * 9 * u + dy * 5 * u} ${s1[1] - dy * 9 * u - dx * 5 * u}Z" fill="currentColor"/>`;
  const [tx, ty] = stairPoint(z, z.rn * 0.3, z.wd / 2 + 4 * u),
    vert = z.dir === 'A' || z.dir === 'C';
  g += `<text x="${tx}" y="${ty}" font-size="${8 * u}" fill="#1f5f9a" text-anchor="${vert ? 'start' : 'middle'}" ${vert ? '' : `dy="${8 * u}"`}>${c.n} × ${fmNum(c.riser * 100)} cm</text>`;
  if (selected) g += `<rect x="${x}" y="${y}" width="${w}" height="${l}" fill="rgba(232,113,10,.12)" stroke="#e8710a" stroke-width="${3 * u}"/>`;
  return g;
}
