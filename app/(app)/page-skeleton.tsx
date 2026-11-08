// Grey outline shown the instant a page is clicked, while its data streams in.
export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="overflow-hidden rounded border border-line bg-panel">
      <div className="h-10 border-t-2 border-t-accent bg-panel-head" />
      <div className="grid gap-3 p-4">
        {[60, 85, 70, 90, 50].map((w, i) => (
          <div key={i} className="h-4 animate-pulse rounded bg-canvas" style={{ width: `${w}%` }} />
        ))}
      </div>
    </div>
  );
}
