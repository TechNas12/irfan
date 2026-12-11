"use client";

/* Languages: every catalogue language as a chip with its film count. The search box takes several
   names at once ("hindi tamil", "hi, te", or the language's own script) and Enter adds every match. */

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { LanguageStat } from "@/lib/types";

interface Lang extends LanguageStat {
  name: string;
  native: string;
}

function describe(code: string): { name: string; native: string } {
  try {
    const name = new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
    const native = new Intl.DisplayNames([code], { type: "language" }).of(code) ?? "";
    return { name, native: native.toLowerCase() === name.toLowerCase() ? "" : native };
  } catch {
    return { name: code, native: "" };
  }
}

const terms = (q: string) =>
  q
    .toLowerCase()
    .split(/[,;\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

function matches(l: Lang, t: string) {
  return (
    l.code.toLowerCase() === t ||
    l.name.toLowerCase().startsWith(t) ||
    l.name.toLowerCase().includes(` ${t}`) ||
    (l.native && l.native.toLowerCase().startsWith(t))
  );
}

export default function LanguagePicker({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (codes: string[]) => void;
}) {
  const [langs, setLangs] = useState<Lang[]>([]);
  const [query, setQuery] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api
      .getLanguageStats()
      .then((rows) => setLangs(rows.map((r) => ({ ...r, ...describe(r.code) }))))
      .catch(() => setFailed(true));
  }, []);

  const qTerms = useMemo(() => terms(query), [query]);
  const shown = useMemo(
    () => (qTerms.length ? langs.filter((l) => qTerms.some((t) => matches(l, t))) : langs),
    [langs, qTerms]
  );
  const unmatched = qTerms.filter((t) => !langs.some((l) => matches(l, t)));
  const addable = shown.filter((l) => !selected.includes(l.code));

  const toggle = (code: string) =>
    onChange(selected.includes(code) ? selected.filter((c) => c !== code) : [...selected, code]);

  const addAll = () => {
    if (!addable.length) return;
    onChange([...selected, ...addable.map((l) => l.code)]);
    setQuery("");
  };

  return (
    <div className="grid grid-cols-1 gap-5 max-w-3xl">
      <div>
        <label className="label" htmlFor="lang-q">Find languages</label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="lang-q"
            className="input"
            type="search"
            placeholder="Type one or more, like hindi tamil"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addAll();
              } else if (e.key === "Escape") {
                setQuery("");
              }
            }}
          />
          {qTerms.length > 0 && addable.length > 0 && (
            <button type="button" className="btn btn--secondary shrink-0" onClick={addAll}>
              Add {addable.length === 1 ? addable[0].name : `all ${addable.length}`}
            </button>
          )}
        </div>
        <p className="text-sm text-muted mt-2">
          Separate names with spaces or commas, then press Enter to add every match.
          {unmatched.length > 0 && <> No language matches “{unmatched.join("”, “")}”.</>}
        </p>
      </div>

      {failed && <p className="text-sm text-muted">The language list could not load. Check that the API is running.</p>}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Languages">
        {shown.map((l) => (
          <button key={l.code} type="button" className="chip" aria-pressed={selected.includes(l.code)} onClick={() => toggle(l.code)}>
            {l.name}
            {l.native && <span className="opacity-70">{l.native}</span>}
            <span className="taste-count">{l.count.toLocaleString()}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm">
        <span className="text-muted">
          {selected.length ? `${selected.length} of ${langs.length} chosen` : "None chosen yet"}
        </span>
        {selected.length < langs.length && langs.length > 0 && (
          <button type="button" className="link" onClick={() => onChange(langs.map((l) => l.code))}>Choose all</button>
        )}
        {selected.length > 0 && (
          <button type="button" className="link" onClick={() => onChange([])}>Clear</button>
        )}
      </div>
    </div>
  );
}
