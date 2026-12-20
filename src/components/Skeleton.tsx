/** Placeholder cards that gently pulse while results load, so the page never sits empty. */
export function SkeletonCards({ n = 4, label = 'Loading' }: { n?: number; label?: string }) {
  return (
    <div className="skeleton-grid" role="status" aria-label={label}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="skeleton-card" style={{ animationDelay: `${i * 0.12}s` }}>
          <span className="sk-img" />
          <span className="sk-line" />
          <span className="sk-line short" />
        </div>
      ))}
    </div>
  );
}
