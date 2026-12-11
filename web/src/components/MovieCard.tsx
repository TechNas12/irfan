import { MovieCard as MovieCardType } from "@/lib/types";
import Link from "next/link";

interface Props {
  movie: MovieCardType;
  priority?: boolean;
}

/** One quiet word about the film, from its rating and year */
function smartTag(movie: MovieCardType): string | null {
  const year = parseInt(movie.year);
  if (movie.vote_average >= 8.5) return "Masterpiece";
  if (movie.vote_average >= 8.0) return "Acclaimed";
  if (year >= new Date().getFullYear()) return "New";
  if (year && year <= 1980) return "Golden age";
  return null;
}

export default function MovieCard({ movie, priority = false }: Props) {
  const poster = movie.poster_path ? `https://image.tmdb.org/t/p/w342${movie.poster_path}` : null;
  const tag = smartTag(movie);
  const genre = movie.genres?.[0];

  return (
    <Link href={`/movie/${movie.movie_id}`} className="film">
      <div className="film__poster">
        {poster ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={poster} alt={`Poster of ${movie.title}`} loading={priority ? "eager" : "lazy"} />
        ) : (
          <span className="film__none">{movie.title}</span>
        )}
      </div>
      <div>
        <h3 className="film__title">{movie.title}</h3>
        <p className="film__meta">
          <span>{movie.year}</span>
          {genre && <span>· {genre}</span>}
          {movie.vote_average > 0 && <span className="film__score">· ★ {movie.vote_average.toFixed(1)}</span>}
          {tag && <span className="film__tag">· {tag}</span>}
        </p>
      </div>
    </Link>
  );
}
