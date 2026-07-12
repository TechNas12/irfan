export default function LoadingSkeleton() {
  return (
    <div className="flex flex-col h-full bg-[#141414] border border-[#2A2A2A]/50 rounded-lg overflow-hidden">
      <div
        className="aspect-[2/3] w-full"
        style={{
          background: 'linear-gradient(90deg, #1C1C1C 25%, #2A2A2A 37%, #1C1C1C 63%)',
          backgroundSize: '200% 100%',
          animation: 'skeleton-gold 1.8s ease-in-out infinite',
        }}
      ></div>
      <div className="p-3">
        <div
          className="h-4 rounded w-3/4 mb-2.5"
          style={{
            background: 'linear-gradient(90deg, #1C1C1C 25%, rgba(212,160,23,0.08) 37%, #1C1C1C 63%)',
            backgroundSize: '200% 100%',
            animation: 'skeleton-gold 1.8s ease-in-out infinite 0.2s',
          }}
        ></div>
        <div
          className="h-3 rounded w-1/4"
          style={{
            background: 'linear-gradient(90deg, #1C1C1C 25%, rgba(212,160,23,0.06) 37%, #1C1C1C 63%)',
            backgroundSize: '200% 100%',
            animation: 'skeleton-gold 1.8s ease-in-out infinite 0.4s',
          }}
        ></div>
      </div>
    </div>
  );
}
