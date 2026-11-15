// Session-only state. The caller enables this only for the unpublished local backend.

export function emptyLiveSocial(ownerId = '') {
  return {
    ownerId,
    users: [],
    friends: [],
    requests: [],
    sentRequests: [],
    relationships: {},
    friendshipRows: [],
    friendsNext: null,
    friendsLoading: false,
    inbox: [],
    inboxNext: null,
    inboxTotal: 0,
    inboxLoading: false,
    loaded: false,
    suggested: [],
    libraryShares: {},
    lastActivity: {},
    confirmRemove: '',
    panel: null,
    panelStack: [],
    notice: '',
    busy: false,
    loading: false,
    searchResults: [],
    searchLoading: false,
    library: {
      friendId: '',
      books: [],
      loading: false,
      error: '',
      next: null
    }
  };
}

export function createLiveSocial({
  fetcher = fetch,
  onBooksAdded = () => {},
  createRequestId = () => globalThis.crypto.randomUUID()
} = {}) {
  let state = emptyLiveSocial();
  let generation = 0;
  let enabled = false;
  let searchSequence = 0;
  let searchTimer = null;
  let searchRequest = null;
  let librarySequence = 0;
  let sendAttempt = null;
  let friendsSequence = 0;
  let inboxSequence = 0;
  const listeners = new Set();
  const requests = new Set();
  const emit = patch => {
    state = {
      ...state,
      ...(Object.hasOwn(patch, 'notice') ? {
        noticeMessage: null
      } : {}),
      ...patch
    };
    for (const listener of listeners) listener();
  };
  const current = (owner, epoch) => enabled && state.ownerId === owner && generation === epoch;
  async function request(path = '', body, signal) {
    const controller = new AbortController();
    requests.add(controller);
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort, {
      once: true
    });
    if (signal?.aborted) controller.abort();
    try {
      const response = await fetcher(`/api/social${path}`, {
        method: body ? 'POST' : 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: body ? {
          'Content-Type': 'application/json'
        } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal
      });
      const value = await response.json();
      if (!response.ok) {
        const error = new Error(value.error || 'Could not load the reading room.');
        error.status = response.status;
        throw error;
      }
      return value;
    } finally {
      requests.delete(controller);
      signal?.removeEventListener('abort', abort);
    }
  }
  const mergeUsers = users => [...new Map([...state.users, ...users].map(user => [user.id, user])).values()];
  const pageUrl = (view, cursor) => {
    const query = new URLSearchParams({
      view
    });
    if (cursor) {
      query.set('before', cursor.before);
      query.set('beforeId', cursor.beforeId);
    }
    return '?' + query;
  };
  const mergeRelationships = (rows, append = false) => {
    const all = append ? [...new Map([...state.friendshipRows, ...rows].map(item => [item.id, item])).values()] : rows;
    const friends = [];
    const incoming = [];
    const outgoing = [];
    const relationships = {};
    for (const item of all) {
      const id = item.requester_user_id === state.ownerId ? item.recipient_user_id : item.requester_user_id;
      relationships[id] = item.id;
      (item.status === 'accepted' ? friends : item.recipient_user_id === state.ownerId ? incoming : outgoing).push(id);
    }
    return {
      friendshipRows: all,
      friends,
      requests: incoming,
      sentRequests: outgoing,
      relationships
    };
  };
  async function dashboard(more = false) {
    const owner = state.ownerId;
    const epoch = generation;
    if (!current(owner, epoch) || more && (!state.friendsNext || state.friendsLoading)) return;
    const sequence = ++friendsSequence;
    const cursor = more ? state.friendsNext : null;
    emit({
      friendsLoading: true
    });
    try {
      const value = await request(more ? pageUrl('friends', cursor) : '');
      if (!current(owner, epoch) || sequence !== friendsSequence) return;
      emit({
        ...mergeRelationships(value.friendships || [], more),
        users: mergeUsers(value.users || []),
        friendsNext: value.next || null,
        libraryShares: more ? {
          ...state.libraryShares,
          ...(value.libraryShares || {})
        } : value.libraryShares || {},
        lastActivity: {
          ...(more ? state.lastActivity : {}),
          ...(value.lastActivity || {})
        }
      });
    } finally {
      if (current(owner, epoch) && sequence === friendsSequence) emit({
        friendsLoading: false
      });
    }
  }
  async function inbox(more = false) {
    const owner = state.ownerId;
    const epoch = generation;
    if (!current(owner, epoch) || more && (!state.inboxNext || state.inboxLoading)) return;
    const sequence = ++inboxSequence;
    const cursor = more ? state.inboxNext : null;
    emit({
      inboxLoading: true
    });
    try {
      const value = await request(pageUrl('inbox', cursor));
      if (!current(owner, epoch) || sequence !== inboxSequence) return;
      const items = (value.recommendations || []).map(item => {
        const books = [...(item.book_share_items || [])].sort((a, b) => a.position - b.position).map(entry => ({
          ...entry.book,
          id: item.id + ':' + entry.position,
          sharePosition: entry.position,
          tags: [],
          categories: []
        }));
        return {
          id: item.id,
          senderId: item.sender_user_id,
          createdAt: item.created_at,
          message: item.message || '',
          books,
          book: books[0]
        };
      });
      const all = more ? [...new Map([...state.inbox, ...items].map(item => [item.id, item])).values()] : items;
      const total = more ? state.inboxTotal : Number.isSafeInteger(value.total) ? value.total : all.length;
      emit({
        users: mergeUsers(value.users || []),
        inbox: all,
        inboxTotal: total,
        inboxNext: all.length >= total ? null : value.next || null
      });
    } finally {
      if (current(owner, epoch) && sequence === inboxSequence) emit({
        inboxLoading: false
      });
    }
  }
  async function safePage(loader) {
    const owner = state.ownerId;
    const epoch = generation;
    try {
      await loader(true);
    } catch (error) {
      if (current(owner, epoch) && error.name !== 'AbortError') emit({
        notice: error.message
      });
    }
  }
  async function load() {
    const owner = state.ownerId;
    const epoch = generation;
    emit({
      loading: true
    });
    try {
      await Promise.all([dashboard(), inbox()]);
    } catch (error) {
      if (current(owner, epoch) && error.name !== 'AbortError') emit({
        notice: error.message
      });
    } finally {
      if (current(owner, epoch)) emit({
        loading: false,
        loaded: true
      });
    }
  }
  async function library(friendId, more = false) {
    const owner = state.ownerId;
    const epoch = generation;
    if (!current(owner, epoch)) return;
    const sequence = ++librarySequence;
    const previous = state.library;
    const query = new URLSearchParams({
      library: friendId
    });
    if (more && previous.friendId === friendId && previous.next) {
      query.set('before', previous.next.before);
      query.set('beforeId', previous.next.beforeId);
    } else more = false;
    emit({
      library: {
        friendId,
        books: more ? previous.books : [],
        loading: true,
        error: '',
        next: null
      }
    });
    try {
      const value = await request(`?${query}`);
      if (!current(owner, epoch) || sequence !== librarySequence || state.panel?.kind !== 'library' || state.panel.friendId !== friendId) return;
      emit({
        library: {
          friendId,
          books: more ? [...new Map([...previous.books, ...value.books].map(book => [book.id, book])).values()] : value.books,
          loading: false,
          error: '',
          next: value.next
        }
      });
    } catch (error) {
      if (current(owner, epoch) && sequence === librarySequence && state.panel?.friendId === friendId && error.name !== 'AbortError') emit({
        library: {
          friendId,
          books: [],
          loading: false,
          error: error.status === 403 ? 'This reader keeps their shelf private.' : error.message,
          next: null
        }
      });
    }
  }
  function open(panel, root = false) {
    if (!enabled) return;
    if (['share', 'pick-book'].includes(panel.kind)) sendAttempt = null;
    emit({
      panel,
      panelStack: root ? [] : state.panel ? [...state.panelStack, state.panel] : [],
      notice: ''
    });
    if (panel.kind === 'library') void library(panel.friendId);
  }
  function search(query) {
    searchSequence++;
    const sequence = searchSequence;
    const owner = state.ownerId;
    const epoch = generation;
    clearTimeout(searchTimer);
    searchRequest?.abort();
    emit({
      searchResults: [],
      searchLoading: false
    });
    const value = query.trim();
    if (!enabled || value.length < 3 || value.length > 32 || !/^[\p{L}\p{N}_.-]+$/u.test(value)) return;
    emit({
      searchLoading: true
    });
    searchTimer = setTimeout(async () => {
      const controller = new AbortController();
      searchRequest = controller;
      try {
        const result = await request(`?q=${encodeURIComponent(value)}`, undefined, controller.signal);
        if (current(owner, epoch) && sequence === searchSequence) emit({
          ...mergeRelationships(result.friendships || [], true),
          searchResults: result.users || [],
          users: mergeUsers(result.users || []),
          searchLoading: false
        });
      } catch (error) {
        if (current(owner, epoch) && sequence === searchSequence && error.name !== 'AbortError') emit({
          searchLoading: false,
          notice: error.message
        });
      }
    }, 300);
  }
  async function act(action) {
    if (!enabled) return;
    if (['confirm-remove', 'cancel-remove', 'clear-notice'].includes(action.type)) {
      emit(action.type === 'clear-notice' ? {
        notice: ''
      } : {
        confirmRemove: action.type === 'confirm-remove' ? action.id : ''
      });
      return;
    }
    if (state.busy) return;
    const owner = state.ownerId;
    const epoch = generation;
    const originPanel = state.panel;
    let body;
    if (action.type === 'privacy') body = {
      action: 'privacy',
      targetId: action.id,
      visible: Boolean(action.value)
    };else if (action.type === 'share') {
      body = {
        action: 'send-share',
        recipientId: action.friendId,
        bookIds: (action.sharedBooks || []).map(book => book.id),
        message: action.message || ''
      };
      const fingerprint = JSON.stringify(body);
      if (sendAttempt?.fingerprint !== fingerprint) sendAttempt = {
        fingerprint,
        key: createRequestId()
      };
      body.idempotencyKey = sendAttempt.key;
    } else if (action.type === 'ignore') body = {
      action: 'ignore-share',
      targetId: action.id
    };else if (action.type === 'accept' || action.type === 'accept-books') {
      const item = state.inbox.find(item => item.id === action.id);
      if (!item) return;
      const selected = action.type === 'accept-books' ? item.books.filter(book => (action.bookIds || []).includes(book.id)).map(book => book.sharePosition) : null;
      if (selected && !selected.length) return;
      body = {
        action: 'accept-share',
        targetId: item.id,
        positions: selected
      };
    } else {
      const names = {
        'request': 'request',
        'accept-request': 'accept',
        'ignore-request': 'ignore',
        'cancel-request': 'cancel',
        'remove-friend': 'remove'
      };
      const name = names[action.type];
      if (!name) return;
      const targetId = name === 'request' ? action.id : state.relationships[action.id];
      if (!targetId) return;
      body = {
        action: name,
        targetId
      };
    }
    emit({
      busy: true,
      notice: ''
    });
    try {
      const value = await request('', body);
      if (!current(owner, epoch)) return;
      if (body.action === 'privacy') emit({
        libraryShares: {
          ...state.libraryShares,
          [value.result.friend_user_id]: Boolean(value.result.visible)
        },
        notice: 'Friend library visibility updated.',
        noticeMessage: {
          key: 'noticePrivacyUpdated'
        }
      });else if (body.action === 'send-share') {
        sendAttempt = null;
        const friend = state.users.find(user => user.id === action.friendId);
        emit({
          lastActivity: {
            ...state.lastActivity,
            [action.friendId]: new Date().toISOString()
          },
          ...(state.panel === originPanel ? {
            panel: null,
            panelStack: []
          } : {}),
          notice: `Sent to ${friend?.username || 'your friend'} 📚`,
          noticeMessage: {
            key: action.sharedBooks.length === 1 ? 'noticeSentOne' : 'noticeSent',
            params: {
              count: action.sharedBooks.length,
              name: friend?.username
            }
          }
        });
      } else if (body.action === 'ignore-share') {
        inboxSequence++;
        emit({
          inboxLoading: false,
          inboxTotal: Math.max(0, state.inboxTotal - 1),
          inbox: state.inbox.filter(item => item.id !== action.id),
          notice: 'Recommendation ignored.',
          noticeMessage: {
            key: 'noticeLiveIgnored'
          }
        });
      } else if (body.action === 'accept-share') {
        inboxSequence++;
        const result = value.result;
        const added = (result.added || []).map(book => ({
          ...book,
          tags: [],
          categories: []
        }));
        const recovered = (result.recovered || []).map(book => ({
          ...book,
          tags: [],
          categories: []
        }));
        if (added.length || recovered.length) onBooksAdded([...added, ...recovered], owner);
        emit({
          inboxLoading: false,
          inboxTotal: Math.max(0, state.inboxTotal - 1),
          inbox: state.inbox.filter(item => item.id !== action.id),
          notice: added.length ? `Added ${added.length} ${added.length === 1 ? 'book' : 'books'} · UNREAD + SUGGESTED.` : result.alreadyProcessed ? 'Recommendation already accepted.' : 'Already on your shelf.',
          noticeMessage: {
            key: added.length ? added.length === 1 ? 'noticeAddedOne' : 'noticeAdded' : result.alreadyProcessed ? 'noticeAlreadyAccepted' : 'noticeDuplicate',
            params: {
              count: added.length
            }
          }
        });
      } else {
        await dashboard();
        if (current(owner, epoch)) emit({
          confirmRemove: '',
          notice: 'Friends updated.',
          noticeMessage: {
            key: 'noticeFriendsUpdated'
          }
        });
      }
    } catch (error) {
      if (current(owner, epoch) && error.name !== 'AbortError') emit({
        notice: error.message
      });
    } finally {
      if (current(owner, epoch)) emit({
        busy: false
      });
    }
  }
  function setAccount(ownerId, active) {
    generation++;
    sendAttempt = null;
    enabled = Boolean(active && ownerId);
    clearTimeout(searchTimer);
    searchSequence++;
    searchRequest?.abort();
    for (const controller of requests) controller.abort();
    state = emptyLiveSocial(ownerId);
    for (const listener of listeners) listener();
    if (enabled) void load();
  }
  return {
    subscribe: listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    setAccount,
    open,
    root: panel => open(panel, true),
    close: () => emit({
      panel: null,
      panelStack: [],
      confirmRemove: ''
    }),
    back: () => {
      const panel = state.panelStack.at(-1) || null;
      emit({
        panel,
        panelStack: state.panelStack.slice(0, -1),
        confirmRemove: ''
      });
      if (panel?.kind === 'library') void library(panel.friendId);
    },
    search,
    act,
    loadFriends: () => safePage(dashboard),
    loadInbox: () => safePage(inbox),
    loadLibrary: () => state.panel?.kind === 'library' && library(state.panel.friendId, true),
    refresh: load
  };
}
