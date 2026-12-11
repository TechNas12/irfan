"use client";

import { useEffect, useState } from "react";
import SearchBar from "@/components/SearchBar";
import MovieCarousel from "@/components/MovieCarousel";
import DiscoverFilterBar, { DiscoverFilters } from "@/components/DiscoverFilterBar";
import PersonalisedGrid from "@/components/PersonalisedGrid";
import { api } from "@/lib/api";
import { MovieCard as MovieCardType, Genre } from "@/lib/types";
import { HOMEPAGE_ROWS } from "@/lib/homepageConfig";
import { useAuth } from "@/lib/AuthContext";

export default function Browse() {
  const { user } = useAuth();
  const [genres, setGenres] = useState<Genre[]>([]);

  const [rowData, setRowData] = useState<Record<string, MovieCardType[]>>({});
  const [isLoadingMain, setIsLoadingMain] = useState(true);

  const [personalMovies, setPersonalMovies] = useState<MovieCardType[]>([]);
  const [isLoadingPersonal, setIsLoadingPersonal] = useState(false);

  const [isFiltering, setIsFiltering] = useState(false);
  const [filteredMovies, setFilteredMovies] = useState<MovieCardType[]>([]);
  const [isLoadingFiltered, setIsLoadingFiltered] = useState(false);
  const [queryTime, setQueryTime] = useState<number | null>(null);
  const [filterKey, setFilterKey] = useState(0);

  // land on #discover or a shelf once the rows have drawn
  useEffect(() => {
    if (isLoadingMain || !window.location.hash) return;
    const el = document.getElementById(window.location.hash.slice(1));
    el?.scrollIntoView({ block: "start" });
  }, [isLoadingMain]);

  useEffect(() => {
    if (!user) {
      setPersonalMovies([]);
      return;
    }
    setIsLoadingPersonal(true);
    api
      .getPersonalRecommendations(12)
      .then((res) => setPersonalMovies(res.results))
      .catch(console.error)
      .finally(() => setIsLoadingPersonal(false));
  }, [user]);

  useEffect(() => {
    (async () => {
      setIsLoadingMain(true);
      try {
        setGenres(await api.getGenres());
        const results = await Promise.all(HOMEPAGE_ROWS.map((row) => api.recommend({ filters: row.filters, n: row.n })));
        const data: Record<string, MovieCardType[]> = {};
        HOMEPAGE_ROWS.forEach((row, i) => (data[row.id] = results[i].results));
        setRowData(data);
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoadingMain(false);
      }
    })();
  }, []);

  const handleFiltersChange = async (filters: DiscoverFilters) => {
    const active = Object.values(filters).some((v) => v !== undefined);
    setIsFiltering(active);
    if (!active) {
      setFilteredMovies([]);
      setQueryTime(null);
      return;
    }
    setIsLoadingFiltered(true);
    try {
      const res = await api.recommend({ filters, n: 40 });
      setFilteredMovies(res.results);
      setQueryTime(res.query_time_ms);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingFiltered(false);
    }
  };

  const clearFilters = () => {
    setFilterKey((k) => k + 1);
    handleFiltersChange({});
  };

  return (
    <div className="app">
      <div className="wrap">
        <header className="app-head">
          <p className="eyebrow">Browse</p>
          <h1>Find a film for tonight</h1>
          <p>Search about 10,000 titles by name, or narrow the catalogue by genre, language and year.</p>
        </header>

        <div className="grid gap-8 mb-16" id="discover">
          <SearchBar />
          <DiscoverFilterBar key={filterKey} genres={genres} onFiltersChange={handleFiltersChange} isLoading={isLoadingFiltered} />
        </div>

        {isFiltering ? (
          <PersonalisedGrid results={filteredMovies} isLoading={isLoadingFiltered} queryTime={queryTime} onClearFilters={clearFilters} />
        ) : (
          <>
            {user && (personalMovies.length > 0 || isLoadingPersonal) && (
              <MovieCarousel id="for-you" title="Picked for you" line="From your ratings and your taste profile." movies={personalMovies} isLoading={isLoadingPersonal} />
            )}
            {HOMEPAGE_ROWS.map((row) => (
              <MovieCarousel key={row.id} id={row.id} title={row.title} movies={rowData[row.id] || []} isLoading={isLoadingMain} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
