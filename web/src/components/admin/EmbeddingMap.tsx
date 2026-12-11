"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { EmbeddingPoint } from "@/lib/admin";

interface View {
  k: number;
  tx: number;
  ty: number;
}

interface Props {
  points: EmbeddingPoint[];
  colorOf: (p: EmbeddingPoint) => string;
  /** points not visible (legend filter) are drawn faint */
  isVisible: (p: EmbeddingPoint) => boolean;
  selectedId: number | null;
  neighbourIds: number[];
  showLines: boolean;
  focusId: number | null;
  focusNonce: number;
  onSelect: (p: EmbeddingPoint | null) => void;
  height?: number;
}

const HIT_RADIUS = 7;

/** Canvas scatter of a 2-D projection: wheel to zoom, drag to pan, hover for the title, click to select. */
export default function EmbeddingMap({
  points, colorOf, isVisible, selectedId, neighbourIds, showLines, focusId, focusNonce, onSelect, height = 640,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(800);
  const [view, setView] = useState<View | null>(null);
  const [hover, setHover] = useState<{ p: EmbeddingPoint; sx: number; sy: number } | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const base = Math.min(width, height) / 2 * 0.92;
  const v: View = view ?? { k: 1, tx: width / 2, ty: height / 2 };
  const toScreen = useCallback((p: { x: number; y: number }) => [p.x * base * v.k + v.tx, -p.y * base * v.k + v.ty] as const, [base, v.k, v.tx, v.ty]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(320, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A new set of points (other space / method / version) starts from the whole map.
  const [pointsSeen, setPointsSeen] = useState(points);
  if (pointsSeen !== points) {
    setPointsSeen(points);
    setView(null);
    setHover(null);
  }

  // Centre on a point when the page asks (search pick, neighbour click).
  const [focusSeen, setFocusSeen] = useState(focusNonce);
  if (focusSeen !== focusNonce) {
    setFocusSeen(focusNonce);
    const p = points.find((q) => q.id === focusId);
    if (p) {
      const k = Math.max(v.k, 4);
      setView({ k, tx: width / 2 - p.x * base * k, ty: height / 2 + p.y * base * k });
    }
  }

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = width * dpr;
    cv.height = height * dpr;
    const ctx = cv.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const nb = new Set(neighbourIds);
    const hasSel = selectedId !== null;
    const r = Math.min(5, 2.2 + Math.log2(v.k) * 0.6);
    const sel = hasSel ? points.find((p) => p.id === selectedId) : undefined;

    // faint points first, then visible ones, so filtered categories sit underneath
    for (const pass of [0, 1]) {
      for (const p of points) {
        const vis = isVisible(p);
        if ((pass === 1) !== vis) continue;
        const [x, y] = toScreen(p);
        if (x < -10 || y < -10 || x > width + 10 || y > height + 10) continue;
        ctx.globalAlpha = !vis ? 0.07 : hasSel && p.id !== selectedId && !nb.has(p.id) ? 0.25 : 0.85;
        ctx.fillStyle = colorOf(p);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    if (sel) {
      const [sx, sy] = toScreen(sel);
      const nbPts = points.filter((p) => nb.has(p.id));
      if (showLines) {
        ctx.strokeStyle = "rgba(239,230,214,0.45)";
        ctx.lineWidth = 1;
        for (const p of nbPts) {
          const [x, y] = toScreen(p);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(x, y);
          ctx.stroke();
        }
      }
      for (const p of nbPts) {
        const [x, y] = toScreen(p);
        ctx.fillStyle = colorOf(p);
        ctx.strokeStyle = "#efe6d6";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, r + 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = colorOf(sel);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sx, sy, r + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = "12px ui-sans-serif, system-ui, sans-serif";
      ctx.textBaseline = "middle";
      const label = (p: EmbeddingPoint, bold = false) => {
        const [x, y] = toScreen(p);
        ctx.font = `${bold ? "600 13px" : "12px"} ui-sans-serif, system-ui, sans-serif`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(20,16,12,0.9)";
        ctx.strokeText(p.title, x + r + 6, y);
        ctx.fillStyle = bold ? "#fff" : "#e8dcc8";
        ctx.fillText(p.title, x + r + 6, y);
      };
      if (v.k >= 2 || nbPts.length <= 12) nbPts.forEach((p) => label(p));
      label(sel, true);
    }
  }, [points, colorOf, isVisible, selectedId, neighbourIds, showLines, width, height, v.k, toScreen]);

  const nearest = (mx: number, my: number) => {
    let best: EmbeddingPoint | null = null;
    let bd = HIT_RADIUS * HIT_RADIUS;
    for (const p of points) {
      if (!isVisible(p)) continue;
      const [x, y] = toScreen(p);
      const d = (x - mx) ** 2 + (y - my) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  };

  const local = (e: React.MouseEvent | React.WheelEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top] as const;
  };

  // React's onWheel is passive; zoom needs preventDefault, so attach natively.
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = cv.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      setView((old) => {
        const cur = old ?? { k: 1, tx: width / 2, ty: height / 2 };
        const k = Math.min(60, Math.max(0.5, cur.k * Math.exp(-e.deltaY * 0.0015)));
        const f = k / cur.k;
        return { k, tx: mx - (mx - cur.tx) * f, ty: my - (my - cur.ty) * f };
      });
    };
    cv.addEventListener("wheel", onWheel, { passive: false });
    return () => cv.removeEventListener("wheel", onWheel);
  }, [width, height]);

  return (
    <div ref={wrapRef} className="relative w-full rounded-xl border border-edge bg-ground overflow-hidden select-none" style={{ height }}>
      <canvas
        ref={canvasRef}
        style={{ width, height, cursor: hover ? "pointer" : "grab" }}
        aria-label="Map of film embeddings"
        role="img"
        onMouseDown={(e) => {
          const [x, y] = local(e);
          drag.current = { x, y, moved: false };
        }}
        onMouseMove={(e) => {
          const [x, y] = local(e);
          if (drag.current) {
            const dx = x - drag.current.x;
            const dy = y - drag.current.y;
            if (Math.abs(dx) + Math.abs(dy) > 2) drag.current.moved = true;
            drag.current.x = x;
            drag.current.y = y;
            setView({ ...v, tx: v.tx + dx, ty: v.ty + dy });
            return;
          }
          const p = nearest(x, y);
          setHover(p ? { p, sx: x, sy: y } : null);
        }}
        onMouseUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (d && !d.moved) {
            const [x, y] = local(e);
            onSelect(nearest(x, y));
          }
        }}
        onMouseLeave={() => {
          drag.current = null;
          setHover(null);
        }}
      />
      {hover && (
        <div
          className="pointer-events-none absolute z-10 rounded-lg border border-edge bg-surface/95 px-3 py-2 text-xs shadow-lg max-w-64"
          style={{ left: Math.min(hover.sx + 14, width - 260), top: Math.max(8, hover.sy - 10) }}
        >
          <p className="font-medium text-sm text-ink">{hover.p.title}</p>
          <p className="text-muted">
            {[hover.p.year, hover.p.lang?.toUpperCase(), hover.p.genres.slice(0, 3).join(", ")].filter(Boolean).join(" · ")}
          </p>
          {hover.p.collection && <p className="text-muted">{hover.p.collection}</p>}
        </div>
      )}
      <div className="absolute bottom-3 right-3 flex gap-1">
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setView({ ...v, k: Math.min(60, v.k * 1.5), tx: width / 2 - (width / 2 - v.tx) * 1.5, ty: height / 2 - (height / 2 - v.ty) * 1.5 })} aria-label="Zoom in">+</button>
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setView({ ...v, k: Math.max(0.5, v.k / 1.5), tx: width / 2 - (width / 2 - v.tx) / 1.5, ty: height / 2 - (height / 2 - v.ty) / 1.5 })} aria-label="Zoom out">−</button>
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setView(null)}>Fit</button>
      </div>
      <p className="absolute bottom-3 left-3 text-xs text-muted pointer-events-none">Scroll to zoom · drag to pan · click a film</p>
    </div>
  );
}
