"use client";

import { useEffect, useRef, useState } from "react";
import { adminApi, Ref } from "@/lib/admin";
import { inputCls } from "./ui";

/** Typeahead against TMDB (people or companies); selected items show as removable chips. */
export function RefPicker({ kind, value, onChange, placeholder }: {
  kind: "people" | "companies"; value: Ref[]; onChange: (v: Ref[]) => void; placeholder: string;
}) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => {
      adminApi.lookup(kind, q).then((h) => { setHits(h); setErr(null); setOpen(true); }).catch((e) => setErr(e.message));
    }, 300);
    return () => clearTimeout(t);
  }, [q, kind]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const add = (h: any) => {
    if (!value.some((v) => v.id === h.id)) onChange([...value, { id: h.id, name: h.name }]);
    setQ("");
    setOpen(false);
  };

  return (
    <div ref={box} className="grid gap-2 relative">
      <input className={inputCls} placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => hits.length && setOpen(true)} />
      {err && <span className="text-xs text-danger">{err}</span>}
      {open && q.trim().length >= 2 && hits.length > 0 && (
        <ul className="absolute top-11 z-30 w-full max-h-72 overflow-auto rounded-lg border border-edge bg-surface shadow-xl text-sm">
          {hits.map((h) => {
            const img = h.profile_path || h.logo_path;
            return (
              <li key={h.id}>
                <button type="button" className="w-full text-left px-3 py-2 hover:bg-raised flex items-center gap-3" onClick={() => add(h)}>
                  {img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`https://image.tmdb.org/t/p/w92${img}`} alt="" className={`w-8 h-8 rounded ${kind === "companies" ? "object-contain bg-ink p-0.5" : "object-cover"}`} />
                  ) : (
                    <span className="w-8 h-8 rounded bg-raised" />
                  )}
                  <span className="grid min-w-0">
                    <span className="truncate">{h.name}</span>
                    <span className="text-xs text-muted truncate">
                      {kind === "people" ? [h.department, ...(h.known_for || [])].filter(Boolean).join(" · ") : h.origin_country || ""}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((v) => (
            <button key={v.id} type="button" className="chip is-on !min-h-8 !text-xs" onClick={() => onChange(value.filter((x) => x.id !== v.id))} title="Remove">
              {v.name || v.id} ✕
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
