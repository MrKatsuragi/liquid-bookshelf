import { canonicalBook, previewDemoAllowed } from '../community/model.js';

export const demoUsers = [
  { id: 'demo-bookworm', username: 'Bookworm', avatarId: 'male-1' },
  { id: 'demo-pageturner', username: 'PageTurner', avatarId: 'female-2' },
  { id: 'demo-reader42', username: 'Reader42', avatarId: 'male-3' },
  { id: 'demo-shelfexplorer', username: 'ShelfExplorer', avatarId: 'female-1' },
];

export const demoBooks = [
  { id: 'demo-crime', title: 'Crime and Punishment', author: 'Fyodor Dostoyevsky', isbn: '9780140449136', publisher: 'Penguin', language: 'en', publication_year: '2003', cover_url: '/demo-books/crime.svg' },
  { id: 'demo-matilda', title: 'Matilda', author: 'Roald Dahl', isbn: '9780140328721', publisher: 'Puffin', language: 'en', publication_year: '2007', cover_url: '/demo-books/matilda.svg' },
  { id: 'demo-prince', title: 'The Little Prince', author: 'Antoine de Saint-Exupéry', isbn: '9780156012195', publisher: 'Mariner', language: 'en', publication_year: '2000', cover_url: '/demo-books/prince.svg' },
].map(book => ({ ...book, media_type: 'book', tags: [], categories: [], is_read: false, status: null }));

export function socialDemoAllowed(enabled, hostname) {
  return Boolean(enabled && hostname && previewDemoAllowed({ vercelEnv: 'preview', hostname }));
}

export function createSocialDemo(ownerId) {
  return {
    ownerId, friends: ['demo-bookworm', 'demo-reader42'], requests: ['demo-pageturner'], sentRequests: [], suggested: [],
    inbox: demoBooks.map((book, index) => ({ id: `share-${index}`, senderId: ['demo-bookworm', 'demo-reader42', 'demo-bookworm'][index], book })),
    panel: null, notice: '',
  };
}

export function sameCanonicalBook(left, right) {
  const a = canonicalBook(left)?.canonical_key;
  return Boolean(a && a === canonicalBook(right)?.canonical_key);
}

// This reducer has no persistence, network, auth, or storage dependencies.
export function socialDemoReducer(state, action) {
  if (action.type === 'reset') return createSocialDemo(action.ownerId);
  if (!state.ownerId || (action.ownerId && action.ownerId !== state.ownerId)) return state;
  if (action.type === 'open') return { ...state, panel: action.panel, notice: '' };
  if (action.type === 'close') return { ...state, panel: null };
  if (action.type === 'clear-notice') return { ...state, notice: '' };
  if (action.type === 'ignore') return { ...state, inbox: state.inbox.filter(item => item.id !== action.id), notice: 'Recommendation ignored · demo only.' };
  if (action.type === 'accept') {
    const item = state.inbox.find(entry => entry.id === action.id);
    if (!item) return state;
    const existing = [...(action.books || []), ...state.suggested];
    if (existing.some(book => sameCanonicalBook(book, item.book))) return { ...state, notice: 'Already on your shelf.' };
    const book = { ...item.book, id: `preview-suggested-${item.id}`, preview_suggested: true, recommendation_source: 'friend', status: null, is_read: false, created_at: action.createdAt, updated_at: 'demo', cover_path: '' };
    return { ...state, suggested: [...state.suggested, book], inbox: state.inbox.filter(entry => entry.id !== item.id), notice: 'Added to your shelf · UNREAD + SUGGESTED. This demo resets on reload.' };
  }
  if (action.type === 'accept-request' && state.requests.includes(action.id)) return { ...state, friends: [...new Set([...state.friends, action.id])], requests: state.requests.filter(id => id !== action.id), notice: 'Friend request accepted · demo only.' };
  if (action.type === 'ignore-request') return { ...state, requests: state.requests.filter(id => id !== action.id), notice: 'Request ignored · demo only.' };
  if (action.type === 'request' && demoUsers.some(user => user.id === action.id) && !state.friends.includes(action.id) && !state.requests.includes(action.id)) return { ...state, sentRequests: [...new Set([...state.sentRequests, action.id])], notice: 'Friend request sent · demo only.' };
  if (action.type === 'share' && state.friends.includes(action.friendId)) {
    const friend = demoUsers.find(user => user.id === action.friendId);
    return { ...state, panel: null, notice: `Sent to ${friend.username} 📚 · Demo only; no real message sent.` };
  }
  return state;
}
