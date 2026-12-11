"use client";

import { useEffect, useRef, useState } from "react";
import { adminApi, fmtTime, Job } from "@/lib/admin";
import { Badge, Card, Progress } from "./ui";

/** Live view of one background job: status, progress, log tail. Polls until it ends. */
export function JobPanel({ jobId, onDone, title = "Job" }: { jobId: number; onDone?: (job: Job) => void; title?: string }) {
  const [job, setJob] = useState<Job | null>(null);
  const logRef = useRef<HTMLPreElement>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    doneRef.current = false;
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const tick = async () => {
      try {
        const j = await adminApi.job(jobId);
        if (!alive) return;
        setJob(j);
        if (["succeeded", "failed", "cancelled"].includes(j.status)) {
          if (!doneRef.current) {
            doneRef.current = true;
            onDone?.(j);
          }
          return;
        }
      } catch {
        /* keep polling */
      }
      timer = setTimeout(tick, 1500);
    };
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  useEffect(() => {
    const el = logRef.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 80) el.scrollTop = el.scrollHeight;
  }, [job?.log]);

  if (!job) return <Card title={`${title} #${jobId}`}><div className="skeleton h-24 rounded" /></Card>;
  const live = job.status === "running" || job.status === "queued";

  return (
    <Card
      title={
        <span className="flex items-center gap-3">
          {title} #{job.id} <Badge status={job.status} />
        </span>
      }
      aside={
        live ? (
          <button className="btn btn--secondary btn--sm" onClick={() => adminApi.cancelJob(job.id).catch(() => {})}>
            Cancel
          </button>
        ) : (
          <span className="text-xs text-muted">{fmtTime(job.finished_at)}</span>
        )
      }
    >
      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="truncate text-muted">{job.message}</span>
          <span className="tabular-nums text-muted">{Math.round(job.progress * 100)}%</span>
        </div>
        <Progress value={job.progress} />
        <pre ref={logRef} className="max-h-72 overflow-auto rounded-lg bg-ground border border-edge p-3 text-xs leading-relaxed font-mono whitespace-pre-wrap text-muted">
          {job.log || "Waiting for output…"}
        </pre>
        {job.result && !live && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">Result</summary>
            <pre className="mt-2 rounded-lg bg-ground border border-edge p-3 text-xs font-mono overflow-auto">{JSON.stringify(job.result, null, 2)}</pre>
          </details>
        )}
      </div>
    </Card>
  );
}

export function JobTable({ jobs, onOpen }: { jobs: Job[]; onOpen?: (id: number) => void }) {
  if (!jobs.length) return <p className="text-sm text-muted py-4">No jobs yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted text-xs">
          <tr>
            <th className="py-2 pr-3 font-normal">#</th>
            <th className="py-2 pr-3 font-normal">Type</th>
            <th className="py-2 pr-3 font-normal">Label</th>
            <th className="py-2 pr-3 font-normal">Status</th>
            <th className="py-2 pr-3 font-normal">Started</th>
            <th className="py-2 font-normal">Message</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => (
            <tr key={j.id} className={`border-t border-edge ${onOpen ? "cursor-pointer hover:bg-raised" : ""}`} onClick={() => onOpen?.(j.id)}>
              <td className="py-2 pr-3 tabular-nums text-muted">{j.id}</td>
              <td className="py-2 pr-3">{j.type}</td>
              <td className="py-2 pr-3 max-w-[22ch] truncate">{j.label}</td>
              <td className="py-2 pr-3"><Badge status={j.status} /></td>
              <td className="py-2 pr-3 text-muted whitespace-nowrap">{fmtTime(j.started_at || j.created_at)}</td>
              <td className="py-2 text-muted max-w-[34ch] truncate">{j.message}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
