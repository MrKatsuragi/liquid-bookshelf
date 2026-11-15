import { canonicalBook, previewDemoAllowed } from '../community/model.js';

export const demoUsers = [{
  id: 'demo-bookworm',
  username: 'Bookworm',
  avatarId: 'male-1'
}, {
  id: 'demo-reader42',
  username: 'Reader42',
  avatarId: 'male-3'
}, {
  id: 'demo-shelfexplorer',
  username: 'ShelfExplorer',
  avatarId: 'female-1'
}, {
  id: 'demo-quietquill',
  username: 'QuietQuill',
  avatarId: 'male-2'
}, {
  id: 'demo-pageturner',
  username: 'PageTurner',
  avatarId: 'female-2'
}, {
  id: 'demo-novelneighbor',
  username: 'NovelNeighbor',
  avatarId: 'female-3'
}];
const seeds = [['Crime and Punishment', 'Fyodor Dostoyevsky', '9780140449136', '/demo-books/crime.svg'], ['Matilda', 'Roald Dahl', '9780140328721', '/demo-books/matilda.svg'], ['The Little Prince', 'Antoine de Saint-Exupéry', '9780156012195', '/demo-books/prince.svg'], ['Jane Eyre', 'Charlotte Brontë', '9780141441146', '/demo-books/crime.svg'], ['Beloved', 'Toni Morrison', '9781400033416', '/demo-books/matilda.svg'], ['The Odyssey', 'Homer', '9780140268867', '/demo-books/prince.svg']];

export const demoBooks = Array.from({
  length: 18
}, (_, index) => {
  const seed = seeds[index % seeds.length];
  return {
    id: `demo-book-${index}`,
    title: index < 6 ? seed[0] : `${seed[0]} · Shelf Edition ${Math.floor(index / 6) + 1}`,
    author: seed[1],
    isbn: index < 6 ? seed[2] : '',
    publisher: 'Demo Press',
    language: 'en',
    publication_year: String(1998 + index),
    cover_url: seed[3],
    media_type: 'book',
    tags: [],
    categories: [],
    is_read: index % 3 === 0,
    status: index % 4 === 0 ? 'owned' : null
  };
});

export function socialDemoAllowed(enabled, hostname) {
  return Boolean(enabled && hostname && previewDemoAllowed({
    vercelEnv: 'preview',
    hostname
  }));
}

export function createSocialDemo(ownerId) {
  return {
    ownerId,
    friends: ['demo-bookworm', 'demo-reader42', 'demo-shelfexplorer', 'demo-quietquill'],
    requests: ['demo-pageturner'],
    sentRequests: [],
    sentShares: [],
    suggested: [],
    libraryShares: {
      'demo-bookworm': true,
      'demo-reader42': true,
      'demo-shelfexplorer': true,
      'demo-quietquill': true
    },
    confirmRemove: '',
    inbox: [{
      id: 'share-0',
      senderId: 'demo-bookworm',
      books: demoBooks.slice(0, 3),
      message: 'Thought you’d like these ones.'
    }, {
      id: 'share-many',
      senderId: 'demo-quietquill',
      books: demoBooks.slice(6, 12),
      message: 'A small stack for your reading list.'
    }, {
      id: 'share-1',
      senderId: 'demo-reader42',
      books: [demoBooks[1]],
      message: ''
    }, {
      id: 'share-2',
      senderId: 'demo-shelfexplorer',
      books: [demoBooks[3]],
      message: ''
    }].map(item => ({
      ...item,
      book: item.books[0]
    })),
    panel: null,
    panelStack: [],
    notice: ''
  };
}

export function sameCanonicalBook(a, b) {
  const key = canonicalBook(a)?.canonical_key;
  return Boolean(key && key === canonicalBook(b)?.canonical_key);
}

function addSuggested(state, item, chosen, action) {
  const existing = [...(action.books || []), ...state.suggested];
  const accepted = [];
  for (const source of chosen) {
    if (existing.some(book => sameCanonicalBook(book, source)) || accepted.some(book => sameCanonicalBook(book, source))) continue;
    accepted.push({
      ...source,
      id: `preview-suggested-${item.id}-${source.id}`,
      preview_suggested: true,
      recommendation_source: 'friend',
      status: 'suggested',
      is_read: false,
      created_at: action.createdAt,
      updated_at: 'demo',
      cover_path: ''
    });
  }
  if (!accepted.length) return {
    ...state,
    notice: 'Already on your shelf.'
  };
  return {
    ...state,
    suggested: [...state.suggested, ...accepted],
    inbox: state.inbox.filter(entry => entry.id !== item.id),
    notice: `Added ${accepted.length} ${accepted.length === 1 ? 'book' : 'books'} to your shelf · UNREAD + SUGGESTED.`
  };
}

