"use client";

import { useState, useEffect, ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { UserPreferences, Genre, WatchedMovie, PersonResult } from "@/lib/types";
import LanguagePicker from "@/components/taste/LanguagePicker";
import GenrePicker from "@/components/taste/GenrePicker";
import FilmRater, { MIN_RATED } from "@/components/taste/FilmRater";
import PeoplePicker from "@/components/taste/PeoplePicker";
import { RateableFilm } from "@/components/taste/shared";

type SectionKey = "languages" | "genres" | "watched" | "directors" | "actors";

function Section({
  id,
  n,
  title,
  count,
  open,
  onToggle,
  children,
}: {
  id: SectionKey;
  n: number;
  title: string;
  count: string;
  open: boolean;
  onToggle: (k: SectionKey) => void;
  children: ReactNode;
}) {
  return (
    <section className="sheet">
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={open}
        aria-controls={`taste-${id}`}
        className="w-full px-6 py-5 flex justify-between items-center gap-4 text-left"
      >
        <h2 className="text-xl font-medium text-ink font-sans">
          {n}. {title}
          <span className="ml-4 text-sm font-normal text-muted font-sans">{count}</span>
        </h2>
        <span className="text-brand" aria-hidden="true">{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <div id={`taste-${id}`} className="px-6 pb-8 pt-6 border-t border-edge">
          {children}
        </div>
      )}
    </section>
  );
}

