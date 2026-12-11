"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { adminApi, fmtBytes, fmtNum, fmtTime } from "@/lib/admin";
import { Badge, Card, ErrorNote, PageHead, Progress, Stat } from "@/components/admin/ui";
import { JobTable } from "@/components/admin/JobPanel";

export default function AdminOverview() {
  const [sys, setSys] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = () => adminApi.system().then(setSys).catch((e) => setError(e.message));
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, []);

  if (error) return <ErrorNote error={error} />;
  if (!sys) return <div className="skeleton h-96 rounded-xl" />;

  const c = sys.db.counts;
  const detailsPct = c.movies ? c.movies_with_details / c.movies : 0;
  const caps = sys.capabilities;

  return (
    <div className="grid gap-6">
      <PageHead
        title="Overview"
        lead="The state of the catalogue, the live model and recent pipeline runs."
        actions={
          <>
            <Link className="btn btn--secondary btn--sm" href="/admin/ingestion">Ingest films</Link>
            <Link className="btn btn--primary btn--sm" href="/admin/models">Train a model</Link>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Films" value={fmtNum(c.movies)} />
        <Stat label="People" value={fmtNum(c.people)} hint={`${fmtNum(c.movie_crew)} crew credits`} />
        <Stat label="Studios" value={fmtNum(c.companies)} />
        <Stat label="Ratings" value={fmtNum(c.ratings)} hint={`${fmtNum(c.users)} app users`} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card title="Live model" aside={<Badge status={sys.status === "ok" ? "active" : "failed"}>{sys.status === "ok" ? "serving" : "degraded"}</Badge>}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-muted">Version</dt>
            <dd className="font-mono truncate">{sys.model.served_version || "baseline"}</dd>
            <dt className="text-muted">Label</dt>
            <dd>{sys.model.active_meta?.label || "—"}</dd>
            <dt className="text-muted">Content matrix</dt>
            <dd className="tabular-nums">{sys.model.content_shape?.join(" × ")}</dd>
            <dt className="text-muted">Collab factors</dt>
            <dd className="tabular-nums">{sys.model.collab_shape?.join(" × ")}</dd>
            <dt className="text-muted">Blend</dt>
            <dd>{Math.round((sys.model.collab_weight ?? 0) * 100)}% collaborative · {Math.round((1 - (sys.model.collab_weight ?? 0)) * 100)}% content</dd>
            <dt className="text-muted">Versions</dt>
            <dd>{sys.model.versions} in registry</dd>
          </dl>
          <div className="mt-4"><Link href="/admin/production" className="text-sm text-brand">Manage production →</Link></div>
        </Card>

        <Card title="Data coverage">
          <div className="grid gap-4 text-sm">
            <div className="grid gap-2">
              <div className="flex justify-between"><span>Films with studios, crew and spoken languages</span><span className="tabular-nums text-muted">{fmtNum(c.movies_with_details)} / {fmtNum(c.movies)}</span></div>
              <Progress value={detailsPct} />
              {detailsPct < 1 && (
                <p className="text-xs text-muted">Run the backfill from <Link href="/admin/ingestion" className="text-brand">Ingestion</Link> to fill the rest.</p>
              )}
            </div>
            <dl className="grid grid-cols-3 gap-3">
              {(["genres", "keywords", "collections", "countries", "languages"] as const).map((k) => (
                <div key={k}><dt className="text-xs text-muted capitalize">{k}</dt><dd className="tabular-nums">{fmtNum(c[k])}</dd></div>
              ))}
              <div><dt className="text-xs text-muted">Database</dt><dd>{fmtBytes(sys.db.size_bytes)}</dd></div>
            </dl>
          </div>
        </Card>
      </div>

      <Card title="Environment">
        <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
          <Capability ok={caps.tmdb_token} label="TMDB token" detail={caps.tmdb_token ? "Ingestion ready" : "Set TMDB_BEARER_TOKEN"} />
          <Capability ok={caps.training} label="Training deps" detail={caps.training ? "sentence-transformers installed" : "Install the train group"} />
          <Capability ok={caps.movielens} label="MovieLens ratings" detail={caps.movielens ? "Ratings sync available" : "Dataset not on this host"} />
          <Capability ok={!sys.jobs.busy} label="Job runner" detail={sys.jobs.busy ? "A job is running" : "Idle"} />
        </ul>
        <p className="text-xs text-muted mt-4 font-mono break-all">
          artifacts: {sys.env.artifacts_root} · free {fmtBytes(sys.storage.artifacts.free)} · db: {sys.db.path} · up {Math.round(sys.uptime_s / 60)} min · updated {fmtTime(sys.db.modified)}
        </p>
      </Card>

      <Card title="Recent jobs" aside={<Link href="/admin/production#jobs" className="text-sm text-brand">All jobs →</Link>}>
        <JobTable jobs={sys.jobs.recent} />
      </Card>
    </div>
  );
}

function Capability({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <li className="flex gap-3 items-start rounded-lg border border-edge p-3">
      <span className={`mt-1.5 size-2 rounded-full shrink-0 ${ok ? "bg-ok" : "bg-danger"}`} />
      <span className="grid">
        <span>{label}</span>
        <span className="text-xs text-muted">{detail}</span>
      </span>
    </li>
  );
}
