"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { MovieDetail as MovieDetailType } from "@/lib/types";
import MovieCard from "@/components/MovieCard";
import RatingBadge from "@/components/RatingBadge";
import LoadingSkeleton from "@/components/LoadingSkeleton";

const LANG: Record<string, string> = { en: "English", hi: "Hindi", ko: "Korean", ja: "Japanese", fr: "French", es: "Spanish", it: "Italian", de: "German", zh: "Chinese", ta: "Tamil", te: "Telugu", ml: "Malayalam" };

export default function MovieDetailPage() {
  const params = useParams();
  const [movie, setMovie] = useState<MovieDetailType | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!params.id) return;
    setIsLoading(true);
    setError("");
    api
      .getMovie(Number(params.id))
      .then(setMovie)
      .catch((err) => setError(err.message))
      .finally(() => setIsLoading(false));
  }, [params.id]);

  if (isLoading) {
    return (
      <div className="app">
        <div className="wrap grid gap-12 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <LoadingSkeleton />
          <div className="grid gap-4 content-start">
            <div className="skeleton h-14 w-2/3 rounded" />
            <div className="skeleton h-4 w-1/3 rounded" />
            <div className="skeleton h-24 w-full rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !movie) {
    return (
      <div className="app">
        <div className="wrap app-head">
          <p className="eyebrow">Film</p>
          <h1>This film could not be loaded</h1>
          <p>{error || "There is no film with this number in the catalogue."}</p>
          <div className="btn-row">
            <Link className="btn btn--secondary" href="/browse">Browse films</Link>
          </div>
        </div>
      </div>
    );
  }

  const poster = movie.poster_path ? `https://image.tmdb.org/t/p/w780${movie.poster_path}` : null;
  const wash = movie.poster_path ? `https://image.tmdb.org/t/p/w342${movie.poster_path}` : null;
  const facts: [string, string][] = [
    ["Director", movie.director || "Unknown"],
    ["Year", movie.year],
    ["Running time", movie.runtime ? `${movie.runtime} min` : "Unknown"],
    ["Language", LANG[movie.original_language] ?? movie.original_language?.toUpperCase()],
    ["Genres", movie.genres.join(", ")],
  ];

  return (
    <article className="app film-page">
      {wash && (
        // the poster, blurred and dimmed into the ground: the film's own colour behind its page
        // eslint-disable-next-line @next/next/no-img-element
        <img className="film-page__wash" src={wash} alt="" aria-hidden="true" />
      )}
      <div className="wrap relative">
        <p className="eyebrow mb-8">
          <Link className="link" href="/browse">Back to Browse</Link>
        </p>

        <div className="grid gap-10 md:gap-16 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] items-start">
          <div className="film__poster film-page__poster">
            {poster ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={poster} alt={`Poster of ${movie.title}`} />
            ) : (
              <span className="film__none">{movie.title}</span>
            )}
          </div>

          <div className="grid gap-8">
            <div className="grid gap-5">
              <h1 className="film-page__title">{movie.title}</h1>
              <RatingBadge rating={movie.vote_average} />
            </div>
            {movie.overview && <p className="film-page__overview">{movie.overview}</p>}

            <dl className="film-page__facts">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
              {movie.cast.length > 0 && (
                <div>
                  <dt>Cast</dt>
                  <dd>{movie.cast.join(", ")}</dd>
                </div>
              )}
            </dl>

            {movie.keywords.length > 0 && (
              <div className="grid gap-3">
                <h2 className="label">What it is about</h2>
                <ul className="flex flex-wrap gap-2">
                  {movie.keywords.slice(0, 14).map((kw) => (
                    <li key={kw} className="chip !cursor-default">{kw}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        <div className="mt-24">
          {movie.similar_movies.length > 0 ? (
            <section className="shelf" aria-labelledby="similar-h">
              <div className="shelf__head">
                <div>
                  <h2 id="similar-h">More like {movie.title}</h2>
                  <p>Close in plot, genre and cast, and liked by the same viewers.</p>
                </div>
              </div>
              <div className="films">
                {movie.similar_movies.slice(0, 12).map((m) => (
                  <MovieCard key={m.movie_id} movie={m} />
                ))}
              </div>
            </section>
          ) : (
            <p className="text-muted">No close matches for this film yet.</p>
          )}
        </div>
      </div>
    </article>
  );
}
