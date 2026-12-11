"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { adminApi, GraphData, GraphNode, fmtNum } from "@/lib/admin";
import ForceGraph, { colorOf, GROUP_COLORS } from "@/components/admin/ForceGraph";
import { Card, ErrorNote, Field, inputCls, PageHead } from "@/components/admin/ui";

const TITLES: Record<string, string> = {
  schema: "Database schema",
  actor: "Actors",
  director: "Directors",
  crew: "Crew",
  company: "Production / Studios",
  studio_director: "Studios ↔ Directors",
  genre: "Genres",
  language: "Languages",
  country: "Countries",
  keyword: "Keywords",
  collection: "Collections",
};
const LEADS: Record<string, string> = {
  schema: "Every table, sized by rows, joined by its link tables (edge weight = rows in the link).",
  actor: "The most credited actors; an edge means they share films, thicker for more.",
  director: "Directors and the actors they cast most often.",
  crew: "Writers, producers, composers, cinematographers and editors who work together.",
  company: "Studios linked by co-productions.",
  studio_director: "Which directors each studio backs.",
  genre: "How often genres are combined in one film.",
  language: "Original languages and the genres they make most.",
  country: "Production countries linked by co-productions.",
  keyword: "TMDB keywords that appear together.",
  collection: "Franchises and the films in them.",
};
const CREW_JOBS = ["", "Screenplay", "Writer", "Story", "Producer", "Executive Producer", "Original Music Composer", "Music", "Director of Photography", "Editor", "Casting"];

