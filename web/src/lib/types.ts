export interface MovieCard {
  movie_id: number;
  title: string;
  year: string;
  vote_average: number;
  overview: string;
  genres: string[];
  score?: number;
  source?: string;
  poster_path?: string;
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
