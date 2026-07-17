"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/lib/api";
import { UserPreferences, MovieCard as MovieCardType } from "@/lib/types";
import MovieCard from "@/components/MovieCard";
import Link from "next/link";

// ── InfoBlock (same style as database page / auth page) ──────────────
const InfoBlock = ({ children, title }: { children: React.ReactNode; title?: string }) => (
  <div className="w-full bg-[#111111]/80 backdrop-blur-xl border border-[#2A2A2A]/50 rounded-2xl shadow-2xl overflow-hidden relative">
    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-[var(--profile-accent)] to-transparent opacity-50"></div>
    <div className="p-6 md:p-8">
      {title && <h2 className="text-xl font-[family-name:var(--font-cormorant)] text-[#FAFAFA] mb-6">{title}</h2>}
      {children}
    </div>
  </div>
);

// ── Stat Card ────────────────────────────────────────────────────────
const StatCard = ({ icon, value, label, accent }: { icon: React.ReactNode; value: string | number; label: string; accent?: boolean }) => (
  <div className="bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-xl p-5 flex flex-col items-center text-center gap-3 group hover:border-[var(--profile-accent)]/30 transition-all">
    <div className="w-10 h-10 rounded-lg bg-[color-mix(in_srgb,var(--profile-accent)_10%,transparent)] flex items-center justify-center text-[var(--profile-accent)] group-hover:scale-110 transition-transform">
      {icon}
    </div>
    <span className={`text-2xl font-jetbrains ${accent ? "text-[var(--profile-accent)]" : "text-[#FAFAFA]"}`}>
      {value}
    </span>
    <span className="text-xs text-[#A0A0A0] uppercase tracking-wider">{label}</span>
  </div>
);

// ── Completeness step ────────────────────────────────────────────────
interface Step {
  label: string;
  done: boolean;
  href: string;
  tip: string;
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English", hi: "Hindi", ko: "Korean", ja: "Japanese",
  fr: "French", es: "Spanish", ta: "Tamil", te: "Telugu",
  de: "German", it: "Italian", pt: "Portuguese", ru: "Russian",
  zh: "Chinese", ar: "Arabic", tr: "Turkish", pl: "Polish",
  nl: "Dutch", sv: "Swedish", da: "Danish", fi: "Finnish",
  no: "Norwegian", th: "Thai", id: "Indonesian", ms: "Malay",
  vi: "Vietnamese", uk: "Ukrainian", cs: "Czech", el: "Greek",
  he: "Hebrew", hu: "Hungarian", ro: "Romanian", sk: "Slovak",
  bg: "Bulgarian", hr: "Croatian", sr: "Serbian", sl: "Slovenian",
  lt: "Lithuanian", lv: "Latvian", et: "Estonian",
  cn: "Chinese", tl: "Tagalog", ml: "Malayalam", kn: "Kannada",
  bn: "Bengali", mr: "Marathi", gu: "Gujarati", pa: "Punjabi",
};

function getLanguageName(code: string): string {
  if (LANGUAGE_NAMES[code]) return LANGUAGE_NAMES[code];
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) || code;
  } catch {
    return code;
  }
}

