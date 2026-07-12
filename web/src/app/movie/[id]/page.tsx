"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import { MovieDetail as MovieDetailType } from "@/lib/types";
import MovieCard from "@/components/MovieCard";
import RatingBadge from "@/components/RatingBadge";

export default function MovieDetailPage() {
  const params = useParams();
  const [movie, setMovie] = useState<MovieDetailType | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!params.id) return;
    
    setIsLoading(true);
    api.getMovie(Number(params.id))
      .then((data) => setMovie(data))
      .catch((err) => setError(err.message))
      .finally(() => setIsLoading(false));
  }, [params.id]);

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 flex justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-2 border-[#D4A017] border-t-transparent"></div>
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-20 text-center text-red-400">
        <h2 className="font-[family-name:var(--font-playfair)] text-2xl font-bold mb-4">Failed to load movie</h2>
        <p className="font-[family-name:var(--font-cormorant)] tracking-wide">{error || "Movie not found"}</p>
      </div>
    );
  }

  const imageUrl = movie.poster_path
    ? `https://image.tmdb.org/t/p/original${movie.poster_path}`
    : null;

  return (
    <div className="pb-24">
      {/* Hero Backdrop */}
      <div className="relative w-full h-[50vh] md:h-[70vh] bg-[#0A0A0A]">
        <div className="absolute inset-0 overflow-hidden">
          {imageUrl && (
            <img
              src={imageUrl}
              alt={movie.title}
              className="w-full h-full object-cover opacity-15 blur-sm scale-105"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/80 to-transparent"></div>
          <div className="absolute inset-0 bg-gradient-to-r from-[#0A0A0A] via-[#0A0A0A]/50 to-transparent"></div>
        </div>

        <div className="absolute inset-0 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-end md:items-center gap-8 pb-12 md:pb-0">
          {/* Main Poster */}
          <div className="hidden md:block w-64 md:w-80 shrink-0 z-10 rounded-xl overflow-hidden shadow-[0_0_60px_rgba(0,0,0,0.8)] border border-[#2A2A2A]/50 animate-fade-in-up">
            {imageUrl ? (
              <img src={imageUrl} alt={movie.title} className="w-full h-auto object-cover" />
            ) : (
              <div className="w-full aspect-[2/3] bg-[#1C1C1C] flex items-center justify-center text-[#A0A0A0]">
                No Image
              </div>
            )}
          </div>

          {/* Details */}
          <div className="z-10 flex-1 w-full pt-20 md:pt-0 animate-fade-in-up" style={{ animationDelay: "100ms" }}>
            <div className="flex flex-wrap items-center gap-4 mb-5">
              <RatingBadge rating={movie.vote_average} />
              <span className="text-[#FAFAFA]/80 font-jetbrains text-sm">{movie.year}</span>
              <span className="text-[#D4A017]/30">•</span>
              <span className="text-[#FAFAFA]/80 font-jetbrains text-sm">{movie.runtime} min</span>
              <span className="text-[#D4A017]/30">•</span>
              <span className="text-[#FAFAFA]/80 font-jetbrains text-sm uppercase tracking-wider">{movie.original_language}</span>
            </div>

            <h1 className="font-[family-name:var(--font-playfair)] text-4xl md:text-6xl font-bold text-white mb-5 drop-shadow-lg italic">
              {movie.title}
            </h1>
            
            <div className="flex flex-wrap gap-2 mb-8">
              {movie.genres.map((g) => (
                <span key={g} className="px-3 py-1.5 bg-[#D4A017]/10 text-[#D4A017] border border-[#D4A017]/20 rounded-full text-sm font-[family-name:var(--font-cormorant)] font-semibold tracking-wide">
                  {g}
                </span>
              ))}
            </div>

            <p className="text-lg text-[#FAFAFA]/70 leading-relaxed max-w-3xl drop-shadow-md font-[family-name:var(--font-cormorant)] tracking-wide">
              {movie.overview}
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-14 grid grid-cols-1 md:grid-cols-3 gap-12">
        {/* Left Column: Additional Info */}
        <div className="space-y-8 animate-slide-in-left">
          <div>
            <h3 className="font-[family-name:var(--font-playfair)] text-lg font-bold text-[#FAFAFA] mb-5 pb-3 border-b border-[#2A2A2A]/50 flex items-center gap-2">
              Credits
              <div className="flex-1 h-[1px] bg-gradient-to-r from-[#D4A017]/20 to-transparent ml-2"></div>
            </h3>
            <div className="space-y-5">
              <div>
                <span className="block text-xs font-[family-name:var(--font-cormorant)] font-semibold tracking-[0.2em] uppercase text-[#A0A0A0] mb-1.5">Director</span>
                <span className="text-[#FAFAFA] font-[family-name:var(--font-playfair)] italic">{movie.director}</span>
              </div>
              <div>
                <span className="block text-xs font-[family-name:var(--font-cormorant)] font-semibold tracking-[0.2em] uppercase text-[#A0A0A0] mb-2">Top Cast</span>
                <div className="flex flex-wrap gap-2">
                  {movie.cast.map(c => (
                    <span key={c} className="bg-[#1C1C1C] text-[#FAFAFA]/80 text-sm font-[family-name:var(--font-cormorant)] tracking-wide px-3 py-1.5 rounded-md border border-[#2A2A2A]/50">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {movie.keywords.length > 0 && (
            <div>
              <h3 className="font-[family-name:var(--font-playfair)] text-lg font-bold text-[#FAFAFA] mb-5 pb-3 border-b border-[#2A2A2A]/50 flex items-center gap-2">
                Keywords
                <div className="flex-1 h-[1px] bg-gradient-to-r from-[#D4A017]/20 to-transparent ml-2"></div>
              </h3>
              <div className="flex flex-wrap gap-2">
                {movie.keywords.map((kw) => (
                  <span key={kw} className="text-xs text-[#A0A0A0] font-jetbrains bg-[#141414] border border-[#2A2A2A]/50 px-2.5 py-1 rounded">
                    #{kw}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Similar Movies */}
        <div className="md:col-span-2 animate-slide-in-right">
          <h3 className="font-[family-name:var(--font-playfair)] text-2xl font-bold text-[#FAFAFA] mb-8 flex items-center gap-3">
            {/* SVG Sparkles Icon */}
            <svg className="w-6 h-6 text-[#D4A017]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3l1.912 5.813a2 2 0 001.275 1.275L21 12l-5.813 1.912a2 2 0 00-1.275 1.275L12 21l-1.912-5.813a2 2 0 00-1.275-1.275L3 12l5.813-1.912a2 2 0 001.275-1.275L12 3z" />
            </svg>
            <span>Similar <span className="font-script text-[#D4A017] text-3xl font-normal">Movies</span></span>
          </h3>
          
          {movie.similar_movies.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {movie.similar_movies.map((m, i) => (
                <div key={m.movie_id} className="animate-fade-in-up" style={{ animationDelay: `${i * 60}ms` }}>
                  <MovieCard movie={m} />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[#A0A0A0] glass-card p-8 rounded-xl text-center font-[family-name:var(--font-cormorant)] tracking-wide italic">
              No similar movies found.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
