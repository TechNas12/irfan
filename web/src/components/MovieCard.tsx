import { MovieCard as MovieCardType } from "@/lib/types";
import Link from "next/link";

interface Props {
  movie: MovieCardType;
  priority?: boolean;
}

/** Compute a smart tag based on movie data */
function getSmartTag(movie: MovieCardType): { label: string; color: string } | null {
  const currentYear = new Date().getFullYear();
  const movieYear = parseInt(movie.year);

  // 1. Top Tier Rating
  if (movie.vote_average >= 8.5) {
    return { label: "Masterpiece", color: "text-yellow-300 bg-yellow-400/20 border-yellow-400/30 font-bold" };
  }
  if (movie.vote_average >= 8.0) {
    return { label: "Critically Acclaimed", color: "text-amber-300 bg-amber-300/10 border-amber-300/20" };
  }
  
  // 2. Freshness (Note: We only have 'year' from the API, so we use currentYear instead of exact months)
  if (movieYear >= currentYear) {
    return { label: "Newly Added", color: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20" };
  }
  
  // 3. Good Rating (User requested > 6)
  if (movie.vote_average > 6.0) {
    return { label: "Highly Rated", color: "text-sky-400 bg-sky-400/10 border-sky-400/20" };
  }
  
  // 4. Eras
  if (movieYear <= 1980) {
    return { label: "Golden Age", color: "text-pink-400 bg-pink-400/10 border-pink-400/20" };
  }
  if (movieYear <= 2000) {
    return { label: "Classic", color: "text-purple-400 bg-purple-400/10 border-purple-400/20" };
  }
  
  // 5. Special Cases
  if (movie.vote_average === 0) {
    return { label: "Unrated", color: "text-[#A0A0A0] bg-[#2A2A2A]/40 border-[#2A2A2A]" };
  }
  
  return null;
}

/** Render filled/half/empty stars for a 0–10 rating */
function StarRating({ rating }: { rating: number }) {
  const stars = rating / 2; // convert 0-10 → 0-5
  const fullStars = Math.floor(stars);
  const hasHalf = stars - fullStars >= 0.25 && stars - fullStars < 0.75;
  const emptyStars = 5 - fullStars - (hasHalf ? 1 : 0);

  return (
    <div className="flex items-center gap-[2px]" title={`${rating.toFixed(1)} / 10`}>
      {Array.from({ length: fullStars }).map((_, i) => (
        <svg key={`f${i}`} className="w-3 h-3 text-[#D4A017]" viewBox="0 0 20 20" fill="currentColor">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
      {hasHalf && (
        <svg className="w-3 h-3 text-[#D4A017]" viewBox="0 0 20 20">
          <defs>
            <linearGradient id="halfGrad">
              <stop offset="50%" stopColor="currentColor" />
              <stop offset="50%" stopColor="#3a3a3a" />
            </linearGradient>
          </defs>
          <path fill="url(#halfGrad)" d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      )}
      {Array.from({ length: emptyStars }).map((_, i) => (
        <svg key={`e${i}`} className="w-3 h-3 text-[#3a3a3a]" viewBox="0 0 20 20" fill="currentColor">
          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
        </svg>
      ))}
      <span className="font-jetbrains text-[10px] text-[#A0A0A0] ml-1">{rating.toFixed(1)}</span>
    </div>
  );
}

export default function MovieCard({ movie, priority = false }: Props) {
  const imageUrl = movie.poster_path
    ? `https://image.tmdb.org/t/p/w342${movie.poster_path}`
    : null;

  const tag = getSmartTag(movie);
  const topGenres = movie.genres?.slice(0, 2) || [];

  return (
    <div className="relative w-full z-0 group/card">
      {/* Invisible placeholder — locks grid cell size */}
      <div className="w-full aspect-[2/3] invisible"></div>
      <div className="w-full h-[84px] invisible"></div>

      {/* Visual card — absolutely positioned, never changes height */}
      <div className="absolute top-0 left-0 w-full rounded-lg overflow-hidden bg-[#141414] border border-[#2A2A2A]/50 transition-all duration-300 group-hover/card:z-50 group-hover/card:scale-110 group-hover/card:shadow-[0_16px_48px_rgba(0,0,0,0.85)] group-hover/card:border-[#D4A017]/30 origin-center">
        <Link href={`/movie/${movie.movie_id}`} className="block cursor-pointer">

          {/* Poster */}
          <div className="relative aspect-[2/3] w-full bg-[#1C1C1C] overflow-hidden">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={movie.title}
                className="w-full h-full object-cover"
                loading={priority ? "eager" : "lazy"}
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#1C1C1C] to-[#0A0A0A] flex items-center justify-center p-4 text-center">
                <span className="text-[#A0A0A0] font-display italic">{movie.title}</span>
              </div>
            )}

            {/* Smart Tag */}
            {tag && (
              <div className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide border backdrop-blur-md bg-black/60 shadow-lg ${tag.color}`}>
                {tag.label}
              </div>
            )}
          </div>

          {/* Bottom info — always visible, fixed height, never changes */}
          <div className="p-3 h-[84px] flex flex-col">
            <h3 className="font-display font-semibold text-[#FAFAFA] text-sm line-clamp-1 mb-1.5">{movie.title}</h3>

            <div className="flex items-center gap-2 mt-auto">
              {movie.vote_average > 0 && <StarRating rating={movie.vote_average} />}
            </div>

            <div className="flex items-center justify-between mt-1.5">
              <span className="text-[10px] font-jetbrains text-[#D4A017]">{movie.year}</span>
              {topGenres.length > 0 && (
                <span className="text-[10px] text-[#A0A0A0]/60 truncate ml-2 min-w-0">
                  {topGenres.join(" · ")}
                </span>
              )}
            </div>
          </div>
        </Link>
      </div>
    </div>
  );
}