export default function ProfileOverviewPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<"dashboard" | "recommendations">("dashboard");
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [topPicks, setTopPicks] = useState<MovieCardType[]>([]);
  const [loading, setLoading] = useState(true);
  const [picksLoading, setPicksLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const loadData = async () => {
      try {
        const p = await api.getPreferences();
        setPrefs(p);
      } catch (err) {
        console.error("Failed to load preferences:", err);
      } finally {
        setLoading(false);
      }
    };

    const loadPicks = async () => {
      try {
        const res = await api.getPersonalRecommendations(4);
        setTopPicks(res.results);
      } catch (err) {
        console.error("Failed to load picks:", err);
      } finally {
        setPicksLoading(false);
      }
    };

    loadData();
    loadPicks();
  }, [user]);

  if (!user) return null;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <div className="w-12 h-12 border-2 border-[var(--profile-accent)] border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-[#A0A0A0] text-sm animate-pulse">Loading your profile...</p>
      </div>
    );
  }

  // ── Derived data ──────────────────────────────────────────────────
  const watched = prefs?.watched_movies || [];
  const languages = prefs?.preferred_languages || [];
  const genres = prefs?.preferred_genres || [];
  const directors = prefs?.favourite_directors || [];
  const actors = prefs?.favourite_actors || [];
  const avgRating = watched.length > 0
    ? (watched.reduce((acc, m) => acc + m.rating, 0) / watched.length).toFixed(1)
    : "—";

  // ── Completeness ──────────────────────────────────────────────────
  const steps: Step[] = [
    { label: "Select preferred languages", done: languages.length > 0, href: "/profile/preferences", tip: "Tell us what languages you watch" },
    { label: "Pick favourite genres", done: genres.length > 0, href: "/profile/preferences", tip: "Select at least one genre you enjoy" },
    { label: "Rate 5+ movies", done: watched.length >= 5, href: "/profile/preferences", tip: `${watched.length}/5 movies rated` },
    { label: "Add a favourite director", done: directors.length > 0, href: "/profile/preferences", tip: "e.g. Christopher Nolan, Bong Joon-ho" },
    { label: "Add a favourite actor", done: actors.length > 0, href: "/profile/preferences", tip: "e.g. Leonardo DiCaprio, Park Seo-joon" },
  ];
  const completedCount = steps.filter(s => s.done).length;
  const completionPct = Math.round((completedCount / steps.length) * 100);

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <div className="border-b border-[#2A2A2A]/40 pb-6">
        <h1 className="text-3xl font-[family-name:var(--font-cormorant)] text-gold-gradient mb-2">
          Overview
        </h1>
        <p className="text-[#A0A0A0]">
          Welcome back, {user.username}. Here's a summary of your Irfan profile.
        </p>
      </div>

      {/* Tabs Control */}
      <div className="flex items-center gap-4 border-b border-[#2A2A2A]/40 pb-px">
        <button
          onClick={() => setActiveTab("dashboard")}
          className={`pb-3 text-sm font-medium transition-colors duration-200 border-b-2 ${
            activeTab === "dashboard"
              ? "border-[var(--profile-accent)] text-[var(--profile-accent)]"
              : "border-transparent text-[#A0A0A0] hover:text-[#FAFAFA]"
          }`}
        >
          Dashboard
        </button>
        <button
          onClick={() => setActiveTab("recommendations")}
          className={`pb-3 text-sm font-medium transition-colors duration-200 border-b-2 ${
            activeTab === "recommendations"
              ? "border-[var(--profile-accent)] text-[var(--profile-accent)]"
              : "border-transparent text-[#A0A0A0] hover:text-[#FAFAFA]"
          }`}
        >
          Recommendations
        </button>
      </div>

      {activeTab === "dashboard" && (
        <div className="space-y-8 animate-fade-in pt-4">
          {/* ── 1. Quick Stats Dashboard ─────────────────────────────── */}
      <InfoBlock title="Quick Stats">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <StatCard
            icon={<FilmIcon />}
            value={watched.length}
            label="Movies Rated"
          />
          <StatCard
            icon={<StarIcon />}
            value={avgRating}
            label="Avg Rating"
            accent
          />
          <StatCard
            icon={<LanguageIcon />}
            value={languages.length}
            label="Languages"
          />
          <StatCard
            icon={<MaskIcon />}
            value={genres.length}
            label="Genres"
          />
          <StatCard
            icon={<DirectorIcon />}
            value={directors.length}
            label="Directors"
          />
          <StatCard
            icon={<ActorIcon />}
            value={actors.length}
            label="Actors"
          />
        </div>
      </InfoBlock>

      {/* ── 2. Taste Profile Summary ─────────────────────────────── */}
      <InfoBlock title="Taste Profile">
        {(languages.length > 0 || genres.length > 0 || directors.length > 0 || actors.length > 0) ? (
          <div className="space-y-5">
            {/* Languages */}
            {languages.length > 0 && (
              <div>
                <p className="text-xs text-[#A0A0A0] uppercase tracking-wider mb-2">Languages</p>
                <div className="flex flex-wrap gap-2">
                  {languages.map(lang => (
                    <span key={lang} className="px-3 py-1 rounded-full text-sm bg-[var(--profile-accent)]/10 border border-[var(--profile-accent)]/25 text-[var(--profile-accent)]">
                      {getLanguageName(lang)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Genres */}
            {genres.length > 0 && (
              <div>
                <p className="text-xs text-[#A0A0A0] uppercase tracking-wider mb-2">Genres</p>
                <div className="flex flex-wrap gap-2">
                  {genres.map(g => (
                    <span key={g} className="px-3 py-1 rounded-full text-sm bg-[#0A0A0A] border border-[#2A2A2A] text-[#FAFAFA]">
                      {g}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Directors */}
            {directors.length > 0 && (
              <div>
                <p className="text-xs text-[#A0A0A0] uppercase tracking-wider mb-2">Favourite Directors</p>
                <div className="flex flex-wrap gap-2">
                  {directors.map(d => (
                    <span key={d.id} className="px-3 py-1 rounded-full text-sm bg-[#0A0A0A] border border-[#2A2A2A] text-[#FAFAFA]">
                      {d.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Actors */}
            {actors.length > 0 && (
              <div>
                <p className="text-xs text-[#A0A0A0] uppercase tracking-wider mb-2">Favourite Actors</p>
                <div className="flex flex-wrap gap-2">
                  {actors.map(a => (
                    <span key={a.id} className="px-3 py-1 rounded-full text-sm bg-[#0A0A0A] border border-[#2A2A2A] text-[#FAFAFA]">
                      {a.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Recently rated movies */}
            {watched.length > 0 && (
              <div>
                <p className="text-xs text-[#A0A0A0] uppercase tracking-wider mb-3">Recently Rated</p>
                <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: 'none' }}>
                  {watched.slice(0, 8).map(wm => (
                    <Link key={wm.movie_id} href={`/movie/${wm.movie_id}`} className="flex-shrink-0 group">
                      <div className="w-20 aspect-[2/3] rounded-lg overflow-hidden border border-[#2A2A2A]/40 bg-[#0A0A0A] relative group-hover:border-[var(--profile-accent)]/50 transition-all">
                        {wm.poster_path ? (
                          <img src={`https://image.tmdb.org/t/p/w200${wm.poster_path}`} alt={wm.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#2A2A2A] text-xl">🎥</div>
                        )}
                        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 to-transparent p-1">
                          <div className="flex items-center justify-center gap-0.5 text-[var(--profile-accent)] text-xs font-medium">
                            ★ {wm.rating}
                          </div>
                        </div>
                      </div>
                      <p className="text-[10px] text-[#A0A0A0] text-center mt-1 truncate w-20">{wm.title}</p>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2">
              <Link
                href="/profile/preferences"
                className="inline-flex items-center gap-2 text-sm text-[var(--profile-accent)] hover:text-[#FAFAFA] transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                Edit in Taste Builder
              </Link>
            </div>
          </div>
        ) : (
          <div className="text-center py-6">
            <div className="w-14 h-14 rounded-full bg-[color-mix(in_srgb,var(--profile-accent)_15%,transparent)] flex items-center justify-center mx-auto mb-4 text-[var(--profile-accent)]">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
            </div>
            <h3 className="text-[#FAFAFA] font-medium mb-2">No taste profile yet</h3>
            <p className="text-[#A0A0A0] text-sm mb-4 max-w-md mx-auto">
              Head over to the Taste Builder to set up your preferences and get personalised recommendations.
            </p>
            <Link
              href="/profile/preferences"
              className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-[var(--profile-accent)] text-[#0A0A0A] font-medium hover:opacity-90 transition-all"
            >
              Get Started
            </Link>
          </div>
        )}
      </InfoBlock>
        </div>
      )}

      {activeTab === "recommendations" && (
        <div className="space-y-8 animate-fade-in pt-4">
          {/* ── 3. Profile Completeness ──────────────────────────────── */}
      <InfoBlock title="Profile Completeness">
        <div className="space-y-5">
          {/* Progress bar */}
          <div className="flex items-center gap-4">
            <div className="flex-1 h-3 bg-[#141414] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700 ease-out"
                style={{
                  width: `${completionPct}%`,
                  background: completionPct === 100
                    ? "linear-gradient(90deg, #10B981, #34D399)"
                    : "linear-gradient(90deg, var(--profile-accent), color-mix(in srgb, var(--profile-accent) 70%, white))"
                }}
              />
            </div>
            <span className={`text-lg font-jetbrains font-semibold ${completionPct === 100 ? "text-emerald-400" : "text-[var(--profile-accent)]"}`}>
              {completionPct}%
            </span>
          </div>

          {/* Steps */}
          <div className="space-y-3">
            {steps.map((step, i) => (
              <Link key={i} href={step.href} className="flex items-center gap-3 group">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 border transition-all ${
                  step.done
                    ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-400"
                    : "bg-[#141414] border-[#2A2A2A] text-[#4A4A4A] group-hover:border-[var(--profile-accent)]/50 group-hover:text-[var(--profile-accent)]"
                }`}>
                  {step.done ? (
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                  ) : (
                    <span className="text-[10px] font-jetbrains">{i + 1}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm ${step.done ? "text-[#A0A0A0] line-through" : "text-[#FAFAFA] group-hover:text-[var(--profile-accent)]"} transition-colors`}>
                    {step.label}
                  </p>
                  {!step.done && (
                    <p className="text-xs text-[#A0A0A0]/60 mt-0.5">{step.tip}</p>
                  )}
                </div>
                {!step.done && (
                  <svg className="w-4 h-4 text-[#2A2A2A] group-hover:text-[var(--profile-accent)] transition-colors flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                )}
              </Link>
            ))}
          </div>

          {completionPct === 100 && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm">
              <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              <span>Your taste profile is complete! Recommendations are fully personalised.</span>
            </div>
          )}
        </div>
      </InfoBlock>

      {/* ── 4. Top Personalised Picks ────────────────────────────── */}
      <InfoBlock title="Top Picks For You">
        {picksLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-8 h-8 border-2 border-[var(--profile-accent)] border-t-transparent rounded-full animate-spin"></div>
            <span className="ml-3 text-[#A0A0A0] text-sm animate-pulse">Generating recommendations...</span>
          </div>
        ) : topPicks.length > 0 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {topPicks.map((movie, i) => (
                <div key={movie.movie_id} className="animate-fade-in-up" style={{ animationDelay: `${i * 50}ms` }}>
                  <MovieCard movie={movie} />
                </div>
              ))}
            </div>
            <div className="pt-2 text-center">
              <Link
                href="/profile/discover"
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg border border-[var(--profile-accent)]/40 text-[var(--profile-accent)] text-sm font-medium hover:bg-[var(--profile-accent)]/10 transition-all"
              >
                See All Recommendations
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" /></svg>
              </Link>
            </div>
          </div>
        ) : (
          <div className="text-center py-8">
            <div className="text-3xl mb-3">🎬</div>
            <h3 className="text-[#FAFAFA] font-medium mb-2">No recommendations yet</h3>
            <p className="text-[#A0A0A0] text-sm mb-4 max-w-sm mx-auto">
              Complete your Taste Profile to unlock personalised movie recommendations.
            </p>
            <Link
              href="/profile/preferences"
              className="inline-flex items-center justify-center px-5 py-2 rounded-lg bg-[var(--profile-accent)] text-[#0A0A0A] font-medium text-sm hover:opacity-90 transition-all"
            >
              Build Taste Profile
            </Link>
          </div>
        )}
      </InfoBlock>
        </div>
      )}
    </div>
  );
}

// ── SVG Icons ────────────────────────────────────────────────────────
const FilmIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18"></rect><line x1="7" y1="2" x2="7" y2="22"></line><line x1="17" y1="2" x2="17" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line><line x1="2" y1="7" x2="7" y2="7"></line><line x1="2" y1="17" x2="7" y2="17"></line><line x1="17" y1="17" x2="22" y2="17"></line><line x1="17" y1="7" x2="22" y2="7"></line></svg>
);
const StarIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
);
const LanguageIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
);
const MaskIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4c-5.5 0-10 4.5-10 10s4.5 10 10 10 10-4.5 10-10S17.5 4 12 4z"></path><circle cx="9" cy="11" r="1.5"></circle><circle cx="15" cy="11" r="1.5"></circle><path d="M9 16c1.5-1 4.5-1 6 0"></path></svg>
);
const DirectorIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
);
const ActorIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
);
