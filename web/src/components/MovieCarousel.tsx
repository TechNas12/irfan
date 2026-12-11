"use client";

import { useState } from "react";
import { MovieCard as MovieCardType } from "@/lib/types";
import MovieCard from "./MovieCard";
import LoadingSkeleton from "./LoadingSkeleton";

interface Props {
  id?: string;
  title: string;
  line?: string;
  movies: MovieCardType[];
  isLoading: boolean;
  /** films shown before "Show more" */
  initial?: number;
}

/* A shelf: the heading row, then the films in a wrapped grid (no sideways rows). */
export default function MovieCarousel({ id, title, line, movies, isLoading, initial = 6 }: Props) {
  const [open, setOpen] = useState(false);
  if (!isLoading && movies.length === 0) return null;
  const shown = open ? movies : movies.slice(0, initial);

  return (
    <section className="shelf" id={id} aria-labelledby={id ? `${id}-h` : undefined}>
      <div className="shelf__head">
        <div>
          <h2 id={id ? `${id}-h` : undefined}>{title}</h2>
          {line && <p>{line}</p>}
        </div>
        {!isLoading && movies.length > initial && (
          <button type="button" className="link" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? "Show fewer" : `Show all ${movies.length}`}
          </button>
        )}
      </div>
      <div className="films">
        {isLoading
          ? Array.from({ length: initial }).map((_, i) => <LoadingSkeleton key={i} />)
          : shown.map((movie, i) => <MovieCard key={movie.movie_id} movie={movie} priority={i < 6} />)}
      </div>
    </section>
  );
}
