"use client";

import type { ModelVersion } from "@/lib/admin";

export const METRIC_ROWS: [string, string, string][] = [
  ["personalised", "hr@10", "For-you hit rate @10"],
  ["personalised", "ndcg@10", "For-you NDCG @10"],
  ["item_to_item", "hr@10", "Similar films hit rate @10"],
  ["item_to_item", "ndcg@10", "Similar films NDCG @10"],
  ["collection", "recall@10", "Franchise recall @10"],
  ["item_to_item", "coverage@10", "Catalogue coverage @10"],
  ["item_to_item", "diversity@10", "Diversity @10"],
  ["filters", "satisfaction", "Filter compliance"],
];

export const metric = (v: ModelVersion | undefined, proto: string, m: string) => v?.eval_summary?.[proto]?.[m];
export const fmtMetric = (n?: number) => (n === undefined || n === null ? "—" : n.toFixed(3));

/** Side-by-side headline metrics for two versions (B relative to A). */
export function CompareTable({ a, b }: { a?: ModelVersion; b?: ModelVersion }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted">
          <tr>
            <th className="py-2 pr-4 font-normal">Metric</th>
            <th className="py-2 pr-4 font-normal font-mono truncate max-w-[18ch]">{a?.id ?? "A"}</th>
            <th className="py-2 pr-4 font-normal font-mono truncate max-w-[18ch]">{b?.id ?? "B"}</th>
            <th className="py-2 font-normal">Δ</th>
          </tr>
        </thead>
        <tbody>
          {METRIC_ROWS.map(([p, m, label]) => {
            const x = metric(a, p, m), y = metric(b, p, m);
            const d = x !== undefined && y !== undefined ? y - x : undefined;
            return (
              <tr key={p + m} className="border-t border-edge">
                <td className="py-2 pr-4">{label}</td>
                <td className="py-2 pr-4 tabular-nums">{fmtMetric(x)}</td>
                <td className="py-2 pr-4 tabular-nums">{fmtMetric(y)}</td>
                <td className={`py-2 tabular-nums ${d === undefined || Math.abs(d) < 1e-6 ? "text-muted" : d > 0 ? "text-ok" : "text-danger"}`}>
                  {d === undefined ? "—" : `${d > 0 ? "+" : ""}${d.toFixed(3)}`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-xs text-muted mt-2">Versions without an evaluation show “—”. Run Evaluate on them first.</p>
    </div>
  );
}
