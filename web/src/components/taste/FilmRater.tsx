"use client";

/* Films you have watched: a starter grid of what is popular this week, this month or of all time,
   a title search, and your rated list. At least MIN_RATED ratings are needed to save the profile. */

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { MovieCard, PopularWindow, WatchedMovie } from "@/lib/types";
import { PosterRate, RateableFilm, useDebounced } from "./shared";

export const MIN_RATED = 5;
const PAGE = 12;

const WINDOWS: { id: PopularWindow; label: string; line: string }[] = [
  { id: "week", label: "This week", line: "What people are watching right now." },
  { id: "month", label: "This month", line: "Released in the last 30 days." },
  { id: "all", label: "All time", line: "The best-rated films in the catalogue." },
];

export default function FilmRater({
  watched,
  languages,
  onRate,
  onRemove,
}: {
  watched: WatchedMovie[];
  languages: string[];
  onRate: (film: RateableFilm, rating: number) => void;
  onRemove: (id: number) => void;
}) {
  const [win, setWin] = useState<PopularWindow>("week");
  const [count, setCount] = useState(PAGE);
  const [grids, setGrids] = useState<Record<string, MovieCard[] | "error">>({});
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim(), 250);
  const [found, setFound] = useState<{ q: string; results: MovieCard[] } | null>(null);

  const ratings = new Map(watched.map((w) => [w.movie_id, w.rating]));
  const rated = watched.length;
  const langKey = languages.join(",");
  const gridKey = `${win}|${langKey}|${count}`;
  const fetched = grids[gridKey];
  // while "Show more" loads, keep the films already on screen
  const before = grids[`${win}|${langKey}|${count - PAGE}`];
  const grid = fetched === undefined && Array.isArray(before) ? before : fetched;

  useEffect(() => {
    if (fetched !== undefined) return;
    let live = true;
    api
      .popularMovies({ window: win, languages, n: count })
      .then((r) => live && setGrids((g) => ({ ...g, [gridKey]: r.results })))
      .catch(() => live && setGrids((g) => ({ ...g, [gridKey]: "error" })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridKey]);

  useEffect(() => {
    if (q.length < 2) return;
    let live = true;
    api
      .searchMovies(q, 12)
      .then((r) => live && setFound({ q, results: r.results }))
      .catch(() => live && setFound({ q, results: [] }));
    return () => {
      live = false;
    };
  }, [q]);

  const searching = q.length >= 2;
  const results = searching && found?.q === q ? found.results : null;
  const winInfo = WINDOWS.find((w) => w.id === win)!;

  return (
    <div className="grid grid-cols-1 gap-8">
      <div className="taste-progress" aria-live="polite">
        <div className="taste-progress__bar">
          <span style={{ width: `${Math.min(100, (rated / MIN_RATED) * 100)}%` }} />
        </div>
        <p>
          {rated >= MIN_RATED ? (
            <><b>{rated} films rated.</b> That is enough to save; more ratings sharpen your picks.</>
          ) : (
            <><b>{rated} of {MIN_RATED}</b> films rated. Rate at least {MIN_RATED} to save your profile.</>
          )}
        </p>
      </div>

      <div>
        <label className="label" htmlFor="film-q">Search for a film</label>
        <input
          id="film-q"
          className="input max-w-xl"
          type="search"
          placeholder="A title, like Dangal"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        />
      </div>

      {searching ? (
        <div className="grid grid-cols-1 gap-4">
          <h4 className="text-lg font-medium">Results for “{q}”</h4>
          {results === null ? (
            <div className="taste-grid">{Array.from({ length: 6 }, (_, i) => <span key={i} className="skeleton taste-ph" />)}</div>
          ) : results.length === 0 ? (
            <p className="text-sm text-muted">No film in the catalogue matches “{q}”.</p>
          ) : (
            <div className="taste-grid">
              {results.map((m) => (
                <PosterRate key={m.movie_id} film={m} rating={ratings.get(m.movie_id) ?? 0} onRate={onRate} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h4 className="text-lg font-medium">Popular films to rate</h4>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Popular when">
              {WINDOWS.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className="taste-tab"
                  aria-pressed={w.id === win}
                  onClick={() => {
                    setWin(w.id);
                    setCount(PAGE);
                  }}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-sm text-muted -mt-2">
            {winInfo.line}
            {languages.length ? " In your languages." : ""} Tap the stars on any film you have seen.
          </p>
          {grid === "error" ? (
            <p className="text-sm text-muted">These films could not load. Check that the API is running.</p>
          ) : grid === undefined ? (
            <div className="taste-grid">{Array.from({ length: PAGE }, (_, i) => <span key={i} className="skeleton taste-ph" />)}</div>
          ) : grid.length === 0 ? (
            <p className="text-sm text-muted">No films here for your chosen languages yet. Try All time.</p>
          ) : (
            <>
              <div className="taste-grid">
                {grid.map((m) => (
                  <PosterRate key={m.movie_id} film={m} rating={ratings.get(m.movie_id) ?? 0} onRate={onRate} />
                ))}
              </div>
              {Array.isArray(fetched) && fetched.length >= count && count < 36 && (
                <button type="button" className="btn btn--secondary justify-self-start" onClick={() => setCount((c) => c + PAGE)}>
                  Show more films
                </button>
              )}
            </>
          )}
        </div>
      )}

      {rated > 0 && (
        <div className="grid grid-cols-1 gap-4 border-t border-edge pt-8">
          <h4 className="text-lg font-medium">Your watched list · {rated}</h4>
          <div className="taste-grid">
            {watched.map((w) => (
              <PosterRate key={w.movie_id} film={w} rating={w.rating} onRate={onRate} onRemove={onRemove} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