export default function PreferencesPage() {
  const [prefs, setPrefs] = useState<UserPreferences>({
    preferred_languages: [],
    dubbed_languages: [], // kept for the API's shape; not shown
    preferred_genres: [],
    watched_movies: [],
    favourite_directors: [],
    favourite_actors: [],
  });
  const [genres, setGenres] = useState<Genre[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<Record<SectionKey, boolean>>({
    languages: true,
    genres: false,
    watched: true,
    directors: false,
    actors: false,
  });
  const router = useRouter();
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  useEffect(() => {
    Promise.all([api.getPreferences(), api.getGenres()])
      .then(([p, g]) => {
        setPrefs(p);
        setGenres(g);
      })
      .catch((err) => console.error("Failed to load the Taste Builder", err))
      .finally(() => setLoading(false));
  }, []);

  const toggleSection = (k: SectionKey) => setOpen((o) => ({ ...o, [k]: !o[k] }));
  const rated = prefs.watched_movies.length;
  const canSave = rated >= MIN_RATED;
  const ratings = new Map(prefs.watched_movies.map((w) => [w.movie_id, w.rating]));

  const rateFilm = (film: RateableFilm, rating: number) =>
    setPrefs((prev) => {
      const wm: WatchedMovie = {
        movie_id: film.movie_id,
        title: film.title,
        year: film.year,
        poster_path: film.poster_path ?? undefined,
        rating,
      };
      const exists = prev.watched_movies.some((x) => x.movie_id === film.movie_id);
      return {
        ...prev,
        watched_movies: exists
          ? prev.watched_movies.map((x) => (x.movie_id === film.movie_id ? wm : x))
          : [wm, ...prev.watched_movies],
      };
    });

  const removeFilm = (id: number) =>
    setPrefs((prev) => ({ ...prev, watched_movies: prev.watched_movies.filter((m) => m.movie_id !== id) }));

  const setPeople = (role: "director" | "actor", people: PersonResult[]) =>
    setPrefs((prev) => (role === "director" ? { ...prev, favourite_directors: people } : { ...prev, favourite_actors: people }));

  const handleSave = async () => {
    if (!canSave) {
      setOpen((o) => ({ ...o, watched: true }));
      setTimeout(() => document.getElementById("taste-watched")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
      return;
    }
    setSaveStatus("saving");
    try {
      await api.savePreferences({
        ...prefs,
        watched_movies: prefs.watched_movies.map((m) => ({ movie_id: m.movie_id, rating: m.rating })),
        favourite_directors: prefs.favourite_directors.map((d) => d.id),
        favourite_actors: prefs.favourite_actors.map((a) => a.id),
      });
      setSaveStatus("saved");
      setTimeout(() => router.push("/profile/discover"), 1500);
    } catch {
      setSaveStatus("error");
      setTimeout(() => setSaveStatus("idle"), 3000);
    }
  };

  if (loading) {
    return <div className="p-8 text-muted">Loading your Taste Builder…</div>;
  }

  const avgRating = rated ? (prefs.watched_movies.reduce((a, m) => a + m.rating, 0) / rated).toFixed(1) : "0";
  const saveLabel = canSave ? "Save your taste profile" : `Rate ${MIN_RATED - rated} more film${MIN_RATED - rated === 1 ? "" : "s"} to save`;

  return (
    <div className="grid grid-cols-1 gap-10 pb-20">
      <div className="border-b border-edge pb-6 flex flex-wrap justify-between items-end gap-4">
        <div>
          <h1 className="text-4xl mb-2">Taste Builder</h1>
          <p className="text-muted max-w-xl">
            Choose your languages and genres, rate films you have seen and pick the people you follow. Your picks
            update the moment you save.
          </p>
        </div>
        <button type="button" onClick={handleSave} className="btn btn--primary" aria-disabled={!canSave}>
          {saveLabel}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4">
        <Section id="languages" n={1} title="Languages" count={`${prefs.preferred_languages.length} chosen`} open={open.languages} onToggle={toggleSection}>
          <LanguagePicker
            selected={prefs.preferred_languages}
            onChange={(codes) => setPrefs((p) => ({ ...p, preferred_languages: codes }))}
          />
        </Section>

        <Section id="genres" n={2} title="Favourite genres" count={`${prefs.preferred_genres.length} chosen`} open={open.genres} onToggle={toggleSection}>
          <GenrePicker
            genres={genres}
            selected={prefs.preferred_genres}
            onChange={(names) => setPrefs((p) => ({ ...p, preferred_genres: names }))}
            languages={prefs.preferred_languages}
            ratings={ratings}
            onRate={rateFilm}
          />
        </Section>

        <Section
          id="watched"
          n={3}
          title="Films you’ve watched"
          count={canSave ? `${rated} rated` : `${rated} of ${MIN_RATED} rated`}
          open={open.watched}
          onToggle={toggleSection}
        >
          <FilmRater watched={prefs.watched_movies} languages={prefs.preferred_languages} onRate={rateFilm} onRemove={removeFilm} />
        </Section>

        <Section id="directors" n={4} title="Directors" count={`${prefs.favourite_directors.length} chosen`} open={open.directors} onToggle={toggleSection}>
          <PeoplePicker
            role="director"
            selected={prefs.favourite_directors}
            onChange={(p) => setPeople("director", p)}
            languages={prefs.preferred_languages}
          />
        </Section>

        <Section id="actors" n={5} title="Actors" count={`${prefs.favourite_actors.length} chosen`} open={open.actors} onToggle={toggleSection}>
          <PeoplePicker
            role="actor"
            selected={prefs.favourite_actors}
            onChange={(p) => setPeople("actor", p)}
            languages={prefs.preferred_languages}
          />
        </Section>
      </div>

      <section className="sheet p-8 text-center">
        <h2 className="text-xl font-medium text-ink mb-6 font-sans">Taste profile summary</h2>
        <dl className="flex flex-wrap justify-center gap-8 mb-8">
          {[
            [prefs.preferred_languages.length, "Languages"],
            [prefs.preferred_genres.length, "Genres"],
            [rated, "Films rated"],
            [`★ ${avgRating}`, "Average rating"],
            [prefs.favourite_directors.length + prefs.favourite_actors.length, "People"],
          ].map(([v, k]) => (
            <div key={k as string}>
              <dd className="text-2xl text-brand mb-1 tabular-nums">{v}</dd>
              <dt className="text-sm text-muted">{k}</dt>
            </div>
          ))}
        </dl>
        <div className="flex flex-col sm:flex-row justify-center gap-4">
          <button type="button" onClick={handleSave} className="btn btn--primary" aria-disabled={!canSave}>
            {saveLabel}
          </button>
          <Link href="/profile/discover" className="btn btn--secondary">
            Discover films
          </Link>
        </div>
      </section>

      {(saveStatus === "saving" || saveStatus === "saved") && (
        <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center" role="status">
          <div className="sheet p-8 max-w-sm w-full text-center">
            <h3 className="text-xl font-medium text-ink">
              {saveStatus === "saving" ? "Saving your taste profile…" : "Taste profile saved"}
            </h3>
            <p className="text-muted text-sm mt-2">
              {saveStatus === "saving" ? "Updating your picks." : "Opening your picks…"}
            </p>
          </div>
        </div>
      )}

      {saveStatus === "error" && (
        <div className="fixed bottom-6 right-6 sheet px-6 py-4 z-[100] text-ink" role="alert">
          Your taste profile could not be saved. Please try again.
        </div>
      )}
    </div>
  );
}
