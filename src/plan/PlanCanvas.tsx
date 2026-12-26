import { useEffect, useLayoutEffect, useRef } from 'react';
import { edge, lap, len, places, snap } from './geometry';
import { addFreeWall, type Drag, type PlanModel } from './model';
import { insideStair, stairRect } from './stairs';
import { dist, endPoints, endsAt, followEnd, joints, openSpan, samePoint, snapPoint, wallLength, wallPlaces } from './walls';
import { buildPlanSvg, fitBase, viewBox } from './render';
import { enclosedRegions, type Region } from './regions';
import type { FreeWall, Opening, Pt, Room, Side } from './types';
import { SIDES } from './types';

export interface DimensionEdit {
  k: 'w' | 'g';
  s: Side;
  room: Room;
  op: Opening | null;
  end: boolean;
  from: number;
  value: number;
}

interface Props {
  m: PlanModel;
  /** render counter: forces a redraw when it changes */
  version: number;
  /** called after a model mutation; commit=true when an interaction ended */
  onChange: (commit: boolean) => void;
  onDimension: (e: DimensionEdit) => void;
  /** a joint between two walls was clicked in selection mode */
  onJoint: (p: Pt) => void;
  /** a stair was selected on the plan */
  onStair?: () => void;
  /** the length label of a pen wall was tapped */
  onWallLength?: (id: string) => void;
  /** a lock was toggled (or a locked object was poked when tried=true) */
  onLock?: (locked: boolean, tried?: boolean) => void;
  /** a press and hold picked an object up for moving */
  onGrab?: () => void;
}

