"use client";

import { MovieCard as MovieCardType } from "@/lib/types";
import MovieCard from "./MovieCard";
import MovieGrid from "./MovieGrid";
import LoadingSkeleton from "./LoadingSkeleton";

interface Props {
  results: MovieCardType[];
  isLoading: boolean;
  queryTime: number | null;
  onClearFilters: () => void;
}

export default function PersonalisedGrid({ results, isLoading, queryTime, onClearFilters }: Props) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fade-in-up">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 pb-4 border-b border-[#2A2A2A]/50 gap-4">
        <div>
          <h2 className="font-[family-name:var(--font-playfair)] text-2xl font-bold text-[#FAFAFA] flex items-center gap-3">
            <span className="text-[#D4A017]">✨</span>
            Personalised For You
          </h2>
          <p className="text-[#A0A0A0] mt-1 font-[family-name:var(--font-cormorant)] text-lg">
            Movies matching your specific taste
          </p>
        </div>
        
        {queryTime !== null && !isLoading && (
          <div className="flex items-center gap-4">
            <span className="font-[family-name:var(--font-playfair)] font-semibold text-[#FAFAFA]">
              <span className="text-[#D4A017]">{results.length}</span> results
            </span>
            <span className="text-xs text-[#A0A0A0] font-jetbrains bg-[#141414] px-3 py-1.5 rounded-full border border-[#2A2A2A]/50">
              {queryTime}ms
            </span>
          </div>
        )}
      </div>

      {/* Grid */}
      <MovieGrid>
        {isLoading
          ? Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="animate-fade-in" style={{ animationDelay: `${i * 60}ms` }}>
                <LoadingSkeleton />
              </div>
            ))
          : results.map((movie, i) => (
              <div key={movie.movie_id} className="animate-fade-in-up" style={{ animationDelay: `${(i % 10) * 60}ms` }}>
                <MovieCard movie={movie} />
              </div>
            ))}
      </MovieGrid>

      {/* Empty State */}
      {!isLoading && results.length === 0 && (
        <div className="text-center py-20 glass-card rounded-2xl mt-8">
          <svg className="w-12 h-12 mx-auto mb-4 text-[#A0A0A0]/50" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
          <h3 className="font-[family-name:var(--font-playfair)] text-xl font-bold text-[#FAFAFA] mb-2">No movies found</h3>
          <p className="text-[#A0A0A0] font-[family-name:var(--font-cormorant)] tracking-wide mb-6">Try adjusting your filters for broader results.</p>
          <button
            onClick={onClearFilters}
            className="px-6 py-2 rounded-full border border-[#D4A017]/50 text-[#D4A017] hover:bg-[#D4A017]/10 transition-colors font-semibold"
          >
            Clear Filters
          </button>
        </div>
      )}
    </div>
  );
}
