"use client";

/* Directors or actors: a starter grid of the people behind the catalogue's most popular films (in
   your languages), each with a photo, a name search, and the people you picked as chips. */

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PersonResult } from "@/lib/types";
import { PersonCard, PersonChip, useDebounced } from "./shared";

const PAGE = 12;

export default function PeoplePicker({
  role,
  selected,
  onChange,
  languages,
}: {
  role: "director" | "actor";
  selected: PersonResult[];
  onChange: (people: PersonResult[]) => void;
  languages: string[];
}) {
  const noun = role === "director" ? "director" : "actor";
  const [count, setCount] = useState(PAGE);
  const [grids, setGrids] = useState<Record<string, PersonResult[] | "error">>({});
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim(), 250);
  const [found, setFound] = useState<{ q: string; results: PersonResult[] } | null>(null);

  const gridKey = `${languages.join(",")}|${count}`;
  const grid = grids[gridKey];
  const previous = grids[`${languages.join(",")}|${count - PAGE}`];
  const chosen = new Set(selected.map((p) => p.id));

  useEffect(() => {
    if (grid !== undefined) return;
    let live = true;
    api
      .popularPeople(role, languages, count)
      .then((r) => live && setGrids((g) => ({ ...g, [gridKey]: r })))
      .catch(() => live && setGrids((g) => ({ ...g, [gridKey]: "error" })));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gridKey, role]);

  useEffect(() => {
    if (q.length < 2) return;
    let live = true;
    api
      .searchPeople(q, role)
      .then((r) => live && setFound({ q, results: r }))
      .catch(() => live && setFound({ q, results: [] }));
    return () => {
      live = false;
    };
  }, [q, role]);

  const toggle = (p: PersonResult) =>
    onChange(chosen.has(p.id) ? selected.filter((x) => x.id !== p.id) : [...selected, p]);

  const searching = q.length >= 2;
  const results = searching && found?.q === q ? found.results : null;
  const list = searching ? results : Array.isArray(grid) ? grid : Array.isArray(previous) ? previous : null;

  return (
    <div className="grid grid-cols-1 gap-6">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label={`Chosen ${noun}s`}>
          {selected.map((p) => (
            <PersonChip key={p.id} person={p} onRemove={(id) => onChange(selected.filter((x) => x.id !== id))} />
          ))}
        </div>
      )}

      <div>
        <label className="label" htmlFor={`${role}-q`}>Search for a {noun}</label>
        <input
          id={`${role}-q`}
          className="input max-w-xl"
          type="search"
          placeholder={role === "director" ? "A name, like Mani Ratnam" : "A name, like Mohanlal"}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        />
      </div>

      <div className="grid grid-cols-1 gap-4">
        <h4 className="text-lg font-medium">
          {searching ? `Results for “${q}”` : `Popular ${noun}s${languages.length ? " in your languages" : ""}`}
        </h4>
        {!searching && grid === "error" ? (
          <p className="text-sm text-muted">These {noun}s could not load. Check that the API is running.</p>
        ) : list === null ? (
          <div className="taste-grid">{Array.from({ length: 6 }, (_, i) => <span key={i} className="skeleton taste-ph" />)}</div>
        ) : list.length === 0 ? (
          <p className="text-sm text-muted">
            {searching ? `No ${noun} in the catalogue matches “${q}”.` : `No ${noun}s for your chosen languages yet.`}
          </p>
        ) : (
          <>
            <div className="taste-grid">
              {list.map((p) => (
                <PersonCard key={p.id} person={p} selected={chosen.has(p.id)} onToggle={toggle} />
              ))}
            </div>
            {!searching && Array.isArray(grid) && grid.length >= count && count < 24 && (
              <button type="button" className="btn btn--secondary justify-self-start" onClick={() => setCount((c) => c + PAGE)}>
                Show more {noun}s
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
