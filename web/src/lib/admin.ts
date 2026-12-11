/* Admin console API (every route needs an admin token; the server enforces it). */
import { API_BASE, fetchAPI } from "./api";

export type JobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";

export interface Job {
  id: number;
  type: string;
  label: string | null;
  status: JobStatus;
  progress: number;
  message: string | null;
  params: Record<string, unknown> | null;
  result: Record<string, any> | null;
  error: string | null;
  created_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  log?: string;
}

export interface GraphNode {
  id: string;
  ref: number | string;
  type: string;
  group: string;
  label: string;
  size?: number;
  detail?: any;
  // added by the force layout
  x?: number;
  y?: number;
}
export interface GraphEdge {
  source: string | GraphNode;
  target: string | GraphNode;
  weight: number;
  label?: string;
}
export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  title?: string;
  view?: string;
  center?: GraphNode;
  coverage?: Record<string, number>;
}

export interface Ref {
  id: number;
  name: string;
}
export interface Recipe {
  name: string;
  industries: string[];
  languages: string[];
  countries: string[];
  genres: number[];
  genre_mode: "any" | "all";
  exclude_genres: number[];
  cast: Ref[];
  crew: Ref[];
  people_mode: "any" | "all";
  companies: Ref[];
  year_from: number | null;
  year_to: number | null;
  min_votes: number | null;
  min_rating: number | null;
  max_runtime: number | null;
  sort: string;
  count: number;
}

export interface ModelVersion {
  id: string;
  label?: string;
  source?: string;
  status?: string;
  created_at?: string;
  last_activated_at?: string;
  active: boolean;
  complete: boolean;
  size_bytes: number;
  params?: any;
  data?: { movies: number; ratings: number };
  eval_summary?: Record<string, Record<string, number>>;
  train_seconds?: number;
  notes?: string;
}

