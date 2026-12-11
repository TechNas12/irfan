"use client";

/* Genres: pick them as chips; each chosen genre shows its most popular films right now (in the
   languages you chose), and a tap on the stars rates one straight into your watched list. */

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Genre, MovieCard } from "@/lib/types";
import { PosterRate, RateableFilm } from "./shared";

const PER_GENRE = 6;

export default function GenrePicker({
  genres,
  selected,
  onChange,
  languages,
  ratings,
  onRate,
}: {
  genres: Genre[];
  selected: string[];
  onChange: (names: string[]) => void;
  languages: string[];
  ratings: Map<number, number>;
  onRate: (film: RateableFilm, rating: number) => void;
}) {
  const [active, setActive] = useState<string | null>(null);
  const [films, setFilms] = useState<Record<string, MovieCard[] | "error">>({});
  const langKey = languages.join(",");

  // the genre on show: the one tapped last, else the first chosen
  const current = active && selected.includes(active) ? active : selected[0] ?? null;
  const cacheKey = current ? `${current}|${langKey}` : "";
  const shown = cacheKey ? films[cacheKey] : undefined;

  useEffect(() => {
    if (!current || shown !== undefined) return;
    let live = true;
    api
      .popularMovies({ window: "week", genre: current, languages, n: PER_GENRE })
      .then((r) => live && setFilms((f) => ({ ...f, [cacheKey]: r.results })))
      .catch(() => live && setFilms((f) => ({ ...f, [cacheKey]: "error" })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  const toggle = (name: string) => {
    if (selected.includes(name)) {
      onChange(selected.filter((g) => g !== name));
    } else {
      onChange([...selected, name]);
      setActive(name);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-8">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Genres">
        {genres.map((g) => (
          <button key={g.id} type="button" className="chip" aria-pressed={selected.includes(g.name)} onClick={() => toggle(g.name)}>
            {g.name}
          </button>
        ))}
      </div>

      {current ? (
        <div className="grid grid-cols-1 gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h4 className="text-lg font-medium">Most popular in {current}</h4>
            {selected.length > 1 && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Show a chosen genre">
                {selected.map((g) => (
                  <button key={g} type="button" className="taste-tab" aria-pressed={g === current} onClick={() => setActive(g)}>
                    {g}
                  </button>
                ))}
              </div>
            )}
          </div>
          <p className="text-sm text-muted -mt-2">
            Popular this week{languages.length ? " in your languages" : ""}. Seen one? Rate it here and it joins your watched list.
          </p>
          {shown === "error" ? (
            <p className="text-sm text-muted">These films could not load. Check that the API is running.</p>
          ) : shown === undefined ? (
            <div className="taste-grid">{Array.from({ length: PER_GENRE }, (_, i) => <span key={i} className="skeleton taste-ph" />)}</div>
          ) : shown.length === 0 ? (
            <p className="text-sm text-muted">No {current.toLowerCase()} films in your chosen languages yet.</p>
          ) : (
            <div className="taste-grid">
              {shown.map((m) => (
                <PosterRate key={m.movie_id} film={m} rating={ratings.get(m.movie_id) ?? 0} onRate={onRate} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted">Choose a genre to see its most popular films.</p>
      )}
    </div>
  );
}
