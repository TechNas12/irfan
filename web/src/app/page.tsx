"use client";

import { useEffect, useState, useRef } from "react";
import SearchBar from "@/components/SearchBar";
import MovieCarousel from "@/components/MovieCarousel";
import DiscoverFilterBar, { DiscoverFilters } from "@/components/DiscoverFilterBar";
import PersonalisedGrid from "@/components/PersonalisedGrid";
import { api } from "@/lib/api";
import { MovieCard as MovieCardType, Genre } from "@/lib/types";
import { HOMEPAGE_ROWS } from "@/lib/homepageConfig";
import { useAuth } from "@/lib/AuthContext";

/** Map icon names to SVG elements */
function getIcon(iconName?: string) {
  switch (iconName) {
    case "trending":
      return (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      );
    case "fire":
      return (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15.362 5.214A8.252 8.252 0 0112 21 8.25 8.25 0 016.038 7.048 8.287 8.287 0 009 9.6a8.983 8.983 0 013.361-6.867 8.21 8.21 0 003 2.48z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 18a3.75 3.75 0 00.495-7.467 5.99 5.99 0 00-1.925 3.546 5.974 5.974 0 01-2.133-1A3.75 3.75 0 0012 18z" />
        </svg>
      );
    case "star":
      return (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
        </svg>
      );
    default:
      return undefined;
  }
}

export default function Home() {
  const { user } = useAuth();
  const [genres, setGenres] = useState<Genre[]>([]);
  
  // Config-driven row data
  const [rowData, setRowData] = useState<Record<string, MovieCardType[]>>({});
  const [isLoadingMain, setIsLoadingMain] = useState(true);

  // Personalised data
  const [personalMovies, setPersonalMovies] = useState<MovieCardType[]>([]);
  const [isLoadingPersonal, setIsLoadingPersonal] = useState(false);

  // Filtering state
  const [isFiltering, setIsFiltering] = useState(false);
  const [filteredMovies, setFilteredMovies] = useState<MovieCardType[]>([]);
  const [isLoadingFiltered, setIsLoadingFiltered] = useState(false);
  const [queryTime, setQueryTime] = useState<number | null>(null);
  
  const filterSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Check if we navigated here with #discover hash
    if (window.location.hash === '#discover' && filterSectionRef.current) {
      setTimeout(() => {
        filterSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 500); // Give it a moment to render
    }
  }, []);

  useEffect(() => {
    if (user) {
      const fetchPersonal = async () => {
        setIsLoadingPersonal(true);
        try {
          const res = await api.getPersonalRecommendations();
          if (res.results.length > 0) {
            setPersonalMovies(res.results);
          }
        } catch (err) {
          console.error(err);
        } finally {
          setIsLoadingPersonal(false);
        }
      };
      fetchPersonal();
    } else {
      setPersonalMovies([]);
    }
  }, [user]);

  useEffect(() => {
    const fetchInitial = async () => {
      setIsLoadingMain(true);
      try {
        const genresRes = await api.getGenres();
        setGenres(genresRes);

        // Fetch all config rows in parallel
        const results = await Promise.all(
          HOMEPAGE_ROWS.map(row => api.recommend({ filters: row.filters, n: row.n }))
        );

        const data: Record<string, MovieCardType[]> = {};
        HOMEPAGE_ROWS.forEach((row, i) => {
          data[row.id] = results[i].results;
        });
        setRowData(data);
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoadingMain(false);
      }
    };
    fetchInitial();
  }, []);

  const handleFiltersChange = async (filters: DiscoverFilters) => {
    const hasActiveFilters = Object.keys(filters).some(
      (key) => filters[key as keyof DiscoverFilters] !== undefined
    );

    setIsFiltering(hasActiveFilters);

    if (hasActiveFilters) {
      setIsLoadingFiltered(true);
      try {
        const res = await api.recommend({ filters, n: 40 }); // fetch more for grid view
        setFilteredMovies(res.results);
        setQueryTime(res.query_time_ms);
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoadingFiltered(false);
      }
    } else {
      setFilteredMovies([]);
      setQueryTime(null);
    }
  };

  const handleClearFilters = () => {
    // This will trigger a re-render and re-pass the empty state via DiscoverFilterBar, 
    // but we can also just reset here. To fully sync, we should let DiscoverFilterBar 
    // handle its internal state clear, but we need a ref or event to tell it to clear.
    // Easiest is to force a re-render of DiscoverFilterBar with a key, or just rely on 
    // the user clicking clear in the bar. For the empty state button, it's a bit tricky.
    // For now, we'll just reload the page or scroll up. 
    // Wait, the prompt says PersonalisedGrid receives onClearFilters. 
    // Let's implement a hack to force clear or just reload.
    window.location.reload();
  };

  return (
    <div className="min-h-screen pb-24">
      {/* Hero Section (Compact) */}
      <section className="relative overflow-hidden bg-[#0A0A0A] pt-12 pb-16">
        {/* Background Gradients */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-[400px] bg-gradient-to-b from-[#D4A017]/10 via-[#0A0A0A]/20 to-[#0A0A0A] blur-3xl -z-10"></div>
        <div className="absolute top-0 left-0 w-64 h-64 bg-[#D4A017]/5 rounded-full blur-[100px] -z-10 animate-float"></div>
        
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center relative z-20">
          <h1 className="font-[family-name:var(--font-playfair)] text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-white mb-6 animate-fade-in-up">
            Discover Your Next <br className="md:hidden" />
            <span className="font-script text-5xl md:text-6xl lg:text-7xl text-gold-gradient inline-block mt-2 pr-8">
              Favorite Movie
            </span>
          </h1>
          
          <div className="animate-fade-in-up mt-8" style={{ animationDelay: "150ms" }}>
            <SearchBar />
          </div>
        </div>
      </section>

      {/* Inline Filter Bar */}
      <div id="discover" ref={filterSectionRef}>
        <DiscoverFilterBar 
          genres={genres} 
          onFiltersChange={handleFiltersChange}
          isLoading={isLoadingFiltered}
        />
      </div>

      {/* Main Content Area */}
      <div className="mt-8 transition-all duration-500 min-h-[50vh]">
        {isFiltering ? (
          <PersonalisedGrid 
            results={filteredMovies} 
            isLoading={isLoadingFiltered} 
            queryTime={queryTime}
            onClearFilters={handleClearFilters}
          />
        ) : (
          <div className="animate-fade-in">
            {personalMovies.length > 0 && (
              <div className="animate-fade-in-up" style={{ animationDelay: `0ms` }}>
                <MovieCarousel
                  title="✨ Personalised For You"
                  icon={getIcon("star")}
                  movies={personalMovies}
                  isLoading={isLoadingPersonal}
                />
              </div>
            )}
            {HOMEPAGE_ROWS.map((row, i) => (
              <div key={row.id} className="animate-fade-in-up" style={{ animationDelay: `${(i + (personalMovies.length > 0 ? 1 : 0)) * 100}ms` }}>
                <MovieCarousel
                  title={row.title}
                  icon={getIcon(row.icon)}
                  movies={rowData[row.id] || []}
                  isLoading={isLoadingMain}
                  // Optionally hide seeAllHref since we want to keep them on page
                  // seeAllHref={row.seeAllHref} 
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
