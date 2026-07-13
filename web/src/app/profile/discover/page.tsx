"use client";

import { useState, useEffect, useRef } from "react";
import { api } from "@/lib/api";
import { MovieCard as MovieCardType } from "@/lib/types";
import MovieCard from "@/components/MovieCard";
import Link from "next/link";

function CustomDropdown({
  label,
  options,
  value,
  onChange,
  isPills = false,
  searchable = false,
  isMulti = false,
  onClear,
  displayFn = (val: string) => val,
}: {
  label: string;
  options: string[];
  value: string | string[];
  onChange: (val: any) => void;
  isPills?: boolean;
  searchable?: boolean;
  isMulti?: boolean;
  onClear?: () => void;
  displayFn?: (val: string) => string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery("");
    }
  }, [isOpen]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelect = (opt: string) => {
    if (isMulti) {
      if (opt === "All") {
        onChange([]);
      } else {
        const valArr = (Array.isArray(value) ? value : []) as string[];
        if (valArr.includes(opt)) {
          onChange(valArr.filter(v => v !== opt));
        } else {
          onChange([...valArr, opt]);
        }
      }
    } else {
      onChange(opt);
      setIsOpen(false);
    }
  };

  const isSelected = (opt: string) => {
    if (isMulti) {
      const valArr = (Array.isArray(value) ? value : []) as string[];
      if (opt === "All") return valArr.length === 0;
      return valArr.includes(opt);
    }
    return value === opt;
  };

  const getTriggerText = () => {
    if (isMulti) {
      const valArr = (Array.isArray(value) ? value : []) as string[];
      if (valArr.length === 0) return `All ${label}`;
      if (valArr.length === 1) return displayFn(valArr[0]);
      return `${valArr.length} ${label} Selected`;
    }
    return value === "All" ? `All ${label}` : displayFn(value as string);
  };

  return (
    <div className="relative w-full" ref={dropdownRef}>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full bg-[#141414] border border-[#2A2A2A] rounded-lg px-4 py-2.5 text-[#FAFAFA] focus:outline-none focus:border-[var(--profile-accent)]/50 flex justify-between items-center transition-all text-left"
      >
        <span className="truncate mr-2 flex-1">
          {getTriggerText()}
        </span>
        <span className={`text-[#A0A0A0] transition-transform text-xs ${isOpen ? 'rotate-180' : ''}`}>▼</span>
      </button>

      {isOpen && (
        <div className={`absolute z-50 mt-2 w-full max-h-[400px] overflow-hidden flex flex-col bg-[#141414] border border-[#2A2A2A] rounded-xl shadow-2xl p-2 animate-fade-in-up ${isPills ? 'min-w-[280px] sm:min-w-[400px] left-0 md:-left-1/2' : 'min-w-full'}`}>
          {(searchable || onClear) && (
            <div className="sticky top-0 z-10 bg-[#141414] pb-2 mb-2 border-b border-[#2A2A2A] flex gap-2">
              {searchable && (
                <input 
                  type="text" 
                  autoFocus
                  placeholder={`Search ${label.toLowerCase()}...`}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-[#0A0A0A] border border-[#2A2A2A] rounded-lg px-3 py-2 text-[#FAFAFA] text-sm focus:outline-none focus:border-[var(--profile-accent)]/50"
                />
              )}
              {onClear && (
                <button
                  onClick={(e) => { e.stopPropagation(); onClear(); }}
                  className="px-3 py-2 bg-[#2A2A2A]/50 hover:bg-[#2A2A2A] text-[#FAFAFA] text-sm rounded-lg whitespace-nowrap transition-colors"
                >
                  Clear
                </button>
              )}
            </div>
          )}
          
          {isPills ? (
            <div className="flex flex-wrap gap-2 p-1 overflow-y-auto">
              {options.filter(opt => opt === "All" || displayFn(opt).toLowerCase().includes(searchQuery.toLowerCase())).map(opt => (
                <button
                  key={opt}
                  onClick={() => handleSelect(opt)}
                  className={`px-3 py-1.5 text-sm rounded-full border transition-all ${
                    isSelected(opt)
                      ? 'bg-[var(--profile-accent)] border-[var(--profile-accent)] text-black font-medium shadow-[0_0_10px_rgba(212,160,23,0.3)]' 
                      : 'bg-[#0A0A0A] border-[#2A2A2A] text-[#A0A0A0] hover:border-[#FAFAFA] hover:text-[#FAFAFA]'
                  }`}
                >
                  {opt === "All" ? `All ${label}` : displayFn(opt)}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-1 overflow-y-auto">
              {options.filter(opt => opt === "All" || displayFn(opt).toLowerCase().includes(searchQuery.toLowerCase())).map(opt => (
                <button
                  key={opt}
                  onClick={() => handleSelect(opt)}
                  className={`px-4 py-2 text-left rounded-lg transition-all text-sm ${
                    isSelected(opt)
                      ? 'bg-[var(--profile-accent)]/10 text-[var(--profile-accent)] font-medium' 
                      : 'text-[#FAFAFA] hover:bg-[#2A2A2A]/80'
                  }`}
                >
                  {opt === "All" ? `All ${label}` : displayFn(opt)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function DiscoverFeedPage() {
  const [recommendations, setRecommendations] = useState<MovieCardType[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const RECS_PER_PAGE = 8;

  const [keywordFilter, setKeywordFilter] = useState("");
  const [genreFilter, setGenreFilter] = useState("All");
  const [languageFilter, setLanguageFilter] = useState("All");
  const [dbKeywordFilter, setDbKeywordFilter] = useState<string[]>([]);
  const [yearStartFilter, setYearStartFilter] = useState("");
  const [yearEndFilter, setYearEndFilter] = useState("");

  useEffect(() => {
    const fetchRecommendations = async () => {
      setIsLoading(true);
      try {
        const res = await api.getPersonalRecommendations(100); 
        setRecommendations(res.results);
      } catch (err) {
        console.error("Failed to fetch personal recommendations:", err);
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchRecommendations();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [keywordFilter, genreFilter, languageFilter, dbKeywordFilter, yearStartFilter, yearEndFilter]);

  const uniqueGenres = ["All", ...Array.from(new Set(recommendations.flatMap(m => m.genres))).sort()];
  const uniqueLanguages = ["All", ...Array.from(new Set(recommendations.map(m => m.original_language).filter(Boolean))).sort()];
  
  const keywordCounts: Record<string, number> = {};
  recommendations.forEach(m => {
    (m.keywords || []).forEach(k => {
      keywordCounts[k] = (keywordCounts[k] || 0) + 1;
    });
  });
  const topKeywords = Object.entries(keywordCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 100)
    .map(e => e[0]);
  const uniqueDbKeywords = ["All", ...topKeywords.sort()];

  const getLanguageName = (code: string) => {
    if (code === "All") return "All Languages";
    try {
      return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code;
    } catch (e) {
      return code;
    }
  };

  const filteredRecs = recommendations.filter(movie => {
    if (keywordFilter) {
      const q = keywordFilter.toLowerCase();
      if (!movie.title.toLowerCase().includes(q) && !movie.overview.toLowerCase().includes(q)) {
        return false;
      }
    }
    if (genreFilter !== "All" && !movie.genres.includes(genreFilter)) {
      return false;
    }
    if (languageFilter !== "All" && movie.original_language !== languageFilter) {
      return false;
    }
    if (dbKeywordFilter.length > 0) {
      const hasAny = dbKeywordFilter.some(k => movie.keywords?.includes(k));
      if (!hasAny) return false;
    }
    if (yearStartFilter && movie.year) {
      if (parseInt(movie.year) < parseInt(yearStartFilter)) return false;
    }
    if (yearEndFilter && movie.year) {
      if (parseInt(movie.year) > parseInt(yearEndFilter)) return false;
    }
    return true;
  });

  const totalPages = Math.ceil(filteredRecs.length / RECS_PER_PAGE);
  const currentRecs = filteredRecs.slice((page - 1) * RECS_PER_PAGE, page * RECS_PER_PAGE);

  const isFiltered = keywordFilter !== "" || genreFilter !== "All" || languageFilter !== "All" || dbKeywordFilter.length > 0 || yearStartFilter !== "" || yearEndFilter !== "";

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="border-b border-[#2A2A2A]/40 pb-6 flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-[family-name:var(--font-cormorant)] text-gold-gradient mb-2">
            Discover
          </h1>
          <p className="text-[#A0A0A0]">
            Personalised recommendations tailored exactly to your taste profile.
          </p>
        </div>
        <Link 
          href="/profile/preferences"
          className="text-[var(--profile-accent)] hover:text-[#FAFAFA] text-sm flex items-center gap-1 transition-colors bg-[color-mix(in_srgb,var(--profile-accent)_10%,transparent)] px-3 py-1.5 rounded-full"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
          Edit Taste Builder
        </Link>
      </div>

      {/* Filters */}
      {!isLoading && recommendations.length > 0 && (
        <div className="flex flex-col md:flex-row flex-wrap gap-4 bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 p-4 rounded-xl">
          <div className="flex-1 min-w-[200px]">
            <input 
              type="text" 
              placeholder="🔍 Search titles or keywords..." 
              value={keywordFilter}
              onChange={(e) => setKeywordFilter(e.target.value)}
              className="w-full bg-[#141414] border border-[#2A2A2A] rounded-lg px-4 py-2.5 text-[#FAFAFA] focus:outline-none focus:border-[var(--profile-accent)]/50"
            />
          </div>
          <div className="w-full md:w-40 relative">
            <CustomDropdown 
              label="Genres"
              options={uniqueGenres as string[]}
              value={genreFilter}
              onChange={setGenreFilter}
            />
          </div>
          <div className="w-full md:w-40 relative">
            <CustomDropdown 
              label="Keywords"
              options={uniqueDbKeywords as string[]}
              value={dbKeywordFilter}
              onChange={setDbKeywordFilter}
              isPills={true}
              searchable={true}
              isMulti={true}
              onClear={dbKeywordFilter.length > 0 ? () => setDbKeywordFilter([]) : undefined}
            />
          </div>
          <div className="w-full md:w-40 relative">
            <CustomDropdown 
              label="Languages"
              options={uniqueLanguages as string[]}
              value={languageFilter}
              onChange={setLanguageFilter}
              displayFn={getLanguageName}
            />
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto">
            <input 
              type="number" 
              placeholder="From YYYY"
              min="1900"
              max="2030"
              value={yearStartFilter}
              onChange={(e) => setYearStartFilter(e.target.value)}
              className="w-full md:w-28 bg-[#141414] border border-[#2A2A2A] rounded-lg px-3 py-2.5 text-[#FAFAFA] text-sm focus:outline-none focus:border-[var(--profile-accent)]/50"
            />
            <span className="text-[#A0A0A0]">-</span>
            <input 
              type="number" 
              placeholder="To YYYY"
              min="1900"
              max="2030"
              value={yearEndFilter}
              onChange={(e) => setYearEndFilter(e.target.value)}
              className="w-full md:w-28 bg-[#141414] border border-[#2A2A2A] rounded-lg px-3 py-2.5 text-[#FAFAFA] text-sm focus:outline-none focus:border-[var(--profile-accent)]/50"
            />
          </div>
          {isFiltered && (
            <div className="flex items-center ml-auto">
              <button 
                onClick={() => {
                  setKeywordFilter("");
                  setGenreFilter("All");
                  setLanguageFilter("All");
                  setDbKeywordFilter([]);
                  setYearStartFilter("");
                  setYearEndFilter("");
                }}
                className="px-4 py-2.5 rounded-lg text-sm font-medium text-red-400 hover:text-red-300 hover:bg-red-400/10 transition-all whitespace-nowrap"
              >
                Clear All Filters
              </button>
            </div>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20 min-h-[400px]">
          <div className="relative w-20 h-20 mb-6">
            <div className="absolute inset-0 border-4 border-[#2A2A2A] rounded-full"></div>
            <div className="absolute inset-0 border-4 border-[var(--profile-accent)] rounded-full border-t-transparent animate-spin"></div>
          </div>
          <h2 className="text-xl font-[family-name:var(--font-cormorant)] text-[#FAFAFA] mb-2">Analyzing Taste Profile</h2>
          <p className="text-[#A0A0A0] text-sm animate-pulse">Generating your personalized feed...</p>
        </div>
      ) : filteredRecs.length > 0 ? (
        <div className="space-y-6 animate-fade-in">
          {/* Carousel-like Controls */}
          <div className="flex justify-between items-end">
            <h2 className="text-xl font-[family-name:var(--font-cormorant)] text-gold-gradient">
              Top Matches For You <span className="text-[#A0A0A0] text-sm font-sans ml-2">({filteredRecs.length})</span>
            </h2>
            <div className="flex items-center gap-3">
              <button 
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="w-10 h-10 flex items-center justify-center rounded-full border border-[#2A2A2A] bg-[#0A0A0A] text-[#FAFAFA] hover:bg-[var(--profile-accent)] hover:text-black hover:border-[var(--profile-accent)] disabled:opacity-30 disabled:hover:bg-[#0A0A0A] disabled:hover:text-[#FAFAFA] disabled:hover:border-[#2A2A2A] transition-all"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <span className="text-sm text-[#A0A0A0] font-mono min-w-[3rem] text-center">
                {page} / {Math.max(1, totalPages)}
              </span>
              <button 
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="w-10 h-10 flex items-center justify-center rounded-full border border-[#2A2A2A] bg-[#0A0A0A] text-[#FAFAFA] hover:bg-[var(--profile-accent)] hover:text-black hover:border-[var(--profile-accent)] disabled:opacity-30 disabled:hover:bg-[#0A0A0A] disabled:hover:text-[#FAFAFA] disabled:hover:border-[#2A2A2A] transition-all"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 md:gap-6 min-h-[500px]">
            {currentRecs.map((movie, index) => (
              <div
                key={movie.movie_id}
                className="animate-fade-in-up"
                style={{ animationDelay: `${index * 20}ms` }}
              >
                <MovieCard movie={movie} />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="text-center py-24 bg-[#0A0A0A]/50 border border-[#2A2A2A]/40 rounded-2xl">
          <div className="text-4xl mb-4">🔍</div>
          <h3 className="text-xl text-[#FAFAFA] font-medium mb-2">No matching movies found</h3>
          <p className="text-[#A0A0A0] max-w-md mx-auto mb-6">
            Try adjusting your filters to see more recommendations from your Taste Profile.
          </p>
          <button 
            onClick={() => {
              setKeywordFilter("");
              setGenreFilter("All");
              setLanguageFilter("All");
              setDbKeywordFilter([]);
              setYearStartFilter("");
              setYearEndFilter("");
            }}
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-[var(--profile-accent)] text-[#0A0A0A] font-medium hover:bg-[color-mix(in_srgb,var(--profile-accent)_80%,white)] transition-colors"
          >
            Clear Filters
          </button>
        </div>
      )}
    </div>
  );
}