export function PlanCanvas({ m, version, onChange, onDimension, onJoint, onStair, onWallLength, onLock, onGrab }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const hold = useRef(0);
  const areas = useRef<Region[]>([]);

  const draw = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const R = m.p.R;
    const W = m.p.W || [];
    if ((!m.drag && !m.penStart) || !m.base) m.base = fitBase(R, W, m.pen ? 0.75 : 0.32, m.p.S || []);
    const vb = viewBox(m.base, m.z, m.px, m.py);
    svg.setAttribute('viewBox', vb.join(' '));
    const u = Math.max(vb[2] / (svg.clientWidth || 340), vb[3] / (svg.clientHeight || 400));
    const preview =
      m.pen && m.penStart
        ? { a: m.penStart.p, b: m.penHover?.p, th: m.penTh, snapped: !!m.penHover?.join }
        : m.pen && m.penHover
          ? { a: m.penHover.p, th: m.penTh, snapped: !!m.penHover.join }
          : null;
    svg.innerHTML = buildPlanSvg({
      R,
      K: m.p.K,
      W,
      c: m.c,
      sel: m.sel,
      selW: m.selW,
      S: m.p.S || [],
      selS: m.selS,
      preview,
      locks: !m.pen,
      // recomputed between gestures only; a drag keeps showing the last areas
      areas: m.drag ? areas.current : (areas.current = enclosedRegions(R, W)),
      vb,
      u,
      title: m.p.name,
    });
  };

  useLayoutEffect(draw);

  useEffect(() => {
    const svg = svgRef.current!;
    const ro = new ResizeObserver(() => draw());
    ro.observe(svg);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      m.z = Math.max(0.5, Math.min(6, m.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      draw();
    };
    svg.addEventListener('wheel', wheel, { passive: false });
    return () => {
      ro.disconnect();
      svg.removeEventListener('wheel', wheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m]);

  const pt = (e: React.PointerEvent): [number, number] => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svgRef.current!.getScreenCTM()!.inverse());
    return [p.x, p.y];
  };
  const capture = (e: React.PointerEvent) => svgRef.current!.setPointerCapture(e.pointerId);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const R = m.p.R;
    // a release can land on a dialog instead of the plan; a new gesture starts with no fingers down
    if (e.isPrimary) m.fingers.clear();
    m.fingers.set(e.pointerId, [e.clientX, e.clientY]);
    const target = e.target as SVGElement;
    const D = target.dataset || {};
    if (!m.pen && D.k === 'lock' && m.fingers.size === 1) {
      e.preventDefault();
      m.fingers.delete(e.pointerId);
      const [t, id] = D.ref!.split(':');
      const obj = t === 'r' ? R[+id] : t === 'w' ? (m.p.W || []).find((w) => w.id === id) : (m.p.S || []).find((z) => z.id === id);
      if (obj) obj.lk = !obj.lk || undefined;
      onChange(true);
      onLock?.(!!obj?.lk);
      return;
    }
    if (!m.pen && D.k === 'fw' && m.fingers.size === 1) {
      e.preventDefault();
      m.fingers.delete(e.pointerId);
      m.selW = D.w!;
      m.sel = null;
      m.selS = null;
      onChange(false);
      if (!(m.p.W || []).find((w) => w.id === D.w)?.lk) onWallLength?.(D.w!);
      else onLock?.(true, true);
      return;
    }
    if (!m.pen && D.k && m.fingers.size === 1) {
      e.preventDefault();
      m.fingers.delete(e.pointerId);
      const room = R[+D.r!];
      if (room.lk) {
        m.c = +D.r!;
        m.selW = null;
        m.selS = null;
        onChange(false);
        onLock?.(true, true);
        return;
      }
      onDimension({
        k: D.k as 'w' | 'g',
        s: D.s as Side,
        room,
        op: D.k === 'g' ? room.o[+D.o!] : null,
        end: !!D.end,
        from: +(D.from || 0),
        value: Math.round(+(target.textContent || 0)),
      });
      return;
    }
    if (m.fingers.size > 1) {
      const [a, b] = [...m.fingers.values()];
      m.penStart = null;
      m.penHover = null;
      m.drag = {
        pinch: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1,
        z0: m.z,
        mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
        px: m.px,
        py: m.py,
      };
      capture(e);
      draw();
      return;
    }
    const [x, y] = pt(e),
      u = 1 / svgRef.current!.getScreenCTM()!.a,
      tol = 18 * u;
    const W = m.p.W || [];
    const pan = (): Drag => ({ pan: [e.clientX, e.clientY], px: m.px, py: m.py });
    // on touch screens an object only moves after a press and hold; a quick swipe pans the plan
    const arm = (d: Drag): Drag => {
      if (e.pointerType === 'mouse') return d;
      const p = pan();
      window.clearTimeout(hold.current);
      hold.current = window.setTimeout(() => {
        if (m.drag !== p) return;
        m.drag = d;
        navigator.vibrate?.(30);
        onChange(false);
        onGrab?.();
      }, 450);
      return p;
    };
    // fingers are less precise than a mouse pointer
    const k = e.pointerType === 'mouse' ? 1 : 2.2;
    const grabEnd = (w: FreeWall, end: 'a' | 'b'): Drag => ({
      wEnd: { w, end, others: endsAt(W, w[end], w), at: [w[end][0], w[end][1]] },
      c0: [e.clientX, e.clientY],
    });
    const grabBody = (w: FreeWall): Drag => ({
      wMove: { w, from: [x, y], a0: [w.a[0], w.a[1]], b0: [w.b[0], w.b[1]], fa: endsAt(W, w.a, w), fb: endsAt(W, w.b, w) },
      c0: [e.clientX, e.clientY],
    });
    const onBody = (w: FreeWall) => {
      const dx = w.b[0] - w.a[0],
        dy = w.b[1] - w.a[1],
        l2 = dx * dx + dy * dy || 1,
        t = Math.max(0, Math.min(1, ((x - w.a[0]) * dx + (y - w.a[1]) * dy) / l2));
      return Math.hypot(x - (w.a[0] + t * dx), y - (w.a[1] + t * dy)) < w.th / 200 + 8 * k * u;
    };
    if (m.pen) {
      const snapTol = 12 * u;
      const sp = snapPoint(R, W, [x, y], snapTol, m.penStart?.p, !m.free);
      m.sel = null;
      m.selW = null;
      m.selS = null;
      if (!m.penStart) {
        m.penStart = sp;
        m.penHover = null;
        m.drag = { pen: [e.clientX, e.clientY] };
        capture(e);
        onChange(false);
        // press and hold on a drawn wall picks it up instead of starting a new one
        const w = [...W].reverse().find((q) => !q.lk && onBody(q));
        if (w) {
          const end = (['a', 'b'] as const).find((q) => dist(w[q], [x, y]) < 12 * k * u);
          const pen = m.drag;
          window.clearTimeout(hold.current);
          hold.current = window.setTimeout(() => {
            if (m.drag !== pen) return;
            m.penStart = null;
            m.penHover = null;
            m.selW = w.id;
            m.drag = end ? grabEnd(w, end) : grabBody(w);
            navigator.vibrate?.(30);
            onChange(false);
          }, 450);
        }
      } else {
        const done = addFreeWall(m, m.penStart, sp);
        if (done) m.penStart = null;
        m.penHover = null;
        onChange(done);
      }
      return;
    }
    for (const w of [...W].reverse()) {
      const L = wallLength(w);
      if (w.lk || !w.o || L < 0.05) continue;
      const ux = (w.b[0] - w.a[0]) / L,
        uy = (w.b[1] - w.a[1]) / L,
        s = (x - w.a[0]) * ux + (y - w.a[1]) * uy,
        off = Math.abs((x - w.a[0]) * uy - (y - w.a[1]) * ux),
        h = wallPlaces(R, W, w).find((q) => s > q.s0 && s < q.s1 && off < w.th / 200 + 8 * k * u);
      if (h) {
        m.sel = null;
        m.selS = null;
        m.selW = w.id;
        m.drag = arm({ wOp: { w, o: h.o, d: s - h.s0 } });
        capture(e);
        onChange(false);
        return;
      }
    }
    // a press near a wall end grabs that end (the selected wall wins ties); short walls keep a middle to grab
    const cur = W.find((w) => w.id === m.selW);
    let near: { w: FreeWall; end: 'a' | 'b'; d: number } | null = null;
    for (const w of cur ? [cur, ...W.filter((q) => q !== cur)] : W)
      if (!w.lk)
        for (const end of ['a', 'b'] as const) {
          const d = dist(w[end], [x, y]);
          if (d < Math.min(16 * k * u, wallLength(w) / 3) && (!near || d < near.d - 1e-9)) near = { w, end, d };
        }
    if (near) {
      m.sel = null;
      m.selS = null;
      m.selW = near.w.id;
      const d = arm(grabEnd(near.w, near.end));
      // a quick tap on a joined end still offers to separate the walls
      if (d.pan) d.tap = near.w[near.end];
      m.drag = d;
      capture(e);
      onChange(false);
      return;
    }
    for (const j of joints(W))
      if (dist(j.p, [x, y]) < 10 * k * u) {
        m.sel = null;
        m.selW = null;
        m.selS = null;
        m.fingers.delete(e.pointerId);
        onJoint(j.p);
        onChange(false);
        return;
      }
    const hit = [...W].reverse().find(onBody);
    if (hit) {
      m.sel = null;
      m.selS = null;
      m.selW = hit.id;
      m.drag = hit.lk ? pan() : arm(grabBody(hit));
      capture(e);
      onChange(false);
      return;
    }
    m.sel = null;
    m.selW = null;
    const order = R[m.c] ? [m.c, ...R.keys()] : [...R.keys()];
    for (const i of order)
      for (const h of places(R[i])) {
        const g = h.e,
          a = g[0] ? x : y,
          b = g[0] ? y : x;
        if (!R[i].lk && a > g[2] && a < g[3] && Math.abs(b - g[1]) < tol) {
          m.c = i;
          m.drag = arm({ op: h.o, r: R[i], s: h.s, d: a - g[2] });
          capture(e);
          onChange(false);
          return;
        }
      }
    let best: { i: number; s: Side; d: number } | null = null;
    for (const i of order) {
      for (const s of SIDES) {
        const g = edge(R[i], s),
          a = g[0] ? x : y,
          b = g[0] ? y : x,
          d = Math.abs(b - g[1]);
        if (a > g[2] - tol && a < g[3] + tol && d < tol && (!best || d < best.d)) best = { i, s, d };
      }
      if (best) break;
    }
    if (!best)
      for (const z of [...(m.p.S || [])].reverse())
        if (insideStair(z, x, y)) {
          m.selS = z.id;
          m.drag = z.lk ? pan() : arm({ moveS: z, dx: x - z.x, dy: y - z.y });
          // its panel opens on release, only after a short tap: a hold or a drag just moves it
          m.drag.stairTap = [e.clientX, e.clientY];
          capture(e);
          onChange(false);
          return;
        }
    m.selS = null;
    const i = best ? best.i : R.findIndex((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.l);
    if (i < 0) {
      // a tap on empty space clears the selection, and with it the lock badge
      m.c = -1;
      m.drag = pan();
      capture(e);
      onChange(false);
      return;
    }
    m.c = i;
    const r = R[i];
    if (best) {
      m.sel = best.s;
      const g = edge(r, best.s),
        list: [Room, Side][] = [[r, best.s]];
      for (const q of R) if (q !== r) for (const s of SIDES) if (lap(g, edge(q, s))) list.push([q, s]);
      m.drag = list.some(([q]) => q.lk) ? pan() : arm({ list, v: g[0] });
    } else m.drag = r.lk ? pan() : arm({ move: r, dx: x - r.x, dy: y - r.y });
    capture(e);
    onChange(false);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const R = m.p.R;
    if (m.fingers.has(e.pointerId)) m.fingers.set(e.pointerId, [e.clientX, e.clientY]);
    const drag = m.drag;
    const start = drag?.pen || drag?.pan;
    if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 8) window.clearTimeout(hold.current);
    if (m.pen && !(drag && (drag.pinch || drag.wEnd || drag.wMove))) {
      const [x, y] = pt(e),
        u = 1 / svgRef.current!.getScreenCTM()!.a;
      m.penHover = snapPoint(m.p.R, m.p.W || [], [x, y], 12 * u, m.penStart?.p, !m.free);
      draw();
      return;
    }
    if (!drag) return;
    if (drag.pinch || drag.pan) {
      const u = 1 / svgRef.current!.getScreenCTM()!.a;
      let q: [number, number] = [e.clientX, e.clientY],
        from = drag.pan!;
      if (drag.pinch) {
        if (m.fingers.size < 2) return;
        const [a, b] = [...m.fingers.values()];
        m.z = Math.max(0.5, Math.min(6, (drag.z0! * Math.hypot(a[0] - b[0], a[1] - b[1])) / drag.pinch));
        q = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        from = drag.mid!;
      }
      m.px = drag.px! - (q[0] - from[0]) * u;
      m.py = drag.py! - (q[1] - from[1]) * u;
      draw();
      return;
    }
    const [x, y] = pt(e);
    if (drag.wEnd || drag.wMove) {
      if (!drag.moved && Math.hypot(e.clientX - drag.c0![0], e.clientY - drag.c0![1]) < 5) return;
      drag.moved = true;
      const W = m.p.W || [],
        u = 1 / svgRef.current!.getScreenCTM()!.a;
      if (drag.wEnd) {
        const { w, end, others } = drag.wEnd,
          other = end === 'a' ? w.b : w.a,
          skip = new Set([w, ...others.map((o) => o[0])]),
          rest = W.filter((q) => !skip.has(q)),
          L = dist(w[end], other) || 1,
          ux = (w[end][0] - other[0]) / L,
          uy = (w[end][1] - other[1]) / L,
          // a wall without a free angle only slides its end along its own line
          t = Math.max(0.1, (x - other[0]) * ux + (y - other[1]) * uy),
          onLine: Pt = [other[0] + ux * t, other[1] + uy * t],
          straight = Math.abs(ux) < 1e-6 || Math.abs(uy) < 1e-6,
          reach = (e.pointerType === 'mouse' ? 14 : 30) * u,
          // an end point a few cm beside the wall's line: the whole wall shifts sideways to sit on it
          beside = w.fa
            ? undefined
            : endPoints(R, rest)
                .filter((q) => {
                  const qx = q.p[0] - other[0],
                    qy = q.p[1] - other[1];
                  return dist(q.p, [x, y]) < reach && qx * ux + qy * uy > 0.1 && Math.abs(qx * uy - qy * ux) < 0.05;
                })
                .sort((p, q) => dist(p.p, [x, y]) - dist(q.p, [x, y]))[0],
          sp = beside
            ? beside
            : w.fa
              ? snapPoint(R, rest, [x, y], 12 * u, other, false, true)
              : straight
                ? snapPoint(R, rest, onLine, 12 * u, other, true)
                : { p: [+onLine[0].toFixed(3), +onLine[1].toFixed(3)] as Pt };
        if (beside) {
          const qx = beside.p[0] - other[0],
            qy = beside.p[1] - other[1],
            side = qx * uy - qy * ux,
            far = end === 'a' ? 'b' : 'a',
            to: Pt = [+(other[0] + side * uy).toFixed(3), +(other[1] - side * ux).toFixed(3)];
          if (Math.abs(side) > 1e-4) {
            for (const [o, oe] of endsAt(W, other, w)) followEnd(o, oe, to);
            w[far] = to;
          }
        }
        if (dist(sp.p, end === 'a' ? w.b : w.a) >= 0.1) {
          w[end] = sp.p;
          const k = end === 'a' ? 'ja' : 'jb';
          if (sp.join) w[k] = sp.join;
          else if (!others.length) delete w[k];
          for (const [o, oe] of others) followEnd(o, oe, sp.p);
        }
      } else {
        const { w, from, a0, b0, fa, fb } = drag.wMove!,
          dx = snap(x - from[0]),
          dy = snap(y - from[1]);
        w.a = [+(a0[0] + dx).toFixed(3), +(a0[1] + dy).toFixed(3)];
        w.b = [+(b0[0] + dx).toFixed(3), +(b0[1] + dy).toFixed(3)];
        if (!fa.length) delete w.ja;
        if (!fb.length) delete w.jb;
        for (const [o, oe] of fa) followEnd(o, oe, w.a);
        for (const [o, oe] of fb) followEnd(o, oe, w.b);
      }
      onChange(false);
      return;
    }
    if (drag.ink) {
      drag.ink.push([+x.toFixed(3), +y.toFixed(3)]);
      draw();
      return;
    }
    if (drag.wOp) {
      const { w, o, d } = drag.wOp,
        L = wallLength(w) || 1,
        [a, b] = openSpan(R, m.p.W || [], w),
        s = (x - w.a[0]) * ((w.b[0] - w.a[0]) / L) + (y - w.a[1]) * ((w.b[1] - w.a[1]) / L);
      o.p = Math.max(0, Math.min(Math.round((s - d - a) * 100) / 100, b - a - o.w));
    } else if (drag.op) {
      const { op, r, s, d } = drag,
        g = edge(r!, s!);
      op.p = Math.max(0, Math.min(snap((g[0] ? x : y) - d! - g[2]), len(r!, s!) - op.w));
    } else if (drag.moveS) {
      const z = drag.moveS,
        rx = x - drag.dx!,
        ry = y - drag.dy!,
        [, , w, l] = stairRect(z),
        // candidate positions of the stair's left (x) and top (y) edge; the one nearest the pointer wins,
        // so between two walls the stair goes to whichever it is pushed towards
        cx: number[] = [],
        cy: number[] = [];
      for (const q of R) {
        for (const a of [q.x, q.x + q.w]) cx.push(a, a - w);
        for (const b of [q.y, q.y + q.l]) cy.push(b, b - l);
      }
      // faces of straight pen walls along the stair: it stops against a face, never inside the wall
      for (const q of m.p.W || []) {
        const h = q.th / 200;
        if (Math.abs(q.a[1] - q.b[1]) < 1e-3 && rx + w > Math.min(q.a[0], q.b[0]) && rx < Math.max(q.a[0], q.b[0])) cy.push(q.a[1] + h, q.a[1] - h - l);
        if (Math.abs(q.a[0] - q.b[0]) < 1e-3 && ry + l > Math.min(q.a[1], q.b[1]) && ry < Math.max(q.a[1], q.b[1])) cx.push(q.a[0] + h, q.a[0] - h - w);
      }
      const pick = (raw: number, list: number[]) => {
        const best = list.reduce((p, v) => (Math.abs(v - raw) < Math.abs(p - raw) ? v : p), Infinity);
        return Math.abs(best - raw) < 0.15 ? +best.toFixed(3) : snap(raw);
      };
      z.x = pick(rx, cx);
      z.y = pick(ry, cy);
    } else if (drag.move) {
      const r = drag.move;
      r.x = snap(x - drag.dx!);
      r.y = snap(y - drag.dy!);
      for (const q of R)
        if (q !== r) {
          for (const a of [q.x, q.x + q.w]) {
            if (Math.abs(r.x - a) < 0.2) r.x = a;
            if (Math.abs(r.x + r.w - a) < 0.2) r.x = a - r.w;
          }
          for (const b of [q.y, q.y + q.l]) {
            if (Math.abs(r.y - b) < 0.2) r.y = b;
            if (Math.abs(r.y + r.l - b) < 0.2) r.y = b - r.l;
          }
        }
    } else if (drag.list) {
      let v = snap(drag.v ? y : x);
      for (const q of R)
        if (!drag.list.some((a) => a[0] === q)) for (const t of drag.v ? [q.y, q.y + q.l] : [q.x, q.x + q.w]) if (Math.abs(v - t) < 0.15) v = t;
      for (const [r, s] of drag.list) {
        const far = s === 'A' ? r.y + r.l : s === 'C' ? r.y : s === 'D' ? r.x + r.w : r.x;
        v = s === 'A' || s === 'D' ? Math.min(v, far - 0.6) : Math.max(v, far + 0.6);
      }
      for (const [r, s] of drag.list) {
        if (s === 'A') {
          r.l = +(r.y + r.l - v).toFixed(2);
          r.y = v;
        }
        if (s === 'C') r.l = +(v - r.y).toFixed(2);
        if (s === 'D') {
          r.w = +(r.x + r.w - v).toFixed(2);
          r.x = v;
        }
        if (s === 'B') r.w = +(v - r.x).toFixed(2);
      }
    }
    onChange(false);
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    window.clearTimeout(hold.current);
    m.fingers.delete(e.pointerId);
    const drag = m.drag;
    m.drag = null;
    if (drag?.wEnd || drag?.wMove) {
      if (!drag.moved) {
        const at = drag.wEnd?.at;
        const j = at && joints(m.p.W || []).find((q) => samePoint(q.p, at));
        if (j && !m.pen) onJoint(j.p);
        onChange(false);
        return;
      }
      if (drag.wMove) {
        // ends that were dropped somewhere new join what they landed on
        const { w, fa, fb } = drag.wMove,
          W = (m.p.W || []).filter((q) => q !== w),
          u = 1 / svgRef.current!.getScreenCTM()!.a;
        for (const [end, k, f] of [
          ['a', 'ja', fa],
          ['b', 'jb', fb],
        ] as const) {
          if (f.length) continue;
          const sp = snapPoint(m.p.R, W, w[end], 10 * u, end === 'a' ? w.b : w.a, !w.fa);
          if (sp.join && dist(sp.p, w[end]) < 10 * u) {
            w[end] = sp.p;
            w[k] = sp.join;
          }
        }
      }
      onChange(true);
      return;
    }
    if (drag?.stairTap && Math.hypot(e.clientX - drag.stairTap[0], e.clientY - drag.stairTap[1]) <= 8) onStair?.();
    if (drag?.tap && !m.pen && Math.hypot(e.clientX - drag.pan![0], e.clientY - drag.pan![1]) <= 8) {
      const j = joints(m.p.W || []).find((q) => samePoint(q.p, drag.tap!));
      if (j) onJoint(j.p);
    }
    if (drag?.pen) {
      // press-drag-release draws the wall in one gesture (touch screens have no hover)
      const moved = Math.hypot(e.clientX - drag.pen[0], e.clientY - drag.pen[1]) > 14;
      if (moved && m.penStart && m.penHover && addFreeWall(m, m.penStart, m.penHover)) {
        m.penStart = null;
        m.penHover = null;
        onChange(true);
      } else draw();
      return;
    }
    onChange(true);
  };

  const onPointerLeave = () => {
    if (m.pen && !m.penStart && m.penHover) {
      m.penHover = null;
      draw();
    }
  };

  return (
    <svg
      ref={svgRef}
      className={'plan-svg' + (m.pen ? ' pen' : '')}
      role="img"
      aria-label="Ev planı"
      data-version={version}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={onPointerLeave}
    />
  );
}
