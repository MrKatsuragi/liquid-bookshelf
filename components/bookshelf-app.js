'use client';

import Image from 'next/image';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  Edit3,
  Library,
  LogIn,
  LogOut,
  Plus,
  Search,
  Tags,
  Trash2,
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

function normalizeBookResult(volume) {
  const info = volume.volumeInfo || {};
  return {
    title: info.title || '',
    author: (info.authors || []).join(', '),
    cover_url:
      info.imageLinks?.thumbnail?.replace('http://', 'https://') ||
      info.imageLinks?.smallThumbnail?.replace('http://', 'https://') ||
      '',
  };
}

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
  const lookupTimer = useRef(null);

  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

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
    if (bookLookup.trim().length < 3) {
      setSuggestions([]);
      return;
    }

    lookupTimer.current = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(bookLookup)}&maxResults=6`,
        );
        const data = await response.json();
        setSuggestions((data.items || []).map(normalizeBookResult).filter((book) => book.title));
      } catch {
        setNotice('The cover finder could not be reached. You can still type the details manually.');
      }
    }, 350);
  }, [bookLookup]);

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

  function useSuggestion(book) {
    setDraft((current) => ({ ...current, ...book }));
    setBookLookup(book.title);
    setSuggestions([]);
  }

  function beginEdit(book) {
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    setDraft(emptyDraft);
    setBookLookup('');
    setSuggestions([]);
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

    await supabase.from('book_tags').insert(tagRows.map((tag) => ({ book_id: bookId, tag_id: tag.id })));
  }

  async function syncBookCategories(bookId, categoryIds) {
    await supabase.from('book_categories').delete().eq('book_id', bookId);
    if (categoryIds.length === 0) return;
    await supabase
      .from('book_categories')
      .insert(categoryIds.map((categoryId) => ({ book_id: bookId, category_id: categoryId })));
  }

  async function deleteBook(bookId) {
    if (!window.confirm('Delete this book from your library?')) return;
    const { error } = await supabase.from('books').delete().eq('id', bookId);
    if (error) {
      setNotice(error.message);
      return;
    }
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

  const allTabs = useMemo(() => [...baseTabs, ...categories.map((category) => ({ ...category, kind: 'category' }))], [categories]);

  const visibleBooks = useMemo(() => {
    const needle = searchText.trim().toLowerCase();
    const filtered = books.filter((book) => {
      const matchesSearch =
        !needle ||
        [book.title, book.author, ...book.tags.map((tag) => tag.name)]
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
      <section className="hero-band">
        <div>
          <p className="eyebrow">Private liquid bookshelf</p>
          <h1>Books you own, borrow, lend, and actually remember.</h1>
        </div>
        <div className="auth-glass">
          {!configured && <p>Add Supabase env vars to enable sign-in and database storage.</p>}
          {configured && session && (
            <>
              <span>{session.user.email}</span>
              <button className="icon-button" onClick={() => supabase.auth.signOut()} title="Sign out">
                <LogOut size={18} />
              </button>
            </>
          )}
          {configured && !session && (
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
          )}
        </div>
      </section>

      <section className="workspace">
        <form className="glass editor" onSubmit={saveBook}>
          <div className="search-box">
            <Search size={20} />
            <input
              value={bookLookup}
              onChange={(event) => {
                setBookLookup(event.target.value);
                setDraft((current) => ({ ...current, title: event.target.value }));
              }}
              placeholder="Type a book name"
            />
          </div>

          {suggestions.length > 0 && (
            <div className="suggestions">
              {suggestions.map((book) => (
                <button type="button" key={`${book.title}-${book.author}`} onClick={() => useSuggestion(book)}>
                  <Cover book={book} />
                  <span>
                    <strong>{book.title}</strong>
                    <small>{book.author || 'Unknown author'}</small>
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="draft-grid">
            <Cover book={draft} large />
            <label>
              Title
              <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            </label>
            <label>
              Author
              <input
                value={draft.author}
                onChange={(event) => setDraft({ ...draft, author: event.target.value })}
                placeholder="Editable before saving"
              />
            </label>
            <label>
              Cover URL
              <input value={draft.cover_url} onChange={(event) => setDraft({ ...draft, cover_url: event.target.value })} />
            </label>
          </div>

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

          <label className="stacked">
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
            <Plus size={19} />
            {draft.id ? 'Update book' : 'Add book'}
          </button>
          {draft.id && (
            <button type="button" className="secondary-button" onClick={() => setDraft(emptyDraft)}>
              <X size={17} /> Cancel edit
            </button>
          )}
        </form>

        <section className="library-view">
          <div className="controls">
            <div className="search-filter">
              <Search size={18} />
              <input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search saved books" />
            </div>
            <label className="sort-control">
              <ChevronDown size={16} />
              <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                <option value="recent">Recently added</option>
                <option value="title-asc">Book A to Z</option>
                <option value="title-desc">Book Z to A</option>
                <option value="author-asc">Author A to Z</option>
                <option value="author-desc">Author Z to A</option>
              </select>
            </label>
          </div>

          <div className="tabs">
            {allTabs.map((tab) => (
              <button key={tab.id} className={tab.id === activeTab ? 'active' : ''} onClick={() => setActiveTab(tab.id)}>
                {tab.name}
              </button>
            ))}
          </div>

          <form className="category-form" onSubmit={addCategory}>
            <Tags size={17} />
            <input value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder="New custom tab" />
            <button>Add tab</button>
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

          <div className="book-grid">
            {loading && <div className="empty-state">Loading your library...</div>}
            {!loading &&
              visibleBooks.map((book) => (
                <article className="glass book-card" key={book.id}>
                  <Cover book={book} large />
                  <div className="book-info">
                    <h2>{book.title}</h2>
                    <p>{book.author}</p>
                    <div className="badges">
                      {book.status === 'borrowed' && <span className="badge borrowed">BORROWED</span>}
                      {book.status === 'lent' && <span className="badge lent">LENT TO {book.lent_to}</span>}
                      {book.tags.map((tag) => (
                        <span className="badge tag" key={tag.id}>
                          {tag.name}
                        </span>
                      ))}
                    </div>
                    <div className="card-actions">
                      <button onClick={() => beginEdit(book)} title="Edit book">
                        <Edit3 size={17} />
                      </button>
                      <button onClick={() => deleteBook(book.id)} title="Delete book">
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            {!loading && visibleBooks.length === 0 && (
              <div className="empty-state">
                <Library size={42} />
                <p>{session ? 'No books match this view.' : 'Sign in to see your private library.'}</p>
              </div>
            )}
          </div>
        </section>
      </section>

      {notice && (
        <button className="notice" onClick={() => setNotice('')}>
          {notice}
        </button>
      )}
    </main>
  );
}

function StatusChoice({ draft, setDraft, value, icon, label }) {
  return (
    <label className={draft.status === value ? 'selected' : ''}>
      <input type="radio" checked={draft.status === value} onChange={() => setDraft({ ...draft, status: value })} />
      {icon}
      {label}
    </label>
  );
}

function Cover({ book, large = false }) {
  if (book.cover_url) {
    return (
      <span className={large ? 'cover large' : 'cover'}>
        <Image src={book.cover_url} alt={`${book.title || 'Book'} cover`} fill sizes={large ? '120px' : '52px'} />
      </span>
    );
  }

  return (
    <span className={large ? 'cover large placeholder' : 'cover placeholder'}>
      <BookOpen size={large ? 34 : 22} />
    </span>
  );
}
