import { useEffect, useLayoutEffect, useRef } from 'react';
import { edge, lap, len, places, snap } from './geometry';
import type { PlanModel } from './model';
import { buildPlanSvg, fitBase, viewBox } from './render';
import type { Opening, Room, Side } from './types';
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
}

export function PlanCanvas({ m, version, onChange, onDimension }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);

  const draw = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const R = m.p.R;
    if (!m.drag || !m.base) m.base = fitBase(R);
    const vb = viewBox(m.base, m.z, m.px, m.py);
    svg.setAttribute('viewBox', vb.join(' '));
    const u = Math.max(vb[2] / (svg.clientWidth || 340), vb[3] / (svg.clientHeight || 400));
    svg.innerHTML = buildPlanSvg({ R, K: m.p.K, c: m.c, sel: m.sel, vb, u, title: m.p.name });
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
    m.fingers.set(e.pointerId, [e.clientX, e.clientY]);
    const target = e.target as SVGElement;
    const D = target.dataset || {};
    if (!m.pen && D.k && m.fingers.size === 1) {
      e.preventDefault();
      m.fingers.delete(e.pointerId);
      const room = R[+D.r!];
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
      if (m.drag && m.drag.ink) m.p.K.pop();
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
    m.sel = null;
    if (m.pen) {
      const k: [number, number][] = [[x, y]];
      m.p.K.push(k);
      m.drag = { ink: k };
      capture(e);
      return;
    }
    const order = [m.c, ...R.keys()];
    for (const i of order)
      for (const h of places(R[i])) {
        const g = h.e,
          a = g[0] ? x : y,
          b = g[0] ? y : x;
        if (a > g[2] && a < g[3] && Math.abs(b - g[1]) < tol) {
          m.c = i;
          m.drag = { op: h.o, r: R[i], s: h.s, d: a - g[2] };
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
    const i = best ? best.i : R.findIndex((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.l);
    if (i < 0) {
      m.drag = { pan: [e.clientX, e.clientY], px: m.px, py: m.py };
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
      m.drag = { list, v: g[0] };
    } else m.drag = { move: r, dx: x - r.x, dy: y - r.y };
    capture(e);
    onChange(false);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const R = m.p.R;
    if (m.fingers.has(e.pointerId)) m.fingers.set(e.pointerId, [e.clientX, e.clientY]);
    const drag = m.drag;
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
    if (drag.ink) {
      drag.ink.push([+x.toFixed(3), +y.toFixed(3)]);
      draw();
      return;
    }
    if (drag.op) {
      const { op, r, s, d } = drag,
        g = edge(r!, s!);
      op.p = Math.max(0, Math.min(snap((g[0] ? x : y) - d! - g[2]), len(r!, s!) - op.w));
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
        if (!drag.list.some((a) => a[0] === q))
          for (const t of drag.v ? [q.y, q.y + q.l] : [q.x, q.x + q.w]) if (Math.abs(v - t) < 0.15) v = t;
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
    m.fingers.delete(e.pointerId);
    m.drag = null;
    onChange(true);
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
    />
  );
}
