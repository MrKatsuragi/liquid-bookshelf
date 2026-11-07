// Shown the moment a profile is opened, while the server loads it: the page's layout as soft
// blocks (top bar, banner, picture, name, counts, favourites), so a tap is answered at once.
export default function ProfileLoading() {
  return (
    <main className="reader-profile-page profile-loading" role="status" aria-busy="true" aria-label="Loading profile">
      <div className="profile-topbar profile-loading-bar">
        <span className="skeleton-block skeleton-square" />
        <span className="profile-brand"><span className="app-logo"><img src="/liquid-bookshelf-icon.png" alt="" /></span></span>
        <span className="skeleton-block skeleton-square profile-loading-end" />
      </div>
      <span className="skeleton-block profile-loading-banner" />
      <div className="profile-loading-head">
        <span className="skeleton-block profile-loading-avatar" />
        <div>
          <span className="skeleton-block skeleton-line title" />
          <span className="skeleton-block skeleton-line" />
          <span className="skeleton-block skeleton-line medium" />
        </div>
      </div>
      <div className="profile-loading-covers">
        {Array.from({ length: 8 }, (_, index) => <span key={index} className="skeleton-block" />)}
      </div>
    </main>
  );
}
