// Shown the moment a profile is opened, while the server loads it. It is built from the profile
// page's own layout classes (top bar, banner, header, counts, favourites), with soft blocks in
// place of the content, so on every screen size it has the shape of the page that replaces it.
export default function ProfileLoading() {
  return (
    <main className="reader-profile-page profile-loading" role="status" aria-busy="true" aria-label="Loading profile">
      <header className="profile-topbar has-viewer">
        <div className="profile-topbar-side"><span className="skeleton-block profile-loading-button wide" /></div>
        <span className="brand-button profile-brand"><span className="app-logo"><img src="/liquid-bookshelf-icon.png" alt="" /></span><span className="profile-brand-name">Liquid Bookshelf</span></span>
        <div className="profile-topbar-side end"><span className="skeleton-block profile-loading-button" /></div>
      </header>
      <div className="profile-banner skeleton-block" />
      <div className="profile-head">
        <span className="profile-head-avatar skeleton-block profile-loading-avatar" />
        <div className="profile-name-row">
          <span className="skeleton-block profile-loading-name" />
          <span className="skeleton-block profile-loading-pill" />
          <span className="skeleton-block profile-loading-dot" />
        </div>
        <div className="profile-head-main">
          <span className="skeleton-block skeleton-line" />
          <span className="skeleton-block skeleton-line medium" />
          <span className="skeleton-block skeleton-line short" />
        </div>
        <dl className="profile-stats">
          {Array.from({ length: 4 }, (_, index) => <div key={index}><dd><span className="skeleton-block profile-loading-count" /></dd><dt><span className="skeleton-block profile-loading-label" /></dt></div>)}
        </dl>
      </div>
      <section className="profile-section">
        <span className="profile-rule"><span className="skeleton-block profile-loading-label" /></span>
        <ul className="profile-favorites">
          {Array.from({ length: 8 }, (_, index) => <li key={index}><span className="skeleton-block profile-loading-cover" /></li>)}
        </ul>
      </section>
    </main>
  );
}
