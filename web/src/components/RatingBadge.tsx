interface Props {
  rating: number;
}

export default function RatingBadge({ rating }: Props) {
  let colorClass = "text-green-400 bg-green-400/10 border-green-400/20";
  if (rating < 5) {
    colorClass = "text-red-400 bg-red-400/10 border-red-400/20";
  } else if (rating < 7) {
    colorClass = "text-yellow-400 bg-yellow-400/10 border-yellow-400/20";
  }

  return (
    <div
      className={`flex items-center justify-center px-2 py-1 rounded border font-jetbrains font-bold text-sm shadow-lg bg-black/80 backdrop-blur-md ${colorClass}`}
    >
      {rating > 0 ? rating.toFixed(1) : "NR"}
    </div>
  );
}
