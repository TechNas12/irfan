"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { adminApi, EmbeddingNeighbours, EmbeddingPoint, EmbeddingProjection, EmbeddingSpace } from "@/lib/admin";
import EmbeddingMap from "@/components/admin/EmbeddingMap";
import { Card, Empty, ErrorNote, Field, inputCls, PageHead, Tabs } from "@/components/admin/ui";

const PALETTE = ["#e0a45a", "#7fb3d5", "#9cc58a", "#e07a62", "#c9a0dc", "#f2d06b", "#8fd3c7", "#d98cb3", "#b5c4e8", "#c4a882", "#f0a3a3", "#a3d9a5"];
const OTHER = "#6f6455";

type ColourBy = "lang" | "genre" | "decade" | "collection" | "rating";
const COLOUR_BY: { id: ColourBy; label: string }[] = [
  { id: "lang", label: "Language" },
  { id: "genre", label: "Main genre" },
  { id: "decade", label: "Decade" },
  { id: "collection", label: "Franchise" },
  { id: "rating", label: "Rating" },
];

const SPACE_HELP: Record<string, string> = {
  content: "Everything the content model compares: genres, language, cast, director, keywords, numbers and overview text, at their trained weights.",
  text: "Only the sentence-transformer embedding of each film's overview: films land near others with similar plots.",
  genre: "Only the genre block.",
  cast: "Only the cast block: films cluster by shared actors.",
  director: "Only the director block.",
  keywords: "Only TMDB keywords. Films without keywords are left out.",
  language: "Only the original-language block.",
  collab: "ALS item factors learned from ratings: films close here are liked by the same people. Only films with enough ratings appear.",
};

const categoryOf = (by: ColourBy, p: EmbeddingPoint): string | null => {
  switch (by) {
    case "lang":
      return p.lang || null;
    case "genre":
      return p.genres[0] || null;
    case "decade":
      return p.year && /^\d{4}$/.test(p.year) ? `${p.year.slice(0, 3)}0s` : null;
    case "collection":
      return p.collection;
    default:
      return null;
  }
};

// Rating ramp: low = muted brown, high = bright gold-green.
const ratingColour = (r: number | null) => {
  if (r === null || r === undefined || r <= 0) return OTHER;
  const t = Math.min(1, Math.max(0, (r - 4) / 4.5));
  const a = [120, 90, 160];
  const b = [240, 200, 90];
  const c = [130, 220, 140];
  const [from, to, u] = t < 0.5 ? [a, b, t * 2] : [b, c, (t - 0.5) * 2];
  const mix = from.map((v, i) => Math.round(v + (to[i] - v) * u));
  return `rgb(${mix.join(",")})`;
};

