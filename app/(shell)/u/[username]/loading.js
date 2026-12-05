// Shown the moment a profile is opened, while the server loads it. It is built from the profile
// page's own layout classes (banner, header, counts, favourites row), with soft blocks in place
// of the content, so on every screen size it has the shape of the page that replaces it.
export default function ProfileLoading() {
  return (
    <main className="reader-profile-page profile-loading" role="status" aria-busy="true" aria-label="Loading profile">
      <div className="profile-hero"><div className="profile-banner" /></div>
      <div className="profile-head">
        <span className="profile-head-avatar" />
        <div className="profile-head-text">
          <span className="skeleton-block profile-loading-name" />
          <span className="skeleton-block profile-loading-line" />
        </div>
      </div>
      <div className="profile-stats" />
      <section className="profile-row">
        <div className="profile-row-head"><span className="skeleton-block profile-loading-line" /></div>
        <ul className="profile-strip">
          {Array.from({ length: 6 }, (_, index) => <li key={index} className="profile-book"><span className="skeleton-block profile-loading-cover" /></li>)}
        </ul>
      </section>
    </main>
  );
}
