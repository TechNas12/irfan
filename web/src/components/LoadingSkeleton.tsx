export default function LoadingSkeleton() {
  return (
    <div className="film" aria-hidden="true">
      <div className="film__poster skeleton"></div>
      <div className="grid gap-2">
        <div className="skeleton h-4 w-3/4 rounded"></div>
        <div className="skeleton h-3 w-1/3 rounded"></div>
      </div>
    </div>
  );
}
