"use client";

import { useState, useRef, useEffect } from "react";
import { Genre } from "@/lib/types";

const LANGUAGES = [
  { code: "", label: "Any Language" },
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

export default function DiscoverFilterBar({ genres, onFiltersChange, isLoading }: Props) {
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [language, setLanguage] = useState("");
  const [yearFrom, setYearFrom] = useState<string>("");
  const [yearTo, setYearTo] = useState<string>("");
  const scrollRef = useRef<HTMLDivElement>(null);
  
  // Track applied state
  const [appliedFilters, setAppliedFilters] = useState<DiscoverFilters>({});

  const toggleGenre = (genreName: string) => {
    setSelectedGenres((prev) =>
      prev.includes(genreName) ? prev.filter((g) => g !== genreName) : [...prev, genreName]
    );
  };

  const handleApply = () => {
    const filters: DiscoverFilters = {
      genres: selectedGenres.length > 0 ? selectedGenres : undefined,
      language: language || undefined,
      year_from: yearFrom ? parseInt(yearFrom) : undefined,
      year_to: yearTo ? parseInt(yearTo) : undefined,
    };
    setAppliedFilters(filters);
    onFiltersChange(filters);
  };

  const handleClear = () => {
    setSelectedGenres([]);
    setLanguage("");
    setYearFrom("");
    setYearTo("");
    setAppliedFilters({});
    onFiltersChange({});
  };

  const removeFilter = (type: "genre" | "language" | "year", value?: string) => {
    let newSelectedGenres = [...selectedGenres];
    let newLanguage = language;
    let newYearFrom = yearFrom;
    let newYearTo = yearTo;

    if (type === "genre" && value) {
      newSelectedGenres = newSelectedGenres.filter((g) => g !== value);
      setSelectedGenres(newSelectedGenres);
    } else if (type === "language") {
      newLanguage = "";
      setLanguage("");
    } else if (type === "year") {
      newYearFrom = "";
      newYearTo = "";
      setYearFrom("");
      setYearTo("");
    }

    const filters: DiscoverFilters = {
      genres: newSelectedGenres.length > 0 ? newSelectedGenres : undefined,
      language: newLanguage || undefined,
      year_from: newYearFrom ? parseInt(newYearFrom) : undefined,
      year_to: newYearTo ? parseInt(newYearTo) : undefined,
    };
    
    setAppliedFilters(filters);
    onFiltersChange(filters);
  };

  const scroll = (direction: "left" | "right") => {
    if (scrollRef.current) {
      const scrollAmount = 300;
      scrollRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth"
      });
    }
  };

  // Horizontal scroll on mouse wheel for genres
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.deltaY !== 0) {
        e.preventDefault();
        el.scrollBy({ left: e.deltaY * 2, behavior: "smooth" });
      }
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  const hasActiveFilters = Object.keys(appliedFilters).some(
    (key) => appliedFilters[key as keyof DiscoverFilters] !== undefined
  );

  return (
    <div className="sticky top-20 z-40 bg-[#0A0A0A]/95 backdrop-blur-xl border-b border-[#2A2A2A]/50 shadow-2xl transition-all animate-slide-down pb-4 pt-2">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Main Filter Row */}
        <div className="flex flex-col lg:flex-row gap-4 items-center mb-4">
          
          {/* Genre Chips (Scrollable) */}
          <div className="relative group w-full lg:flex-1 overflow-hidden flex items-center">
             {/* Left fade/button */}
            <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-[#0A0A0A] to-transparent z-10 flex items-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
              <button 
                onClick={() => scroll("left")}
                className="pointer-events-auto w-8 h-8 rounded-full bg-[#1C1C1C] border border-[#2A2A2A] text-white flex items-center justify-center hover:bg-[#2A2A2A] hover:text-[#D4A017] transition-all shadow-md"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
            </div>

            <div 
              ref={scrollRef}
              className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth w-full px-4 lg:px-0"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {genres.map(genre => (
                <button
                  key={genre.id}
                  onClick={() => toggleGenre(genre.name)}
                  className={`shrink-0 px-4 py-2 rounded-full text-sm font-[family-name:var(--font-cormorant)] font-semibold tracking-wide transition-all duration-300 cursor-pointer ${
                    selectedGenres.includes(genre.name)
                      ? "bg-[#D4A017] text-[#0A0A0A] shadow-[0_0_15px_rgba(212,160,23,0.4)] border border-[#D4A017]"
                      : "bg-[#1C1C1C] text-[#A0A0A0] border border-[#2A2A2A] hover:bg-[#2A2A2A] hover:text-[#FAFAFA] hover:border-[#D4A017]/30"
                  }`}
                >
                  {genre.name}
                </button>
              ))}
            </div>

            {/* Right fade/button */}
            <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-[#0A0A0A] to-transparent z-10 flex items-center justify-end opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
              <button 
                onClick={() => scroll("right")}
                className="pointer-events-auto w-8 h-8 rounded-full bg-[#1C1C1C] border border-[#2A2A2A] text-white flex items-center justify-center hover:bg-[#2A2A2A] hover:text-[#D4A017] transition-all shadow-md"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          </div>

          {/* Controls: Language, Year, Apply */}
          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto shrink-0 justify-between lg:justify-end px-4 lg:px-0">
            
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-[#1C1C1C] border border-[#2A2A2A] text-[#FAFAFA] font-[family-name:var(--font-cormorant)] text-sm rounded-lg py-2 px-3 focus:border-[#D4A017]/50 outline-none transition-all cursor-pointer h-[42px]"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2 bg-[#1C1C1C] border border-[#2A2A2A] rounded-lg px-2 h-[42px] focus-within:border-[#D4A017]/50 transition-all">
              <input
                type="number"
                placeholder="Year From"
                value={yearFrom}
                onChange={(e) => setYearFrom(e.target.value)}
                className="w-20 bg-transparent text-[#FAFAFA] font-jetbrains text-xs text-center outline-none placeholder-[#A0A0A0]/40"
              />
              <span className="text-[#D4A017]/40">—</span>
              <input
                type="number"
                placeholder="To"
                value={yearTo}
                onChange={(e) => setYearTo(e.target.value)}
                className="w-20 bg-transparent text-[#FAFAFA] font-jetbrains text-xs text-center outline-none placeholder-[#A0A0A0]/40"
              />
            </div>

            <div className="flex items-center gap-2">
              {(selectedGenres.length > 0 || language || yearFrom || yearTo) && (
                <button
                  onClick={handleClear}
                  className="px-4 h-[42px] rounded-lg text-sm font-semibold text-[#A0A0A0] hover:text-white hover:bg-[#2A2A2A] transition-all cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                onClick={handleApply}
                disabled={isLoading}
                className="px-6 h-[42px] bg-gradient-to-r from-[#D4A017] via-[#E8B828] to-[#D4A017] bg-[length:200%_100%] hover:bg-right text-[#0A0A0A] font-[family-name:var(--font-playfair)] font-bold rounded-lg shadow-[0_0_15px_rgba(212,160,23,0.3)] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-[#0A0A0A] border-t-transparent"></div>
                ) : (
                  "Apply"
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Active Filter Pills */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#2A2A2A]/30 mx-4 lg:mx-0">
            <span className="text-xs font-semibold text-[#A0A0A0] uppercase tracking-wider mr-2">Active Filters:</span>
            
            {appliedFilters.genres?.map(genre => (
              <span key={genre} className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#141414] border border-[#D4A017]/30 text-xs font-medium text-[#FAFAFA]">
                {genre}
                <button onClick={() => removeFilter("genre", genre)} className="text-[#A0A0A0] hover:text-red-400 transition-colors cursor-pointer">
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </span>
            ))}
            
            {appliedFilters.language && (
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#141414] border border-[#D4A017]/30 text-xs font-medium text-[#FAFAFA]">
                Lang: {LANGUAGES.find(l => l.code === appliedFilters.language)?.label}
                <button onClick={() => removeFilter("language")} className="text-[#A0A0A0] hover:text-red-400 transition-colors cursor-pointer">
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </span>
            )}
            
            {(appliedFilters.year_from || appliedFilters.year_to) && (
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#141414] border border-[#D4A017]/30 text-xs font-medium text-[#FAFAFA]">
                Year: {appliedFilters.year_from || 'Any'} - {appliedFilters.year_to || 'Any'}
                <button onClick={() => removeFilter("year")} className="text-[#A0A0A0] hover:text-red-400 transition-colors cursor-pointer">
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </span>
            )}
          </div>
        )}

      </div>

      {/* Hide scrollbar styles inline */}
      <style dangerouslySetInnerHTML={{__html: `
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
      `}} />
    </div>
  );
}
