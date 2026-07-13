"use client";

import { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { UserPreferences, Genre, WatchedMovie, PersonResult, MovieCard } from "@/lib/types";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function PreferencesPage() {
  const [prefs, setPrefs] = useState<UserPreferences>({
    preferred_languages: [],
    dubbed_languages: [], // Kept in state just for type safety, but hidden from UI
    preferred_genres: [],
    watched_movies: [],
    favourite_directors: [],
    favourite_actors: [],
  });

  const [availableLanguages, setAvailableLanguages] = useState<string[]>([]);
  const [availableGenres, setAvailableGenres] = useState<Genre[]>([]);
  const [loading, setLoading] = useState(true);

  // Accordion state
  const [expandedSections, setExpandedSections] = useState({
    languages: true,
    genres: false,
    watched: false,
    directors: false,
    actors: false
  });

  const toggleSection = (key: keyof typeof expandedSections) => {
    setExpandedSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const router = useRouter();
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // Search states
  const [languageQuery, setLanguageQuery] = useState("");
  const [isLanguageSearchOpen, setIsLanguageSearchOpen] = useState(false);

  const [movieQuery, setMovieQuery] = useState("");
  const [movieResults, setMovieResults] = useState<MovieCard[]>([]);
  const [directorQuery, setDirectorQuery] = useState("");
  const [directorResults, setDirectorResults] = useState<PersonResult[]>([]);
  const [actorQuery, setActorQuery] = useState("");
  const [actorResults, setActorResults] = useState<PersonResult[]>([]);

  useEffect(() => {
    async function load() {
      try {
        const [p, l, g] = await Promise.all([
          api.getPreferences(),
          api.getLanguages(),
          api.getGenres()
        ]);
        setPrefs(p);
        setAvailableLanguages(l);
        setAvailableGenres(g);
      } catch (err) {
        console.error("Failed to load data", err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const handleSave = async () => {
    setSaveStatus('saving');
    try {
      const payload = {
        ...prefs,
        watched_movies: prefs.watched_movies.map(m => ({ movie_id: m.movie_id, rating: m.rating })),
        favourite_directors: prefs.favourite_directors.map(d => d.id),
        favourite_actors: prefs.favourite_actors.map(a => a.id),
      };
      await api.savePreferences(payload);
      setSaveStatus('saved');
      setTimeout(() => {
        router.push("/profile/discover");
      }, 1500);
    } catch (err) {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 3000);
    }
  };

  // Helper for Language Names
  const getLanguageName = (code: string) => {
    try {
      return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code;
    } catch (e) {
      return code;
    }
  };

  // Movies
  const searchMovies = async (q: string) => {
    setMovieQuery(q);
    if (q.length > 2) {
      const res = await api.searchMovies(q, 10);
      setMovieResults(res.results);
    } else {
      setMovieResults([]);
    }
  };

  const rateMovie = (m: MovieCard, rating: number) => {
    const wm: WatchedMovie = {
      movie_id: m.movie_id,
      title: m.title,
      year: m.year,
      poster_path: m.poster_path,
      rating: rating,
    };
    
    setPrefs(prev => {
      const existing = prev.watched_movies.find(x => x.movie_id === wm.movie_id);
      if (existing) {
        // Update rating
        return {
          ...prev,
          watched_movies: prev.watched_movies.map(x => x.movie_id === wm.movie_id ? wm : x)
        };
      } else {
        // Add new
        return {
          ...prev,
          watched_movies: [wm, ...prev.watched_movies]
        };
      }
    });
  };

  const updateRating = (movie_id: number, rating: number) => {
    setPrefs(prev => ({
      ...prev,
      watched_movies: prev.watched_movies.map(x => x.movie_id === movie_id ? { ...x, rating } : x)
    }));
  };

  const removeWatchedMovie = (id: number) => {
    setPrefs({ ...prefs, watched_movies: prefs.watched_movies.filter(m => m.movie_id !== id) });
  };

  // People
  const searchPeople = async (q: string, role: string) => {
    if (role === "director") {
      setDirectorQuery(q);
      if (q.length > 2) {
        const res = await api.searchPeople(q, role);
        setDirectorResults(res);
      } else {
        setDirectorResults([]);
      }
    } else {
      setActorQuery(q);
      if (q.length > 2) {
        const res = await api.searchPeople(q, role);
        setActorResults(res);
      } else {
        setActorResults([]);
      }
    }
  };

  const addPerson = (p: PersonResult, role: string) => {
    if (role === "director") {
      if (!prefs.favourite_directors.find(x => x.id === p.id)) {
        setPrefs({ ...prefs, favourite_directors: [...prefs.favourite_directors, p] });
      }
      setDirectorQuery("");
      setDirectorResults([]);
    } else {
      if (!prefs.favourite_actors.find(x => x.id === p.id)) {
        setPrefs({ ...prefs, favourite_actors: [...prefs.favourite_actors, p] });
      }
      setActorQuery("");
      setActorResults([]);
    }
  };

  const removePerson = (id: number, role: string) => {
    if (role === "director") {
      setPrefs({ ...prefs, favourite_directors: prefs.favourite_directors.filter(p => p.id !== id) });
    } else {
      setPrefs({ ...prefs, favourite_actors: prefs.favourite_actors.filter(p => p.id !== id) });
    }
  };

  // Genres
  const toggleGenre = (genre: string) => {
    const isSelected = prefs.preferred_genres.includes(genre);
    if (isSelected) {
      setPrefs({ ...prefs, preferred_genres: prefs.preferred_genres.filter(g => g !== genre) });
    } else {
      setPrefs({ ...prefs, preferred_genres: [...prefs.preferred_genres, genre] });
    }
  };

  if (loading) {
    return <div className="p-8 text-[#A0A0A0]">Loading...</div>;
  }

  const avgRating = prefs.watched_movies.length > 0 
    ? (prefs.watched_movies.reduce((acc, curr) => acc + curr.rating, 0) / prefs.watched_movies.length).toFixed(1)
    : "0";

  return (
    <div className="space-y-12 animate-fade-in pb-20">
      <div className="border-b border-[#2A2A2A]/40 pb-6 flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-[family-name:var(--font-cormorant)] text-gold-gradient mb-2">
            Taste Builder
          </h1>
          <p className="text-[#A0A0A0]">
            Build your movie DNA for hyper-personalised recommendations.
          </p>
        </div>
        <button 
          onClick={handleSave}
          className="px-6 py-2 rounded-xl bg-[#D4A017] text-black font-semibold hover:bg-[#E8B828] transition-colors"
        >
          💾 Save Preferences
        </button>
      </div>

      <div className="space-y-4">
        {/* 1. Languages */}
        <section className={`bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-xl transition-all ${expandedSections.languages ? 'overflow-visible' : 'overflow-hidden'}`}>
          <button 
            onClick={() => toggleSection("languages")}
            className={`w-full px-6 py-4 flex justify-between items-center text-left hover:bg-[#141414] ${expandedSections.languages ? 'rounded-t-xl' : 'rounded-xl'}`}
          >
            <h2 className="text-xl font-semibold text-[#FAFAFA] font-[family-name:var(--font-playfair)]">
              § 1. LANGUAGES
              <span className="ml-4 text-sm font-normal text-[#A0A0A0] font-sans">
                {prefs.preferred_languages.length} selected
              </span>
            </h2>
            <span className="text-[#D4A017]">{expandedSections.languages ? "▼" : "▶"}</span>
          </button>
          
          {expandedSections.languages && (
            <div className="p-6 border-t border-[#2A2A2A]/40">
              <div className="max-w-xl">
                <h3 className="text-[#FAFAFA] mb-1">Preferred Languages</h3>
                <p className="text-[#A0A0A0] text-sm mb-4">Search and add languages of films you enjoy</p>
                
                <div className="flex flex-wrap gap-2 mb-4">
                  {prefs.preferred_languages.map(lang => (
                    <span key={lang} className="px-3 py-1 bg-[#141414] border border-[#2A2A2A] rounded-full text-sm flex items-center gap-2">
                      {getLanguageName(lang)}
                      <button onClick={() => setPrefs({...prefs, preferred_languages: prefs.preferred_languages.filter(l => l !== lang)})} className="text-[#A0A0A0] hover:text-[#FAFAFA]">&times;</button>
                    </span>
                  ))}
                </div>
                
                <div className="relative">
                  <input 
                    type="text" 
                    placeholder="🔍 Search languages (e.g. English, Hindi)..." 
                    value={languageQuery}
                    onChange={(e) => {
                      setLanguageQuery(e.target.value);
                      setIsLanguageSearchOpen(true);
                    }}
                    onFocus={() => setIsLanguageSearchOpen(true)}
                    className="w-full bg-[#141414] border border-[#2A2A2A] rounded-lg px-4 py-3 text-[#FAFAFA] focus:outline-none focus:border-[#D4A017]/50"
                  />
                  {isLanguageSearchOpen && languageQuery.length > 0 && (
                    <div className="absolute top-full left-0 right-0 mt-2 bg-[#141414] border border-[#2A2A2A] rounded-xl z-50 overflow-hidden shadow-2xl max-h-60 overflow-y-auto custom-scrollbar">
                      {availableLanguages
                        .filter(l => !prefs.preferred_languages.includes(l))
                        .map(l => ({ code: l, name: getLanguageName(l) }))
                        .filter(l => l.name.toLowerCase().includes(languageQuery.toLowerCase()) || l.code.toLowerCase().includes(languageQuery.toLowerCase()))
                        .map(l => (
                          <button
                            key={l.code}
                            onClick={() => {
                              setPrefs({...prefs, preferred_languages: [...prefs.preferred_languages, l.code]});
                              setLanguageQuery("");
                              setIsLanguageSearchOpen(false);
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-[#2A2A2A]/40 text-[#FAFAFA] border-b border-[#2A2A2A]/20 last:border-0"
                          >
                            {l.name} <span className="text-[#A0A0A0] text-xs ml-2 uppercase">({l.code})</span>
                          </button>
                      ))}
                      {availableLanguages.filter(l => !prefs.preferred_languages.includes(l)).map(l => ({ code: l, name: getLanguageName(l) })).filter(l => l.name.toLowerCase().includes(languageQuery.toLowerCase()) || l.code.toLowerCase().includes(languageQuery.toLowerCase())).length === 0 && (
                        <div className="p-4 text-[#A0A0A0] text-sm text-center">No matching languages found</div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 2. Genres */}
        <section className={`bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-xl transition-all ${expandedSections.genres ? 'overflow-visible' : 'overflow-hidden'}`}>
          <button 
            onClick={() => toggleSection("genres")}
            className={`w-full px-6 py-4 flex justify-between items-center text-left hover:bg-[#141414] ${expandedSections.genres ? 'rounded-t-xl' : 'rounded-xl'}`}
          >
            <h2 className="text-xl font-semibold text-[#FAFAFA] font-[family-name:var(--font-playfair)]">
              § 2. FAVOURITE GENRES
              <span className="ml-4 text-sm font-normal text-[#A0A0A0] font-sans">
                {prefs.preferred_genres.length} selected
              </span>
            </h2>
            <span className="text-[#D4A017]">{expandedSections.genres ? "▼" : "▶"}</span>
          </button>
          
          {expandedSections.genres && (
            <div className="p-6 border-t border-[#2A2A2A]/40 flex flex-wrap gap-3">
              {availableGenres.map(g => {
                const isSelected = prefs.preferred_genres.includes(g.name);
                return (
                  <button
                    key={g.id}
                    onClick={() => toggleGenre(g.name)}
                    className={`px-4 py-2 rounded-full border transition-all ${
                      isSelected 
                        ? "bg-[#D4A017]/20 border-[#D4A017] text-[#D4A017]" 
                        : "bg-[#0A0A0A]/50 border-[#2A2A2A]/40 text-[#A0A0A0] hover:border-[#D4A017]/50"
                    }`}
                  >
                    {g.name} {isSelected && "✓"}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Watched Movies */}
        <section className={`bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-xl transition-all ${expandedSections.watched ? 'overflow-visible' : 'overflow-hidden'}`}>
          <button 
            onClick={() => toggleSection("watched")}
            className={`w-full px-6 py-4 flex justify-between items-center text-left hover:bg-[#141414] ${expandedSections.watched ? 'rounded-t-xl' : 'rounded-xl'}`}
          >
            <h2 className="text-xl font-semibold text-[#FAFAFA] font-[family-name:var(--font-playfair)]">
              § 3. MOVIES YOU'VE WATCHED
              <span className="ml-4 text-sm font-normal text-[#A0A0A0] font-sans">
                {prefs.watched_movies.length} selected
              </span>
            </h2>
            <span className="text-[#D4A017]">{expandedSections.watched ? "▼" : "▶"}</span>
          </button>
          
          {expandedSections.watched && (
            <div className="p-6 border-t border-[#2A2A2A]/40">
              <div className="relative mb-6">
                <input 
                  type="text" 
                  placeholder="🔍 Search movie title to add & rate..." 
                  value={movieQuery}
                  onChange={(e) => searchMovies(e.target.value)}
                  className="w-full bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-xl px-4 py-3 text-[#FAFAFA] focus:outline-none focus:border-[#D4A017]/50"
                />
                
                {/* Inline Search Results Grid */}
                {movieResults.length > 0 && (
                  <div className="mt-4 p-4 bg-[#141414]/50 border border-[#2A2A2A]/40 rounded-xl">
                    <h4 className="text-sm text-[#A0A0A0] mb-3">Search Results (Hover to rate & add)</h4>
                    <div className="flex gap-4 overflow-x-auto pb-4 custom-scrollbar">
                      {movieResults.filter(m => !prefs.watched_movies.find(w => w.movie_id === m.movie_id)).map(m => (
                        <div key={m.movie_id} className="relative group w-36 flex-shrink-0">
                          <div className="aspect-[2/3] rounded-lg overflow-hidden border border-[#2A2A2A]/40 bg-[#0A0A0A] relative mb-2">
                            {m.poster_path ? (
                              <img src={`https://image.tmdb.org/t/p/w200${m.poster_path}`} alt={m.title} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[#2A2A2A]">🎥</div>
                            )}
                            
                            <div className="absolute inset-0 bg-black/90 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-center items-center p-2 z-10">
                              <span className="text-xs text-[#FAFAFA] mb-3 font-medium text-center leading-tight line-clamp-2">{m.title}</span>
                              <div className="flex justify-center gap-0.5 w-full">
                                {[1,2,3,4,5].map(r => (
                                  <button 
                                    key={r}
                                    onClick={() => rateMovie(m, r)}
                                    className="text-lg p-0.5 rounded transition-colors text-[#A0A0A0] hover:text-[#D4A017] hover:scale-110"
                                  >
                                    ★
                                  </button>
                                ))}
                              </div>
                              <div className="text-[10px] text-[#A0A0A0] mt-2">Rate to add</div>
                            </div>
                          </div>
                          <div className="text-center text-xs text-[#A0A0A0] truncate px-1">
                            {m.title} <span className="text-[#A0A0A0]/50">({m.year})</span>
                          </div>
                        </div>
                      ))}
                      {movieResults.length > 0 && movieResults.filter(m => !prefs.watched_movies.find(w => w.movie_id === m.movie_id)).length === 0 && (
                        <div className="p-4 text-[#A0A0A0] text-sm flex-1 text-center">All matches are already in your Watched List</div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Watched List */}
              {prefs.watched_movies.length > 0 && (
                <div className="mt-8 border-t border-[#2A2A2A]/40 pt-6">
                  <div className="flex justify-between items-end mb-4">
                    <p className="text-sm text-[#A0A0A0]">YOUR WATCHED LIST ({prefs.watched_movies.length} movies):</p>
                    <p className="text-xs text-[var(--profile-accent)] opacity-70">Hover over posters to edit ratings</p>
                  </div>
                  <div className="flex gap-4 overflow-x-auto pb-4 custom-scrollbar">
                    {prefs.watched_movies.map(wm => (
                      <div key={wm.movie_id} className="relative group w-36 flex-shrink-0">
                        <div className="aspect-[2/3] rounded-lg overflow-hidden border border-[#2A2A2A]/40 bg-[#0A0A0A] relative mb-2">
                          {wm.poster_path ? (
                            <img src={`https://image.tmdb.org/t/p/w200${wm.poster_path}`} alt={wm.title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#2A2A2A]">🎥</div>
                          )}
                          
                          {/* Hover Overlay for Edit Rating */}
                          <div className="absolute inset-0 bg-black/90 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-center items-center p-2 z-10">
                            <span className="text-xs text-[#FAFAFA] mb-3 font-medium text-center leading-tight line-clamp-2">Edit Rating</span>
                            <div className="flex justify-center gap-0.5 w-full">
                              {[1,2,3,4,5].map(r => (
                                <button 
                                  key={r}
                                  onClick={() => updateRating(wm.movie_id, r)}
                                  className={`text-lg p-0.5 rounded transition-colors hover:scale-110 ${wm.rating >= r ? 'text-[#D4A017]' : 'text-[#4A4A4A] hover:text-[#A0A0A0]'}`}
                                >
                                  ★
                                </button>
                              ))}
                            </div>
                          </div>

                          <button 
                            onClick={() => removeWatchedMovie(wm.movie_id)}
                            className="absolute top-1 right-1 w-6 h-6 bg-black/60 rounded-full flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-sm hover:bg-red-500/80 z-20"
                          >
                            &times;
                          </button>
                        </div>
                        <div className="flex items-center justify-center gap-1 text-[#D4A017] text-sm bg-[#D4A017]/10 rounded-full py-0.5 border border-[#D4A017]/20">
                          ★ {wm.rating}/5
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 4. Directors */}
        <section className={`bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-xl transition-all ${expandedSections.directors ? 'overflow-visible' : 'overflow-hidden'}`}>
          <button 
            onClick={() => toggleSection("directors")}
            className={`w-full px-6 py-4 flex justify-between items-center text-left hover:bg-[#141414] ${expandedSections.directors ? 'rounded-t-xl' : 'rounded-xl'}`}
          >
            <h2 className="text-xl font-semibold text-[#FAFAFA] font-[family-name:var(--font-playfair)]">
              § 4. DIRECTORS
              <span className="ml-4 text-sm font-normal text-[#A0A0A0] font-sans">
                {prefs.favourite_directors.length} selected
              </span>
            </h2>
            <span className="text-[#D4A017]">{expandedSections.directors ? "▼" : "▶"}</span>
          </button>
          
          {expandedSections.directors && (
            <div className="p-6 border-t border-[#2A2A2A]/40">
              <div className="relative mb-4">
                <input 
                  type="text" 
                  placeholder="🔍 Search director name..." 
                  value={directorQuery}
                  onChange={(e) => searchPeople(e.target.value, "director")}
                  className="w-full bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-xl px-4 py-3 text-[#FAFAFA] focus:outline-none focus:border-[#D4A017]/50"
                />
                {directorResults.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-[#141414] border border-[#2A2A2A] rounded-xl z-50 overflow-hidden shadow-2xl">
                    {directorResults.map(p => (
                      <button
                        key={p.id}
                        onClick={() => addPerson(p, "director")}
                        className="w-full text-left px-4 py-3 hover:bg-[#2A2A2A]/40 text-[#FAFAFA] border-b border-[#2A2A2A]/20 last:border-0"
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {prefs.favourite_directors.map(p => (
                  <span key={p.id} className="px-3 py-1 bg-[#141414] border border-[#2A2A2A] rounded-full text-sm flex items-center gap-2">
                    {p.name}
                    <button onClick={() => removePerson(p.id, "director")} className="text-[#A0A0A0] hover:text-[#FAFAFA]">&times;</button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 5. Actors */}
        <section className={`bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-xl transition-all ${expandedSections.actors ? 'overflow-visible' : 'overflow-hidden'}`}>
          <button 
            onClick={() => toggleSection("actors")}
            className={`w-full px-6 py-4 flex justify-between items-center text-left hover:bg-[#141414] ${expandedSections.actors ? 'rounded-t-xl' : 'rounded-xl'}`}
          >
            <h2 className="text-xl font-semibold text-[#FAFAFA] font-[family-name:var(--font-playfair)]">
              § 5. ACTORS
              <span className="ml-4 text-sm font-normal text-[#A0A0A0] font-sans">
                {prefs.favourite_actors.length} selected
              </span>
            </h2>
            <span className="text-[#D4A017]">{expandedSections.actors ? "▼" : "▶"}</span>
          </button>
          
          {expandedSections.actors && (
            <div className="p-6 border-t border-[#2A2A2A]/40">
              <div className="relative mb-4">
                <input 
                  type="text" 
                  placeholder="🔍 Search actor name..." 
                  value={actorQuery}
                  onChange={(e) => searchPeople(e.target.value, "actor")}
                  className="w-full bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-xl px-4 py-3 text-[#FAFAFA] focus:outline-none focus:border-[#D4A017]/50"
                />
                {actorResults.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-2 bg-[#141414] border border-[#2A2A2A] rounded-xl z-50 overflow-hidden shadow-2xl">
                    {actorResults.map(p => (
                      <button
                        key={p.id}
                        onClick={() => addPerson(p, "actor")}
                        className="w-full text-left px-4 py-3 hover:bg-[#2A2A2A]/40 text-[#FAFAFA] border-b border-[#2A2A2A]/20 last:border-0"
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {prefs.favourite_actors.map(p => (
                  <span key={p.id} className="px-3 py-1 bg-[#141414] border border-[#2A2A2A] rounded-full text-sm flex items-center gap-2">
                    {p.name}
                    <button onClick={() => removePerson(p.id, "actor")} className="text-[#A0A0A0] hover:text-[#FAFAFA]">&times;</button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="gold-flourish"></div>

      {/* Taste Summary & Actions */}
      <section className="bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-2xl p-8 text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-[#D4A017]/5 to-transparent pointer-events-none"></div>
        <h2 className="text-xl font-semibold text-[#FAFAFA] mb-6 font-[family-name:var(--font-playfair)] relative z-10">TASTE PROFILE SUMMARY</h2>
        
        <div className="flex flex-wrap justify-center gap-4 md:gap-8 mb-8 relative z-10">
          <div className="text-center">
            <div className="text-2xl font-jetbrains text-[#D4A017] mb-1">{prefs.preferred_languages.length}</div>
            <div className="text-xs text-[#A0A0A0] uppercase tracking-wider">Languages</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-jetbrains text-[#D4A017] mb-1">{prefs.preferred_genres.length}</div>
            <div className="text-xs text-[#A0A0A0] uppercase tracking-wider">Genres</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-jetbrains text-[#D4A017] mb-1">{prefs.watched_movies.length}</div>
            <div className="text-xs text-[#A0A0A0] uppercase tracking-wider">Watched</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-jetbrains text-[#D4A017] mb-1">★ {avgRating}</div>
            <div className="text-xs text-[#A0A0A0] uppercase tracking-wider">Avg Rating</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-jetbrains text-[#D4A017] mb-1">{prefs.favourite_directors.length + prefs.favourite_actors.length}</div>
            <div className="text-xs text-[#A0A0A0] uppercase tracking-wider">People</div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row justify-center gap-4 relative z-10">
          <button 
            onClick={handleSave}
            className="px-8 py-3 rounded-xl bg-[color-mix(in_srgb,var(--profile-accent)_90%,transparent)] hover:bg-[var(--profile-accent)] text-[#0A0A0A] font-medium transition-colors"
          >
            💾 Save Profile
          </button>
          <Link 
            href="/profile/discover"
            className="px-8 py-3 rounded-xl border border-[var(--profile-accent)] text-[var(--profile-accent)] hover:bg-[color-mix(in_srgb,var(--profile-accent)_10%,transparent)] font-medium transition-colors"
          >
            ✨ Discover Movies
          </Link>
        </div>
      </section>

      {/* Save Overlays */}
      {saveStatus !== 'idle' && saveStatus !== 'error' && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex flex-col items-center justify-center transition-all">
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-8 max-w-sm w-full text-center shadow-2xl animate-fade-in">
            {saveStatus === 'saving' && (
              <>
                <div className="w-12 h-12 border-4 border-[#D4A017]/30 border-t-[#D4A017] rounded-full animate-spin mx-auto mb-4"></div>
                <h3 className="text-xl font-semibold text-[#FAFAFA] font-[family-name:var(--font-playfair)]">Saving Profile...</h3>
                <p className="text-[#A0A0A0] text-sm mt-2">Updating your cinematic DNA</p>
              </>
            )}
            {saveStatus === 'saved' && (
              <>
                <div className="w-12 h-12 bg-[#D4A017]/20 text-[#D4A017] rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
                  ✓
                </div>
                <h3 className="text-xl font-semibold text-[#FAFAFA] font-[family-name:var(--font-playfair)]">Taste Saved!</h3>
                <p className="text-[#A0A0A0] text-sm mt-2 animate-pulse">Redirecting to Discover...</p>
              </>
            )}
          </div>
        </div>
      )}
      
      {saveStatus === 'error' && (
        <div className="fixed bottom-6 right-6 bg-red-900/90 text-red-100 border border-red-700 px-6 py-4 rounded-xl shadow-2xl z-[100] animate-fade-in flex items-center gap-3">
          <span className="text-xl">⚠️</span> Failed to save Taste Profile. Please try again.
        </div>
      )}

    </div>
  );
}
