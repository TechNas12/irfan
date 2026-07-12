"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { MovieCard } from "@/lib/types";

export default function SearchBar() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MovieCard[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const fetchResults = async () => {
      if (query.trim().length < 2) {
        setResults([]);
        setIsOpen(false);
        return;
      }

      setIsLoading(true);
      try {
        const data = await api.searchMovies(query, 5);
        setResults(data.results);
        setIsOpen(true);
      } catch (error) {
        console.error("Search failed:", error);
      } finally {
        setIsLoading(false);
      }
    };

    const debounceTimer = setTimeout(fetchResults, 300);
    return () => clearTimeout(debounceTimer);
  }, [query]);

  const handleSelect = (movieId: number) => {
    setIsOpen(false);
    setQuery("");
    router.push(`/movie/${movieId}`);
  };

  return (
    <div ref={wrapperRef} className="relative w-full max-w-2xl mx-auto">
      <div className="relative group">
        <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none">
          <svg className="h-5 w-5 text-[#A0A0A0]/60 group-focus-within:text-[#D4A017] transition-colors duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        <input
          type="text"
          className="block w-full pl-14 pr-5 py-4 bg-[#141414]/60 border border-[#2A2A2A] rounded-2xl text-[#FAFAFA] font-[family-name:var(--font-cormorant)] text-lg tracking-wide placeholder-[#A0A0A0]/40 focus:outline-none focus:border-[#D4A017]/50 focus:shadow-[0_0_30px_rgba(212,160,23,0.15)] backdrop-blur-xl shadow-lg transition-all duration-300"
          placeholder="Search for movies..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (results.length > 0) setIsOpen(true);
          }}
        />
        {isLoading && (
          <div className="absolute inset-y-0 right-0 pr-5 flex items-center">
            <div className="animate-spin rounded-full h-5 w-5 border-2 border-[#D4A017] border-t-transparent"></div>
          </div>
        )}
      </div>

      {/* Dropdown Results */}
      {isOpen && results.length > 0 && (
        <div className="absolute z-50 w-full mt-3 glass-card rounded-xl shadow-[0_12px_50px_rgba(0,0,0,0.7)] overflow-hidden">
          {results.map((movie, i) => (
            <div
              key={movie.movie_id}
              className={`flex items-center gap-4 p-4 hover:bg-[#D4A017]/5 cursor-pointer transition-all duration-200 ${i !== results.length - 1 ? 'border-b border-[#2A2A2A]/30' : ''}`}
              onClick={() => handleSelect(movie.movie_id)}
            >
              {movie.poster_path ? (
                <img
                  src={`https://image.tmdb.org/t/p/w92${movie.poster_path}`}
                  alt={movie.title}
                  className="w-12 h-18 object-cover rounded-md shadow-md"
                />
              ) : (
                <div className="w-12 h-18 bg-[#1C1C1C] rounded-md flex items-center justify-center">
                  <span className="text-xs text-[#A0A0A0]/50">No Img</span>
                </div>
              )}
              <div className="flex-1 min-w-0">
                <h4 className="font-[family-name:var(--font-playfair)] text-sm font-semibold text-[#FAFAFA] truncate">{movie.title}</h4>
                <p className="text-xs text-[#A0A0A0] mt-1 font-[family-name:var(--font-cormorant)] tracking-wide">{movie.year} • {movie.genres?.slice(0, 2).join(", ")}</p>
              </div>
              <div className="text-xs font-jetbrains font-bold text-[#D4A017] bg-[#D4A017]/10 px-2.5 py-1 rounded border border-[#D4A017]/20">
                ★ {movie.vote_average > 0 ? movie.vote_average.toFixed(1) : "NR"}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