export default function EmbeddingsPage() {
  const [versions, setVersions] = useState<{ id: string; label: string; active: boolean }[]>([]);
  const [version, setVersion] = useState("");
  const [spaces, setSpaces] = useState<EmbeddingSpace[]>([]);
  const [space, setSpace] = useState("content");
  const [method, setMethod] = useState<"pca" | "tsne">("tsne");
  const [colourBy, setColourBy] = useState<ColourBy>("lang");

  const [proj, setProj] = useState<EmbeddingProjection | null>(null);
  const [projKey, setProjKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const [selected, setSelected] = useState<EmbeddingPoint | null>(null);
  const [nb, setNb] = useState<EmbeddingNeighbours | null>(null);
  const [showLines, setShowLines] = useState(true);
  const [focus, setFocus] = useState<{ id: number | null; nonce: number }>({ id: null, nonce: 0 });
  const [search, setSearch] = useState("");

  useEffect(() => {
    adminApi
      .embeddingOptions()
      .then((o) => {
        setVersions(o.versions);
        setVersion(o.active);
        setSpaces(o.spaces);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!version) return;
    adminApi
      .embeddingSpaces(version)
      .then((s) => {
        setSpaces(s);
        setSpace((cur) => (s.some((x) => x.id === cur) ? cur : s[0]?.id || "content"));
      })
      .catch((e) => setError(e.message));
  }, [version]);

  const wantKey = version ? `${version}/${space}/${method}` : "";
  const loading = !!wantKey && projKey !== wantKey && !error;

  useEffect(() => {
    if (!wantKey) return;
    let live = true;
    adminApi
      .embeddingProjection(version, space, method)
      .then((p) => {
        if (!live) return;
        setProj(p);
        setProjKey(wantKey);
        setError(null);
      })
      .catch((e) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [wantKey, version, space, method]);

  // Neighbours come from the full vectors, so they reload with the space.
  const selectedId = selected?.id ?? null;
  useEffect(() => {
    if (selectedId === null || !version) return;
    let live = true;
    adminApi
      .embeddingNeighbours(version, space, selectedId, 12)
      .then((n) => live && setNb(n))
      .catch(() => live && setNb(null));
    return () => {
      live = false;
    };
  }, [selectedId, version, space]);

  const points = useMemo(() => proj?.points ?? [], [proj]);

  // Keep a selection only if the film is on the new map.
  const [pointsSeen, setPointsSeen] = useState(points);
  if (pointsSeen !== points) {
    setPointsSeen(points);
    if (selected && !points.some((p) => p.id === selected.id)) {
      setSelected(null);
      setNb(null);
    }
  }

  const legend = useMemo(() => {
    if (colourBy === "rating") return [];
    const counts = new Map<string, number>();
    for (const p of points) {
      const c = categoryOf(colourBy, p);
      if (c) counts.set(c, (counts.get(c) || 0) + 1);
    }
    const sorted = [...counts.entries()].sort((a, b) => (colourBy === "decade" ? a[0].localeCompare(b[0]) : b[1] - a[1]));
    const top = colourBy === "decade" ? sorted.slice(-PALETTE.length) : sorted.slice(0, colourBy === "collection" ? 10 : PALETTE.length - 1);
    const shown = new Set(top.map(([k]) => k));
    const otherCount = points.length - top.reduce((s, [, n]) => s + n, 0);
    const items = top.map(([k, n], i) => ({ key: k, count: n, colour: PALETTE[i % PALETTE.length] }));
    if (otherCount > 0) items.push({ key: colourBy === "collection" ? "Other / none" : "Other", count: otherCount, colour: OTHER });
    return items.map((it) => ({ ...it, isOther: !shown.has(it.key) }));
  }, [points, colourBy]);

  const colourMap = useMemo(() => new Map(legend.filter((l) => !l.isOther).map((l) => [l.key, l.colour])), [legend]);
  const otherKey = legend.find((l) => l.isOther)?.key;

  const legendKeyOf = useCallback(
    (p: EmbeddingPoint) => {
      const c = categoryOf(colourBy, p);
      return c && colourMap.has(c) ? c : otherKey || "Other";
    },
    [colourBy, colourMap, otherKey],
  );

  const colorOf = useCallback(
    (p: EmbeddingPoint) => (colourBy === "rating" ? ratingColour(p.rating) : colourMap.get(categoryOf(colourBy, p) || "") || OTHER),
    [colourBy, colourMap],
  );
  const isVisible = useCallback((p: EmbeddingPoint) => colourBy === "rating" || hidden.size === 0 || !hidden.has(legendKeyOf(p)), [colourBy, hidden, legendKeyOf]);

  const hits = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (s.length < 2) return [];
    return points.filter((p) => p.title.toLowerCase().includes(s)).sort((a, b) => (b.popularity || 0) - (a.popularity || 0)).slice(0, 8);
  }, [search, points]);

  const pick = (p: EmbeddingPoint | null, centre = false) => {
    setSelected(p);
    if (!p) setNb(null);
    if (p && centre) setFocus((f) => ({ id: p.id, nonce: f.nonce + 1 }));
  };

  const toggleLegend = (key: string) =>
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  const spaceInfo = spaces.find((s) => s.id === space);
  const pres = proj?.info["neighbour_preservation@10"];
  const neighbourIds = useMemo(() => (nb && nb.movie_id === selectedId ? nb.neighbours.map((n) => n.id) : []), [nb, selectedId]);

  return (
    <>
      <PageHead
        title="Embeddings"
        lead="Every film's vector from a model version, flattened to two dimensions. Nearby dots are films the model thinks are alike; click one to see its true nearest neighbours."
      />

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)] mb-4">
        <Field label="Model version">
          <select className={inputCls} value={version} onChange={(e) => setVersion(e.target.value)}>
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label || v.id}
                {v.active ? " (live)" : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Vector space">
          <select className={inputCls} value={space} onChange={(e) => setSpace(e.target.value)}>
            {spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
                {s.dims ? ` · ${s.dims} dims` : ""}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Find a film">
          <div className="relative">
            <input className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Title…" aria-label="Find a film on the map" />
            {hits.length > 0 && (
              <ul className="absolute z-20 mt-1 w-full rounded-lg border border-edge bg-surface shadow-lg overflow-hidden">
                {hits.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="w-full text-left px-3 py-2 text-sm hover:bg-raised"
                      onClick={() => {
                        pick(p, true);
                        setSearch("");
                      }}
                    >
                      {p.title} <span className="text-muted">{p.year}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Field>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <Tabs
          value={method}
          onChange={(m) => setMethod(m)}
          items={[
            { id: "tsne", label: "t-SNE (clusters)" },
            { id: "pca", label: "PCA (global shape)" },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2 mb-6">
          <span className="text-sm text-muted">Colour by</span>
          {COLOUR_BY.map((c) => (
            <button
              key={c.id}
              type="button"
              className="chip"
              aria-pressed={colourBy === c.id}
              onClick={() => {
                setColourBy(c.id);
                // most films are in no franchise; start with those faded so the franchises stand out
                setHidden(new Set(c.id === "collection" ? ["Other / none"] : []));
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <ErrorNote error={error} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px] mt-2">
        <div className="grid gap-3 min-w-0">
          {proj ? (
            <div className={loading ? "opacity-40 transition-opacity" : "transition-opacity"}>
              <EmbeddingMap
                points={points}
                colorOf={colorOf}
                isVisible={isVisible}
                selectedId={selectedId}
                neighbourIds={neighbourIds}
                showLines={showLines}
                focusId={focus.id}
                focusNonce={focus.nonce}
                onSelect={(p) => pick(p)}
              />
            </div>
          ) : (
            <div className="skeleton h-[640px] w-full rounded-xl" />
          )}
          {loading && (
            <p className="text-sm text-muted">
              {method === "tsne" ? "Computing t-SNE. The first time for each space takes 10–20 seconds; after that it is cached." : "Loading…"}
            </p>
          )}

          {colourBy === "rating" ? (
            <div className="flex items-center gap-3 text-xs text-muted">
              <span>Rating 4</span>
              <span className="h-2 w-48 rounded-full" style={{ background: `linear-gradient(90deg, ${ratingColour(4)}, ${ratingColour(6.25)}, ${ratingColour(8.5)})` }} />
              <span>8.5+</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ background: OTHER }} /> unrated
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5" aria-label="Legend: click to hide or show a group">
              {legend.map((l) => (
                <button
                  key={l.key}
                  type="button"
                  onClick={() => toggleLegend(l.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border border-edge px-2.5 py-1 text-xs transition-opacity ${hidden.has(l.key) ? "opacity-35" : ""}`}
                  aria-pressed={!hidden.has(l.key)}
                >
                  <span className="size-2.5 rounded-full" style={{ background: l.colour }} />
                  <span className={colourBy === "lang" ? "uppercase" : ""}>{l.key}</span>
                  <span className="text-muted tabular-nums">{l.count}</span>
                </button>
              ))}
              {hidden.size > 0 && (
                <button type="button" className="text-xs text-muted underline px-2" onClick={() => setHidden(new Set())}>
                  Show all
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid gap-4 content-start">
          <Card title="Selected film">
            {selected ? (
              <div className="grid gap-4">
                <div className="flex gap-3">
                  {selected.poster && <img src={`https://image.tmdb.org/t/p/w154${selected.poster}`} alt="" className="w-16 rounded-md self-start" />}
                  <div className="min-w-0 grid gap-1 content-start">
                    <p className="font-medium leading-snug">{selected.title}</p>
                    <p className="text-xs text-muted">
                      {[selected.year, selected.lang?.toUpperCase(), selected.rating ? `★ ${selected.rating.toFixed(1)}` : null].filter(Boolean).join(" · ")}
                    </p>
                    <p className="text-xs text-muted">{selected.genres.join(", ")}</p>
                    {selected.collection && <p className="text-xs text-muted">{selected.collection}</p>}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Nearest in this space</p>
                  <label className="flex items-center gap-1.5 text-xs text-muted">
                    <input type="checkbox" checked={showLines} onChange={(e) => setShowLines(e.target.checked)} /> lines
                  </label>
                </div>
                {nb && nb.movie_id === selected.id ? (
                  <ol className="grid gap-1">
                    {nb.neighbours.map((n) => {
                      const p = points.find((q) => q.id === n.id);
                      return (
                        <li key={n.id}>
                          <button
                            type="button"
                            className="w-full flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-raised disabled:opacity-60"
                            disabled={!p}
                            onClick={() => p && pick(p, true)}
                          >
                            <span className="size-2 shrink-0 rounded-full" style={{ background: p ? colorOf(p) : OTHER }} />
                            <span className="min-w-0 flex-1 truncate">
                              {n.title} <span className="text-muted">{n.year}</span>
                            </span>
                            <span className="tabular-nums text-xs text-muted" title="Cosine similarity in the full space">
                              {n.score.toFixed(2)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <div className="skeleton h-40 rounded-md" />
                )}
                <button type="button" className="btn btn--secondary btn--sm justify-self-start" onClick={() => pick(null)}>
                  Clear selection
                </button>
              </div>
            ) : (
              <Empty>Click a dot, or find a film by title.</Empty>
            )}
          </Card>

          <Card title="About this map">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted">Films</dt>
              <dd className="tabular-nums">{points.length.toLocaleString()}</dd>
              <dt className="text-muted">Dimensions</dt>
              <dd className="tabular-nums">{proj?.dims ?? spaceInfo?.dims ?? "—"} → 2</dd>
              {proj?.info.explained_variance && (
                <>
                  <dt className="text-muted">Variance kept</dt>
                  <dd className="tabular-nums">{(proj.info.explained_variance.reduce((a, b) => a + b, 0) * 100).toFixed(1)}%</dd>
                </>
              )}
              {pres !== undefined && pres !== null && (
                <>
                  <dt className="text-muted">Neighbours kept</dt>
                  <dd className="tabular-nums">{(pres * 100).toFixed(0)}% of top 10</dd>
                </>
              )}
            </dl>
            <p className="text-xs text-muted mt-3">{SPACE_HELP[space]}</p>
            <p className="text-xs text-muted mt-2">
              Squeezing hundreds of dimensions into two loses detail, so a film&apos;s dot is not always beside its true neighbours. The list above uses the full vectors and is what the recommender sees.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
