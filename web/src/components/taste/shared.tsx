"use client";

/* Shared pieces of the Taste Builder: a poster you rate in place, a person you pick by photo. */

import { useEffect, useState } from "react";
import { PersonResult } from "@/lib/types";

export interface RateableFilm {
  movie_id: number;
  title: string;
  year: string;
  poster_path?: string | null;
}

const tmdb = (path: string | null | undefined, size: string) =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : undefined;

/** A value that settles `ms` after the last change: search fields query once the typing stops. */
export function useDebounced<T>(value: T, ms = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

export function Stars({
  value,
  title,
  onRate,
}: {
  value: number;
  title: string;
  onRate: (rating: number) => void;
}) {
  return (
    <div className="taste-stars" role="group" aria-label={`Rate ${title}`}>
      {[1, 2, 3, 4, 5].map((r) => (
        <button
          key={r}
          type="button"
          aria-label={`${r} star${r > 1 ? "s" : ""}`}
          aria-pressed={value === r}
          className={value >= r ? "is-on" : undefined}
          onClick={() => onRate(r)}
        >
          ★
        </button>
      ))}
    </div>
  );
}

/** A poster with its title and a row of stars: one tap rates the film and adds it to the watched list. */
export function PosterRate({
  film,
  rating = 0,
  onRate,
  onRemove,
}: {
  film: RateableFilm;
  rating?: number;
  onRate: (film: RateableFilm, rating: number) => void;
  onRemove?: (id: number) => void;
}) {
  const src = tmdb(film.poster_path, "w185");
  return (
    <div className={`taste-film${rating ? " is-rated" : ""}`}>
      <div className="taste-film__poster">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="" width={185} height={278} loading="lazy" /> : <span>{film.title}</span>}
        {rating > 0 && <b className="taste-film__badge">★ {rating}</b>}
      </div>
      <p className="taste-film__title" title={film.title}>{film.title}</p>
      <p className="taste-film__year">{film.year}</p>
      <Stars value={rating} title={film.title} onRate={(r) => onRate(film, r)} />
      {onRemove && rating > 0 && (
        <button type="button" className="taste-film__remove" onClick={() => onRemove(film.movie_id)}>
          Remove
        </button>
      )}
    </div>
  );
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((w) => /[A-Za-z]/.test(w[0] ?? ""))
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

/** A person card: photo, name and what they are known for; pressing it picks or drops them. */
export function PersonCard({
  person,
  selected,
  onToggle,
}: {
  person: PersonResult;
  selected: boolean;
  onToggle: (p: PersonResult) => void;
}) {
  const src = tmdb(person.profile_path, "w185");
  return (
    <button type="button" className="taste-person" aria-pressed={selected} onClick={() => onToggle(person)}>
      <span className="taste-person__photo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="" width={185} height={278} loading="lazy" /> : <span>{initials(person.name)}</span>}
        {selected && <b className="taste-person__check" aria-hidden="true">✓</b>}
      </span>
      <span className="taste-person__name">{person.name}</span>
      {person.known_for && (
        <span className="taste-person__meta">
          {person.known_for}
          {person.film_count ? ` · ${person.film_count} film${person.film_count > 1 ? "s" : ""}` : ""}
        </span>
      )}
    </button>
  );
}

/** A picked person as a small removable chip with their photo. */
export function PersonChip({ person, onRemove }: { person: PersonResult; onRemove: (id: number) => void }) {
  const src = tmdb(person.profile_path, "w92");
  return (
    <span className="taste-chip">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" width={28} height={28} /> : <i>{initials(person.name)}</i>}
      {person.name}
      <button type="button" aria-label={`Remove ${person.name}`} onClick={() => onRemove(person.id)}>
        ×
      </button>
    </span>
  );
}
