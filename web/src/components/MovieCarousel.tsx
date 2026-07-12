"use client";

import { MovieCard as MovieCardType } from "@/lib/types";
import MovieCard from "./MovieCard";
import LoadingSkeleton from "./LoadingSkeleton";
import { useRef, useEffect } from "react";
import Link from "next/link";

interface Props {
  title: string;
  icon?: React.ReactNode;
  movies: MovieCardType[];
  isLoading: boolean;
  seeAllHref?: string;
}

export default function MovieCarousel({ title, icon, movies, isLoading, seeAllHref }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: "left" | "right") => {
    if (scrollRef.current) {
      const scrollAmount = scrollRef.current.clientWidth * 0.8;
      scrollRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth"
      });
    }
  };

  // Horizontal scroll on mouse wheel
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

  if (!isLoading && movies.length === 0) {
    return null;
  }

  return (
    <div className="mb-12 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* Row Header */}
      <div className="flex items-end justify-between mb-5">
        <h2 className="font-[family-name:var(--font-playfair)] text-xl md:text-2xl font-bold text-[#FAFAFA] flex items-center gap-3">
          {icon && <span className="text-[#D4A017]">{icon}</span>}
          {title}
        </h2>
        {seeAllHref && (
          <Link href={seeAllHref} className="text-sm font-semibold text-[#A0A0A0] hover:text-[#D4A017] transition-colors flex items-center gap-1 group/link">
            See All 
            <svg className="w-4 h-4 transform group-hover/link:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        )}
      </div>

      {/* Carousel Container */}
      <div className="relative group/carousel">
        {/* Left arrow */}
        <button 
          onClick={() => scroll("left")}
          className="absolute left-0 top-0 bottom-0 w-10 z-40 bg-gradient-to-r from-[#0A0A0A] to-transparent opacity-0 group-hover/carousel:opacity-100 transition-opacity flex items-center justify-center -ml-4"
          aria-label="Scroll left"
        >
          <div className="w-9 h-9 rounded-full bg-[#1C1C1C]/90 backdrop-blur-sm border border-[#2A2A2A] flex items-center justify-center text-white hover:bg-[#2A2A2A] hover:text-[#D4A017] hover:scale-110 transition-all shadow-lg cursor-pointer">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </div>
        </button>

        {/* Scrollable track */}
        <div 
          ref={scrollRef}
          className="flex overflow-x-auto gap-4 pb-4 scroll-smooth snap-x snap-mandatory"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {isLoading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="w-[160px] sm:w-[200px] md:w-[220px] shrink-0 snap-start animate-fade-in" style={{ animationDelay: `${i * 60}ms` }}>
                <LoadingSkeleton />
              </div>
            ))
          ) : (
            movies.map((movie, i) => (
              <div key={movie.movie_id} className="w-[160px] sm:w-[200px] md:w-[220px] shrink-0 snap-start animate-fade-in-up" style={{ animationDelay: `${i * 40}ms` }}>
                <MovieCard movie={movie} priority={i < 4} />
              </div>
            ))
          )}
        </div>

        {/* Right arrow */}
        <button 
          onClick={() => scroll("right")}
          className="absolute right-0 top-0 bottom-0 w-10 z-40 bg-gradient-to-l from-[#0A0A0A] to-transparent opacity-0 group-hover/carousel:opacity-100 transition-opacity flex items-center justify-center -mr-4"
          aria-label="Scroll right"
        >
          <div className="w-9 h-9 rounded-full bg-[#1C1C1C]/90 backdrop-blur-sm border border-[#2A2A2A] flex items-center justify-center text-white hover:bg-[#2A2A2A] hover:text-[#D4A017] hover:scale-110 transition-all shadow-lg cursor-pointer">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </div>
        </button>
      </div>
      
      <style dangerouslySetInnerHTML={{__html: `
        .no-scrollbar::-webkit-scrollbar,
        [style*="scrollbar-width"]::-webkit-scrollbar {
          display: none;
        }
      `}} />
    </div>
  );
}
