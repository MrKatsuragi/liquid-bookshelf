'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  Edit3,
  Grid2X2,
  ImageIcon,
  Library,
  LogIn,
  LogOut,
  MoreVertical,
  Plus,
  Rows3,
  Search,
  Trash2,
  UserCircle,
  UserRound,
  X,
} from 'lucide-react';
import { createSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabase/browser';

const supabase = createSupabaseBrowserClient();
const baseTabs = [
  { id: 'all', name: 'All', kind: 'system' },
  { id: 'lent', name: 'Lent', kind: 'system' },
  { id: 'borrowed', name: 'Borrowed', kind: 'system' },
  { id: 'library', name: 'My Library', kind: 'system' },
];
const emptyDraft = {
  id: null,
  title: '',
  author: '',
  cover_url: '',
  status: 'owned',
  lent_to: '',
  tags: '',
  metadataTags: [],
};
const sortOptions = [
  ['recent', 'Recently added'],
  ['title-asc', 'Title A-Z'],
  ['title-desc', 'Title Z-A'],
  ['author-asc', 'Author A-Z'],
  ['author-desc', 'Author Z-A'],
];
const viewOptions = [
  ['list', Rows3, 'List'],
  ['medium', Grid2X2, 'Grid'],
  ['cover', ImageIcon, 'Covers'],
];

export default function BookshelfApp() {
  const [session, setSession] = useState(null);
  const [books, setBooks] = useState([]);
  const [tags, setTags] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeTab, setActiveTab] = useState('all');
  const [sortBy, setSortBy] = useState('recent');
  const [searchText, setSearchText] = useState('');
  const [bookLookup, setBookLookup] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [draft, setDraft] = useState(emptyDraft);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authMode, setAuthMode] = useState('signup');
  const [username, setUsername] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [modal, setModal] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [viewMode, setViewMode] = useState('medium');
  const [profileImage, setProfileImage] = useState('');
  const lookupTimer = useRef(null);
  const lookupAbort = useRef(null);
  const lookupCache = useRef(new Map());

  const configured = isSupabaseConfigured();
  const preferenceKey = session?.user?.id ? `liquid-bookshelf:${session.user.id}` : 'liquid-bookshelf:guest';

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (nextSession?.user) {
        const guestPrefs = JSON.parse(localStorage.getItem('liquid-bookshelf:guest') || '{}');
        const userKey = `liquid-bookshelf:${nextSession.user.id}`;
        const userPrefs = JSON.parse(localStorage.getItem(userKey) || '{}');
        localStorage.setItem(userKey, JSON.stringify({ ...guestPrefs, ...userPrefs }));
      }
      if (event === 'SIGNED_OUT' || !nextSession) {
        resetSignedOutState();
      }
      setSession(nextSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem(preferenceKey) || '{}');
    if (saved.viewMode) setViewMode(saved.viewMode);
    setProfileImage(session?.user ? saved.profileImage || '' : '');
    setUsername(session?.user ? saved.username || '' : '');
  }, [preferenceKey]);

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem(preferenceKey) || '{}');
    localStorage.setItem(preferenceKey, JSON.stringify({ ...saved, viewMode }));
  }, [preferenceKey, viewMode]);

  useEffect(() => {
    if (!session?.user) {
      setBooks([]);
      setTags([]);
      setCategories([]);
      resetSignedOutState();
      return;
    }
    refreshLibrary();
  }, [session]);

  useEffect(() => {
    window.clearTimeout(lookupTimer.current);
    lookupAbort.current?.abort();
    if (!modal || bookLookup.trim().length < 3) {
      setSuggestions([]);
      setLookupLoading(false);
      return;
    }

    lookupTimer.current = window.setTimeout(async () => {
      const query = bookLookup.trim();
      const cacheKey = normalizeSearchText(query);
      const cached = lookupCache.current.get(cacheKey);
      if (cached) {
        setSuggestions(cached);
        setLookupLoading(false);
        return;
      }

      const controller = new AbortController();
      lookupAbort.current = controller;
      setLookupLoading(true);
      try {
        const response = await fetch(`/api/book-search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Book search failed');
        lookupCache.current.set(cacheKey, data.results || []);
        setSuggestions(data.results || []);
      } catch (error) {
        if (error.name === 'AbortError') return;
        setSuggestions([]);
        setNotice(`${error.message}. You can still type the details manually.`);
      } finally {
        if (!controller.signal.aborted) setLookupLoading(false);
      }
    }, 280);
  }, [bookLookup, modal]);

  useEffect(() => {
    function closeMenus(event) {
      if (!event.target.closest?.('.book-menu')) setOpenMenuId(null);
    }
    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        if (document.querySelector('.confirm-dialog')) return;
        setOpenMenuId(null);
        if (modal) setModal(null);
      }
    }
    document.addEventListener('pointerdown', closeMenus);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeMenus);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [modal]);

  async function refreshLibrary() {
    if (!supabase || !session?.user) return;
    setLoading(true);

    const [booksResult, tagsResult, categoriesResult] = await Promise.all([
      supabase
        .from('books')
        .select('*, book_tags(tags(*)), book_categories(categories(*))')
        .order('created_at', { ascending: false }),
      supabase.from('tags').select('*').order('name'),
      supabase.from('categories').select('*').order('sort_order').order('name'),
    ]);

    setLoading(false);
    const error = booksResult.error || tagsResult.error || categoriesResult.error;
    if (error) {
      setNotice(error.message);
      return;
    }

    setBooks(
      booksResult.data.map((book) => ({
        ...book,
        tags: book.book_tags.map((row) => row.tags).filter(Boolean),
        categories: book.book_categories.map((row) => row.categories).filter(Boolean),
      })),
    );
    setTags(tagsResult.data);
    setCategories(categoriesResult.data);
  }

  async function signIn(event) {
    event.preventDefault();
    if (!supabase) return;
    if (!email || !password) {
      setNotice('Enter your email and password to sign in.');
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setNotice(error ? error.message : 'Signed in.');
  }

  async function signUp(event) {
    event.preventDefault();
    if (!supabase || !email || !password) {
      setNotice('Enter an email and password to create your account.');
      return;
    }
    if (!username.trim()) {
      setNotice('Choose a username before signing up.');
      return;
    }
    if (password !== confirmPassword) {
      setNotice('Password and Confirm Password must match.');
      return;
    }

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setNotice(error ? error.message : 'Account created. Check your email if Supabase asks you to confirm it.');
  }

  function useUploadedProfileImage(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice('Choose an image file for the profile picture.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setProfileImage(String(reader.result));
    reader.readAsDataURL(file);
  }

  function resetSignedOutState() {
    setModal(null);
    setOpenMenuId(null);
    setProfileImage('');
    setUsername('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setAuthMode('signup');
    setBookLookup('');
    setSuggestions([]);
    setDraft(emptyDraft);
    setNotice('');
  }

  function saveProfileChanges(nextProfile) {
    setUsername(nextProfile.username);
    setProfileImage(nextProfile.profileImage);
    const saved = JSON.parse(localStorage.getItem(preferenceKey) || '{}');
    localStorage.setItem(preferenceKey, JSON.stringify({ ...saved, ...nextProfile, viewMode }));
    setNotice('Profile changes saved.');
  }

  function openAddBook() {
    setModal('add');
    setDraft(emptyDraft);
    setBookLookup('');
    setSuggestions([]);
    setOpenMenuId(null);
  }

  function openEditBook(book) {
    setModal('edit');
    setDraft({
      id: book.id,
      title: book.title,
      author: book.author,
      cover_url: book.cover_url || '',
      status: book.status,
      lent_to: book.lent_to || '',
      tags: book.tags.filter((tag) => !isMetadataTag(tag.name)).map((tag) => tag.name).join(', '),
      metadataTags: book.tags.filter((tag) => isMetadataTag(tag.name)).map((tag) => tag.name.replace(/^meta:/i, '')),
    });
    setBookLookup(book.title);
    setSuggestions([]);
    setOpenMenuId(null);
  }

  function closeBookModal() {
    setModal(null);
    setDraft(emptyDraft);
    setBookLookup('');
    setSuggestions([]);
  }

  function useSuggestion(book) {
    setDraft((current) => ({
      ...current,
      title: book.title,
      author: book.author,
      cover_url: book.cover_url,
      metadataTags: book.metadataTags || [],
    }));
    setBookLookup(book.title);
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      setNotice(error.message);
      return;
    }
    resetSignedOutState();
    setSession(null);
  }

  async function saveBook(event) {
    event.preventDefault();
    if (!session?.user) {
      setNotice('Sign in first so this can save privately to Supabase.');
      return;
    }
    if (!draft.title.trim()) {
      setNotice('Add a book title first.');
      return;
    }
    if (draft.status === 'lent' && !draft.lent_to.trim()) {
      setNotice('Lent books need the name of the person who has it.');
      return;
    }

    const payload = {
      user_id: session.user.id,
      title: draft.title.trim(),
      author: draft.author.trim() || 'Unknown author',
      cover_url: draft.cover_url.trim() || null,
      status: draft.status,
      lent_to: draft.status === 'lent' ? draft.lent_to.trim() : null,
    };

    const { data: book, error } = draft.id
      ? await supabase.from('books').update(payload).eq('id', draft.id).select().single()
      : await supabase.from('books').insert(payload).select().single();

    if (error) {
      setNotice(error.message);
      return;
    }

    try {
      await syncBookTags(book.id, draft.tags);
    } catch (syncError) {
      setNotice(syncError.message);
      return;
    }

    closeBookModal();
    setNotice(draft.id ? 'Book updated.' : 'Book added.');
    await refreshLibrary();
  }

  async function syncBookTags(bookId, rawTags) {
    const names = [
      ...new Set([
        ...rawTags.split(',').map((tag) => tag.trim()).filter(Boolean),
        ...draft.metadataTags.map((tag) => `meta:${tag}`).filter(Boolean),
      ]),
    ];
    await supabase.from('book_tags').delete().eq('book_id', bookId);
    if (names.length === 0) return;

    const tagRows = [];
    for (const name of names) {
      const existing = tags.find((tag) => normalizeSearchText(tag.name) === normalizeSearchText(name));
      if (existing) {
        tagRows.push(existing);
        continue;
      }
      const { data, error } = await supabase
        .from('tags')
        .insert({ user_id: session.user.id, name })
        .select()
        .single();
      if (error) throw error;
      tagRows.push(data);
    }

    const { error } = await supabase
      .from('book_tags')
      .insert(tagRows.map((tag) => ({ book_id: bookId, tag_id: tag.id })));
    if (error) throw error;
  }

  async function updateBookStatus(book, status) {
    let lentTo = null;
    if (status === 'lent') {
      lentTo = window.prompt('Who did you lend it to?', book.lent_to || '');
      if (!lentTo?.trim()) return;
    }

    const { error } = await supabase
      .from('books')
      .update({ status, lent_to: status === 'lent' ? lentTo.trim() : null })
      .eq('id', book.id);
    if (error) {
      setNotice(error.message);
      return;
    }
    setOpenMenuId(null);
    await refreshLibrary();
  }

  async function deleteBook(bookId) {
    setOpenMenuId(null);
    if (!window.confirm('Delete this book from your library?')) return;
    const { error } = await supabase.from('books').delete().eq('id', bookId);
    if (error) {
      setNotice(error.message);
      return;
    }
    setOpenMenuId(null);
    await refreshLibrary();
  }

  const allTabs = baseTabs;

  const visibleBooks = useMemo(() => {
    const needle = normalizeSearchText(searchText);
    const filtered = books.filter((book) => {
      const searchableText = [
        book.title,
        book.author,
        ...book.tags.map((tag) => tag.name.replace(/^meta:/i, '')),
        ...book.categories.map((category) => category.name),
      ].join(' ');
      const matchesSearch =
        !needle ||
        normalizeSearchText(searchableText).includes(needle);
      const matchesTab =
        activeTab === 'all' ||
        (activeTab === 'lent' && book.status === 'lent') ||
        (activeTab === 'borrowed' && book.status === 'borrowed') ||
        (activeTab === 'library' && book.status !== 'borrowed');
      return matchesSearch && matchesTab;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'title-asc') return a.title.localeCompare(b.title);
      if (sortBy === 'title-desc') return b.title.localeCompare(a.title);
      if (sortBy === 'author-asc') return a.author.localeCompare(b.author);
      if (sortBy === 'author-desc') return b.author.localeCompare(a.author);
      return new Date(b.created_at) - new Date(a.created_at);
    });
  }, [activeTab, books, searchText, sortBy]);

  return (
    <main className="app-shell">
      <header className="topbar">
        <button className="brand-button" onClick={() => setActiveTab('all')}>
          <Library size={22} />
          <span>Bookshelf</span>
        </button>
        {configured && session && (
          <div className="top-actions">
            <button className="add-button" onClick={openAddBook}>
              <Plus size={18} /> <span>Add Book</span>
            </button>
            <button className="profile-button" onClick={() => setModal('profile')} title="Profile">
              <Avatar email={session.user.email} src={profileImage} username={username} />
            </button>
          </div>
        )}
      </header>

      {!configured && (
        <section className="setup-banner">Add Supabase environment variables in Vercel to enable sign-in and storage.</section>
      )}

      {configured && !session && (
        <section className="auth-welcome">
          <div className="auth-copy">
            <span>Liquid Bookshelf</span>
            <h1>Your private library, synced anywhere.</h1>
            <p>Track books you own, borrow, lend, tag, and sort without showing your shelf to anyone else.</p>
          </div>
          <div className="glass auth-card">
            <div className="auth-tabs">
              <button className={authMode === 'signup' ? 'active' : ''} onClick={() => setAuthMode('signup')}>
                Sign Up
              </button>
              <button className={authMode === 'signin' ? 'active' : ''} onClick={() => setAuthMode('signin')}>
                Sign In
              </button>
            </div>
            {authMode === 'signup' ? (
              <form onSubmit={signUp} className="auth-stack">
                <ProfileUploader
                  email={email}
                  username={username}
                  profileImage={profileImage}
                  onFile={useUploadedProfileImage}
                />
                <label className="auth-field" htmlFor="signup-username">
                  Username
                  <input id="signup-username" name="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Username" />
                </label>
                <label className="auth-field" htmlFor="signup-email">
                  Email
                  <input id="signup-email" name="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email" type="email" />
                </label>
                <label className="auth-field" htmlFor="signup-password">
                  Password
                  <input id="signup-password" name="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password" type="password" />
                </label>
                <label className="auth-field" htmlFor="signup-confirm-password">
                  Confirm Password
                  <input
                    id="signup-confirm-password"
                    name="confirm_password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    placeholder="Confirm Password"
                    type="password"
                  />
                </label>
                <button className="primary-button">Create account</button>
              </form>
            ) : (
              <form onSubmit={signIn} className="auth-stack">
                <LogIn size={22} />
                <label className="auth-field" htmlFor="signin-email">
                  Email
                  <input id="signin-email" name="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email" type="email" />
                </label>
                <label className="auth-field" htmlFor="signin-password">
                  Password
                  <input id="signin-password" name="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password" type="password" />
                </label>
                <button className="primary-button">Sign in</button>
              </form>
            )}
          </div>
        </section>
      )}

      {configured && session && (
        <>
          <section className="toolbar glass">
            <div className="search-filter">
              <Search size={18} />
              <input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search your books" />
            </div>
            <label className="sort-control">
              <ChevronDown size={16} />
              <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                {sortOptions.map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="view-switcher" aria-label="Library view mode">
              {viewOptions.map(([value, Icon, label]) => (
                <button
                  key={value}
                  className={viewMode === value ? 'active' : ''}
                  onClick={() => setViewMode(value)}
                  title={label}
                >
                  <Icon size={17} />
                </button>
              ))}
            </div>
          </section>

          <nav className="tabs" aria-label="Library filters">
            {allTabs.map((tab) => (
              <button key={tab.id} className={tab.id === activeTab ? 'active' : ''} onClick={() => setActiveTab(tab.id)}>
                {tab.name}
              </button>
            ))}
          </nav>

          <section className={`library-view ${viewMode}`}>
            {loading && <div className="empty-state">Loading your library...</div>}
            {!loading &&
              visibleBooks.map((book) => (
                <BookCard
                  key={book.id}
                  book={book}
                  viewMode={viewMode}
                  menuOpen={openMenuId === book.id}
                  onToggleMenu={() => setOpenMenuId(openMenuId === book.id ? null : book.id)}
                  onEdit={() => openEditBook(book)}
                  onDelete={() => deleteBook(book.id)}
                  onStatus={(status) => updateBookStatus(book, status)}
                />
              ))}
            {!loading && visibleBooks.length === 0 && (
              <div className="empty-state">
                <Library size={42} />
                <p>No books match this view.</p>
              </div>
            )}
          </section>
        </>
      )}

      {modal === 'add' && (
        <BookModal
          mode="add"
          draft={draft}
          setDraft={setDraft}
          bookLookup={bookLookup}
          setBookLookup={setBookLookup}
          suggestions={suggestions}
          lookupLoading={lookupLoading}
          onSelectSuggestion={useSuggestion}
          onClose={closeBookModal}
          onSubmit={saveBook}
        />
      )}

      {modal === 'edit' && (
        <BookModal
          mode="edit"
          draft={draft}
          setDraft={setDraft}
          bookLookup={bookLookup}
          setBookLookup={setBookLookup}
          suggestions={suggestions}
          lookupLoading={lookupLoading}
          onSelectSuggestion={useSuggestion}
          onClose={closeBookModal}
          onSubmit={saveBook}
        />
      )}

      {modal === 'profile' && (
        <ProfileModal
          email={session?.user?.email}
          profileImage={profileImage}
          username={username}
          onClose={() => setModal(null)}
          onSave={saveProfileChanges}
          onSignOut={signOut}
        />
      )}

      {notice && (
        <button className="notice" onClick={() => setNotice('')}>
          {notice}
        </button>
      )}
    </main>
  );
}

function BookModal({
  mode,
  draft,
  setDraft,
  bookLookup,
  setBookLookup,
  suggestions,
  lookupLoading,
  onSelectSuggestion,
  onClose,
  onSubmit,
}) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <form className="book-modal glass" onSubmit={onSubmit}>
        <div className="modal-header">
          <div>
            <span>{mode === 'add' ? 'Add Book' : 'Edit Book'}</span>
            <h2>{mode === 'add' ? 'Find a book or enter it manually' : 'Update this saved book'}</h2>
          </div>
          <button type="button" className="icon-button soft" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-layout">
          <div>
            <div className="search-box">
              <Search size={20} />
              <input
                value={bookLookup}
                onChange={(event) => {
                  setBookLookup(event.target.value);
                  setDraft((current) => ({ ...current, title: event.target.value }));
                }}
                placeholder="Search title, author, ISBN"
              />
            </div>
            <div className="results-panel">
              {lookupLoading && <p className="muted">Searching Turkish editions first...</p>}
              {!lookupLoading && suggestions.length === 0 && (
                <p className="muted">Type at least 3 characters. Search results will appear here.</p>
              )}
              {suggestions.map((book) => (
                <button
                  type="button"
                  key={book.id}
                  className={draft.cover_url === book.cover_url && draft.title === book.title ? 'result-row selected' : 'result-row'}
                  onClick={() => onSelectSuggestion(book)}
                >
                  <Cover book={book} />
                  <span>
                    <strong>{book.title}</strong>
                    <small>
                      {[book.author || 'Unknown author', book.languageLabel || book.language, book.publisher, book.year]
                        .filter(Boolean)
                        .join(' | ')}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="edit-panel">
            <Cover book={draft} large />
            <label>
              Title
              <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            </label>
            <label>
              Author
              <input value={draft.author} onChange={(event) => setDraft({ ...draft, author: event.target.value })} />
            </label>
            <details className="advanced-cover">
              <summary>Advanced cover URL</summary>
              <label>
                Custom cover URL
                <input
                  value={draft.cover_url}
                  onChange={(event) => setDraft({ ...draft, cover_url: event.target.value })}
                  placeholder="Paste a custom cover URL"
                />
              </label>
            </details>

            {suggestions.some((book) => book.cover_url) && (
              <div className="cover-strip" aria-label="Choose another cover">
                {suggestions
                  .filter((book) => book.cover_url)
                  .map((book) => (
                    <button
                      type="button"
                      key={`${book.id}-cover`}
                      className={draft.cover_url === book.cover_url ? 'selected' : ''}
                      onClick={() => setDraft({ ...draft, cover_url: book.cover_url })}
                      title={`Use cover from ${book.title}`}
                    >
                      <Cover book={book} />
                    </button>
                  ))}
              </div>
            )}

            <div className="status-row">
              <StatusChoice draft={draft} setDraft={setDraft} value="owned" icon={<Library size={17} />} label="Owned" />
              <StatusChoice draft={draft} setDraft={setDraft} value="borrowed" icon={<BookOpen size={17} />} label="Borrowed" />
              <StatusChoice draft={draft} setDraft={setDraft} value="lent" icon={<UserRound size={17} />} label="Lent" />
            </div>

            {draft.status === 'lent' && (
              <input
                className="full-input"
                value={draft.lent_to}
                onChange={(event) => setDraft({ ...draft, lent_to: event.target.value })}
                placeholder="Who did you lend it to?"
              />
            )}

            <label>
              Tags
              <input
                value={draft.tags}
                onChange={(event) => setDraft({ ...draft, tags: event.target.value })}
                placeholder="fantasy, design, unread"
              />
            </label>

            <button className="primary-button">
              <Check size={18} />
              {mode === 'add' ? 'Save book' : 'Save changes'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function BookCard({ book, viewMode, menuOpen, onToggleMenu, onEdit, onDelete, onStatus }) {
  return (
    <article className={`book-card glass ${viewMode}`}>
      <BookMenu
        book={book}
        open={menuOpen}
        onToggle={onToggleMenu}
        onEdit={onEdit}
        onDelete={onDelete}
        onStatus={onStatus}
      />
      <div className="book-cover-wrap">
        <Cover book={book} large={viewMode !== 'list'} />
      </div>
      <div className="book-info">
        {viewMode === 'list' ? (
          <h2>
            {book.title} <span>- {book.author}</span>
          </h2>
        ) : (
          <>
            <h2>{book.title}</h2>
            <p>{book.author}</p>
          </>
        )}
        <Badges book={book} />
      </div>
    </article>
  );
}

function BookMenu({ book, open, onToggle, onEdit, onDelete, onStatus }) {
  return (
    <div className="book-menu" onPointerDown={(event) => event.stopPropagation()}>
      <button onClick={onToggle} className="menu-trigger" title="Book actions" type="button">
        <MoreVertical size={18} />
      </button>
      {open && (
        <div className="menu-popover">
          <button onClick={onEdit} type="button">
            <Edit3 size={15} /> Edit
          </button>
          {book.status === 'lent' ? (
            <button onClick={() => onStatus('owned')} type="button">
              <UserRound size={15} /> Mark Returned
            </button>
          ) : book.status === 'borrowed' ? (
            <button onClick={() => onStatus('owned')} type="button">
              <Library size={15} /> Mark Owned
            </button>
          ) : (
            <button onClick={() => onStatus('borrowed')} type="button">
              <BookOpen size={15} /> Mark Borrowed
            </button>
          )}
          <button onClick={onDelete} className="danger" type="button">
            <Trash2 size={15} /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

function Badges({ book }) {
  const visibleTags = book.tags.filter((tag) => !isMetadataTag(tag.name));
  return (
    <div className="badges">
      {book.status === 'borrowed' && <span className="badge borrowed">BORROWED</span>}
      {book.status === 'lent' && <span className="badge lent">LENT TO {book.lent_to}</span>}
      {visibleTags.map((tag) => (
        <span className="badge tag" key={tag.id}>
          {tag.name}
        </span>
      ))}
    </div>
  );
}

function StatusChoice({ draft, setDraft, value, icon, label }) {
  return (
    <label className={draft.status === value ? 'selected' : ''}>
      <input
        type="radio"
        checked={draft.status === value}
        onChange={() => setDraft({ ...draft, status: value, lent_to: value === 'lent' ? draft.lent_to : '' })}
      />
      {icon}
      {label}
    </label>
  );
}

function ProfileModal({ email, profileImage, username, onClose, onSave, onSignOut }) {
  const [draftUsername, setDraftUsername] = useState(username || '');
  const [draftImage, setDraftImage] = useState(profileImage || '');
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const dirty = draftUsername !== (username || '') || draftImage !== (profileImage || '');

  useEffect(() => {
    setDraftUsername(username || '');
    setDraftImage(profileImage || '');
  }, [profileImage, username]);

  useEffect(() => {
    function cancelSignOut(event) {
      if (event.key === 'Escape') setConfirmSignOut(false);
    }
    if (!confirmSignOut) return undefined;
    document.addEventListener('keydown', cancelSignOut);
    return () => document.removeEventListener('keydown', cancelSignOut);
  }, [confirmSignOut]);

  useEffect(() => {
    function cancelOutsideSignOut(event) {
      if (!event.target.closest?.('.confirm-dialog')) setConfirmSignOut(false);
    }
    if (!confirmSignOut) return undefined;
    document.addEventListener('pointerdown', cancelOutsideSignOut);
    return () => document.removeEventListener('pointerdown', cancelOutsideSignOut);
  }, [confirmSignOut]);

  function closeProfile() {
    if (!dirty || window.confirm('Discard unsaved profile changes?')) onClose();
  }

  function useDraftProfileImage(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => setDraftImage(String(reader.result));
    reader.readAsDataURL(file);
  }

  function saveChanges() {
    onSave({ username: draftUsername.trim(), profileImage: draftImage });
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <section className="profile-modal glass">
        <div className="modal-header">
          <div>
            <span>Profile</span>
            <h2>Your account</h2>
          </div>
          <button type="button" className="icon-button soft" onClick={closeProfile} title="Close">
            <X size={18} />
          </button>
        </div>
        <div className="profile-card">
          <Avatar email={email} src={draftImage} username={draftUsername} large />
          <strong>{draftUsername || 'Reader'}</strong>
          <strong>{email || 'Not signed in'}</strong>
          <p>Profile details are saved only when you choose Save Changes. Cross-device profile sync needs Supabase approval.</p>
        </div>
        <div className="profile-edit-section">
          <label>
            Username
            <input
              id="profile-username"
              name="profile-username"
              autoComplete="username"
              value={draftUsername}
              onChange={(event) => setDraftUsername(event.target.value)}
              placeholder="Username"
            />
          </label>
          <label className="file-picker">
            <Camera size={16} />
            Change profile picture
            <input type="file" accept="image/*" onChange={(event) => useDraftProfileImage(event.target.files?.[0])} />
          </label>
          {draftImage && (
            <button type="button" className="ghost-button" onClick={() => setDraftImage('')}>
              Use default avatar
            </button>
          )}
          <button type="button" className="primary-button" onClick={saveChanges} disabled={!dirty}>
            <Check size={17} /> Save Changes
          </button>
        </div>
        {email && (
          <div className="profile-danger-section">
            <button type="button" className="danger-button" onClick={() => setConfirmSignOut(true)}>
              <LogOut size={17} /> Sign out
            </button>
          </div>
        )}
        {confirmSignOut && (
          <div className="confirm-backdrop" onPointerDown={() => setConfirmSignOut(false)}>
            <div className="confirm-dialog glass" onPointerDown={(event) => event.stopPropagation()}>
              <h3>Are you sure you want to sign out?</h3>
              <div className="confirm-actions">
                <button type="button" className="danger-button" onClick={onSignOut}>
                  Yes, Sign Out
                </button>
                <button type="button" className="ghost-button" onClick={() => setConfirmSignOut(false)}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function ProfileUploader({ email, username, profileImage, onFile }) {
  return (
    <label className="profile-uploader">
      <Avatar email={email} username={username} src={profileImage} large />
      <span>
        <Camera size={16} /> Upload profile picture
      </span>
      <input type="file" accept="image/*" onChange={(event) => onFile(event.target.files?.[0])} />
    </label>
  );
}

function Avatar({ email, username, src, large = false }) {
  const initial = username?.[0]?.toUpperCase() || email?.[0]?.toUpperCase() || 'B';
  if (src) {
    return (
      <span className={large ? 'avatar large' : 'avatar'}>
        <img src={src} alt="Profile" />
      </span>
    );
  }
  return (
    <span className={large ? 'avatar large fallback' : 'avatar fallback'}>
      {large ? <UserCircle size={42} /> : initial}
    </span>
  );
}

function Cover({ book, large = false }) {
  if (book.cover_url) {
    return (
      <span className={large ? 'book-cover large' : 'book-cover'}>
        <img src={book.cover_url} alt={`${book.title || 'Book'} cover`} />
      </span>
    );
  }

  return (
    <span className={large ? 'book-cover large placeholder' : 'book-cover placeholder'}>
      <BookOpen size={large ? 34 : 22} />
    </span>
  );
}

function isMetadataTag(name = '') {
  return name.toLowerCase().startsWith('meta:');
}

function normalizeSearchText(value = '') {
  return value
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
