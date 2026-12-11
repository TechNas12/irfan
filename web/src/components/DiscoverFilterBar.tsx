"use client";

import { useState } from "react";
import { Genre } from "@/lib/types";

const LANGUAGES = [
  { code: "", label: "Any language" },
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi" },
  { code: "ko", label: "Korean" },
  { code: "ja", label: "Japanese" },
  { code: "fr", label: "French" },
  { code: "es", label: "Spanish" },
];

export interface DiscoverFilters {
  genres?: string[];
  language?: string;
  year_from?: number;
  year_to?: number;
}

interface Props {
  genres: Genre[];
  onFiltersChange: (filters: DiscoverFilters) => void;
  isLoading: boolean;
}

/* The filter panel: genre chips that wrap, then language, years and the two actions.
   To clear it from outside, remount it with a new key. */
export default function DiscoverFilterBar({ genres, onFiltersChange, isLoading }: Props) {
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [language, setLanguage] = useState("");
  const [yearFrom, setYearFrom] = useState("");
  const [yearTo, setYearTo] = useState("");

  const toggleGenre = (name: string) =>
    setSelectedGenres((prev) => (prev.includes(name) ? prev.filter((g) => g !== name) : [...prev, name]));

  const build = (): DiscoverFilters => ({
    genres: selectedGenres.length > 0 ? selectedGenres : undefined,
    language: language || undefined,
    year_from: yearFrom ? parseInt(yearFrom) : undefined,
    year_to: yearTo ? parseInt(yearTo) : undefined,
  });

  const clear = () => {
    setSelectedGenres([]);
    setLanguage("");
    setYearFrom("");
    setYearTo("");
    onFiltersChange({});
  };

  const dirty = selectedGenres.length > 0 || !!language || !!yearFrom || !!yearTo;

  return (
    <form
      className="sheet p-6 md:p-8 grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        onFiltersChange(build());
      }}
      aria-label="Filter the catalogue"
    >
      <fieldset className="grid gap-3">
        <legend className="label">Genres</legend>
        <div className="flex flex-wrap gap-2">
          {genres.map((g) => (
            <button
              key={g.id}
              type="button"
              className="chip"
              aria-pressed={selectedGenres.includes(g.name)}
              onClick={() => toggleGenre(g.name)}
            >
              {g.name}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-[1fr_1fr_1fr_auto] items-end">
        <div>
          <label className="label" htmlFor="f-lang">Language</label>
          <select id="f-lang" className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="f-from">From year</label>
          <input id="f-from" className="input tabular-nums" inputMode="numeric" placeholder="1970" value={yearFrom} onChange={(e) => setYearFrom(e.target.value.replace(/\D/g, "").slice(0, 4))} />
        </div>
        <div>
          <label className="label" htmlFor="f-to">To year</label>
          <input id="f-to" className="input tabular-nums" inputMode="numeric" placeholder={String(new Date().getFullYear())} value={yearTo} onChange={(e) => setYearTo(e.target.value.replace(/\D/g, "").slice(0, 4))} />
        </div>
        <div className="btn-row !mt-0">
          {dirty && (
            <button type="button" className="btn btn--secondary" onClick={clear}>
              Clear filters
            </button>
          )}
          <button type="submit" className="btn btn--primary" disabled={isLoading}>
            {isLoading ? "Finding films" : "Show films"}
          </button>
        </div>
      </div>
    </form>
  );
}
