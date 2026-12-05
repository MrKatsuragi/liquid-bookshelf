"use client";
import { useDelayed } from '@/lib/ui/use-delayed';

// The page's layout in placeholder blocks while the library loads, shown only after a second so
// fast loads go straight to the library. Computers: the real sidebar class with soft blocks
// inside; phones: the top bar (logo, search, filters) and the bottom
// bar. Both: the feed card and a grid of book cards.
export function LibrarySkeleton({ label, cards = 8 }) {
  const shown = useDelayed(true);
  if (!shown) return <div className="library-skeleton is-waiting" aria-busy="true" aria-label={label} />;
  return (
    <div className="library-skeleton" role="status" aria-busy="true" aria-label={label}>
      <aside className="desk-sidebar skeleton-side" aria-hidden="true">
        <span className="skeleton-block skeleton-brand" />
        <span className="skeleton-block skeleton-desk-search" />
        {[0, 1, 2, 3, 4].map((index) => <span key={index} className="desk-nav-item"><span className="skeleton-block skeleton-nav-icon" /><span className="skeleton-block skeleton-nav-label" /></span>)}
      </aside>
      <div className="skeleton-toolbar">
        <span className="skeleton-block skeleton-square" />
        <span className="skeleton-block skeleton-search" />
        <span className="skeleton-block skeleton-square" />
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
      <div className="mobile-tabbar skeleton-tabbar" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((index) => <span key={index} className="skeleton-block skeleton-tab" />)}
      </div>
    </div>
  );
}
