"use client";

import { useState, useEffect, useRef, useId } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { MovieCard } from "@/lib/types";

export default function SearchBar({ label = "Search the catalogue" }: { label?: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MovieCard[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const id = useId();

  useEffect(() => {
    const away = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, []);

  useEffect(() => {
    const run = async () => {
      if (query.trim().length < 2) {
        setResults([]);
        setIsOpen(false);
        return;
      }
      setIsLoading(true);
      try {
        const data = await api.searchMovies(query, 6);
        setResults(data.results);
        setIsOpen(true);
      } catch (error) {
        console.error("Search failed:", error);
      } finally {
        setIsLoading(false);
      }
    };
    const t = setTimeout(run, 300);
    return () => clearTimeout(t);
  }, [query]);

  const go = (movieId: number) => {
    setIsOpen(false);
    setQuery("");
    router.push(`/movie/${movieId}`);
  };

  return (
    <div ref={wrapperRef} className="relative w-full max-w-[640px]">
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        <svg className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          id={id}
          type="search"
          autoComplete="off"
          className="input !h-14 !pl-12 !text-lg"
          placeholder="A title, like Paris, Texas"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => results.length > 0 && setIsOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setIsOpen(false);
            if (e.key === "Enter" && results[0]) go(results[0].movie_id);
          }}
        />
        {isLoading && <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">Searching</span>}
      </div>

      {isOpen && results.length > 0 && (
        <ul className="sheet absolute z-30 w-full mt-2 overflow-hidden" role="listbox" aria-label="Search results">
          {results.map((movie) => (
            <li key={movie.movie_id} role="option" aria-selected="false">
              <button type="button" onClick={() => go(movie.movie_id)} className="w-full flex items-center gap-4 px-4 py-3 text-left hover:bg-raised transition-colors border-b border-edge last:border-b-0">
                {movie.poster_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`https://image.tmdb.org/t/p/w92${movie.poster_path}`} alt="" className="w-10 h-15 object-cover" />
                ) : (
                  <span className="w-10 h-15 rounded bg-raised" />
                )}
                <span className="flex-1 min-w-0">
                  <span className="block font-medium truncate">{movie.title}</span>
                  <span className="block text-sm text-muted">
                    {movie.year} · {movie.genres?.slice(0, 2).join(", ")}
                  </span>
                </span>
                <span className="text-sm text-muted tabular-nums">★ {movie.vote_average > 0 ? movie.vote_average.toFixed(1) : "–"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
