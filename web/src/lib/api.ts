import {
  MovieDetail,
  RecommendRequest,
  RecommendResponse,
  SearchResponse,
  HealthResponse,
  Genre,
  UserPreferences,
  PersonResult,
  TelegramLinkResponse,
  TelegramStatusResponse,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function fetchAPI<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  let token = null;
  if (typeof window !== "undefined") {
    token = localStorage.getItem("access_token");
  }

  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...options.headers,
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  // If using FormData, don't set Content-Type so the browser sets it with boundaries
  if (options.body instanceof FormData) {
    delete (headers as any)["Content-Type"];
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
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

  login: (formData: FormData) =>
    fetchAPI<{ access_token: string; token_type: string }>("/auth/login", {
      method: "POST",
      body: formData,
    }),

  register: (data: Record<string, string>) =>
    fetchAPI<any>("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  getMe: () => fetchAPI<any>("/auth/me"),

  updateProfile: (data: { avatar_style?: string; accent_color?: string }) => 
    fetchAPI<any>("/auth/me", {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  getDbStats: () => fetchAPI<any>("/db/stats"),

  getPreferences: () => fetchAPI<UserPreferences>("/preferences"),

  savePreferences: (data: any) =>
    fetchAPI<UserPreferences>("/preferences", {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  searchPeople: (query: string, role: string) =>
    fetchAPI<PersonResult[]>(`/preferences/people/search?q=${encodeURIComponent(query)}&role=${role}`),

  getLanguages: () => fetchAPI<string[]>("/preferences/languages"),

  getPersonalRecommendations: (n: number = 10) =>
    fetchAPI<RecommendResponse>(`/recommend/personal?n=${n}`, {
      method: "POST",
    }),

  getTelegramLink: () => fetchAPI<TelegramLinkResponse>("/telegram/link"),

  getTelegramStatus: () => fetchAPI<TelegramStatusResponse>("/telegram/status"),

  disconnectTelegram: () => fetchAPI<any>("/telegram/disconnect", { method: "POST" }),
};