function GraphExplorer() {
  const params = useSearchParams();
  const router = useRouter();
  const view = params.get("view") || "actor";

  const [limit, setLimit] = useState(80);
  const [minWeight, setMinWeight] = useState(1);
  const [language, setLanguage] = useState("");
  const [genre, setGenre] = useState("");
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");
  const [job, setJob] = useState("");
  const [labels, setLabels] = useState(false);

  const [data, setData] = useState<GraphData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [detail, setDetail] = useState<GraphData | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [options, setOptions] = useState<{ languages: any[]; genres: any[] } | null>(null);
  const [search, setSearch] = useState("");
  const [hits, setHits] = useState<{ type: string; ref: number; label: string }[]>([]);

  useEffect(() => {
    adminApi.ingestOptions().then(setOptions).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setSelected(null);
      setDetail(null);
      const g =
        view === "schema"
          ? await adminApi.graphSchema()
          : await adminApi.graphNetwork({ view, limit, min_weight: minWeight, language, genre, year_from: yearFrom, year_to: yearTo, job: view === "crew" ? job : "" });
      setData(g);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [view, limit, minWeight, language, genre, yearFrom, yearTo, job]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (search.trim().length < 2) return;
    const t = setTimeout(() => adminApi.graphSearch(search).then(setHits).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [search]);

  const openNode = async (n: GraphNode) => {
    setSelected(n);
    setDetail(null);
    if (n.type === "table") return;
    try {
      setDetail(await adminApi.graphEgo(n.type, n.ref, 30));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const expand = () => {
    if (!detail || !data) return;
    const ids = new Set(data.nodes.map((n) => n.id));
    const nodes = [...data.nodes, ...detail.nodes.filter((n) => !ids.has(n.id)).map((n) => ({ ...n, detail: undefined }))];
    const key = (e: any) => `${typeof e.source === "string" ? e.source : e.source.id}|${typeof e.target === "string" ? e.target : e.target.id}`;
    const seen = new Set(data.edges.map(key));
    const edges = [...data.edges, ...detail.edges.filter((e) => !seen.has(key(e)))];
    setData({ ...data, nodes, edges });
    setFocusId(selected?.id ?? null);
  };

  const showOnly = () => {
    if (!detail) return;
    setData({ ...detail, title: `Around ${detail.center?.label}` });
    setFocusId(detail.center?.id ?? null);
  };

  const pickHit = async (h: { type: string; ref: number; label: string }) => {
    setSearch("");
    setHits([]);
    const ego = await adminApi.graphEgo(h.type, h.ref, 40);
    setData({ ...ego, title: `Around ${h.label}` });
    if (ego.center) {
      setSelected(ego.center);
      setDetail(ego);
    }
  };

  const groups = useMemo(() => Array.from(new Set((data?.nodes || []).map((n) => n.group))), [data]);

  return (
    <div className="grid gap-6">
      <PageHead title={TITLES[view] || "Data graph"} lead={LEADS[view]} />

      {view !== "schema" && (
        <Card>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 items-end">
            <Field label={`Nodes · ${limit}`}>
              <input type="range" min={10} max={300} step={10} value={limit} onChange={(e) => setLimit(+e.target.value)} className="accent-[var(--p-accent)]" />
            </Field>
            <Field label={`Min shared films · ${minWeight}`}>
              <input type="range" min={1} max={10} value={minWeight} onChange={(e) => setMinWeight(+e.target.value)} className="accent-[var(--p-accent)]" />
            </Field>
            <Field label="Language">
              <select className={inputCls} value={language} onChange={(e) => setLanguage(e.target.value)}>
                <option value="">Any</option>
                {options?.languages.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
              </select>
            </Field>
            <Field label="Genre">
              <select className={inputCls} value={genre} onChange={(e) => setGenre(e.target.value)}>
                <option value="">Any</option>
                {options?.genres.map((g) => <option key={g.id} value={g.name}>{g.name}</option>)}
              </select>
            </Field>
            <Field label="From year">
              <input className={inputCls} inputMode="numeric" placeholder="1950" value={yearFrom} onChange={(e) => setYearFrom(e.target.value.replace(/\D/g, ""))} />
            </Field>
            <Field label="To year">
              <input className={inputCls} inputMode="numeric" placeholder="2026" value={yearTo} onChange={(e) => setYearTo(e.target.value.replace(/\D/g, ""))} />
            </Field>
            {view === "crew" ? (
              <Field label="Job">
                <select className={inputCls} value={job} onChange={(e) => setJob(e.target.value)}>
                  {CREW_JOBS.map((j) => <option key={j} value={j}>{j || "All jobs"}</option>)}
                </select>
              </Field>
            ) : (
              <label className="flex items-center gap-2 text-sm text-muted h-10">
                <input type="checkbox" checked={labels} onChange={(e) => setLabels(e.target.checked)} /> All labels
              </label>
            )}
          </div>
        </Card>
      )}

      <div className="grid xl:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
        <div className="grid gap-3 min-w-0">
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <div className="relative w-full sm:w-80">
              <input className={inputCls} placeholder="Find a film, person, studio, keyword…" value={search} onChange={(e) => setSearch(e.target.value)} />
              {search.trim().length >= 2 && hits.length > 0 && (
                <ul className="absolute z-20 mt-1 w-full max-h-72 overflow-auto rounded-lg border border-edge bg-surface shadow-xl text-sm">
                  {hits.map((h) => (
                    <li key={`${h.type}:${h.ref}`}>
                      <button className="w-full text-left px-3 py-2 hover:bg-raised flex justify-between gap-2" onClick={() => pickHit(h)}>
                        <span className="truncate">{h.label}</span>
                        <span className="text-xs text-muted">{h.type}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex items-center gap-3 text-sm text-muted">
              {data && <span className="tabular-nums">{fmtNum(data.nodes.length)} nodes · {fmtNum(data.edges.length)} edges</span>}
              <button className="btn btn--secondary btn--sm" onClick={load} disabled={loading}>{loading ? "Loading…" : "Reset"}</button>
            </div>
          </div>
          <ErrorNote error={error} />
          {data ? (
            data.nodes.length ? (
              <ForceGraph data={data} selectedId={selected?.id} focusId={focusId} onNodeClick={openNode} showAllLabels={labels || view === "schema"} height={640} />
            ) : (
              <div className="rounded-xl border border-edge p-10 text-center text-muted text-sm">
                Nothing to draw with these filters.
                {(view === "crew" || view === "company" || view === "studio_director") && (
                  <> Studios and crew are filled by new ingestions and the <Link href="/admin/ingestion" className="text-brand">backfill</Link>.</>
                )}
              </div>
            )
          ) : (
            <div className="skeleton rounded-xl" style={{ height: 640 }} />
          )}
          <div className="flex flex-wrap gap-4 text-xs text-muted">
            {groups.map((g) => (
              <span key={g} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ background: GROUP_COLORS[g] || "#a99b86" }} /> {g}
              </span>
            ))}
            {data?.coverage && (
              <span>· {fmtNum(data.coverage.movies_with_details)} of {fmtNum(data.coverage.movies)} films have studio/crew details</span>
            )}
          </div>
        </div>

        <NodePanel node={selected} detail={detail} onExpand={expand} onIsolate={showOnly} onOpen={openNode}
          onBrowse={(t) => router.push(`/admin/data?table=${t}`)} />
      </div>
    </div>
  );
}

function NodePanel({ node, detail, onExpand, onIsolate, onOpen, onBrowse }: {
  node: GraphNode | null; detail: GraphData | null; onExpand: () => void; onIsolate: () => void;
  onOpen: (n: GraphNode) => void; onBrowse: (table: string) => void;
}) {
  if (!node) {
    return (
      <Card title="Details">
        <p className="text-sm text-muted">Click a node to see its films and connections. Hover to highlight its neighbours; scroll to zoom, drag to pan.</p>
      </Card>
    );
  }
  if (node.type === "table") {
    return (
      <Card title={node.label}>
        <p className="text-sm text-muted mb-4">{fmtNum(node.size)} rows</p>
        <button className="btn btn--secondary btn--sm" onClick={() => onBrowse(String(node.ref) === "movie_crew" ? "crew" : String(node.ref))}>Browse rows</button>
      </Card>
    );
  }
  const c = detail?.center;
  const d = c?.detail;
  return (
    <Card title={<span className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: colorOf(node) }} />{node.label}</span>}>
      {!detail ? (
        <div className="skeleton h-40 rounded" />
      ) : (
        <div className="grid gap-4 text-sm">
          {node.type === "movie" ? (
            <div className="flex gap-3">
              {d?.poster_path && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`https://image.tmdb.org/t/p/w154${d.poster_path}`} alt="" className="w-20 rounded-md" />
              )}
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                <dt className="text-muted">Year</dt><dd>{d?.year || "—"}</dd>
                <dt className="text-muted">Language</dt><dd>{d?.language}</dd>
                <dt className="text-muted">Rating</dt><dd>{d?.vote_average}</dd>
                <dt className="text-muted">TMDB</dt><dd><Link className="text-brand" href={`/movie/${node.ref}`}>Open film</Link></dd>
              </dl>
            </div>
          ) : (
            <div className="flex gap-3 items-start">
              {d?.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`https://image.tmdb.org/t/p/w185${d.image}`} alt="" className={`w-16 rounded-md ${node.type === "company" ? "bg-ink p-1 object-contain" : ""}`} />
              )}
              <div className="grid gap-1 text-xs">
                <p><span className="text-muted">Films in catalogue</span> {fmtNum(d?.movie_count)}</p>
                {d?.roles && (
                  <p className="text-muted">
                    {d.roles.actor ? `${d.roles.actor} acting · ` : ""}{d.roles.director ? `${d.roles.director} directing · ` : ""}{d.roles.crew ? `${d.roles.crew} crew` : ""}
                    {d.roles.jobs?.length ? ` (${d.roles.jobs.join(", ")})` : ""}
                  </p>
                )}
                {d?.tmdb_id && <p className="text-muted">TMDB id {d.tmdb_id}</p>}
              </div>
            </div>
          )}
          <div className="flex gap-2">
            <button className="btn btn--primary btn--sm" onClick={onExpand}>Expand here</button>
            <button className="btn btn--secondary btn--sm" onClick={onIsolate}>Show only this</button>
          </div>
          <div>
            <p className="text-xs text-muted mb-2">{node.type === "movie" ? "Connections" : "Top films"}</p>
            <ul className="grid gap-1 max-h-80 overflow-auto pr-1">
              {detail.nodes.filter((n) => n.id !== c?.id).map((n) => (
                <li key={n.id}>
                  <button className="w-full text-left flex items-center gap-2 rounded px-2 py-1 hover:bg-raised" onClick={() => onOpen(n)}>
                    <span className="size-2 rounded-full shrink-0" style={{ background: colorOf(n) }} />
                    <span className="truncate">{n.label}</span>
                    <span className="ml-auto text-xs text-muted">{n.group}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Card>
  );
}

export default function GraphPage() {
  return (
    <Suspense fallback={<div className="skeleton h-96 rounded-xl" />}>
      <GraphExplorer />
    </Suspense>
  );
}
