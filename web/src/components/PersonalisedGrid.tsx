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
    <section className="shelf" aria-labelledby="filtered-h">
      <div className="shelf__head">
        <div>
          <h2 id="filtered-h">Films that match your filters</h2>
          <p>Ranked by the same blend that builds your picks.</p>
        </div>
        {queryTime !== null && !isLoading && (
          <p className="tabular-nums">
            {results.length} films · {Math.round(queryTime)} ms
          </p>
        )}
      </div>

      <MovieGrid>
        {isLoading
          ? Array.from({ length: 12 }).map((_, i) => <LoadingSkeleton key={i} />)
          : results.map((movie) => <MovieCard key={movie.movie_id} movie={movie} />)}
      </MovieGrid>

      {!isLoading && results.length === 0 && (
        <div className="sheet grid justify-items-start gap-4 p-10 mt-8">
          <h3 className="font-medium text-xl">No films match these filters</h3>
          <p className="text-muted">Take a genre or the year range away to widen the list.</p>
          <button type="button" className="btn btn--secondary" onClick={onClearFilters}>
            Clear the filters
          </button>
        </div>
      )}
    </section>
  );
}