const q = (params: Record<string, unknown>) => {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") s.set(k, String(v));
  });
  const str = s.toString();
  return str ? `?${str}` : "";
};
const post = (body?: unknown) => ({ method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

export interface EmbeddingPoint {
  id: number;
  x: number;
  y: number;
  title: string;
  year: string | null;
  lang: string | null;
  genres: string[];
  popularity: number | null;
  rating: number | null;
  poster: string | null;
  collection: string | null;
}
export interface EmbeddingProjection {
  version: string;
  space: string;
  method: string;
  dims: number;
  info: { explained_variance?: number[]; perplexity?: number; "neighbour_preservation@10"?: number | null; seconds?: number };
  points: EmbeddingPoint[];
}
export interface EmbeddingSpace {
  id: string;
  title: string;
  dims: number | null;
}
export interface EmbeddingNeighbours {
  movie_id: number;
  space: string;
  missing?: boolean;
  neighbours: { id: number; score: number; title: string | null; year: string | null }[];
}

export const adminApi = {
  // overview / access
  system: () => fetchAPI<any>("/admin/system"),
  users: (search = "") => fetchAPI<any[]>(`/admin/users${q({ q: search })}`),
  setAdmin: (id: number, is_admin: boolean) =>
    fetchAPI<any>(`/admin/users/${id}`, { method: "PATCH", body: JSON.stringify({ is_admin }) }),

  // jobs
  jobs: (type?: string, limit = 30) => fetchAPI<Job[]>(`/admin/jobs${q({ type, limit })}`),
  job: (id: number) => fetchAPI<Job>(`/admin/jobs/${id}`),
  cancelJob: (id: number) => fetchAPI<any>(`/admin/jobs/${id}/cancel`, post()),

  // graph & data
  graphViews: () => fetchAPI<{ id: string; title: string }[]>("/admin/graph/views"),
  graphSchema: () => fetchAPI<GraphData>("/admin/graph/schema"),
  graphNetwork: (params: Record<string, unknown>) => fetchAPI<GraphData>(`/admin/graph/network${q(params)}`),
  graphEgo: (type: string, ref: string | number, limit = 25) =>
    fetchAPI<GraphData>(`/admin/graph/ego${q({ type, ref, limit })}`),
  graphSearch: (text: string) => fetchAPI<{ type: string; ref: number; label: string }[]>(`/admin/graph/search${q({ q: text })}`),
  browse: (table: string, page = 1, search = "", page_size = 50) =>
    fetchAPI<{ columns: string[]; rows: any[][]; total: number; page: number; page_size: number }>(
      `/admin/data/${table}${q({ page, q: search, page_size })}`
    ),

  // ingestion
  ingestOptions: () => fetchAPI<any>("/admin/ingest/options"),
  expand: (recipes: Recipe[]) => fetchAPI<any[]>("/admin/ingest/expand", post({ recipes })),
  preview: (recipes: Recipe[]) => fetchAPI<any[]>("/admin/ingest/preview", post({ recipes })),
  lookup: (kind: "people" | "companies", text: string) =>
    fetchAPI<any[]>(`/admin/ingest/lookup/${kind}${q({ q: text })}`),
  runIngest: (body: Record<string, unknown>) => fetchAPI<{ job_id: number }>("/admin/ingest/run", post(body)),
  backfill: (limit: number) => fetchAPI<{ job_id: number }>("/admin/ingest/backfill", post({ limit })),
  presets: () => fetchAPI<{ id: number; name: string; recipes: Recipe[] }[]>("/admin/ingest/presets"),
  savePreset: (name: string, recipes: Recipe[]) =>
    fetchAPI<any>("/admin/ingest/presets", { method: "PUT", body: JSON.stringify({ name, recipes }) }),
  deletePreset: (id: number) => fetchAPI<any>(`/admin/ingest/presets/${id}`, { method: "DELETE" }),

  // embeddings
  embeddingOptions: () =>
    fetchAPI<{ active: string; versions: { id: string; label: string; active: boolean }[]; spaces: EmbeddingSpace[]; methods: { id: string; title: string }[] }>(
      "/admin/embeddings/options",
    ),
  embeddingSpaces: (version: string) => fetchAPI<EmbeddingSpace[]>(`/admin/embeddings/spaces${q({ version })}`),
  embeddingProjection: (version: string, space: string, method: string) =>
    fetchAPI<EmbeddingProjection>(`/admin/embeddings/projection${q({ version, space, method })}`),
  embeddingNeighbours: (version: string, space: string, movie_id: number, k = 12) =>
    fetchAPI<EmbeddingNeighbours>(`/admin/embeddings/neighbours${q({ version, space, movie_id, k })}`),

  // models / production
  models: () =>
    fetchAPI<{ active: string | null; versions: ModelVersion[]; defaults: any; training_available: boolean; training_reason: string }>(
      "/admin/models"
    ),
  model: (id: string) => fetchAPI<any>(`/admin/models/${encodeURIComponent(id)}`),
  train: (body: Record<string, unknown>) => fetchAPI<{ job_id: number }>("/admin/models/train", post(body)),
  evaluate: (body: Record<string, unknown>) => fetchAPI<{ job_id: number }>("/admin/models/evaluate", post(body)),
  promote: (id: string) => fetchAPI<any>(`/admin/models/${encodeURIComponent(id)}/promote`, post()),
  rollback: () => fetchAPI<any>("/admin/models/rollback", post()),
  relabel: (id: string, label: string, notes = "") =>
    fetchAPI<any>(`/admin/models/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ label, notes }) }),
  deleteModel: (id: string) => fetchAPI<any>(`/admin/models/${encodeURIComponent(id)}`, { method: "DELETE" }),
  importModel: (file: File, label: string) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("label", label);
    return fetchAPI<{ version: string }>("/admin/models/import", { method: "POST", body: fd });
  },
  evalReports: () => fetchAPI<any[]>("/admin/models/eval-reports"),
  evalReport: (name: string) => fetchAPI<any>(`/admin/models/eval-reports/${encodeURIComponent(name)}`),

  snapshots: () => fetchAPI<any[]>("/admin/db/snapshots"),
  createSnapshot: (label: string) => fetchAPI<any>("/admin/db/snapshots", post({ label })),
  deleteSnapshot: (name: string) => fetchAPI<any>(`/admin/db/snapshots/${encodeURIComponent(name)}`, { method: "DELETE" }),
  restoreSnapshot: (name: string) =>
    fetchAPI<any>(`/admin/db/snapshots/${encodeURIComponent(name)}/restore`, post({ confirm: name })),
};

/** Export needs the auth header, so it is fetched as a blob and saved by the browser. */
export async function downloadModel(id: string) {
  const token = localStorage.getItem("access_token");
  const res = await fetch(`${API_BASE}/admin/models/${encodeURIComponent(id)}/export`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error("Export failed");
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = `${id}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}

export const fmtBytes = (n?: number) => {
  if (!n && n !== 0) return "—";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${u[i]}`;
};

export const fmtTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";

export const fmtNum = (n?: number | null) => (n === undefined || n === null ? "—" : n.toLocaleString());
