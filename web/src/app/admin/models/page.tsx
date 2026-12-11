"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { adminApi, fmtBytes, fmtTime, ModelVersion } from "@/lib/admin";
import { Badge, Card, ErrorNote, Field, inputCls, PageHead } from "@/components/admin/ui";
import { JobPanel } from "@/components/admin/JobPanel";
import { CompareTable, fmtMetric, metric } from "@/components/admin/VersionMetrics";

const WEIGHT_HELP: Record<string, string> = {
  genre: "Genres", language: "Original language", numerical: "Year, rating, runtime", keywords: "TMDB keywords",
  director: "Director", cast: "Top cast", text: "Overview text embedding",
};

export default function ModelsPage() {
  const [data, setData] = useState<Awaited<ReturnType<typeof adminApi.models>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [als, setAls] = useState({ factors: 50, iterations: 20, regularization: 0.1 });
  const [minRating, setMinRating] = useState(4);
  const [collabWeight, setCollabWeight] = useState(0.4);
  const [label, setLabel] = useState("");
  const [evaluate, setEvaluate] = useState(true);
  const [maxUsers, setMaxUsers] = useState(500);
  const [promote, setPromote] = useState(false);
  const [jobId, setJobId] = useState<number | null>(null);
  const [cmpA, setCmpA] = useState("");
  const [cmpB, setCmpB] = useState("");

  const load = () =>
    adminApi.models().then((d) => {
      setData(d);
      setCmpA((a) => a || d.active || "");
      setCmpB((b) => b || d.versions.find((v) => !v.active)?.id || "");
    }).catch((e) => setError(e.message));

  useEffect(() => {
    adminApi.models().then((d) => {
      setData(d);
      setWeights(d.defaults.weights);
      setAls(d.defaults.als);
      setMinRating(d.defaults.min_rating);
      setCollabWeight(d.defaults.collab_weight);
      setCmpA(d.active || "");
      setCmpB(d.versions.find((v) => !v.active)?.id || "");
    }).catch((e) => setError(e.message));
  }, []);

  const train = async () => {
    setError(null);
    try {
      const r = await adminApi.train({
        label, weights, als, min_rating: minRating, collab_weight: collabWeight,
        evaluate, eval: { max_users: maxUsers }, promote,
      });
      setJobId(r.job_id);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const runEval = async (version: string) => {
    try {
      const r = await adminApi.evaluate({ version, max_users: maxUsers });
      setJobId(r.job_id);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const versions = data?.versions || [];
  const byId = (id: string) => versions.find((v) => v.id === id);

  return (
    <div className="grid gap-6">
      <PageHead
        title="Model training"
        lead="Train a new candidate from the current catalogue and ratings, evaluate it offline, and compare it with what production serves. Candidates go live only when you promote them."
        actions={<Link href="/admin/production" className="btn btn--secondary btn--sm">Production →</Link>}
      />
      <ErrorNote error={error} />
      {data && !data.training_available && (
        <p className="rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm">
          Training is not available on this server: {data.training_reason}
        </p>
      )}

      <div className="grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 items-start">
        <Card title="New training run">
          {!data ? <div className="skeleton h-80 rounded" /> : (
            <div className="grid gap-5">
              <Field label="Label"><input className={inputCls} placeholder="e.g. more-telugu" value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
              <div className="grid gap-3">
                <p className="text-sm text-muted">Content feature weights</p>
                {Object.entries(weights).map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[150px_1fr_48px] items-center gap-3 text-sm">
                    <span title={k}>{WEIGHT_HELP[k] || k}</span>
                    <input type="range" min={0} max={8} step={0.5} value={v} onChange={(e) => setWeights({ ...weights, [k]: +e.target.value })} className="accent-[var(--p-accent)]" />
                    <span className="tabular-nums text-right">{v.toFixed(1)}</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Field label="ALS factors"><input className={inputCls} inputMode="numeric" value={als.factors} onChange={(e) => setAls({ ...als, factors: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
                <Field label="Iterations"><input className={inputCls} inputMode="numeric" value={als.iterations} onChange={(e) => setAls({ ...als, iterations: Number(e.target.value.replace(/\D/g, "")) || 0 })} /></Field>
                <Field label="Regularisation"><input className={inputCls} inputMode="decimal" value={als.regularization} onChange={(e) => setAls({ ...als, regularization: Number(e.target.value) || 0 })} /></Field>
                <Field label="Liked if rating ≥"><input className={inputCls} inputMode="decimal" value={minRating} onChange={(e) => setMinRating(Number(e.target.value) || 0)} /></Field>
              </div>
              <Field label={`Hybrid blend · ${Math.round(collabWeight * 100)}% collaborative / ${Math.round((1 - collabWeight) * 100)}% content`}>
                <input type="range" min={0} max={1} step={0.05} value={collabWeight} onChange={(e) => setCollabWeight(+e.target.value)} className="accent-[var(--p-accent)]" />
              </Field>
              <div className="grid gap-2 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" checked={evaluate} onChange={(e) => setEvaluate(e.target.checked)} /> Evaluate after training on
                  <input className={`${inputCls} !h-8 !w-20`} inputMode="numeric" value={maxUsers} onChange={(e) => setMaxUsers(Number(e.target.value.replace(/\D/g, "")) || 50)} /> test users</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={promote} onChange={(e) => setPromote(e.target.checked)} /> Promote to production when done</label>
              </div>
              <div className="btn-row">
                <button className="btn btn--primary btn--sm" onClick={train} disabled={!data.training_available}>Start training</button>
                <button className="btn btn--secondary btn--sm" onClick={() => { setWeights(data.defaults.weights); setAls(data.defaults.als); setMinRating(data.defaults.min_rating); setCollabWeight(data.defaults.collab_weight); }}>Reset to defaults</button>
              </div>
              <p className="text-xs text-muted">Text embeddings are recomputed every run; expect several minutes on CPU.</p>
            </div>
          )}
        </Card>

        <div className="grid gap-6">
          {jobId && <JobPanel key={jobId} jobId={jobId} title="Training" onDone={load} />}
          <Card title="Compare versions">
            <div className="grid grid-cols-2 gap-3 mb-4">
              <select className={inputCls} value={cmpA} onChange={(e) => setCmpA(e.target.value)}>
                {versions.map((v) => <option key={v.id} value={v.id}>{v.id}{v.active ? " (live)" : ""}</option>)}
              </select>
              <select className={inputCls} value={cmpB} onChange={(e) => setCmpB(e.target.value)}>
                <option value="">—</option>
                {versions.map((v) => <option key={v.id} value={v.id}>{v.id}{v.active ? " (live)" : ""}</option>)}
              </select>
            </div>
            <CompareTable a={byId(cmpA)} b={byId(cmpB)} />
          </Card>
        </div>
      </div>

      <Card title="Versions">
        <VersionTable versions={versions} onEvaluate={runEval} />
      </Card>
    </div>
  );
}

function VersionTable({ versions, onEvaluate }: { versions: ModelVersion[]; onEvaluate: (id: string) => void }) {
  if (!versions.length) return <p className="text-sm text-muted">No versions yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr>
            <th className="py-2 pr-4 font-normal">Version</th>
            <th className="py-2 pr-4 font-normal">Created</th>
            <th className="py-2 pr-4 font-normal">Data</th>
            <th className="py-2 pr-4 font-normal">Blend</th>
            <th className="py-2 pr-4 font-normal">For-you HR@10</th>
            <th className="py-2 pr-4 font-normal">Similar HR@10</th>
            <th className="py-2 pr-4 font-normal">Franchise R@10</th>
            <th className="py-2 pr-4 font-normal">Size</th>
            <th className="py-2 font-normal" />
          </tr>
        </thead>
        <tbody>
          {versions.map((v) => (
            <tr key={v.id} className="border-t border-edge">
              <td className="py-2 pr-4">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs">{v.id}</span>
                  {v.active && <Badge status="active">live</Badge>}
                  {v.status === "training" && <Badge status="running">training</Badge>}
                </div>
                <div className="text-xs text-muted">{v.label}</div>
              </td>
              <td className="py-2 pr-4 text-muted whitespace-nowrap">{fmtTime(v.created_at)}</td>
              <td className="py-2 pr-4 text-muted whitespace-nowrap">{v.data ? `${v.data.movies.toLocaleString()} films` : "—"}</td>
              <td className="py-2 pr-4 tabular-nums">{v.params?.collab_weight ?? "—"}</td>
              <td className="py-2 pr-4 tabular-nums">{fmtMetric(metric(v, "personalised", "hr@10"))}</td>
              <td className="py-2 pr-4 tabular-nums">{fmtMetric(metric(v, "item_to_item", "hr@10"))}</td>
              <td className="py-2 pr-4 tabular-nums">{fmtMetric(metric(v, "collection", "recall@10"))}</td>
              <td className="py-2 pr-4 text-muted">{fmtBytes(v.size_bytes)}</td>
              <td className="py-2 text-right">
                <button className="btn btn--secondary btn--sm" disabled={!v.complete} onClick={() => onEvaluate(v.id)}>Evaluate</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
