"use client";

import { useEffect, useMemo, useState } from "react";
import { adminApi, fmtNum, Job, Recipe } from "@/lib/admin";
import { Card, Chip, ErrorNote, Field, inputCls, PageHead } from "@/components/admin/ui";
import { JobPanel, JobTable } from "@/components/admin/JobPanel";
import { RefPicker } from "@/components/admin/RefPicker";

const EMPTY: Recipe = {
  name: "", industries: [], languages: [], countries: [], genres: [], genre_mode: "any", exclude_genres: [],
  cast: [], crew: [], people_mode: "any", companies: [], year_from: null, year_to: null,
  min_votes: null, min_rating: null, max_runtime: null, sort: "popularity.desc", count: 100,
};
const SORT_LABELS: Record<string, string> = {
  "popularity.desc": "Most popular", "vote_average.desc": "Top rated", "vote_count.desc": "Most voted",
  "primary_release_date.desc": "Newest", "primary_release_date.asc": "Oldest", "revenue.desc": "Highest grossing",
};
const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
const num = (v: string) => (v === "" ? null : Number(v));

function summary(r: Recipe, opts: any) {
  const ind = r.industries.map((k) => opts?.industries.find((i: any) => i.key === k)?.label || k);
  const parts = [
    ind.length ? ind.join(", ") : null,
    r.languages.length ? `lang ${r.languages.join("/")}` : null,
    r.countries.length ? `from ${r.countries.join("/")}` : null,
    r.genres.length ? `${r.genre_mode === "all" ? "all of" : "any of"} ${r.genres.map((g) => opts?.genres.find((x: any) => x.id === g)?.name).join(", ")}` : null,
    r.exclude_genres.length ? `not ${r.exclude_genres.map((g) => opts?.genres.find((x: any) => x.id === g)?.name).join(", ")}` : null,
    r.cast.length ? `cast ${r.cast.map((c) => c.name).join(", ")}` : null,
    r.crew.length ? `crew ${r.crew.map((c) => c.name).join(", ")}` : null,
    r.companies.length ? `studios ${r.companies.map((c) => c.name).join(", ")}` : null,
    r.year_from || r.year_to ? `${r.year_from || "…"}–${r.year_to || "…"}` : null,
    r.min_votes ? `≥${r.min_votes} votes` : null,
    r.min_rating ? `≥${r.min_rating}★` : null,
  ].filter(Boolean);
  return `${parts.join(" · ") || "Everything"} · ${SORT_LABELS[r.sort] || r.sort} · up to ${r.count} new each`;
}

