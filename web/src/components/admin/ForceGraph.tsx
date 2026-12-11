"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { GraphData, GraphNode } from "@/lib/admin";

export const GROUP_COLORS: Record<string, string> = {
  actor: "#e0a45a",
  director: "#e07a62",
  crew: "#c9a0dc",
  person: "#e0a45a",
  company: "#7fb3d5",
  genre: "#9cc58a",
  language: "#f2d06b",
  spoken: "#f2d06b",
  keyword: "#8fd3c7",
  country: "#d98cb3",
  collection: "#c4a882",
  movie: "#efe6d6",
  table: "#e0a45a",
};
export const colorOf = (n: { group?: string; type?: string }) => GROUP_COLORS[n.group || ""] || GROUP_COLORS[n.type || ""] || "#a99b86";

interface Props {
  data: GraphData;
  height?: number;
  selectedId?: string | null;
  focusId?: string | null;
  onNodeClick?: (n: GraphNode) => void;
  showAllLabels?: boolean;
  /** drop nodes without edges (they drift off and shrink zoom-to-fit); default true when there are edges */
  hideIsolated?: boolean;
}

/** Canvas force-directed graph (react-force-graph-2d, loaded on the client only). */
export default function ForceGraph({ data, height = 620, selectedId, focusId, onNodeClick, showAllLabels, hideIsolated = true }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const fgRef = useRef<any>(null);
  const [FG, setFG] = useState<any>(null);
  const [width, setWidth] = useState(800);
  const [hoverId, setHoverId] = useState<string | null>(null);

  useEffect(() => {
    import("react-force-graph-2d").then((m) => setFG(() => m.default));
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el); // fires once right away with the initial size
    return () => ro.disconnect();
  }, []);

  // react-force-graph mutates the objects, so hand it fresh copies
  const graph = useMemo(() => {
    let nodes = data.nodes.map((n) => ({ ...n }));
    const ids = new Set(nodes.map((n) => n.id));
    const links = data.edges
      .map((e) => ({
        ...e,
        source: typeof e.source === "string" ? e.source : (e.source as GraphNode).id,
        target: typeof e.target === "string" ? e.target : (e.target as GraphNode).id,
      }))
      .filter((e) => ids.has(e.source) && ids.has(e.target));
    let hidden = 0;
    if (hideIsolated && links.length) {
      const linked = new Set(links.flatMap((l) => [l.source, l.target]));
      const kept = nodes.filter((n) => linked.has(n.id) || n.id === selectedId);
      hidden = nodes.length - kept.length;
      nodes = kept;
    }
    return { nodes, links, hidden };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, hideIsolated]);

  const stats = useMemo(() => {
    const maxSize = Math.max(1, ...graph.nodes.map((n) => n.size || 1));
    const maxW = Math.max(1, ...graph.links.map((l) => l.weight || 1));
    const neighbours = new Map<string, Set<string>>();
    graph.links.forEach((l) => {
      const s = l.source as string, t = l.target as string;
      if (!neighbours.has(s)) neighbours.set(s, new Set());
      if (!neighbours.has(t)) neighbours.set(t, new Set());
      neighbours.get(s)!.add(t);
      neighbours.get(t)!.add(s);
    });
    return { maxSize, maxW, neighbours };
  }, [graph]);

  const active = hoverId || selectedId || null;
  const lit = useMemo(() => {
    if (!active) return null;
    const s = new Set(stats.neighbours.get(active) || []);
    s.add(active);
    return s;
  }, [active, stats]);

  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    fg.d3Force("charge")?.strength(graph.nodes.length > 150 ? -120 : -260).distanceMax(400);
    fg.d3Force("link")?.distance((l: any) => 45 + 90 / Math.sqrt(l.weight || 1));
  }, [graph, FG]);

  useEffect(() => {
    if (!focusId || !fgRef.current) return;
    const n: any = graph.nodes.find((x) => x.id === focusId);
    if (n && n.x !== undefined) {
      fgRef.current.centerAt(n.x, n.y, 600);
      fgRef.current.zoom(3, 600);
    }
  }, [focusId, graph]);

  const radius = (n: GraphNode) => 3 + 11 * Math.sqrt((n.size || 1) / stats.maxSize);
  // label the 25 biggest nodes until the user zooms in
  const labelCut = useMemo(() => {
    const sizes = graph.nodes.map((n) => n.size || 1).sort((a, b) => b - a);
    return sizes[Math.min(24, sizes.length - 1)] ?? 0;
  }, [graph]);

  return (
    <div ref={wrapRef} className="relative w-full rounded-xl border border-edge bg-ground overflow-hidden" style={{ height }}>
      {!FG && <div className="absolute inset-0 grid place-items-center text-sm text-muted">Loading graph…</div>}
      {graph.hidden > 0 && (
        <span className="absolute right-3 top-3 z-10 text-xs text-muted">{graph.hidden} unconnected node{graph.hidden === 1 ? "" : "s"} hidden</span>
      )}
      {FG && (
        <FG
          ref={fgRef}
          width={width}
          height={height}
          graphData={graph}
          backgroundColor="rgba(0,0,0,0)"
          cooldownTicks={180}
          onEngineStop={() => fgRef.current?.zoomToFit(400, 40)}
          nodeRelSize={1}
          nodeVal={(n: GraphNode) => radius(n) ** 2}
          linkColor={(l: any) => {
            const on = lit && lit.has(l.source.id ?? l.source) && lit.has(l.target.id ?? l.target);
            return on ? "rgba(224,164,90,0.75)" : lit ? "rgba(239,230,214,0.04)" : "rgba(239,230,214,0.12)";
          }}
          linkWidth={(l: any) => 0.4 + 3 * Math.sqrt((l.weight || 1) / stats.maxW)}
          onNodeHover={(n: GraphNode | null) => setHoverId(n ? n.id : null)}
          onNodeClick={(n: GraphNode) => onNodeClick?.(n)}
          nodeLabel={(n: GraphNode) => `${n.label}${n.size ? ` · ${n.size}` : ""}`}
          nodeCanvasObject={(n: any, ctx: CanvasRenderingContext2D, scale: number) => {
            const r = radius(n);
            const dim = lit && !lit.has(n.id);
            ctx.globalAlpha = dim ? 0.15 : 1;
            ctx.beginPath();
            ctx.arc(n.x, n.y, r, 0, 2 * Math.PI);
            ctx.fillStyle = colorOf(n);
            ctx.fill();
            if (n.id === selectedId) {
              ctx.lineWidth = 2 / scale;
              ctx.strokeStyle = "#efe6d6";
              ctx.stroke();
            }
            const big = showAllLabels || (n.size || 1) >= labelCut || (lit && lit.has(n.id)) || scale > 2.2;
            if (big) {
              const fs = Math.max(10 / scale, 2.5);
              ctx.font = `500 ${fs}px "Hanken Grotesk", system-ui, sans-serif`;
              ctx.textAlign = "center";
              ctx.textBaseline = "top";
              ctx.fillStyle = dim ? "rgba(239,230,214,0.2)" : "rgba(239,230,214,0.92)";
              ctx.fillText(n.label.length > 28 ? n.label.slice(0, 27) + "…" : n.label, n.x, n.y + r + 1.5);
            }
            ctx.globalAlpha = 1;
          }}
          nodePointerAreaPaint={(n: any, color: string, ctx: CanvasRenderingContext2D) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(n.x, n.y, radius(n) + 2, 0, 2 * Math.PI);
            ctx.fill();
          }}
        />
      )}
    </div>
  );
}
