import {
  MovieDetail,
  RecommendRequest,
  RecommendResponse,
  SearchResponse,
  HealthResponse,
  Genre,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function fetchAPI<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!res.ok) {
    let errorDetail = "API Error";
    try {
      const data = await res.json();
      errorDetail = data.detail || errorDetail;
    } catch {
      // Ignored
    }
    throw new Error(errorDetail);
  }

  return res.json();
}

export const api = {
  checkHealth: () => fetchAPI<HealthResponse>("/health"),

  searchMovies: (query: string, n: number = 10) =>
    fetchAPI<SearchResponse>(`/search?query=${encodeURIComponent(query)}&n=${n}`),

  getMovie: (id: number) => fetchAPI<MovieDetail>(`/movie/${id}`),

  recommend: (req: RecommendRequest) =>
    fetchAPI<RecommendResponse>("/recommend", {
      method: "POST",
      body: JSON.stringify(req),
    }),

  getGenres: () => fetchAPI<Genre[]>("/genres"),
};