export default function IngestionPage() {
  const [opts, setOpts] = useState<any>(null);
  const [recipe, setRecipe] = useState<Recipe>({ ...EMPTY });
  const [batch, setBatch] = useState<Recipe[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [preview, setPreview] = useState<any[] | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncRatings, setSyncRatings] = useState(true);
  const [trainAfter, setTrainAfter] = useState(false);
  const [promoteAfter, setPromoteAfter] = useState(false);
  const [jobId, setJobId] = useState<number | null>(null);
  const [backfillLimit, setBackfillLimit] = useState("500");
  const [backfillJob, setBackfillJob] = useState<number | null>(null);
  const [presets, setPresets] = useState<{ id: number; name: string; recipes: Recipe[] }[]>([]);
  const [presetName, setPresetName] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);

  const loadJobs = () => Promise.all([adminApi.jobs("ingest", 10), adminApi.jobs("backfill", 5)])
    .then(([a, b]) => setJobs([...a, ...b].sort((x, y) => y.id - x.id))).catch(() => {});
  useEffect(() => {
    adminApi.ingestOptions().then(setOpts).catch((e) => setError(e.message));
    adminApi.presets().then(setPresets).catch(() => {});
    loadJobs();
  }, []);

  const set = <K extends keyof Recipe>(k: K, v: Recipe[K]) => setRecipe((r) => ({ ...r, [k]: v }));
  const industryGroups = useMemo(() => {
    const g: Record<string, any[]> = {};
    opts?.industries.forEach((i: any) => (g[i.group] ||= []).push(i));
    return g;
  }, [opts]);

  const toRun = batch.length ? batch : [recipe];

  const doPreview = async (recipes: Recipe[]) => {
    setPreviewing(true);
    setError(null);
    try {
      setPreview(await adminApi.preview(recipes));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setPreviewing(false);
    }
  };

  const addToBatch = () => {
    if (editing !== null) {
      setBatch((b) => b.map((x, i) => (i === editing ? recipe : x)));
      setEditing(null);
    } else setBatch((b) => [...b, recipe]);
    setRecipe({ ...EMPTY });
    setPreview(null);
  };

  const run = async () => {
    const recipes = toRun;
    const queries = await adminApi.expand(recipes).catch(() => []);
    const total = queries.reduce((s: number, q: any) => s + q.count, 0);
    if (!confirm(`Start ingestion: ${queries.length} TMDB quer${queries.length === 1 ? "y" : "ies"}, up to ${total} new films${trainAfter ? ", then train a new model" : ""}${promoteAfter ? " and promote it to production" : ""}?`)) return;
    setError(null);
    try {
      const r = await adminApi.runIngest({ recipes, sync_ratings: syncRatings, train_after: trainAfter, promote_after: trainAfter && promoteAfter });
      setJobId(r.job_id);
      loadJobs();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const savePreset = async () => {
    if (!presetName.trim()) return;
    await adminApi.savePreset(presetName.trim(), toRun).catch((e) => setError(e.message));
    setPresetName("");
    adminApi.presets().then(setPresets);
  };

  const genreState = (id: number) => (recipe.genres.includes(id) ? "in" : recipe.exclude_genres.includes(id) ? "out" : "off");
  const cycleGenre = (id: number) => {
    const s = genreState(id);
    if (s === "off") set("genres", [...recipe.genres, id]);
    else if (s === "in") setRecipe((r) => ({ ...r, genres: r.genres.filter((g) => g !== id), exclude_genres: [...r.exclude_genres, id] }));
    else set("exclude_genres", recipe.exclude_genres.filter((g) => g !== id));
  };

  return (
    <div className="grid gap-6">
      <PageHead
        title="Ingestion"
        lead="Mix and match industries, languages, people, studios and genres into recipes. Each industry (and the free language pick) becomes its own TMDB query, and every query adds up to the set number of new films with full details."
      />
      <ErrorNote error={error} />

      <div className="grid 2xl:grid-cols-[minmax(0,1fr)_380px] gap-6 items-start">
        <Card title={editing !== null ? `Edit recipe ${editing + 1}` : "Recipe"} aside={
          <button className="text-sm text-muted hover:text-ink" onClick={() => { setRecipe({ ...EMPTY }); setEditing(null); }}>Clear</button>
        }>
          {!opts ? <div className="skeleton h-80 rounded" /> : (
            <div className="grid gap-6">
              <Field label="Name">
                <input className={inputCls} placeholder="e.g. 90s Bollywood action" value={recipe.name} onChange={(e) => set("name", e.target.value)} />
              </Field>

              <div className="grid gap-3">
                <p className="text-sm text-muted">Industries <span className="text-xs">(language + country of origin)</span></p>
                {Object.entries(industryGroups).map(([group, list]) => (
                  <div key={group} className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted w-16">{group}</span>
                    {list.map((i: any) => (
                      <Chip key={i.key} on={recipe.industries.includes(i.key)} onClick={() => set("industries", toggle(recipe.industries, i.key))}
                        title={`${i.language}${i.country ? " · " + i.country : ""}`}>
                        {i.label} <span className="opacity-60 text-xs">{i.language}</span>
                      </Chip>
                    ))}
                  </div>
                ))}
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="grid gap-2">
                  <p className="text-sm text-muted">Other original languages</p>
                  <div className="flex flex-wrap gap-1.5">
                    {opts.languages.map((l: any) => (
                      <Chip key={l.code} on={recipe.languages.includes(l.code)} onClick={() => set("languages", toggle(recipe.languages, l.code))}>{l.name}</Chip>
                    ))}
                  </div>
                </div>
                <div className="grid gap-2">
                  <p className="text-sm text-muted">Country of origin</p>
                  <div className="flex flex-wrap gap-1.5">
                    {opts.countries.map((c: any) => (
                      <Chip key={c.code} on={recipe.countries.includes(c.code)} onClick={() => set("countries", toggle(recipe.countries, c.code))}>{c.name}</Chip>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid gap-2">
                <div className="flex items-center gap-3">
                  <p className="text-sm text-muted">Genres <span className="text-xs">(click: include → exclude → off)</span></p>
                  <div className="ml-auto flex gap-1">
                    <Chip on={recipe.genre_mode === "any"} onClick={() => set("genre_mode", "any")}>Any</Chip>
                    <Chip on={recipe.genre_mode === "all"} onClick={() => set("genre_mode", "all")}>All</Chip>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {opts.genres.map((g: any) => {
                    const s = genreState(g.id);
                    return (
                      <button key={g.id} type="button" className={`chip ${s === "in" ? "is-on" : ""} ${s === "out" ? "!border-danger !text-danger line-through" : ""}`}
                        aria-pressed={s !== "off"} onClick={() => cycleGenre(g.id)}>{g.name}</button>
                    );
                  })}
                </div>
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                <Field label="Actors"><RefPicker kind="people" value={recipe.cast} onChange={(v) => set("cast", v)} placeholder="Search actors…" /></Field>
                <Field label="Directors & crew"><RefPicker kind="people" value={recipe.crew} onChange={(v) => set("crew", v)} placeholder="Directors, writers, composers…" /></Field>
                <Field label="Studios / production"><RefPicker kind="companies" value={recipe.companies} onChange={(v) => set("companies", v)} placeholder="Yash Raj, A24, Hombale…" /></Field>
              </div>
              {(recipe.cast.length + recipe.crew.length > 1) && (
                <div className="flex items-center gap-2 text-sm text-muted">
                  People must match
                  <Chip on={recipe.people_mode === "any"} onClick={() => set("people_mode", "any")}>any of them</Chip>
                  <Chip on={recipe.people_mode === "all"} onClick={() => set("people_mode", "all")}>all together</Chip>
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
                <Field label="From year"><input className={inputCls} inputMode="numeric" value={recipe.year_from ?? ""} onChange={(e) => set("year_from", num(e.target.value.replace(/\D/g, "")))} /></Field>
                <Field label="To year"><input className={inputCls} inputMode="numeric" value={recipe.year_to ?? ""} onChange={(e) => set("year_to", num(e.target.value.replace(/\D/g, "")))} /></Field>
                <Field label="Min votes"><input className={inputCls} inputMode="numeric" value={recipe.min_votes ?? ""} onChange={(e) => set("min_votes", num(e.target.value.replace(/\D/g, "")))} /></Field>
                <Field label="Min rating"><input className={inputCls} inputMode="decimal" value={recipe.min_rating ?? ""} onChange={(e) => set("min_rating", num(e.target.value.replace(/[^\d.]/g, "")))} /></Field>
                <Field label="Max runtime"><input className={inputCls} inputMode="numeric" placeholder="min" value={recipe.max_runtime ?? ""} onChange={(e) => set("max_runtime", num(e.target.value.replace(/\D/g, "")))} /></Field>
                <Field label="Order">
                  <select className={inputCls} value={recipe.sort} onChange={(e) => set("sort", e.target.value)}>
                    {Object.entries(SORT_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <Field label="New films / query"><input className={inputCls} inputMode="numeric" value={recipe.count} onChange={(e) => set("count", Math.max(1, Math.min(5000, Number(e.target.value.replace(/\D/g, "")) || 1)))} /></Field>
              </div>

              <p className="text-sm text-muted">{summary(recipe, opts)}</p>
              <div className="btn-row">
                <button className="btn btn--secondary btn--sm" onClick={() => doPreview([recipe])} disabled={previewing}>{previewing ? "Checking TMDB…" : "Preview"}</button>
                <button className="btn btn--primary btn--sm" onClick={addToBatch}>{editing !== null ? "Update recipe" : "Add to batch"}</button>
              </div>
            </div>
          )}
        </Card>

        <div className="grid gap-6">
          <Card title={`Batch · ${batch.length || "current recipe only"}`}>
            <div className="grid gap-3">
              {batch.length === 0 && <p className="text-sm text-muted">Add recipes to run several at once; otherwise the recipe on the left runs on its own.</p>}
              {batch.map((r, i) => (
                <div key={i} className="rounded-lg border border-edge p-3 text-sm grid gap-1">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium truncate">{r.name || `Recipe ${i + 1}`}</span>
                    <span className="flex gap-3 text-xs">
                      <button className="text-muted hover:text-ink" onClick={() => { setRecipe(r); setEditing(i); }}>Edit</button>
                      <button className="text-muted hover:text-danger" onClick={() => setBatch(batch.filter((_, j) => j !== i))}>Remove</button>
                    </span>
                  </div>
                  <p className="text-xs text-muted">{summary(r, opts)}</p>
                </div>
              ))}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={syncRatings} onChange={(e) => setSyncRatings(e.target.checked)} /> Sync MovieLens ratings for new films</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={trainAfter} onChange={(e) => setTrainAfter(e.target.checked)} /> Train a new model afterwards</label>
              <label className={`flex items-center gap-2 text-sm ${trainAfter ? "" : "opacity-50"}`}>
                <input type="checkbox" disabled={!trainAfter} checked={promoteAfter} onChange={(e) => setPromoteAfter(e.target.checked)} /> …and promote it to production
              </label>
              <div className="btn-row">
                {batch.length > 0 && <button className="btn btn--secondary btn--sm" onClick={() => doPreview(batch)} disabled={previewing}>Preview batch</button>}
                <button className="btn btn--primary btn--sm" onClick={run}>Run ingestion</button>
              </div>
            </div>
          </Card>

          <Card title="Presets">
            <div className="grid gap-3">
              <div className="flex gap-2">
                <input className={inputCls} placeholder="Save batch as…" value={presetName} onChange={(e) => setPresetName(e.target.value)} />
                <button className="btn btn--secondary btn--sm" onClick={savePreset} disabled={!presetName.trim()}>Save</button>
              </div>
              {presets.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-sm">
                  <button className="text-left truncate hover:text-brand" onClick={() => { setBatch(p.recipes); setEditing(null); }}>
                    {p.name} <span className="text-xs text-muted">· {p.recipes.length} recipe{p.recipes.length === 1 ? "" : "s"}</span>
                  </button>
                  <button className="text-xs text-muted hover:text-danger" onClick={() => adminApi.deletePreset(p.id).then(() => adminApi.presets().then(setPresets))}>Delete</button>
                </div>
              ))}
              {!presets.length && <p className="text-xs text-muted">No presets yet.</p>}
            </div>
          </Card>
        </div>
      </div>

      {jobId && <JobPanel key={jobId} jobId={jobId} title="Ingestion" onDone={loadJobs} />}

      {preview && (
        <Card title="Preview" aside={<button className="text-sm text-muted hover:text-ink" onClick={() => setPreview(null)}>Close</button>}>
          <div className="grid gap-6">
            {preview.map((p, i) => (
              <div key={i} className="grid gap-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium">{p.label}</p>
                  {p.error ? <span className="text-sm text-danger">{p.error}</span> : (
                    <span className="text-sm text-muted tabular-nums">
                      {fmtNum(p.total_results)} on TMDB · first page: {p.first_page_new} new, {p.first_page_existing} already here
                    </span>
                  )}
                </div>
                <code className="text-xs text-muted break-all">{Object.entries(p.params).map(([k, v]) => `${k}=${v}`).join("  ")}</code>
                {p.sample && (
                  <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-2">
                    {p.sample.map((m: any) => (
                      <div key={m.id} className={`grid gap-1 ${m.in_db ? "opacity-40" : ""}`} title={`${m.title} (${m.year})${m.in_db ? " · already in the catalogue" : ""}`}>
                        {m.poster_path ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={`https://image.tmdb.org/t/p/w154${m.poster_path}`} alt={m.title} className="rounded-md aspect-[2/3] object-cover" />
                        ) : <div className="rounded-md aspect-[2/3] bg-raised" />}
                        <span className="text-[11px] leading-tight truncate">{m.title}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid lg:grid-cols-[360px_minmax(0,1fr)] gap-6 items-start">
        <Card title="Backfill studios & crew">
          <div className="grid gap-3 text-sm">
            <p className="text-muted">Re-fetches production companies, crew, spoken languages and TMDB person ids for films stored before these were kept. Most popular first; resumable.</p>
            <Field label="Films (0 = all that are missing)">
              <input className={inputCls} inputMode="numeric" value={backfillLimit} onChange={(e) => setBackfillLimit(e.target.value.replace(/\D/g, ""))} />
            </Field>
            <div>
              <button className="btn btn--primary btn--sm" onClick={async () => {
                try { const r = await adminApi.backfill(Number(backfillLimit || 0)); setBackfillJob(r.job_id); loadJobs(); } catch (e: any) { setError(e.message); }
              }}>Run backfill</button>
            </div>
          </div>
        </Card>
        {backfillJob ? <JobPanel key={backfillJob} jobId={backfillJob} title="Backfill" onDone={loadJobs} /> : (
          <Card title="Recent ingestion jobs"><JobTable jobs={jobs} onOpen={(id) => setJobId(id)} /></Card>
        )}
      </div>
      {backfillJob && <Card title="Recent ingestion jobs"><JobTable jobs={jobs} onOpen={(id) => setJobId(id)} /></Card>}
    </div>
  );
}