function reduceDemo(state, action) {
  if (action.type === 'reset') return createSocialDemo(action.ownerId);
  if (!state.ownerId || (action.ownerId && action.ownerId !== state.ownerId)) return state;
  if (action.type === 'root') return {
    ...state,
    panel: action.panel,
    panelStack: [],
    notice: ''
  };
  if (action.type === 'open') return {
    ...state,
    panel: action.panel,
    panelStack: state.panel ? [...state.panelStack, state.panel] : [],
    notice: ''
  };
  if (action.type === 'back') {
    if (!state.panelStack.length) return {
      ...state,
      panel: null,
      confirmRemove: ''
    };
    return {
      ...state,
      panel: state.panelStack.at(-1),
      panelStack: state.panelStack.slice(0, -1),
      confirmRemove: ''
    };
  }
  if (action.type === 'close') return {
    ...state,
    panel: null,
    panelStack: [],
    confirmRemove: ''
  };
  if (action.type === 'clear-notice') return {
    ...state,
    notice: ''
  };
  if (action.type === 'privacy') return {
    ...state,
    libraryShares: {
      ...state.libraryShares,
      [action.id]: Boolean(action.value)
    },
    notice: `Friend library visibility turned ${action.value ? 'on' : 'off'} · demo only.`
  };
  if (action.type === 'confirm-remove') return {
    ...state,
    confirmRemove: action.id
  };
  if (action.type === 'cancel-remove') return {
    ...state,
    confirmRemove: ''
  };
  if (action.type === 'remove-friend' && state.friends.includes(action.id)) return {
    ...state,
    friends: state.friends.filter(id => id !== action.id),
    confirmRemove: '',
    notice: 'Friend removed · demo only.'
  };
  if (action.type === 'ignore') return {
    ...state,
    inbox: state.inbox.filter(item => item.id !== action.id),
    notice: 'Recommendation ignored · demo only.'
  };
  if (action.type === 'accept' || action.type === 'accept-books') {
    const item = state.inbox.find(entry => entry.id === action.id);
    if (!item) return state;
    const available = item.books || [item.book];
    const ids = action.bookIds;
    const chosen = ids ? available.filter(book => ids.includes(book.id)) : available;
    return addSuggested(state, item, chosen, action);
  }
  if (action.type === 'mark-owned') return {
    ...state,
    suggested: state.suggested.map(book => book.id === action.id ? {
      ...book,
      status: 'owned',
      preview_suggested: false
    } : book),
    notice: 'Marked as Owned · reading status unchanged.'
  };
  if (action.type === 'mark-read') return {
    ...state,
    suggested: state.suggested.map(book => book.id === action.id ? {
      ...book,
      is_read: Boolean(action.value)
    } : book),
    notice: action.value ? 'Marked as Read · demo only.' : 'Marked as Unread · demo only.'
  };
  if (action.type === 'delete-suggested') return {
    ...state,
    suggested: state.suggested.filter(book => book.id !== action.id),
    notice: 'Suggested book removed · demo only.'
  };
  if (action.type === 'accept-request' && state.requests.includes(action.id)) return {
    ...state,
    friends: [...new Set([...state.friends, action.id])],
    requests: state.requests.filter(id => id !== action.id),
    notice: 'Friend request accepted · demo only.'
  };
  if (action.type === 'ignore-request') return {
    ...state,
    requests: state.requests.filter(id => id !== action.id),
    notice: 'Request ignored · demo only.'
  };
  if (action.type === 'request' && demoUsers.some(user => user.id === action.id) && !state.friends.includes(action.id) && !state.requests.includes(action.id)) return {
    ...state,
    sentRequests: [...new Set([...state.sentRequests, action.id])],
    notice: 'Friend request sent · demo only.'
  };
  if (action.type === 'cancel-request') return {
    ...state,
    sentRequests: state.sentRequests.filter(id => id !== action.id),
    notice: 'Friend request cancelled · demo only.'
  };
  if (action.type === 'share' && state.friends.includes(action.friendId)) {
    const shared = action.sharedBooks || action.booksToShare || (action.book ? [action.book] : []);
    if (!shared.length) return state;
    const friend = demoUsers.find(user => user.id === action.friendId);
    const share = {
      id: `sent-${state.sentShares.length + 1}`,
      friendId: action.friendId,
      books: shared,
      book: shared[0],
      message: String(action.message || '').slice(0, 400),
      createdAt: action.createdAt
    };
    return {
      ...state,
      sentShares: [...state.sentShares, share],
      panel: null,
      panelStack: [],
      notice: `Sent ${shared.length === 1 ? 'a book' : `${shared.length} books`} to ${friend.username} 📚`
    };
  }
  return state;
}

export function socialDemoReducer(state, action) {
  const next = reduceDemo(state, action);
  if (next === state) return state;
  if (!next.notice) return {
    ...next,
    noticeMessage: null
  };
  const keys = {
    'remove-friend': 'noticeRemoved',
    ignore: 'noticeIgnored',
    'mark-owned': 'noticeOwned',
    'delete-suggested': 'noticeSuggestedRemoved',
    'accept-request': 'noticeRequestAccepted',
    'ignore-request': 'noticeRequestIgnored',
    request: 'noticeRequestSent',
    'cancel-request': 'noticeRequestCancelled'
  };
  let key = keys[action.type];
  let params = {};
  if (action.type === 'privacy') key = action.value ? 'noticePrivacyOn' : 'noticePrivacyOff';
  if (action.type === 'mark-read') key = action.value ? 'noticeRead' : 'noticeUnread';
  if (action.type === 'accept' || action.type === 'accept-books') {
    const count = next.suggested.length - state.suggested.length;
    key = count ? (count === 1 ? 'noticeAddedOne' : 'noticeAdded') : 'noticeDuplicate';
    params = {
      count
    };
  }
  if (action.type === 'share') {
    key = next.sentShares.at(-1).books.length === 1 ? 'noticeSentOne' : 'noticeSent';
    params = {
      count: next.sentShares.at(-1).books.length,
      name: demoUsers.find(user => user.id === action.friendId).username
    };
  }
  return key ? {
    ...next,
    noticeMessage: {
      key,
      params
    }
  } : next;
}
