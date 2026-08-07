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
  Tags,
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
  categoryIds: [],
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
  const [newCategory, setNewCategory] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [modal, setModal] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [viewMode, setViewMode] = useState('medium');
  const [profileImage, setProfileImage] = useState('');
  const lookupTimer = useRef(null);

  const configured = isSupabaseConfigured();
  const preferenceKey = session?.user?.id ? `liquid-bookshelf:${session.user.id}` : 'liquid-bookshelf:guest';

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem(preferenceKey) || '{}');
    if (saved.viewMode) setViewMode(saved.viewMode);
    if (saved.profileImage) setProfileImage(saved.profileImage);
  }, [preferenceKey]);

  useEffect(() => {
    localStorage.setItem(preferenceKey, JSON.stringify({ viewMode, profileImage }));
  }, [preferenceKey, profileImage, viewMode]);

  useEffect(() => {
    if (!session?.user) {
      setBooks([]);
      setTags([]);
      setCategories([]);
      return;
    }
    refreshLibrary();
  }, [session]);

  useEffect(() => {
    window.clearTimeout(lookupTimer.current);
    if (!modal || bookLookup.trim().length < 2) {
      setSuggestions([]);
      setLookupLoading(false);
      return;
    }

    lookupTimer.current = window.setTimeout(async () => {
      setLookupLoading(true);
      try {
        const response = await fetch(`/api/book-search?q=${encodeURIComponent(bookLookup)}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Book search failed');
        setSuggestions(data.results || []);
      } catch (error) {
        setSuggestions([]);
        setNotice(`${error.message}. You can still type the details manually.`);
      } finally {
        setLookupLoading(false);
      }
    }, 300);
  }, [bookLookup, modal]);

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

    const authCall = password
      ? supabase.auth.signInWithPassword({ email, password })
      : supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
        });

    const { error } = await authCall;
    setNotice(error ? error.message : password ? 'Signed in.' : 'Check your email for the sign-in link.');
  }

  async function signUp() {
    if (!supabase || !email || !password) {
      setNotice('Enter an email and password to create your account.');
      return;
    }

    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setNotice(error ? error.message : 'Account created. Check your email if Supabase asks you to confirm it.');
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
      tags: book.tags.map((tag) => tag.name).join(', '),
      categoryIds: book.categories.map((category) => category.id),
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
    }));
    setBookLookup(book.title);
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
      await syncBookCategories(book.id, draft.categoryIds);
    } catch (syncError) {
      setNotice(syncError.message);
      return;
    }

    closeBookModal();
    setNotice(draft.id ? 'Book updated.' : 'Book added.');
    await refreshLibrary();
  }

  async function syncBookTags(bookId, rawTags) {
    const names = [...new Set(rawTags.split(',').map((tag) => tag.trim()).filter(Boolean))];
    await supabase.from('book_tags').delete().eq('book_id', bookId);
    if (names.length === 0) return;

    const tagRows = [];
    for (const name of names) {
      const existing = tags.find((tag) => tag.name.toLowerCase() === name.toLowerCase());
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

  async function syncBookCategories(bookId, categoryIds) {
    await supabase.from('book_categories').delete().eq('book_id', bookId);
    if (categoryIds.length === 0) return;
    const { error } = await supabase
      .from('book_categories')
      .insert(categoryIds.map((categoryId) => ({ book_id: bookId, category_id: categoryId })));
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
    if (!window.confirm('Delete this book from your library?')) return;
    const { error } = await supabase.from('books').delete().eq('id', bookId);
    if (error) {
      setNotice(error.message);
      return;
    }
    setOpenMenuId(null);
    await refreshLibrary();
  }

  async function addCategory(event) {
    event.preventDefault();
    if (!newCategory.trim() || !session?.user) return;
    const { error } = await supabase
      .from('categories')
      .insert({ user_id: session.user.id, name: newCategory.trim(), sort_order: categories.length });
    if (error) {
      setNotice(error.message);
      return;
    }
    setNewCategory('');
    await refreshLibrary();
  }

  async function renameCategory(category) {
    const name = window.prompt('Rename this tab/category', category.name);
    if (!name?.trim() || name.trim() === category.name) return;
    const { error } = await supabase.from('categories').update({ name: name.trim() }).eq('id', category.id);
    if (error) {
      setNotice(error.message);
      return;
    }
    await refreshLibrary();
  }

  async function deleteCategory(category) {
    if (!window.confirm(`Delete the "${category.name}" tab? Books inside it will stay in your library.`)) return;
    const { error } = await supabase.from('categories').delete().eq('id', category.id);
    if (error) {
      setNotice(error.message);
      return;
    }
    if (activeTab === category.id) setActiveTab('all');
    await refreshLibrary();
  }

  const allTabs = useMemo(
    () => [...baseTabs, ...categories.map((category) => ({ ...category, kind: 'category' }))],
    [categories],
  );

  const visibleBooks = useMemo(() => {
    const needle = searchText.trim().toLowerCase();
    const filtered = books.filter((book) => {
      const matchesSearch =
        !needle ||
        [book.title, book.author, ...book.tags.map((tag) => tag.name), ...book.categories.map((category) => category.name)]
          .join(' ')
          .toLowerCase()
          .includes(needle);
      const matchesTab =
        activeTab === 'all' ||
        (activeTab === 'lent' && book.status === 'lent') ||
        (activeTab === 'borrowed' && book.status === 'borrowed') ||
        (activeTab === 'library' && book.status !== 'borrowed') ||
        book.categories.some((category) => category.id === activeTab);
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
        <div className="top-actions">
          <button className="add-button" onClick={openAddBook}>
            <Plus size={18} /> Add Book
          </button>
          <button className="profile-button" onClick={() => setModal('profile')} title="Profile">
            <Avatar email={session?.user?.email} src={profileImage} />
          </button>
        </div>
      </header>

      {!configured && (
        <section className="setup-banner">Add Supabase environment variables in Vercel to enable sign-in and storage.</section>
      )}

      {configured && !session && (
        <section className="glass sign-in-panel">
          <div>
            <h1>Sign in to your private library</h1>
            <p>Your books, tags, categories, lent notes, and borrowed list stay private to your account.</p>
          </div>
          <form onSubmit={signIn} className="auth-form">
            <LogIn size={18} />
            <input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="email" type="email" />
            <input
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="password optional"
              type="password"
            />
            <button>Sign in</button>
            <button type="button" onClick={signUp}>
              Sign up
            </button>
          </form>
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

          <section className="category-tools">
            <form className="category-form glass" onSubmit={addCategory}>
              <Tags size={17} />
              <input value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder="New custom tab" />
              <button>Add</button>
            </form>
            {categories.length > 0 && (
              <div className="category-manager">
                {categories.map((category) => (
                  <span key={category.id}>
                    {category.name}
                    <button onClick={() => renameCategory(category)} title={`Rename ${category.name}`}>
                      <Edit3 size={14} />
                    </button>
                    <button onClick={() => deleteCategory(category)} title={`Delete ${category.name}`}>
                      <X size={14} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </section>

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
          categories={categories}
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
          categories={categories}
          onSelectSuggestion={useSuggestion}
          onClose={closeBookModal}
          onSubmit={saveBook}
        />
      )}

      {modal === 'profile' && (
        <ProfileModal
          email={session?.user?.email}
          profileImage={profileImage}
          setProfileImage={setProfileImage}
          onClose={() => setModal(null)}
          onSignOut={() => supabase?.auth.signOut()}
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
  categories,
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
              {!lookupLoading && suggestions.length === 0 && <p className="muted">Search results will appear here.</p>}
              {suggestions.map((book) => (
                <button type="button" key={book.id} className="result-row" onClick={() => onSelectSuggestion(book)}>
                  <Cover book={book} />
                  <span>
                    <strong>{book.title}</strong>
                    <small>{[book.author || 'Unknown author', book.language, book.publisher, book.year].filter(Boolean).join(' | ')}</small>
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
            <label>
              Cover URL
              <input
                value={draft.cover_url}
                onChange={(event) => setDraft({ ...draft, cover_url: event.target.value })}
                placeholder="Paste a custom cover URL"
              />
            </label>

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

            <div className="category-picker">
              {categories.map((category) => (
                <label key={category.id} className={draft.categoryIds.includes(category.id) ? 'selected' : ''}>
                  <input
                    type="checkbox"
                    checked={draft.categoryIds.includes(category.id)}
                    onChange={(event) => {
                      const categoryIds = event.target.checked
                        ? [...draft.categoryIds, category.id]
                        : draft.categoryIds.filter((id) => id !== category.id);
                      setDraft({ ...draft, categoryIds });
                    }}
                  />
                  {category.name}
                </label>
              ))}
            </div>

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
  const isCover = viewMode === 'cover';
  return (
    <article className={`book-card glass ${viewMode}`}>
      <div className="book-cover-wrap">
        <Cover book={book} large={viewMode !== 'list'} />
        {isCover && (
          <div className="cover-caption">
            <h2>{book.title}</h2>
            <p>{book.author}</p>
          </div>
        )}
        <BookMenu
          book={book}
          open={menuOpen}
          onToggle={onToggleMenu}
          onEdit={onEdit}
          onDelete={onDelete}
          onStatus={onStatus}
        />
      </div>
      {!isCover && (
        <div className="book-info">
          <h2>{book.title}</h2>
          <p>{book.author}</p>
          <Badges book={book} />
        </div>
      )}
    </article>
  );
}

function BookMenu({ book, open, onToggle, onEdit, onDelete, onStatus }) {
  return (
    <div className="book-menu">
      <button onClick={onToggle} className="menu-trigger" title="Book actions">
        <MoreVertical size={18} />
      </button>
      {open && (
        <div className="menu-popover">
          <button onClick={onEdit}>
            <Edit3 size={15} /> Edit
          </button>
          <button onClick={() => onStatus(book.status === 'lent' ? 'owned' : 'lent')}>
            <UserRound size={15} /> {book.status === 'lent' ? 'Returned' : 'Mark Lent'}
          </button>
          <button onClick={() => onStatus(book.status === 'borrowed' ? 'owned' : 'borrowed')}>
            <BookOpen size={15} /> {book.status === 'borrowed' ? 'Owned' : 'Mark Borrowed'}
          </button>
          <button onClick={() => onStatus('owned')}>
            <Library size={15} /> Mark Owned
          </button>
          <button onClick={onDelete} className="danger">
            <Trash2 size={15} /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

function Badges({ book }) {
  return (
    <div className="badges">
      {book.status === 'borrowed' && <span className="badge borrowed">BORROWED</span>}
      {book.status === 'lent' && <span className="badge lent">LENT TO {book.lent_to}</span>}
      {book.tags.map((tag) => (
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

function ProfileModal({ email, profileImage, setProfileImage, onClose, onSignOut }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <section className="profile-modal glass">
        <div className="modal-header">
          <div>
            <span>Profile</span>
            <h2>Your account</h2>
          </div>
          <button type="button" className="icon-button soft" onClick={onClose} title="Close">
            <X size={18} />
          </button>
        </div>
        <div className="profile-card">
          <Avatar email={email} src={profileImage} large />
          <strong>{email || 'Not signed in'}</strong>
          <p>Profile pictures are saved as a local preference. Upload storage can be added later if you approve Supabase Storage.</p>
        </div>
        <label>
          <Camera size={16} />
          Profile picture URL
          <input value={profileImage} onChange={(event) => setProfileImage(event.target.value)} placeholder="https://..." />
        </label>
        <button className="secondary-button" onClick={onSignOut}>
          <LogOut size={17} /> Sign out
        </button>
      </section>
    </div>
  );
}

function Avatar({ email, src, large = false }) {
  const initial = email?.[0]?.toUpperCase() || 'B';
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
      <span className={large ? 'cover large' : 'cover'}>
        <img src={book.cover_url} alt={`${book.title || 'Book'} cover`} />
      </span>
    );
  }

  return (
    <span className={large ? 'cover large placeholder' : 'cover placeholder'}>
      <BookOpen size={large ? 34 : 22} />
    </span>
  );
}
