"use client";

import { useEffect, useRef, useState } from "react";
import { adminApi, downloadModel, fmtBytes, fmtTime, Job, ModelVersion } from "@/lib/admin";
import { Badge, Card, ErrorNote, inputCls, PageHead } from "@/components/admin/ui";
import { JobPanel, JobTable } from "@/components/admin/JobPanel";
import { CompareTable } from "@/components/admin/VersionMetrics";

export default function ProductionPage() {
  const [models, setModels] = useState<Awaited<ReturnType<typeof adminApi.models>> | null>(null);
  const [system, setSystem] = useState<any>(null);
  const [snapshots, setSnapshots] = useState<any[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [openJob, setOpenJob] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [importLabel, setImportLabel] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () => {
    adminApi.models().then(setModels).catch((e) => setError(e.message));
    adminApi.system().then(setSystem).catch(() => {});
    adminApi.snapshots().then(setSnapshots).catch(() => {});
    adminApi.jobs(undefined, 40).then(setJobs).catch(() => {});
  };
  useEffect(load, []);

  const act = async (key: string, fn: () => Promise<any>, ok: (r: any) => string) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const r = await fn();
      setNotice(ok(r));
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const active = models?.versions.find((v) => v.active);
  const promote = (v: ModelVersion) => {
    if (!confirm(`Serve ${v.id} in production now? The live recommender is swapped in place; you can roll back.`)) return;
    act(`promote:${v.id}`, () => adminApi.promote(v.id), (r) => `${r.version} is live (loaded in ${r.load_seconds}s).`);
  };

  return (
    <div className="grid gap-6">
      <PageHead
        title="Production"
        lead="Choose which model version the live API serves, move models between environments, and keep database snapshots. Promotion swaps the recommender in memory: no restart, no downtime."
      />
      <ErrorNote error={error} />
      {notice && <p className="rounded-lg border border-ok/40 bg-ok/10 px-3 py-2 text-sm text-ok">{notice}</p>}

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <Card title="Serving now" aside={active && <Badge status="active">live</Badge>}>
          {!models ? <div className="skeleton h-40 rounded" /> : active ? (
            <div className="grid gap-4 text-sm">
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
                <dt className="text-muted">Version</dt><dd className="font-mono">{active.id}</dd>
                <dt className="text-muted">Label</dt><dd>{active.label}</dd>
                <dt className="text-muted">Live since</dt><dd>{fmtTime(active.last_activated_at)}</dd>
                <dt className="text-muted">Trained on</dt><dd>{active.data ? `${active.data.movies.toLocaleString()} films · ${active.data.ratings.toLocaleString()} ratings` : "—"}</dd>
                <dt className="text-muted">API process</dt><dd>{system?.model.served_version === active.id ? "in sync" : <span className="text-danger">serving {system?.model.served_version || "?"}</span>}</dd>
              </dl>
              <div className="btn-row">
                <button className="btn btn--secondary btn--sm" disabled={busy === "rollback"} onClick={() => confirm("Roll back to the previously live version?") && act("rollback", adminApi.rollback, (r) => `Rolled back to ${r.version}.`)}>
                  Roll back
                </button>
                <button className="btn btn--secondary btn--sm" onClick={() => downloadModel(active.id).catch((e) => setError(e.message))}>Export zip</button>
              </div>
            </div>
          ) : <p className="text-sm text-muted">No model in the registry yet.</p>}
        </Card>

        <Card title="Import a model">
          <div className="grid gap-3 text-sm">
            <p className="text-muted">Upload a version exported from another environment (for example trained locally) as a candidate. Then promote it below.</p>
            <input ref={fileRef} type="file" accept=".zip" className="text-sm" />
            <div className="flex gap-2">
              <input className={inputCls} placeholder="Label (optional)" value={importLabel} onChange={(e) => setImportLabel(e.target.value)} />
              <button className="btn btn--primary btn--sm" disabled={busy === "import"} onClick={() => {
                const f = fileRef.current?.files?.[0];
                if (!f) return setError("Choose a .zip first");
                act("import", () => adminApi.importModel(f, importLabel), (r) => `Imported as ${r.version}.`);
              }}>{busy === "import" ? "Uploading…" : "Import"}</button>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Versions">
        {!models ? <div className="skeleton h-40 rounded" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted">
                <tr>
                  <th className="py-2 pr-4 font-normal">Version</th>
                  <th className="py-2 pr-4 font-normal">Source</th>
                  <th className="py-2 pr-4 font-normal">Created</th>
                  <th className="py-2 pr-4 font-normal">Size</th>
                  <th className="py-2 font-normal" />
                </tr>
              </thead>
              <tbody>
                {models.versions.map((v) => (
                  <tr key={v.id} className="border-t border-edge">
                    <td className="py-2 pr-4">
                      <div className="flex items-center gap-2"><span className="font-mono text-xs">{v.id}</span>{v.active && <Badge status="active">live</Badge>}{!v.complete && <Badge status="failed">incomplete</Badge>}</div>
                      <div className="text-xs text-muted">{v.label}</div>
                    </td>
                    <td className="py-2 pr-4 text-muted">{v.source}</td>
                    <td className="py-2 pr-4 text-muted whitespace-nowrap">{fmtTime(v.created_at)}</td>
                    <td className="py-2 pr-4 text-muted">{fmtBytes(v.size_bytes)}</td>
                    <td className="py-2">
                      <div className="flex justify-end gap-2">
                        {!v.active && <button className="btn btn--primary btn--sm" disabled={!v.complete || !!busy} onClick={() => promote(v)}>{busy === `promote:${v.id}` ? "Loading…" : "Promote"}</button>}
                        <button className="btn btn--secondary btn--sm" onClick={() => downloadModel(v.id).catch((e) => setError(e.message))}>Export</button>
                        {!v.active && <button className="btn btn--secondary btn--sm" disabled={!!busy} onClick={() => confirm(`Delete ${v.id}? Its files are removed from the registry.`) && act(`del:${v.id}`, () => adminApi.deleteModel(v.id), () => `Deleted ${v.id}.`)}>Delete</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {active && models && models.versions.length > 1 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-muted">Compare live with the newest candidate</summary>
            <div className="mt-3"><CompareTable a={active} b={models.versions.find((v) => !v.active)} /></div>
          </details>
        )}
      </Card>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <Card title="Database snapshots" aside={
          <button className="btn btn--secondary btn--sm" disabled={busy === "snap"} onClick={() => act("snap", () => adminApi.createSnapshot("manual"), (r) => `Snapshot ${r.name} saved.`)}>Take snapshot</button>
        }>
          {snapshots.length ? (
            <ul className="grid gap-2 text-sm">
              {snapshots.map((s) => (
                <li key={s.name} className="flex items-center justify-between gap-3 border-t border-edge pt-2">
                  <span className="grid min-w-0"><span className="font-mono text-xs truncate">{s.name}</span><span className="text-xs text-muted">{fmtTime(s.created)} · {fmtBytes(s.size_bytes)}</span></span>
                  <span className="flex gap-2 shrink-0">
                    <button className="btn btn--secondary btn--sm" disabled={!!busy} onClick={() => {
                      const typed = prompt(`Restoring replaces the live database with this snapshot (a safety snapshot is taken first). Type the snapshot name to confirm:\n${s.name}`);
                      if (typed === s.name) act("restore", () => adminApi.restoreSnapshot(s.name), (r) => `Restored ${r.restored}; safety copy ${r.safety_snapshot}.`);
                    }}>Restore</button>
                    <button className="btn btn--secondary btn--sm" disabled={!!busy} onClick={() => confirm(`Delete ${s.name}?`) && act("delsnap", () => adminApi.deleteSnapshot(s.name), () => "Snapshot deleted.")}>Delete</button>
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">No snapshots yet. Take one before large ingestions.</p>}
          {system && <p className="text-xs text-muted mt-3 font-mono break-all">{system.env.backup_dir} · free {fmtBytes(system.storage.backups.free)}</p>}
        </Card>

        <Card title="Health">
          {!system ? <div className="skeleton h-40 rounded" /> : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              <dt className="text-muted">API</dt><dd>{system.status} · up {Math.round(system.uptime_s / 60)} min</dd>
              <dt className="text-muted">Database</dt><dd>{fmtBytes(system.db.size_bytes)} · {system.db.counts.movies.toLocaleString()} films</dd>
              <dt className="text-muted">Registry</dt><dd className="font-mono text-xs break-all">{system.env.artifacts_root}</dd>
              <dt className="text-muted">Disk free</dt><dd>{fmtBytes(system.storage.artifacts.free)}</dd>
              <dt className="text-muted">Training</dt><dd>{system.capabilities.training ? "available" : "not installed on this host"}</dd>
              <dt className="text-muted">Runtime</dt><dd>Python {system.env.python}</dd>
            </dl>
          )}
        </Card>
      </div>

      <div id="jobs" className="grid gap-6">
        {openJob && <JobPanel key={openJob} jobId={openJob} title="Job" />}
        <Card title="Job history" aside={<button className="text-sm text-muted hover:text-ink" onClick={load}>Refresh</button>}>
          <JobTable jobs={jobs} onOpen={setOpenJob} />
        </Card>
      </div>
    </div>
  );
}
