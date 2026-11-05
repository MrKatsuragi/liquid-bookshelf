"use client";
import { useDelayed } from '@/lib/ui/use-delayed';

// The page's layout in placeholder blocks while the library loads: toolbar, feed card and a
// grid of book cards. Shown only after a second, so fast loads go straight to the library.
export function LibrarySkeleton({ label, cards = 8 }) {
  const shown = useDelayed(true);
  if (!shown) return <div className="library-skeleton is-waiting" aria-busy="true" aria-label={label} />;
  return (
    <div className="library-skeleton" role="status" aria-busy="true" aria-label={label}>
      <div className="skeleton-toolbar">
        <span className="skeleton-block skeleton-square" />
        <span className="skeleton-block skeleton-search" />
        <span className="skeleton-block skeleton-pill" />
        <span className="skeleton-block skeleton-pill" />
      </div>
      <div className="skeleton-feed">
        <div className="skeleton-feed-copy">
          <span className="skeleton-block skeleton-line short" />
          <span className="skeleton-block skeleton-line title" />
          <span className="skeleton-block skeleton-line" />
          <span className="skeleton-block skeleton-line medium" />
          <span className="skeleton-block skeleton-chip" />
        </div>
        <span className="skeleton-block skeleton-cover" />
      </div>
      <div className="skeleton-grid">
        {Array.from({ length: cards }, (_, index) => (
          <div className="skeleton-card" key={index}>
            <span className="skeleton-block skeleton-card-cover" />
            <div>
              <span className="skeleton-block skeleton-line title" />
              <span className="skeleton-block skeleton-line medium" />
              <span className="skeleton-block skeleton-chip" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
