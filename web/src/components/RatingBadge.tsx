export default function RatingBadge({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-baseline gap-1 font-sans font-medium text-ink" title="TMDB rating out of 10">
      <span className="text-brand" aria-hidden="true">★</span>
      <span className="text-2xl tabular-nums">{rating > 0 ? rating.toFixed(1) : "Not rated"}</span>
      {rating > 0 && <span className="text-sm text-muted font-sans">/ 10</span>}
    </span>
  );
}
