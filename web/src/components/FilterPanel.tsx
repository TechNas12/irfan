"use client";

import { useState } from "react";

const GENRES = [
  "Action", "Adventure", "Animation", "Comedy", "Crime", "Documentary",
  "Drama", "Family", "Fantasy", "History", "Horror", "Music",
  "Mystery", "Romance", "Science Fiction", "Thriller", "War", "Western"
];

const LANGUAGES = [
  { code: "", label: "Any Language" },
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi" },
  { code: "ko", label: "Korean" },
  { code: "ja", label: "Japanese" },
  { code: "fr", label: "French" },
  { code: "es", label: "Spanish" },
];

interface FilterProps {
  onApplyFilters: (filters: {
    genres?: string[];
    language?: string;
    year_from?: number;
    year_to?: number;
  }) => void;
  isLoading: boolean;
}

export default function FilterPanel({ onApplyFilters, isLoading }: FilterProps) {
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [language, setLanguage] = useState("");
  const [yearFrom, setYearFrom] = useState<string>("");
  const [yearTo, setYearTo] = useState<string>("");

  const toggleGenre = (genre: string) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const handleApply = () => {
    onApplyFilters({
      genres: selectedGenres.length > 0 ? selectedGenres : undefined,
      language: language || undefined,
      year_from: yearFrom ? parseInt(yearFrom) : undefined,
      year_to: yearTo ? parseInt(yearTo) : undefined,
    });
  };

  return (
    <div className="glass-card rounded-xl p-6 shadow-xl sticky top-24">
      <h3 className="font-[family-name:var(--font-playfair)] text-xl font-bold text-[#FAFAFA] mb-6 flex items-center gap-3">
        <svg className="w-5 h-5 text-[#D4A017]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
        </svg>
        Preferences
      </h3>

      <div className="space-y-6">
        {/* Language */}
        <div>
          <label className="block text-sm font-[family-name:var(--font-cormorant)] font-semibold tracking-widest uppercase text-[#A0A0A0] mb-2">Original Language</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="w-full bg-[#1C1C1C] border border-[#2A2A2A] text-[#FAFAFA] font-[family-name:var(--font-cormorant)] rounded-lg p-3 focus:border-[#D4A017]/50 focus:shadow-[0_0_15px_rgba(212,160,23,0.1)] outline-none transition-all duration-300 cursor-pointer"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </div>

        {/* Release Year */}
        <div>
          <label className="block text-sm font-[family-name:var(--font-cormorant)] font-semibold tracking-widest uppercase text-[#A0A0A0] mb-2">Release Year</label>
          <div className="flex items-center gap-3">
            <input
              type="number"
              placeholder="From"
              value={yearFrom}
              onChange={(e) => setYearFrom(e.target.value)}
              className="w-full bg-[#1C1C1C] border border-[#2A2A2A] text-[#FAFAFA] font-jetbrains text-sm rounded-lg p-3 focus:border-[#D4A017]/50 focus:shadow-[0_0_15px_rgba(212,160,23,0.1)] outline-none transition-all duration-300 placeholder-[#A0A0A0]/30"
            />
            <span className="text-[#D4A017]/40 text-lg">—</span>
            <input
              type="number"
              placeholder="To"
              value={yearTo}
              onChange={(e) => setYearTo(e.target.value)}
              className="w-full bg-[#1C1C1C] border border-[#2A2A2A] text-[#FAFAFA] font-jetbrains text-sm rounded-lg p-3 focus:border-[#D4A017]/50 focus:shadow-[0_0_15px_rgba(212,160,23,0.1)] outline-none transition-all duration-300 placeholder-[#A0A0A0]/30"
            />
          </div>
        </div>

        {/* Genres */}
        <div>
          <label className="block text-sm font-[family-name:var(--font-cormorant)] font-semibold tracking-widest uppercase text-[#A0A0A0] mb-3">Genres</label>
          <div className="flex flex-wrap gap-2">
            {GENRES.map((genre) => (
              <button
                key={genre}
                onClick={() => toggleGenre(genre)}
                className={`px-3 py-1.5 rounded-full text-xs font-[family-name:var(--font-cormorant)] font-semibold tracking-wide transition-all duration-200 cursor-pointer ${
                  selectedGenres.includes(genre)
                    ? "bg-[#D4A017] text-[#0A0A0A] shadow-[0_0_15px_rgba(212,160,23,0.4)] border border-[#D4A017]"
                    : "bg-[#1C1C1C] text-[#A0A0A0] border border-[#2A2A2A] hover:bg-[#2A2A2A] hover:text-[#FAFAFA] hover:border-[#D4A017]/30"
                }`}
              >
                {genre}
              </button>
            ))}
          </div>
        </div>

        {/* Divider */}
        <div className="gold-flourish py-2">
          <svg className="w-4 h-4 text-[#D4A017]/40" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z"/>
          </svg>
        </div>

        {/* Apply Button */}
        <button
          onClick={handleApply}
          disabled={isLoading}
          className="w-full bg-gradient-to-r from-[#D4A017] via-[#E8B828] to-[#D4A017] bg-[length:200%_100%] hover:bg-right text-[#0A0A0A] font-[family-name:var(--font-playfair)] font-bold py-3.5 px-4 rounded-xl shadow-[0_0_25px_rgba(212,160,23,0.25)] transition-all duration-500 disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center gap-2 cursor-pointer tracking-wide"
        >
          {isLoading ? (
            <div className="animate-spin rounded-full h-5 w-5 border-2 border-[#0A0A0A] border-t-transparent"></div>
          ) : (
            "Discover Movies"
          )}
        </button>
      </div>
    </div>
  );
}
