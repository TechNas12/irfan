export interface User {
  id: number;
  username: string;
  email: string;
  avatar_style: string;
  accent_color: string;
  is_admin?: boolean;
}

export interface MovieCard {
  movie_id: number;
  title: string;
  year: string;
  vote_average: number;
  overview: string;
  genres: string[];
  keywords?: string[];
  score?: number;
  source?: string;
  poster_path?: string;
  original_language?: string;
}

export interface MovieDetail extends MovieCard {
  runtime: number;
  original_language: string;
  director: string;
  cast: string[];
  keywords: string[];
  similar_movies: MovieCard[];
}

export interface RecommendRequest {
  anchor_movie_id?: number;
  anchor_movie_title?: string;
  filters?: {
    language?: string;
    languages?: string[];
    year_from?: number;
    year_to?: number;
    genres?: string[];
  };
  n?: number;
}

export interface RecommendResponse {
  results: MovieCard[];
  query_time_ms: number;
  anchor_movie?: string;
}

export interface SearchResponse {
  results: MovieCard[];
}

export interface HealthResponse {
  status: string;
  model_loaded: boolean;
  db_movies_count: number;
}

export interface Genre {
  id: number;
  name: string;
}

export interface WatchedMovie {
  movie_id: number;
  title: string;
  year: string;
  poster_path?: string;
  rating: number;
}

export interface PersonResult {
  id: number;
  name: string;
  profile_path?: string | null;
  film_count?: number;
  known_for?: string | null;
}

export interface LanguageStat {
  code: string;
  count: number;
}

export type PopularWindow = "week" | "month" | "all";

export interface PopularResponse {
  results: MovieCard[];
  window: PopularWindow;
  source: "tmdb" | "catalogue";
}

export interface UserPreferences {
  preferred_languages: string[];
  dubbed_languages: string[];
  preferred_genres: string[];
  watched_movies: WatchedMovie[];
  favourite_directors: PersonResult[];
  favourite_actors: PersonResult[];
}
