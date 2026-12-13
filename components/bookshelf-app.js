'use client';

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createLocalObjectUrl, revokeLocalObjectUrl } from '@/lib/ui/local-object-urls';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowDownAZ,
  Bell,
  LoaderCircle,
  BookMarked,
  BookPlus,
  BookOpen,
  ChevronLeft,
  Globe2,
  Grid2X2,
  ImageIcon,
  Library,
  SlidersHorizontal,
  Rows3,
  UserRound,
} from 'lucide-react';
import { useFeedbackAdmin } from '@/components/feedback-menu';
import FeedbackForm from '@/components/feedback-form';
import ConfirmDialog from '@/components/confirm-dialog';
import TesterTools from '@/components/tester-tools';
import LibraryHighlights from '@/components/library-highlights';
import { socialNoticeText } from '@/lib/social/messages';
import { useLiveSocial } from '@/components/live-social';
import { PreviewSocialPanel, SocialToolbar, socialBadgeText, usePreviewSocial } from '@/components/preview-social';
import { FAVORITES_CHANGED_EVENT, FRIENDSHIP_CHANGED_EVENT, MobileTabBar, SHELL_OPEN_EVENT } from '@/components/mobile-tab-bar';
import { DiscoverPage, DiscoverSearch } from '@/components/discover-page';
import { HomeTop } from '@/components/home-top';
import { activeHomeChip } from '@/lib/home-rows';
import { FAVORITES_LIMIT } from '@/components/reader-profile-editor';
import { LibrarySearch } from '@/components/library-search';
import { TesterFab } from '@/components/tester-fab';
import { DeskSidebar } from '@/components/desktop-shell';
import { selectedBookMetadata } from '@/lib/book-search/field-adapters';
import { canonicalBook } from '@/lib/community/model';
import { changedBookIds, createPrivateLibraryCache, mergeLibraryManifest } from '@/lib/cache/private-library';
import { fetchLibraryDelta } from '@/lib/cache/library-sync';
import { createSignedUrlCache } from '@/lib/ui/signed-url-cache';
import { localDateKey, previousLocalDateKey, lockDailyBook } from '@/lib/daily-book';
import Dropdown from '@/components/dropdown';
import { blurActiveFormControl } from '@/lib/ui/blur-active-control';
import { detectIdentifier } from '@/lib/book-search/identifier';
import { buildBookSearchRequest } from '@/lib/book-search/request';
import { countryAppLanguage, normalizeCountryCode, shouldAutoDetectCountry } from '@/lib/book-search/country';
import { enrichSuggestionCovers, fetchSuggestionCover, withEnrichedCover } from '@/lib/book-search/cover-enrichment';
import { normalizeSearchLanguage } from '@/lib/book-search/session-language';
import { isMissingCountryColumnError, mergeProfileData, PROFILE_COUNTRY_SELECT } from '@/lib/profile-persistence';
import { createSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabase/browser';
import { appLanguages, createTranslator, normalizeAppLanguage } from '@/lib/i18n';
import { getHydrationState, isCurrentUserRequest, shouldCreateProfile } from '@/lib/auth/hydration';
import { isPassiveSameAccountAuthEvent } from '@/lib/auth/session-events';
import { matchesCredentialSession } from '@/lib/auth/credential-session';
import { isAuthSessionError, withAuthRetry } from '@/lib/supabase/session-recovery';
import { createDismissInteractionGuard } from '@/lib/ui/dismiss-interaction-guard';
import { lockBodyScroll } from '@/lib/ui/body-scroll-lock';
import { friendlyErrorKey } from '@/lib/ui/friendly-error';
import { onboardingDone, TOUR_REVISION_AT } from '@/lib/onboarding';
import { LEGAL_VERSION } from '@/lib/legal';
import { LibrarySkeleton } from '@/components/loading-skeleton';
import { BusyLabel } from '@/components/busy-dots';
import GettingStarted, { checklistModel, markChecklist, readChecklistState } from '@/components/getting-started';
import { keepFocusedFieldVisible } from '@/lib/ui/keyboard-reveal';
import { startDismissDebug, recordDismissDebug } from '@/lib/ui/dismiss-debug';
import { CURRENT_RELEASE_ID } from '@/lib/release';
import { profilePath } from '@/lib/profile/view';
import { foldSearchText } from '@/lib/search-fold';
import { useReorderAnimation } from '@/lib/ui/reorder-animation';
import { canUseObjectUrls, formatExportTimestamp, formatSupabaseProfileSyncError, inferMetadataFromTags, isBookDraftDirty, isBookLookupReady, isMetadataTag, isMissingBookIdentifierColumnError, isMissingBookMetadataColumnError, isMissingColumnError, isMissingProfileExperienceColumnError, isPostReleaseAccount, isRecoverySession, isValidUsernameValue, localizeBookLanguageLabel, normalizeBookLanguage, normalizeBookMediaType, normalizeTagList, normalizeTheme, pickRandomDefaultAvatarId, preloadCoverUrl, resolveThemePreference, safeDecodePath, sanitizeFilenamePart } from '@/lib/library-helpers';
import { Avatar, Cover, PrivateCoverCacheContext, SocialAvatar } from '@/components/book-cover';
import { AppLogo, OAuthButtons, PasswordField, RecoveryPage, UsernameInput, UsernameSetupPrompt } from '@/components/account-forms';
import { BulkActionBar, FilterSheet, InteractionDebugPanel, PinnedToolbar, ReleaseSplash } from '@/components/library-panels';
import { Badges, BookCard } from '@/components/book-card';
import { bookSearchText } from '@/lib/library-search-text';
import { AccountMenu } from '@/components/account-menu';
import { BookModal, LendingDialog } from '@/components/book-modal';
import { ProfileModal } from '@/components/profile-modal';
import { OnboardingTour } from '@/components/onboarding-tour';

const supabase = createSupabaseBrowserClient();

const baseTabs = [
  // My Library is every book: owned, lent, borrowed and suggested.
  { id: 'all', name: 'My Library', icon: Library, kind: 'system', group: 'show' },
  // Owned leaves out borrowed copies and friends' suggestions; a lent book is still yours.
  { id: 'owned', name: 'Owned', icon: BookMarked, kind: 'system', group: 'ownership' },
  { id: 'lent', name: 'Lent', icon: UserRound, kind: 'system', group: 'ownership' },
  { id: 'borrowed', name: 'Borrowed', icon: BookOpen, kind: 'system', group: 'ownership' },
];

// The filter menu lists its filters under these headings, then Select Books under Manage.
// My Library leads the menu on its own, with no heading.
// Kinds of book: the side bar lists all three; the phone menu lists them once the library has a
// comic or a manga.
const bookTypes = [['book', ['book', '', null, undefined]], ['comics', ['comic', 'graphic_novel']], ['manga', ['manga']]];

function bookMatchesType(book, type) {
  const kinds = bookTypes.find(([id]) => id === type)?.[1];
  return !kinds || kinds.includes(book.media_type);
}

const emptyDraft = {
  id: null,
  title: '',
  author: '',
  cover_url: '',
  cover_path: '',
  cover_display_url: '',
  coverFile: null,
  coverPreviewUrl: '',
  removeCover: false,
  language: '',
  publisher: '',
  publication_year: '',
  isbn: '',
  barcode: '',
  media_type: 'book',
  series: '',
  issue_number: '',
  status: 'owned',
  is_read: false,
  lent_to: '',
  tags: [],
  tagInput: '',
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

const bookCoverBucket = 'book-covers';

const themeStorageKey = 'liquid-bookshelf:theme';

const preAuthLanguageKey = 'liquid_bookshelf_language';

const searchLanguageStorageKey = 'liquid-bookshelf:book-search-language';

const currentReleaseId = CURRENT_RELEASE_ID;

const largeMetadataKeyPattern = /(profile_?image|image|avatar|photo|picture|pfp)/i;

function readSearchLanguageSession() {
  try {
    return normalizeSearchLanguage(window.sessionStorage.getItem(searchLanguageStorageKey));
  } catch {
    return 'all';
  }
}

function writeSearchLanguageSession(value) {
  try {
    window.sessionStorage.setItem(searchLanguageStorageKey, normalizeSearchLanguage(value));
  } catch {
    // Session storage can be unavailable in privacy-restricted browsers.
  }
}

function readPreAuthLanguage() {
  const value = window.localStorage.getItem(preAuthLanguageKey);
  return ['en', 'tr', 'de'].includes(value) ? value : null;
}

function interactionDebugElement(target) {
  let node = target;
  while (node && node !== document) {
    if (node.dataset?.interactionDebug) return node;
    node = node.parentElement;
  }
  return null;
}

function interactionDebugTarget(target) {
  return interactionDebugElement(target)?.dataset.interactionDebug || null;
}

// The app stays mounted across / and /u/… (app/(shell)/layout.js). Away from /, it shows that
// page (a reader's profile) instead of the library but keeps its windows: account settings,
// Friends, Inbox, Add Book and the phone bar.
export default function BookshelfApp({ discoveryDemo = false, liveSocialEnabled = false, hostedSocial = false, checklistPreview = false, children = null }) {
  const pathname = usePathname();
  const router = useRouter();
  const embedded = Boolean(pathname) && pathname !== '/';
  const [session, setSession] = useState(null);
  const [arrangeMenuOpen, setArrangeMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsView, setSettingsView] = useState('main');
  // Phones: the Discover tab shows its page in place of the library; Home brings the library back.
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [profileFromSettings, setProfileFromSettings] = useState(false);
  const authWelcomeRef = useRef(null);
  const [books, setBooks] = useState([]);
  const [tags, setTags] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeTab, setActiveTab] = useState('all');
  const [readFilter, setReadFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  // The page is filtered by searchText, set on Enter or the magnifier. The box's own typed text
  // lives in LibrarySearch, so typing doesn't redraw the whole app.
  const [sortBy, setSortBy] = useState('recent');
  const [searchText, setSearchText] = useState('');
  const [bookLookup, setBookLookup] = useState('');
  const [addSearchRequest, setAddSearchRequest] = useState(0);
  // Favourite books on your profile (ids, in order), toggled with the star on a book's page.
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [coverCandidates, setCoverCandidates] = useState([]);
  const [communityEntity, setCommunityEntity] = useState(null);
  const [selectedBookNotice, setSelectedBookNotice] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [draftBaseline, setDraftBaseline] = useState(emptyDraft);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [signInLoading, setSignInLoading] = useState(false);
  // Forgot password: the reset email's link lands on /?reset-password=1 (via /auth/confirm),
  // signed in for the recovery, where the reader picks a new password.
  const [resetEmailState, setResetEmailState] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [passwordResetOpen, setPasswordResetOpen] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptLegal, setAcceptLegal] = useState(false);
  // Set by the first Create Account press: from then on, missing or wrong fields are outlined in red.
  const [signupTried, setSignupTried] = useState(false);
  // The username copied over from the sign-in box, so a later identifier replaces it instead of sticking.
  const carriedUsernameRef = useRef('');
  const [editFromDetail, setEditFromDetail] = useState(false);
  const [legalSaving, setLegalSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showSigninPassword, setShowSigninPassword] = useState(false);
  const [authMode, setAuthMode] = useState('signin');
  const [signupBusy, setSignupBusy] = useState(false);
  const [usernameAvailability, setUsernameAvailability] = useState('idle');
  const [username, setUsername] = useState('');
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupDeepLoading, setLookupDeepLoading] = useState(false);
  const [lookupDiagnostics, setLookupDiagnostics] = useState(null);
  const [deepLookupAvailable, setDeepLookupAvailable] = useState(false);
  const [searchLanguage, setSearchLanguage] = useState('all');
  const [modal, setModal] = useState(null);
  const [feedbackModal, setFeedbackModal] = useState(null);
  const [dailyDate, setDailyDate] = useState(() => localDateKey());
  const [dailyLock, setDailyLock] = useState(null);
  const dailyLockRef = useRef(null);
  const [libraryCache, setLibraryCache] = useState(null);
  const [librarySynced, setLibrarySynced] = useState(false);
  const localCacheRef = useRef(null);
  const localCachePendingRef = useRef(null);
  const cacheSaveChainRef = useRef(Promise.resolve());
  const cacheClearBaselineRef = useRef(null);
  const cachePruneStateRef = useRef(null);
  const storageUrlCacheRef = useRef(null);
  storageUrlCacheRef.current ||= createSignedUrlCache();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  // Checked once per signed-in account (the old account menu that used to trigger it is gone):
  // the owner gets the Tester tools button and the feedback inbox link.
  const isFeedbackAdmin = useFeedbackAdmin(session?.user?.id, Boolean(session?.user));
  // Testers can hide the round Tester tools button (Settings); remembered in this browser.
  const [testerButtonHidden, setTesterButtonHidden] = useState(false);
  useEffect(() => { try { setTesterButtonHidden(localStorage.getItem('liquid-bookshelf:tester-button') === 'hidden'); } catch { /* Shown. */ } }, []);
  function toggleTesterButton() {
    setTesterButtonHidden((hidden) => {
      try { localStorage.setItem('liquid-bookshelf:tester-button', hidden ? 'shown' : 'hidden'); } catch { /* Not remembered. */ }
      return !hidden;
    });
  }
  const [accountMenuView, setAccountMenuView] = useState('main');
  const [countryCode, setCountryCode] = useState('');
  const [countryInitializedAt, setCountryInitializedAt] = useState('');
  const [languageInitializedAt, setLanguageInitializedAt] = useState('');
  const [accountMenuPosition, setAccountMenuPosition] = useState({});
  const [openMenuId, setOpenMenuId] = useState(null);
  // The quick menu opens while the finger is still down; without this, Safari carries on the
  // hold over the page behind it and starts selecting text (blue highlight, magnifier).
  useEffect(() => {
    if (!openMenuId) return undefined;
    const root = document.documentElement;
    const stopSelection = (event) => event.preventDefault();
    root.classList.add('no-text-select');
    document.addEventListener('selectstart', stopSelection);
    return () => {
      root.classList.remove('no-text-select');
      document.removeEventListener('selectstart', stopSelection);
      window.getSelection?.()?.removeAllRanges();
    };
  }, [openMenuId]);
  const [viewMode, setViewMode] = useState('medium');
  // Set while the one-time switch to the phone cover grid is applied, so the save below does not
  // write the old view back first.
  const skipViewSaveRef = useRef(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [themePreference, setThemePreference] = useState('system');
  const [appLanguage, setAppLanguage] = useState('en');
  const [profileImage, setProfileImage] = useState('');
  const [profileAvatarId, setProfileAvatarId] = useState('');
  const [profileAvatarPath, setProfileAvatarPath] = useState('');
  const [authIdentities, setAuthIdentities] = useState([]);
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);
  const [lastSeenRelease, setLastSeenRelease] = useState('');
  const [profileReady, setProfileReady] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authVersion, setAuthVersion] = useState(0);
  const [libraryLoadError, setLibraryLoadError] = useState('');
  const [profileLoadError, setProfileLoadError] = useState('');
  const [updateSplashOpen, setUpdateSplashOpen] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  // Menu tours: a short tour of one menu the first time it opens (see contextTourSteps).
  const [contextTour, setContextTour] = useState(null);
  const [contextTourStep, setContextTourStep] = useState(0);
  const [tourStep, setTourStep] = useState(0);
  const pendingInviteRef = useRef('');
  const inviteTriedRef = useRef(false);
  const [tourReplayMode, setTourReplayMode] = useState(false);
  const [mobileTourLayout, setMobileTourLayout] = useState(false);
  const [lendingRequest, setLendingRequest] = useState(null);
  const [confirmRequest, setConfirmRequest] = useState(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkProgress, setBulkProgress] = useState('');
  const [booksLoaded, setBooksLoaded] = useState(false);
  const [interactionDebugEnabled, setInteractionDebugEnabled] = useState(false);
  const [interactionEvents, setInteractionEvents] = useState([]);
  const lookupTimer = useRef(null);
  const lookupAbort = useRef(null);
  const lookupCache = useRef(new Map());
  const coverSearchGenerationRef = useRef(0);
  // null = unknown, false = hosted profiles table has no country columns yet (keep choices in memory only).
  const profileCountryColumnsAvailableRef = useRef(null);
  const countryDetectionAttemptRef = useRef('');
  const noticeTimer = useRef(null);
  const selectedBookNoticeTimer = useRef(null);
  const filterMenuRef = useRef(null);
  const accountButtonRef = useRef(null);
  const accountMenuRef = useRef(null);
  const tourOpenedFilterMenu = useRef(false);
  // The first-run tour's current target, so it can open Reading together on phones.
  const autoOnboardingHandledRef = useRef(false);
  const metadataSanitizeRef = useRef(new Set());
  const profileLoadRef = useRef(0);
  const libraryLoadRef = useRef(0);
  const currentUserIdRef = useRef(null);
  const bookIdentifierColumnsAvailableRef = useRef(null);
  const authGenerationRef = useRef(0);
  const validatedAuthRef = useRef(null);
  const authRecoveryNoticeRef = useRef(false);
  const signInPendingRef = useRef(false);
  const credentialSessionRef = useRef(null);
  const signInPasswordRef = useRef(null);
  const pendingThemePreferenceRef = useRef(null);
  const pendingAuthLanguageRef = useRef(null);
  const dismissInteractionGuardRef = useRef(null);
  const interactionMenuOpenRef = useRef(false);
  const interactionModalRef = useRef(null);
  const interactionEditBookIdRef = useRef(null);
  if (!dismissInteractionGuardRef.current) {
    dismissInteractionGuardRef.current = createDismissInteractionGuard();
  }
  interactionMenuOpenRef.current = Boolean(openMenuId || accountMenuOpen || filterMenuOpen);
  interactionModalRef.current = modal;
  interactionEditBookIdRef.current = modal === 'edit' ? draft.id || null : null;

  const configured = isSupabaseConfigured();
  const hydrationState = getHydrationState({
    authReady,
    profileReady,
    profileError: profileLoadError,
    booksLoaded,
    booksError: libraryLoadError,
    loading,
  });
  const preferenceKey = session?.user?.id ? `liquid-bookshelf:${session.user.id}` : 'liquid-bookshelf:guest';
  const t = useMemo(() => createTranslator(appLanguage), [appLanguage]);
  const localizedTabs = useMemo(
    () =>
      baseTabs.map((tab) => ({
        ...tab,
        name: {
          all: t('myLibrary'),
          owned: t('filterOwned'),
          lent: t('lent'),
          borrowed: t('borrowed'),
          read: t('read'),
          unread: t('unread'),
          comics: t('filterComics'),
          manga: t('mediaManga'),
        }[tab.id] || tab.name,
      })),
    [t],
  );
  const localizedSortOptions = useMemo(
    () =>
      sortOptions.map(([value, label]) => [
        value,
        { recent: t('recentlyAdded'), 'title-asc': t('sortTitleAsc'), 'title-desc': t('sortTitleDesc'), 'author-asc': t('sortAuthorAsc'), 'author-desc': t('sortAuthorDesc') }[value] || label,
      ]),
    [t],
  );
  const localizedViewOptions = useMemo(
    () =>
      viewOptions.map(([value, Icon, label]) => [
        value,
        { list: t('list'), medium: t('grid'), cover: t('covers') }[value] || label,
        Icon,
      ]),
    [t],
  );
  const ActiveViewIcon = localizedViewOptions.find(([value]) => value === viewMode)?.[2] || Grid2X2;

  useEffect(() => {
    const savedTheme = normalizeTheme(localStorage.getItem(themeStorageKey) || document.documentElement.dataset.theme);
    if (savedTheme) setThemePreference(savedTheme);
    const savedLanguage = readPreAuthLanguage();
    setAppLanguage(savedLanguage || 'en');
    if (savedLanguage) return undefined;
    // First visit, nothing chosen yet: the sign-in page speaks the language of where the reader
    // is (Türkiye: Turkish; Germany, Austria, Switzerland, the Netherlands: German; else English),
    // and a new account starts with it. Picking a language on the page always wins.
    let cancelled = false;
    fetch('/api/country', { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        // Signed-in readers keep the language saved in their profile.
        if (cancelled || !data?.country || readPreAuthLanguage() || currentUserIdRef.current) return;
        const detected = countryAppLanguage(data.country);
        setAppLanguage(detected);
        try { localStorage.setItem(preAuthLanguageKey, detected); } catch { /* Storage may be unavailable. */ }
      })
      .catch(() => { /* Location is optional; English stays. */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    setSearchLanguage(readSearchLanguageSession());
  }, []);

  function handlePreAuthLanguageChange(nextLanguage) {
    const normalizedLanguage = normalizeAppLanguage(nextLanguage);
    setAppLanguage(normalizedLanguage);
    localStorage.setItem(preAuthLanguageKey, normalizedLanguage);
    if (!session?.user) pendingAuthLanguageRef.current = normalizedLanguage;
  }

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('reset-password') !== '1') return;
    window.history.replaceState({}, '', window.location.pathname);
    setPasswordResetOpen(true);
  }, []);

  async function requestPasswordReset(event) {
    event.preventDefault();
    const address = resetEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setLoginError(t('resetNeedsEmail')); return; }
    if (!supabase || resetEmailState === 'sending') return;
    setLoginError('');
    setResetEmailState('sending');
    const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: `${window.location.origin}/auth/confirm` });
    if (error && error.status !== 400 && error.status !== 404) {
      setResetEmailState('');
      setLoginError(t(error.status === 429 ? 'resetTooMany' : friendlyErrorKey(error)));
      return;
    }
    // Same answer whether or not the address has an account, so it can't be used to look them up.
    setResetEmailState('sent');
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('auth_error') !== 'oauth_failed') return;
    showNotice(t('oauthFailed'), 'error');
    window.history.replaceState({}, '', window.location.pathname);
  }, [t]);

  useEffect(() => {
    if (!configured || session || authMode !== 'signup') {
      setUsernameAvailability('idle');
      return undefined;
    }
    const usernameValue = username.trim();
    if (!usernameValue) {
      setUsernameAvailability('idle');
      return undefined;
    }
    if (!isValidUsernameValue(usernameValue)) {
      setUsernameAvailability('invalid');
      return undefined;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setUsernameAvailability('checking');
      try {
        const response = await fetch('/api/auth/username-availability', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ username: usernameValue }),
          signal: controller.signal,
        });
        const result = await response.json();
        setUsernameAvailability(result.available ? 'available' : (result.invalid ? 'invalid' : (result.unavailable || !response.ok ? 'unavailable' : 'taken')));
      } catch (error) {
        if (error?.name !== 'AbortError') setUsernameAvailability('unavailable');
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [authMode, configured, session, username]);

  useEffect(() => {
    let cancelled = false;
    if (!supabase || !session?.user) {
      setAuthIdentities([]);
      return undefined;
    }

    supabase.auth.getUserIdentities().then(({ data, error }) => {
      if (cancelled) return;
      setAuthIdentities(error ? [] : (data?.identities || []));
    });

    return () => {
      cancelled = true;
    };
  }, [session?.user?.id]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    function applyTheme() {
      const resolved = resolveThemePreference(themePreference, media.matches);
      document.documentElement.dataset.theme = themePreference;
      document.documentElement.dataset.resolvedTheme = resolved;
      document.documentElement.style.colorScheme = resolved;
    }

    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [themePreference]);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return undefined;
    }

    let cancelled = false;
    const pendingSettles = new Set();
    const initializationGeneration = authGenerationRef.current;
    async function settleIncomingSession(incomingSession, event, eventGeneration) {
      const incomingUserId = incomingSession?.user?.id || null;
      if (currentUserIdRef.current && currentUserIdRef.current !== incomingUserId) {
        resetAuthenticatedDataForUserChange();
      }
      currentUserIdRef.current = incomingUserId;

      let resolvedSession = incomingSession;
      let resolvedUser = incomingSession?.user || null;
      let validated = false;
      if (event === 'SIGNED_IN' && matchesCredentialSession(credentialSessionRef.current, incomingSession)) {
        resolvedUser = credentialSessionRef.current.user;
        credentialSessionRef.current = null;
        resolvedSession = { ...incomingSession, user: resolvedUser };
        validated = true;
      } else if (event === 'SIGNED_IN') {
        setAuthReady(false);
        const userResult = await withAuthRetry(
          supabase,
          () => supabase.auth.getUser(),
          { context: 'signed-in-user' },
        );
        if (cancelled || eventGeneration !== authGenerationRef.current) return;
        if (!userResult?.data?.user) {
          resetSignedOutState();
          currentUserIdRef.current = null;
          setSession(null);
          setAuthReady(true);
          setSignInLoading(false);
          setLoginError(userResult?.authRecovery?.failed ? t('loginWrong') : t('loginUnavailable'));
          return;
        }
        resolvedUser = userResult.data.user;
        validated = true;
        const { data: latestSessionData } = await supabase.auth.getSession();
        resolvedSession = latestSessionData?.session
          ? { ...latestSessionData.session, user: resolvedUser }
          : { ...incomingSession, user: resolvedUser };
        if (cancelled || eventGeneration !== authGenerationRef.current) return;
      }

      const guestPrefs = JSON.parse(localStorage.getItem('liquid-bookshelf:guest') || '{}');
      const userKey = `liquid-bookshelf:${resolvedUser?.id || incomingUserId}`;
      const userPrefs = JSON.parse(localStorage.getItem(userKey) || '{}');
      localStorage.setItem(userKey, JSON.stringify({ ...guestPrefs, ...userPrefs }));
      pendingAuthLanguageRef.current = readPreAuthLanguage();
      applySavedThemePreference(resolvedUser);
      sanitizeAuthMetadata(resolvedUser);
      if (validated) validatedAuthRef.current = { userId: resolvedUser.id, generation: eventGeneration };
      setSession(resolvedSession);
      setAuthReady(true);
      setSignInLoading(false);
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, incomingSession) => {
      // A reset link that lands on the app itself (not /auth/confirm) still opens the
      // new-password window.
      if (event === 'PASSWORD_RECOVERY' && incomingSession) setPasswordResetOpen(true);
      if (event === 'INITIAL_SESSION') {
        if (!incomingSession) {
          authRecoveryNoticeRef.current = false;
          currentUserIdRef.current = null;
          resetSignedOutState({ preserveCredentials: true });
          setSession(null);
          setAuthReady(true);
        } else {
          if (currentUserIdRef.current && currentUserIdRef.current !== incomingSession.user.id) {
            resetAuthenticatedDataForUserChange();
          }
          currentUserIdRef.current = incomingSession.user.id;
          setSession(incomingSession);
          setAuthReady(false);
        }
        return;
      }

      // Supabase may repeat these events when a background tab resumes. For the
      // same account they only refresh auth state; library/profile data remains valid.
      if (isPassiveSameAccountAuthEvent(event, incomingSession?.user?.id, currentUserIdRef.current)) {
        setSession(incomingSession);
        return;
      }
      const eventGeneration = authGenerationRef.current + 1;
      authGenerationRef.current = eventGeneration;

      if (event === 'SIGNED_OUT' || !incomingSession) {
        credentialSessionRef.current = null;
        setSignInLoading(false);
        authRecoveryNoticeRef.current = false;
        currentUserIdRef.current = null;
        resetSignedOutState();
        setSession(null);
        setAuthReady(true);
        return;
      }

      authRecoveryNoticeRef.current = false;
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        setAuthVersion((current) => current + 1);
      }

      // Leave the SDK notification before calling its auth APIs or consuming the credential response.
      const timer = window.setTimeout(() => {
        pendingSettles.delete(timer);
        if (!cancelled && eventGeneration === authGenerationRef.current) void settleIncomingSession(incomingSession, event, eventGeneration);
      }, 0);
      pendingSettles.add(timer);
    });

    resolveInitialAuthSession().then(({ session: resolvedSession, user: freshUser, expired, recovery, validated }) => {
      if (cancelled || authGenerationRef.current !== initializationGeneration) return;

      if (expired || !resolvedSession) {
        currentUserIdRef.current = null;
        resetSignedOutState({ preserveCredentials: !expired });
        setSession(null);
        setAuthReady(true);
        if (expired) {
          showNotice(recovery?.clockSkew ? t('deviceClockIncorrect') : t('sessionExpired'), 'warning');
        }
        return;
      }

      authGenerationRef.current += 1;
      currentUserIdRef.current = freshUser?.id || resolvedSession.user.id;
      if (validated) validatedAuthRef.current = { userId: currentUserIdRef.current, generation: authGenerationRef.current };
      setAuthVersion((current) => current + 1);
      pendingAuthLanguageRef.current = readPreAuthLanguage();
      applySavedThemePreference(freshUser || resolvedSession.user);
      sanitizeAuthMetadata(freshUser || resolvedSession.user);
      setSession(resolvedSession);
      setAuthReady(true);
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
      pendingSettles.forEach(timer => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    // Same width as the phone layout (bottom bar, Sort & View button).
    const media = window.matchMedia('(max-width: 800px)');
    function updateMobileTourLayout() {
      setMobileTourLayout(media.matches);
    }
    updateMobileTourLayout();
    media.addEventListener('change', updateMobileTourLayout);
    return () => media.removeEventListener('change', updateMobileTourLayout);
  }, []);

  // The filter menu reaches down to the bottom of the screen when its rows need the room.
  useLayoutEffect(() => {
    const menu = filterMenuRef.current;
    if (!filterMenuOpen || !menu) return undefined;
    const fit = () => menu.style.setProperty('--menu-room', `${Math.max(160, Math.floor(window.innerHeight - menu.getBoundingClientRect().top - 12))}px`);
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [filterMenuOpen]);

  useEffect(() => {
    if (!filterMenuOpen) return undefined;

    function handleFilterMenuKeydown(event) {
      if (event.key === 'Escape') {
        setFilterMenuOpen(false);
      }
    }

    document.addEventListener('keydown', handleFilterMenuKeydown);
    return () => {
      document.removeEventListener('keydown', handleFilterMenuKeydown);
    };
  }, [filterMenuOpen]);

  useEffect(() => {
    const saved = JSON.parse(localStorage.getItem(preferenceKey) || '{}');
    // Phones open on the cover grid once after the redesign; later choices are remembered again.
    const phone = window.matchMedia('(max-width: 800px)').matches;
    if (phone && !saved.coverGridDefault) {
      setViewMode('cover');
      skipViewSaveRef.current = true;
      localStorage.setItem(preferenceKey, JSON.stringify({ ...saved, viewMode: 'cover', coverGridDefault: true }));
    } else if (saved.viewMode) setViewMode(saved.viewMode);
    if (!session?.user) {
      setProfileImage('');
      setProfileAvatarId('');
      setProfileAvatarPath('');
      setUsername('');
      setProfileLoadError('');
      return;
    }
    if (!authReady) return;

    loadUserProfile(session.user);
  }, [authReady, authVersion, preferenceKey, session?.user?.id]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!authReady || !shouldAutoDetectCountry({
      userId,
      profileReady,
      countryCode,
      countryInitializedAt,
      attemptedUserId: countryDetectionAttemptRef.current,
    })) return;
    countryDetectionAttemptRef.current = userId;

    async function initializeCountry() {
      try {
        const response = await fetch('/api/country', { cache: 'no-store' });
        if (!response.ok) return;
        const data = await response.json();
        const detected = normalizeCountryCode(data.country);
        if (!detected || currentUserIdRef.current !== userId) return;
        await saveCountryPreference(detected, { detected: true, initializeLanguage: !languageInitializedAt });
      } catch {
        // Country detection is optional. Manual selection stays available in the account menu.
      }
    }

    initializeCountry();
  }, [authReady, countryCode, countryInitializedAt, languageInitializedAt, profileReady, session?.user?.id]);

  useEffect(() => {
    if (skipViewSaveRef.current) { skipViewSaveRef.current = false; return; }
    const saved = JSON.parse(localStorage.getItem(preferenceKey) || '{}');
    localStorage.setItem(preferenceKey, JSON.stringify({ ...saved, viewMode }));
  }, [preferenceKey, viewMode]);

  useEffect(() => {
    if (!authReady || !session?.user || !supabase) return;
    const metadata = session.user.user_metadata || {};
    if (!metadata.profileImage && !metadata.profile_image) return;
    protectedRequest(
      () => supabase.auth.updateUser({ data: { profileImage: null, profile_image: null } }),
      'auth-metadata-cleanup',
    ).then(({ data, error }) => {
      if (!error && data?.user) setSession((current) => (current ? { ...current, user: data.user } : current));
    });
  }, [authReady, authVersion, session?.user?.id]);

  useEffect(() => {
    window.clearTimeout(noticeTimer.current);
    if (!notice?.message) return undefined;

    const duration = notice.duration || (notice.type === 'error' || notice.type === 'warning' ? 3600 : 1500);
    noticeTimer.current = window.setTimeout(() => setNotice(null), duration);
    return () => window.clearTimeout(noticeTimer.current);
  }, [notice]);

  useEffect(() => {
    const productionHosts = new Set(['liquid-bookshelf.vercel.app', 'www.liquid-bookshelf.vercel.app']);
    const enabled = new URLSearchParams(window.location.search).get('interactionDebug') === '1'
      && !productionHosts.has(window.location.hostname);
    setInteractionDebugEnabled(enabled);
  }, []);

  useEffect(() => {
    if (!interactionDebugEnabled) return undefined;

    const eventTypes = ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'click'];
    function recordInteraction(event) {
      const target = interactionDebugTarget(event.target);
      if (!target) return;
      const targetElement = interactionDebugElement(event.target);
      const rect = target === 'menu-backdrop' && targetElement
        ? (() => {
          const bounds = targetElement.getBoundingClientRect();
          return `${Math.round(bounds.width)}x${Math.round(bounds.height)} @ ${Math.round(bounds.left)},${Math.round(bounds.top)}`;
        })()
        : '';
      setInteractionEvents((current) => [
        ...current.slice(-19),
        {
          type: event.type,
          target,
          currentTarget: 'document',
          pointerType: event.pointerType || 'n/a',
          pointerId: Number.isFinite(event.pointerId) ? event.pointerId : 'n/a',
          timeStamp: Math.round(event.timeStamp),
          menuOpen: interactionMenuOpenRef.current,
          modal: interactionModalRef.current,
          editOpen: interactionModalRef.current === 'edit',
          activeEditBookId: interactionEditBookIdRef.current,
          rect,
        },
      ]);
    }

    eventTypes.forEach((type) => document.addEventListener(type, recordInteraction, true));
    return () => eventTypes.forEach((type) => document.removeEventListener(type, recordInteraction, true));
  }, [interactionDebugEnabled]);

  useEffect(() => {
    const guard = dismissInteractionGuardRef.current;

    function blockRepeatedDismissal(event) {
      if (!guard.blockRepeatedEvent(event)) return false;
      recordDismissDebug('dismiss-repeat-blocked', { type: event.type, pointerType: event.pointerType || '' });
      event.preventDefault();
      event.stopImmediatePropagation();
      return true;
    }

    function beginInteraction(event) {
      if (blockRepeatedDismissal(event)) return;
      guard.start(event);
    }

    function consumeDismissedClick(event) {
      if (blockRepeatedDismissal(event)) return;
      const dismissal = guard.consume(event);
      if (!dismissal) return;
      event.preventDefault();
      event.stopPropagation();
      dismissal.onDismiss?.(event);
    }

    function clearDismissedInteraction() {
      guard.clear();
    }

    document.addEventListener('pointerdown', beginInteraction, true);
    document.addEventListener('click', consumeDismissedClick, true);
    document.addEventListener('pointerup', blockRepeatedDismissal, true);
    document.addEventListener('keydown', blockRepeatedDismissal, true);
    document.addEventListener('pointercancel', clearDismissedInteraction, true);
    return () => {
      document.removeEventListener('pointerdown', beginInteraction, true);
      document.removeEventListener('click', consumeDismissedClick, true);
      document.removeEventListener('pointerup', blockRepeatedDismissal, true);
      document.removeEventListener('keydown', blockRepeatedDismissal, true);
      document.removeEventListener('pointercancel', clearDismissedInteraction, true);
    };
  }, []);

  useEffect(() => {
    if (!session?.user) {
      setBooks([]);
      setTags([]);
      setCategories([]);
      resetSignedOutState();
      return;
    }
    if (!authReady) return;
    refreshLibrary();
  }, [authReady, authVersion, session?.user?.id]);

  useEffect(() => {
    window.clearTimeout(lookupTimer.current);
    lookupAbort.current?.abort();
    const detected = detectIdentifier(bookLookup);
    const lookupReady = isBookLookupReady(detected);
    if (!['add', 'edit'].includes(modal) || !suggestionsOpen || !lookupReady) {
      if (!modal || !lookupReady) setSuggestions([]);
      if (!modal || !lookupReady) setCoverCandidates([]);
      setLookupLoading(false);
      return;
    }

    const generation = ++coverSearchGenerationRef.current;
    lookupTimer.current = window.setTimeout(async () => {
      const query = detected.value;
      const cacheKey = `${detected.type}:${normalizeSearchText(query)}|${searchLanguage}|${countryCode || 'none'}|${appLanguage}|fast`;
      const cached = lookupCache.current.get(cacheKey);
      if (cached) {
        setSuggestions(cached.results);
        setCoverCandidates(cached.coverCandidates || []);
        setLookupDiagnostics(cached.diagnostics || null);
        setDeepLookupAvailable(true);
        setLookupLoading(false);
        enrichVisibleSuggestionCovers(cached.results, generation);
        return;
      }

      const controller = new AbortController();
      lookupAbort.current = controller;
      setLookupLoading(true);
      setLookupDiagnostics(null);
      setDeepLookupAvailable(false);
      try {
        const data = await fetchBookSuggestions(query, 'fast', controller.signal);
        lookupCache.current.set(cacheKey, data);
        setSuggestions(data.results);
        setCoverCandidates(data.coverCandidates || []);
        setLookupDiagnostics(data.diagnostics || null);
        setDeepLookupAvailable(true);
        enrichVisibleSuggestionCovers(data.results, generation);
      } catch (error) {
        if (error.name === 'AbortError') return;
        setSuggestions([]);
        setCoverCandidates([]);
        setLookupDiagnostics(null);
        setDeepLookupAvailable(false);
        showNotice(t('searchUnavailableTypeIt'), 'warning');
      } finally {
        if (!controller.signal.aborted) setLookupLoading(false);
      }
    }, 280);
  }, [appLanguage, bookLookup, countryCode, modal, searchLanguage, suggestionsOpen]);

  useEffect(() => {
    function closeMenus(event) {
      if (!event.target.closest?.('.book-menu, .menu-popover')) setOpenMenuId(null);
    }
    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        if (document.querySelector('.confirm-dialog, .dropdown-popover, .tour-layer')) return;
        setOpenMenuId(null);
        setAccountMenuOpen(false);
        if (modal === 'add' || modal === 'edit' || modal === 'view') {
          dismissInteractionGuardRef.current.request(event, requestCloseBookModal);
        } else if (modal === 'profile') return;
        else if (modal) setModal(null);
      }
    }
    document.addEventListener('pointerdown', closeMenus);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeMenus);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [modal, draft, draftBaseline]);

  useEffect(() => {
    let scrollTimer;
    const markScrolling = () => {
      document.documentElement.classList.add('is-page-scrolling');
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => document.documentElement.classList.remove('is-page-scrolling'), 180);
    };
    window.addEventListener('scroll', markScrolling, true);
    return () => { window.clearTimeout(scrollTimer); window.removeEventListener('scroll', markScrolling, true); document.documentElement.classList.remove('is-page-scrolling'); };
  }, []);

  useLayoutEffect(() => {
    if (!accountMenuOpen) return undefined;

    function positionAccountMenu() {
      const rect = accountButtonRef.current?.getBoundingClientRect();
      if (!rect) return;

      const viewportWidth = Math.min(window.innerWidth, document.documentElement.clientWidth);
      const edge = Math.max(12, Math.min(viewportWidth * .02, 32));
      const menuWidth = accountMenuRef.current?.offsetWidth || Math.min(viewportWidth * .24, 368);
      const left = Math.min(
        viewportWidth - menuWidth - edge,
        Math.max(edge, rect.right - menuWidth),
      );
      const menuHeight = accountMenuRef.current?.offsetHeight || 0;
      const top = Math.max(edge, Math.min(rect.bottom + 10, window.innerHeight - menuHeight - edge));
      setAccountMenuPosition(current => current['--app-menu-top'] === `${top}px` && current['--app-menu-left'] === `${left}px` && current['--app-menu-height'] === `${menuHeight}px` ? current : { '--app-menu-top': `${top}px`, '--app-menu-left': `${left}px`, '--app-menu-height': `${menuHeight}px` });
    }

    positionAccountMenu();
    window.addEventListener('resize', positionAccountMenu);
    window.addEventListener('scroll', positionAccountMenu, true);

    function closeAccountMenuOnEscape(event) {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
        setAccountMenuView('main');
      }
    }

    document.addEventListener('keydown', closeAccountMenuOnEscape);
    return () => {
      window.removeEventListener('resize', positionAccountMenu);
      window.removeEventListener('scroll', positionAccountMenu, true);
      document.removeEventListener('keydown', closeAccountMenuOnEscape);
    };
  }, [accountMenuOpen, accountMenuView]);

  function consumeDismissClick(event, onDismiss) {
    if (event.type === 'pointerdown') dismissInteractionGuardRef.current.mark(event, onDismiss);
    event.stopPropagation();
    if (event.type === 'click') event.preventDefault();
    if (event.type === 'click') onDismiss();
  }

  function closeAccountMenuFromBackdropClick(event) {
    consumeDismissClick(event, () => {
      setAccountMenuOpen(false);
      setAccountMenuView('main');
    });
  }

  function closeBookMenuFromBackdropClick(event) {
    consumeDismissClick(event, () => setOpenMenuId(null));
  }

  // While a quick menu is open its backdrop covers the page, so a right-click on another book
  // lands here: open that book's menu (or just close this one) instead of the browser's menu.
  function switchBookMenuFromBackdrop(event) {
    event.preventDefault();
    event.stopPropagation();
    dismissInteractionGuardRef.current.clear();
    const card = document.elementsFromPoint(event.clientX, event.clientY).find((element) => element.matches?.('.library-view .book-card[data-book-id]'));
    setOpenMenuId(card?.dataset.bookId || null);
  }

  function cancelDismissInteraction(event) {
    dismissInteractionGuardRef.current.clear();
    event.stopPropagation();
  }

  function appendInteractionDebugEvent(target) {
    if (!interactionDebugEnabled) return;
    setInteractionEvents((current) => [
      ...current.slice(-19),
      {
        type: 'state',
        target,
        currentTarget: 'app',
        pointerType: 'n/a',
        pointerId: 'n/a',
        timeStamp: Math.round(performance.now()),
        menuOpen: interactionMenuOpenRef.current,
        modal: interactionModalRef.current,
        editOpen: interactionModalRef.current === 'edit',
        activeEditBookId: interactionEditBookIdRef.current,
        rect: '',
      },
    ]);
  }

  function handleAuthRecoveryFailure(recovery) {
    if (!recovery?.failed || authRecoveryNoticeRef.current) return;
    authRecoveryNoticeRef.current = true;
    if (!recovery.refreshed) {
      authGenerationRef.current += 1;
      resetSignedOutState();
      setSession(null);
      setAuthReady(true);
    }
    showNotice(recovery.clockSkew ? t('deviceClockIncorrect') : t('sessionExpired'), 'warning');
  }

  async function protectedRequest(operation, context) {
    const result = await withAuthRetry(supabase, operation, { context });
    handleAuthRecoveryFailure(result?.authRecovery);
    return result;
  }
  const protectedRequestRef = useRef(protectedRequest);
  protectedRequestRef.current = protectedRequest;
  const notesUserId = session?.user?.id || '';
  // Personal notes live in their own table and are fetched per opened book, never synced with the library.
  const notesStore = useMemo(() => supabase && notesUserId ? {
    async load(bookId) {
      const { data, error } = await protectedRequestRef.current(() => supabase.from('book_notes').select('body').eq('book_id', bookId).maybeSingle(), 'book-notes-load');
      if (error) throw error;
      return data?.body || '';
    },
    async save(bookId, body) {
      const { error } = await protectedRequestRef.current(() => body
        ? supabase.from('book_notes').upsert({ book_id: bookId, user_id: notesUserId, body, updated_at: new Date().toISOString() })
        : supabase.from('book_notes').delete().eq('book_id', bookId), 'book-notes-save');
      if (error) throw error;
    },
  } : null, [supabase, notesUserId]);

  async function ensureLocalCache() {
    const userId = currentUserIdRef.current;
    const generation = authGenerationRef.current;
    if (!userId || !supabase || !authReady) return null;
    if (localCacheRef.current?.userId === userId) return localCacheRef.current;
    if (localCachePendingRef.current?.userId === userId && localCachePendingRef.current.generation === generation) return localCachePendingRef.current.promise;
    const promise = (async () => {
      // Startup/sign-in already validated this exact account and auth generation.
      // A cached session alone never grants access to private browser data.
      if (validatedAuthRef.current?.userId !== userId || validatedAuthRef.current.generation !== generation) {
        const { data, error } = await supabase.auth.getUser();
        if (error || data?.user?.id !== userId || currentUserIdRef.current !== userId || authGenerationRef.current !== generation) return null;
        validatedAuthRef.current = { userId, generation };
      }
      if (currentUserIdRef.current !== userId || authGenerationRef.current !== generation) return null;
      const cache = createPrivateLibraryCache(userId, () => currentUserIdRef.current === userId && authGenerationRef.current === generation);
      localCacheRef.current = cache;
      setLibraryCache(cache);
      if (process.env.NODE_ENV === 'development') window.__liquidBookshelfCacheMetrics = cache.metrics;
      return cache;
    })();
    localCachePendingRef.current = { userId, generation, promise };
    try { return await promise; } finally { if (localCachePendingRef.current?.promise === promise) localCachePendingRef.current = null; }
  }

  async function refreshLibrary() {
    if (!supabase || !session?.user || !authReady) return;
    const loadId = ++libraryLoadRef.current;
    const userId = session.user.id;
    const sessionGeneration = authGenerationRef.current;
    const isCurrentLoad = () => loadId === libraryLoadRef.current && sessionGeneration === authGenerationRef.current && currentUserIdRef.current === userId;
    setLibraryLoadError('');setLibrarySynced(false);setLoading(true);
    const cache = await ensureLocalCache();
    const cached = await cache?.readLibrary();
    if (!isCurrentLoad()) return;
    if (cached) {setBooks(cached.books);setTags(cached.tags);setCategories(cached.categories);setBooksLoaded(true);setLoading(false);}
    const unwrap = result => { if(result.error) throw result.error; return result.data || []; };
    try {
      // Page the small manifest so libraries larger than the API's row cap remain complete.
      const manifestPromise = (async () => {
        const manifest = [];
        for(let offset=0;;offset+=500) {
          const page = unwrap(await protectedRequest(() => supabase.from('books')
            .select('id,updated_at,cover_path,cover_url,book_tags(tag_id),book_categories(category_id)')
            .eq('user_id',userId).order('id').range(offset,offset+499), 'books-manifest'));
          if(!isCurrentLoad()) return [];
          manifest.push(...page);if(page.length<500) break;
        }
        return [...new Map(manifest.map(row=>[row.id,row])).values()];
      })();
      const loadDictionary = async table => {
        const records=[];
        for(let offset=0;;offset+=500) {
          const page=unwrap(await protectedRequest(()=>{
            let query=supabase.from(table).select('*').eq('user_id',userId);
            if(table==='categories')query=query.order('sort_order');
            return query.order('name').order('id').range(offset,offset+499);
          },`${table}-load`));
          if(!isCurrentLoad())return [];
          records.push(...page);if(page.length<500)break;
        }
        return [...new Map(records.map(row=>[row.id,row])).values()];
      };
      const [manifest,nextTags,nextCategories] = await Promise.all([
        manifestPromise,loadDictionary('tags'),loadDictionary('categories'),
      ]);
      if(!isCurrentLoad()) return;
      if(cache) cache.metrics.manifestRows += manifest.length;
      const ids = changedBookIds(cached?.books || [], manifest);
      const fetched = await fetchLibraryDelta(ids, async batch => unwrap(await protectedRequest(
        () => supabase.from('books').select('*').eq('user_id',userId).in('id',batch), 'books-delta'
      )), isCurrentLoad);
      if (!isCurrentLoad()) return;
      if (cache) cache.metrics.fullRowsFetched += fetched.length;
      const nextBooks=mergeLibraryManifest(cached?.books || [],fetched,manifest,nextTags,nextCategories);
      setBooks(nextBooks);setTags(nextTags);setCategories(nextCategories);setBooksLoaded(true);setLibrarySynced(true);setLoading(false);
    } catch(error) {
      if(!isCurrentLoad()) return;
      setLoading(false);setBooksLoaded(true);setLibrarySynced(true);
      if(cached && !isAuthSessionError(error)) showNotice(t('cachedLibraryShown'),'warning');
      else setLibraryLoadError(isAuthSessionError(error)?t('sessionExpired'):t(friendlyErrorKey(error, 'libraryLoadFailed')));
    }
  }

  cachePruneStateRef.current={books,avatarPath:profileReady?profileAvatarPath:undefined};
  useEffect(() => {
    if(!libraryCache || !authReady || !booksLoaded || !librarySynced || libraryCache.userId !== session?.user?.id) return;
    const baseline=cacheClearBaselineRef.current;
    if(baseline && baseline.books===books && baseline.tags===tags && baseline.categories===categories) return;
    cacheClearBaselineRef.current=null;
    cacheSaveChainRef.current=cacheSaveChainRef.current.then(()=>libraryCache.saveLibrary(books,tags,categories)).then(()=>libraryCache.pruneImages(cachePruneStateRef.current.books,cachePruneStateRef.current.avatarPath)).catch(()=>{});
  }, [books,tags,categories,booksLoaded,librarySynced,libraryCache,authReady,session?.user?.id,profileReady,profileAvatarPath]);

  async function getBookCoverSignedUrl(path) {
    if (!supabase || !path) return '';
    return storageUrlCacheRef.current.resolve(currentUserIdRef.current, bookCoverBucket, path, async () => {
      const { data, error } = await protectedRequest(
        () => supabase.storage.from(bookCoverBucket).createSignedUrl(path, 60 * 60),
        'book-cover-signed-url',
      );
      if (error) {
        if (isAuthSessionError(error)) return '';
        console.warn('[Bookshelf covers] Signed cover URL failed', { path, error });
        return '';
      }
      return data?.signedUrl || '';
    });
  }

  async function importExternalBookCover(bookId, externalCoverUrl) {
    const response = await fetch('/api/book-cover/import', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ bookId, externalCoverUrl }),
    });
    let result = {};
    try {
      result = await response.json();
    } catch {
      result = {};
    }
    if (!response.ok || !result.coverPath) {
      throw new Error(result.error || t('coverBackupSkipped'));
    }
    return result;
  }

  async function fetchBookSuggestions(query, mode = 'fast', signal) {
    const { params } = buildBookSearchRequest(query, {
      mode,
      language: searchLanguage,
      locale: appLanguage,
      country: countryCode,
    });
    const response = await fetch(`/api/book-search?${params}`, { signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || t('bookSearchFailed'));
    return {
      results: data.results || [],
      coverCandidates: data.coverCandidates || [],
      diagnostics: data.diagnostics || null,
    };
  }

  // Fills in covers for the top suggestions that came back without one; stale searches are dropped.
  function enrichVisibleSuggestionCovers(results, generation = ++coverSearchGenerationRef.current) {
    return enrichSuggestionCovers(results, {
      isCurrent: () => generation === coverSearchGenerationRef.current,
      onCover: (book, cover) => {
        const enriched = withEnrichedCover(book, cover);
        setSuggestions((current) => current.map((candidate) => candidate.id === book.id ? enriched : candidate));
        setCoverCandidates((current) => [...current.filter((candidate) => candidate.id !== book.id), enriched]);
      },
    });
  }

  async function showMoreEditions() {
    const query = bookLookup.trim();
    const detected = detectIdentifier(query);
    if (!isBookLookupReady(detected) || lookupDeepLoading) return;

    lookupAbort.current?.abort();
    const controller = new AbortController();
    lookupAbort.current = controller;
    const cacheKey = `${detected.type}:${normalizeSearchText(detected.value)}|${searchLanguage}|${countryCode || 'none'}|${appLanguage}|deep`;
    const cached = lookupCache.current.get(cacheKey);
    if (cached) {
      setSuggestions(cached.results);
      setCoverCandidates(cached.coverCandidates || []);
      setLookupDiagnostics(cached.diagnostics || null);
      setDeepLookupAvailable(false);
      enrichVisibleSuggestionCovers(cached.results);
      return;
    }

    setLookupDeepLoading(true);
    try {
      const data = await fetchBookSuggestions(query, 'deep', controller.signal);
      lookupCache.current.set(cacheKey, data);
      setSuggestions(data.results);
      setCoverCandidates(data.coverCandidates || []);
      setLookupDiagnostics(data.diagnostics || null);
      setDeepLookupAvailable(false);
      enrichVisibleSuggestionCovers(data.results);
    } catch (error) {
      if (error.name !== 'AbortError') showNotice(t('searchDeepUnavailable'), 'warning');
    } finally {
      if (!controller.signal.aborted) setLookupDeepLoading(false);
    }
  }

  function updateBookInState(bookId, changes) {
    setBooks((currentBooks) =>
      currentBooks.map((book) => (book.id === bookId ? { ...book, ...changes } : book)),
    );
  }

  function removeBooksFromState(bookIds) {
    const idSet = new Set(bookIds);
    setBooks((currentBooks) => currentBooks.filter((book) => !idSet.has(book.id)));
  }

  function rememberNewTags(nextTags) {
    if (!nextTags?.length) return;
    setTags((currentTags) => {
      const merged = [...currentTags];
      nextTags.forEach((tag) => {
        if (!merged.some((existing) => existing.id === tag.id)) merged.push(tag);
      });
      return merged.sort((a, b) => a.name.localeCompare(b.name));
    });
  }

  // Create Account: Enter moves to the next empty box, like Sign In, and only submits once all are filled
  // (it used to submit straight away and mark every remaining box red).
  function enterToNextField(event) {
    if (event.key !== 'Enter' || event.target.tagName !== 'INPUT' || event.target.type === 'checkbox') return;
    const fields = [...event.currentTarget.querySelectorAll('input:not([type=checkbox]):not([type=hidden])')];
    const next = fields.slice(fields.indexOf(event.target) + 1).find((field) => !field.value);
    if (next) { event.preventDefault(); next.focus(); }
  }

  async function signIn(event) {
    event.preventDefault();
    if (!supabase || !authReady || signInPendingRef.current) return;
    const form = new FormData(event.currentTarget);
    const identifier = String(form.get('signin_identifier') || email).trim();
    const submittedPassword = String(form.get('password') || password);
    if (!identifier || !submittedPassword) {
      setLoginError(!identifier ? t('enterUsernameOrEmail') : t('enterPassword'));
      event.currentTarget.querySelector(!identifier ? '#signin-identifier' : '#signin-password')?.focus();
      return;
    }

    setLoginError('');
    credentialSessionRef.current = null;
    signInPendingRef.current = true;
    setSignInLoading(true);
    try {
      let data;
      let error;
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
        ({ data, error } = await supabase.auth.signInWithPassword({ email: identifier, password: submittedPassword }));
      } else {
        const response = await fetch('/api/auth/username-login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ username: identifier, password: submittedPassword }),
          signal: AbortSignal.timeout(20000),
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok && result.session) {
          ({ data, error } = await supabase.auth.setSession(result.session));
        } else {
          error = new Error(response.status === 401 ? t('loginWrong') : t('loginUnavailable'));
          error.status = [401, 429].includes(response.status) ? response.status : 503;
        }
      }
      if (error) {
        setLoginError(error.status === 429 ? t('loginTooMany') : error.status >= 500 || error.name === 'AuthRetryableFetchError' || error.status === 0 ? t('loginUnavailable') : t('loginWrong'));
        return;
      }
      credentialSessionRef.current = { user: data.user, accessToken: data.session?.access_token, receivedAt: Date.now() };
      // Metadata cleanup already runs after the authenticated session settles.
      showNotice(t('signedIn'), 'success');
    } catch {
      setLoginError(t('loginUnavailable'));
    } finally {
      signInPendingRef.current = false;
      setSignInLoading(false);
    }
  }

  function authRedirectUrl() {
    return `${window.location.origin}/auth/callback?next=/`;
  }

  async function continueWithProvider(provider) {
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: authRedirectUrl(),
        scopes: provider === 'google' ? 'openid email profile' : undefined,
      },
    });
    if (error) showNotice(t('oauthCouldNotStart'), 'error');
  }

  async function connectProvider(provider) {
    if (!supabase || !session?.user) return;
    const { error } = await supabase.auth.linkIdentity({
      provider,
      options: {
        redirectTo: authRedirectUrl(),
        scopes: provider === 'google' ? 'openid email profile' : undefined,
      },
    });
    if (error) {
      const alreadyLinked = error.code === 'identity_already_exists' || /already|linked|identity/i.test(error.message || '');
      showNotice(alreadyLinked ? t('googleAlreadyConnected') : t('oauthCouldNotConnect'), 'error');
    }
  }

  async function disconnectProvider(provider) {
    if (!supabase || !session?.user) return;
    const identity = authIdentities.find((item) => item.provider === provider);
    if (!identity) return;
    if (authIdentities.length <= 1) {
      showNotice(t('cannotDisconnectOnlyMethod'), 'warning');
      return;
    }
    const { error } = await supabase.auth.unlinkIdentity(identity);
    if (error) {
      showNotice(t('oauthCouldNotDisconnect'), 'error');
      return;
    }
    setAuthIdentities((current) => current.filter((item) => item.identity_id !== identity.identity_id));
    showNotice(t('googleDisconnected'), 'success');
  }

  async function sanitizeAuthMetadata(user) {
    if (!supabase || !user) return false;
    const metadata = user.user_metadata || {};
    const metadataText = JSON.stringify(metadata);
    const cleanup = {};

    Object.entries(metadata).forEach(([key, value]) => {
      if (typeof value !== 'string') return;
      const looksLikeImageData = value.startsWith('data:image/') || value.includes(';base64,');
      const isLargeImageishValue = largeMetadataKeyPattern.test(key) && value.length > 256;
      const isOversizedString = value.length > 2048;
      if (looksLikeImageData || isLargeImageishValue || isOversizedString) cleanup[key] = null;
    });

    if (typeof metadata.profileImage === 'string' && metadata.profileImage) cleanup.profileImage = null;
    if (typeof metadata.profile_image === 'string' && metadata.profile_image) cleanup.profile_image = null;

    if (Object.keys(cleanup).length === 0) return false;

    const sanitizeKey = `${user.id}:${Object.keys(cleanup).sort().join(',') || metadataText.length}`;
    if (metadataSanitizeRef.current.has(sanitizeKey)) return false;
    metadataSanitizeRef.current.add(sanitizeKey);

    const { data, error } = await protectedRequest(
      () => supabase.auth.updateUser({ data: cleanup }),
      'auth-metadata-sanitize',
    );
    if (error) {
      showNotice(t(friendlyErrorKey(error)), 'error');
      return false;
    }
    if (data?.user) setSession((current) => (current ? { ...current, user: data.user } : current));
    return true;
  }

  // One sign-up form: check the username and email, then the passwords, then create the account.
  async function signUp(event) {
    event.preventDefault();
    if (signupBusy) return;
    setSignupTried(true);
    setSignupBusy(true);
    try {
      if (!(await checkSignupIdentity())) return;
      if (!supabase || !password) {
        showNotice(t('enterSignupFields'), 'warning');
        return;
      }
      if (!acceptLegal) {
        showNotice(t('legalAcceptFirst'), 'warning');
        return;
      }
      if (password !== confirmPassword) {
        showNotice(t('passwordsMustMatch'), 'warning');
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/confirm`,
          data: {
            username: username.trim(),
            profileAvatarId: pickRandomDefaultAvatarId(),
            themePreference,
            appLanguage,
            legal_version: LEGAL_VERSION,
            legal_accepted_at: new Date().toISOString(),
          },
        },
      });
      if (error) {
        const duplicateUsername = /duplicate|unique|profiles_username_ci_key|already exists/i.test(error.message || '');
        showNotice(duplicateUsername ? t('usernameTaken') : t('signupFailed'), 'error');
        if (duplicateUsername) setUsernameAvailability('taken');
        return;
      }
      // An email that already has an account (Google included) gets no email and a user with no
      // identities back, so say so instead of "check your email".
      if (data?.user && !data.user.identities?.length) {
        // Long enough to read the whole thing; tapping it still closes it.
        showNotice(t('emailAlreadyRegistered'), 'warning', { duration: 10000 });
        return;
      }
      showNotice(t('accountCreated'), 'success');
    } finally {
      setSignupBusy(false);
    }
  }

  // Checks the username (rules, then availability) and email before an account is created.
  async function checkSignupIdentity() {
    if (!username.trim()) {
      showNotice(t('chooseUsername'), 'warning');
      return false;
    }
    if (!isValidUsernameValue(username)) {
      showNotice(t('usernameRules'), 'warning');
      return false;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      showNotice(t('validEmail'), 'warning');
      return false;
    }
    if (usernameAvailability !== 'available') {
      setUsernameAvailability('checking');
      try {
        const response = await fetch('/api/auth/username-availability', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ username: username.trim() }),
        });
        const result = await response.json();
        if (!response.ok || result.unavailable) {
          setUsernameAvailability('unavailable');
          showNotice(t('usernameAvailabilityUnavailable'), 'warning');
          return false;
        }
        if (!result.available) {
          setUsernameAvailability('taken');
          showNotice(t('usernameTaken'), 'warning');
          return false;
        }
        setUsernameAvailability('available');
      } catch {
        setUsernameAvailability('unavailable');
        showNotice(t('usernameAvailabilityUnavailable'), 'warning');
        return false;
      }
    }
    return true;
  }

  function resetSignedOutState({ preserveCredentials = false } = {}) {
    setBooks([]);setTags([]);setCategories([]);
    localCacheRef.current?.dispose();
    localCacheRef.current = null;
    localCachePendingRef.current = null;
    validatedAuthRef.current = null;
    setLibraryCache(null);setLibrarySynced(false);setDailyLock(null);dailyLockRef.current=null;

    storageUrlCacheRef.current.clear();
    setModal(null);
    setOpenMenuId(null);
    setProfileImage('');
    setProfileAvatarId('');
    setProfileAvatarPath('');
    setCountryCode('');
    setCountryInitializedAt('');
    setLanguageInitializedAt('');
    countryDetectionAttemptRef.current = '';
    setAuthIdentities([]);
    setOnboardingCompleted(false);
    setLastSeenRelease('');
    setProfileReady(false);
    setProfileLoadError('');
    setUpdateSplashOpen(false);
    setTourActive(false);
    setTourStep(0);
    setTourReplayMode(false);
    autoOnboardingHandledRef.current = false;
    setBooksLoaded(false);
    setLibraryLoadError('');
    setAppLanguage(readPreAuthLanguage() || 'en');
    if (!preserveCredentials) {
      setUsername('');
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setAuthMode('signin');
    }
    setBookLookup('');
    setSuggestions([]);
    setCoverCandidates([]);
    setSelectedBookNotice(false);
    setSuggestionsOpen(false);
    setDraft(emptyDraft);
    setNotice(null);
    setSelectionMode(false);
    setSelectedIds(new Set());
    setBulkProgress('');
    setFilterMenuOpen(false);
    setLendingRequest(null);
    setConfirmRequest(null);
  }

  function resetAuthenticatedDataForUserChange() {
    localCacheRef.current?.dispose();
    localCacheRef.current = null;
    localCachePendingRef.current = null;
    validatedAuthRef.current = null;
    setLibraryCache(null);setLibrarySynced(false);setDailyLock(null);dailyLockRef.current=null;

    setModal(null);
    setDraft(emptyDraft);
    setDraftBaseline(emptyDraft);
    setCommunityEntity(null);
    storageUrlCacheRef.current.clear();
    setBooks([]);
    setTags([]);
    setCategories([]);
    setBooksLoaded(false);
    setLibraryLoadError('');
    setProfileLoadError('');
    setProfileReady(false);
    setProfileImage('');
    setProfileAvatarId('');
    setProfileAvatarPath('');
    setOnboardingCompleted(false);
    setLastSeenRelease('');
    setUsername('');
  }

  function showNotice(message, type = 'info', { duration } = {}) {
    setNotice({ message, type, duration, id: Date.now() });
  }

  async function resolveInitialAuthSession() {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData?.session) {
      return { session: null, user: null, expired: false };
    }

    const userResult = await withAuthRetry(
      supabase,
      () => supabase.auth.getUser(),
      { context: 'startup-user' },
    );
    if (userResult?.data?.user) {
      const { data: latestSessionData } = await supabase.auth.getSession();
      const latestSession = latestSessionData?.session || sessionData.session;
      return {
        session: { ...latestSession, user: userResult.data.user },
        user: userResult.data.user,
        validated: true,
        expired: false,
      };
    }

    if (userResult?.authRecovery?.failed && !userResult.authRecovery.refreshed) {
      return { session: null, user: null, expired: true, recovery: userResult.authRecovery };
    }

    return { session: sessionData.session, user: sessionData.session.user, expired: false };
  }

  async function lookupBookIdentifier(value, signal) {
    const detected = typeof value === 'object' ? value : detectIdentifier(value);
    if (!isBookLookupReady(detected) || detected.type === 'text') throw new Error(t('invalidIdentifier'));
    const cacheKey = `${detected.type}:${detected.value}|all|${countryCode || 'none'}|${appLanguage}|deep`;
    const cached = lookupCache.current.get(cacheKey);
    const data = cached || await (async () => {
      const { params } = buildBookSearchRequest(detected.value, {
        mode: 'deep',
        language: 'all',
        locale: appLanguage,
        country: countryCode,
      });
      const response = await fetch(`/api/book-search?${params}`, { signal });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || t('bookSearchFailed'));
      const normalizedPayload = {
        results: payload.results || [],
        coverCandidates: payload.coverCandidates || [],
        diagnostics: payload.diagnostics || null,
      };
      lookupCache.current.set(cacheKey, normalizedPayload);
      return normalizedPayload;
    })();

    setSuggestions(data.results);
    setCoverCandidates(data.coverCandidates);
    setLookupDiagnostics(data.diagnostics);
    setDeepLookupAvailable(false);
    enrichVisibleSuggestionCovers(data.results);
    if (data.results[0]) {
      useSuggestion(data.results[0]);
      return { found: true, detected, result: data.results[0] };
    }

    setDraft((current) => ({
      ...current,
      isbn: detected.lookup === 'isbn' ? detected.value : current.isbn,
      barcode: detected.lookup === 'isbn' ? current.barcode : detected.value,
      media_type: detected.lookup === 'comic' ? 'comic' : current.media_type,
    }));
    setSuggestionsOpen(false);
    setSelectedBookNotice(false);
    return { found: false, detected };
  }

  function applySavedThemePreference(user) {
    if (!user) return;
    const metadata = user.user_metadata || {};
    const savedTheme = normalizeTheme(metadata.themePreference || metadata.theme_preference) || 'system';
    if (pendingThemePreferenceRef.current && savedTheme !== pendingThemePreferenceRef.current) return;
    if (pendingThemePreferenceRef.current === savedTheme) pendingThemePreferenceRef.current = null;
    setThemePreference(savedTheme);
    localStorage.setItem(themeStorageKey, savedTheme);
  }

  async function handleThemePreferenceChange(nextPreference) {
    const nextThemePreference = normalizeTheme(nextPreference) || 'system';
    pendingThemePreferenceRef.current = nextThemePreference;
    setThemePreference(nextThemePreference);
    localStorage.setItem(themeStorageKey, nextThemePreference);

    if (!session?.user || !supabase) {
      pendingThemePreferenceRef.current = null;
      return;
    }

    const { data, error } = await protectedRequest(
      () => supabase.auth.updateUser({ data: { themePreference: nextThemePreference } }),
      'theme-preference-save',
    );
    if (error) {
      pendingThemePreferenceRef.current = null;
      showNotice(t('themeSaveFailed'), 'warning');
      return;
    }
    pendingThemePreferenceRef.current = null;
    if (data?.user) setSession((current) => (current ? { ...current, user: data.user } : current));
  }

  async function handleAppLanguageQuickChange(nextLanguage) {
    const normalizedLanguage = normalizeAppLanguage(nextLanguage);
    setAppLanguage(normalizedLanguage);
    if (!supabase || !session?.user) return;
    const { error } = await protectedRequest(
      () => supabase
        .from('profiles')
        .upsert({
          user_id: session.user.id,
          username,
          avatar_path: profileAvatarPath || null,
          profile_avatar_id: profileAvatarPath ? null : profileAvatarId,
          app_language: normalizedLanguage,
        }),
      'profile-language-quick-change',
    );
    if (isMissingColumnError(error, 'app_language')) {
      showNotice(t('appLanguageNeedsMigration'), 'warning');
      return;
    }
    if (error) {
      showNotice(t(friendlyErrorKey(error)), 'warning');
      return;
    }
    await markLanguageInitialized();
  }

  // Records that the user chose a language so country detection never overrides it. Best effort:
  // a missing column only disables this marker and never affects the language save above.
  async function markLanguageInitialized() {
    if (languageInitializedAt) return;
    const initializedAt = new Date().toISOString();
    setLanguageInitializedAt(initializedAt);
    if (!supabase || !session?.user || profileCountryColumnsAvailableRef.current === false) return;
    const { error } = await protectedRequest(
      () => supabase.from('profiles').upsert({ user_id: session.user.id, language_initialized_at: initializedAt }),
      'profile-language-initialized',
    );
    if (isMissingCountryColumnError(error)) profileCountryColumnsAvailableRef.current = false;
  }

  function handleSearchLanguageChange(nextLanguage) {
    const normalizedLanguage = normalizeSearchLanguage(nextLanguage);
    setSearchLanguage(normalizedLanguage);
    writeSearchLanguageSession(normalizedLanguage);
  }

  async function saveCountryPreference(nextCountry, { detected = false, initializeLanguage = false } = {}) {
    const normalizedCountry = normalizeCountryCode(nextCountry);
    const initializedAt = detected || !countryInitializedAt ? new Date().toISOString() : countryInitializedAt;
    setCountryCode(normalizedCountry);
    setCountryInitializedAt(initializedAt);
    // Without a signed-in user, or while the hosted profiles table lacks the country columns,
    // the choice lives in memory only and nothing is shown to the user.
    if (!supabase || !session?.user || profileCountryColumnsAvailableRef.current === false) return true;
    const nextLanguage = initializeLanguage && !languageInitializedAt ? countryAppLanguage(normalizedCountry) : '';
    const { error } = await protectedRequest(
      () => supabase.from('profiles').upsert({
        user_id: session.user.id,
        country_code: normalizedCountry || null,
        country_initialized_at: initializedAt,
        ...(nextLanguage ? { app_language: nextLanguage, language_initialized_at: initializedAt } : {}),
      }),
      'country-preference-save',
    );
    if (isMissingCountryColumnError(error)) {
      profileCountryColumnsAvailableRef.current = false;
      return true;
    }
    if (error) {
      if (!detected) showNotice(t('countrySaveFailed'), 'warning');
      return false;
    }
    profileCountryColumnsAvailableRef.current = true;
    if (nextLanguage) {
      setAppLanguage(nextLanguage);
      setLanguageInitializedAt(initializedAt);
    }
    if (!detected) showNotice(t('countryUpdated'), 'success');
    return true;
  }

  // This browser's copy of the reader's profile, shown at once on the next visit (after the
  // account is validated) while the server copy loads. Only for accounts past onboarding, so a
  // stale copy can never start or skip the welcome tour.
  const profileSnapshotKey = (userId) => `liquid-bookshelf:profile:${userId}`;
  function readProfileSnapshot(userId) {
    try { const value = JSON.parse(localStorage.getItem(profileSnapshotKey(userId)) || 'null'); return value?.onboarding_completed_at ? value : null; } catch { return null; }
  }
  function applyProfileFields(profile, fallbackUsername, fallbackAvatarId, appLanguageOverride) {
    setUsername(profile.username || fallbackUsername);
    setAppLanguage(appLanguageOverride || normalizeAppLanguage(profile.app_language || 'en'));
    setOnboardingCompleted(onboardingDone(profile.onboarding_completed_at));
    setLastSeenRelease(profile.last_seen_release || '');
    setProfileAvatarPath(profile.avatar_path || '');
    setProfileAvatarId(profile.avatar_path ? '' : (profile.profile_avatar_id || fallbackAvatarId));
  }

  async function loadUserProfile(user = session?.user) {
    if (!supabase || !user) return;
    const loadId = profileLoadRef.current + 1;
    profileLoadRef.current = loadId;
    const userId = user.id;
    const sessionGeneration = authGenerationRef.current;
    let keepCurrentProfileVisible = profileReady && currentUserIdRef.current === userId;
    const isCurrentProfileLoad = () => loadId === profileLoadRef.current
      && isCurrentUserRequest({
        requestUserId: userId,
        currentUserId: currentUserIdRef.current,
        requestGeneration: sessionGeneration,
        currentGeneration: authGenerationRef.current,
      });

    if (!keepCurrentProfileVisible) setProfileReady(false);
    setProfileLoadError('');
    autoOnboardingHandledRef.current = false;
    const fallbackUsername = user.user_metadata?.username || '';
    const fallbackAvatarId = user.user_metadata?.profileAvatarId || user.user_metadata?.profile_avatar_id || pickRandomDefaultAvatarId();
    const initialLastSeenRelease = isPostReleaseAccount(user) ? currentReleaseId : null;
    const snapshot = !keepCurrentProfileVisible && !pendingAuthLanguageRef.current ? readProfileSnapshot(userId) : null;
    if (snapshot) {
      applyProfileFields(snapshot, fallbackUsername, fallbackAvatarId);
      if (snapshot.country_code) setCountryCode(normalizeCountryCode(snapshot.country_code));
      setProfileReady(true);
      keepCurrentProfileVisible = true;
    }

    // The optional country fields load alongside the profile, not after it.
    const countryPromise = profileCountryColumnsAvailableRef.current !== false
      ? protectedRequest(() => supabase.from('profiles').select(PROFILE_COUNTRY_SELECT).eq('user_id', userId).maybeSingle(), 'profile-country-load')
      : null;
    let { data: profile, error } = await protectedRequest(
      () => supabase
        .from('profiles')
        .select('username, avatar_path, profile_avatar_id, app_language, onboarding_completed_at, last_seen_release')
        .eq('user_id', user.id)
        .maybeSingle(),
      'profile-load',
    );

    if (!isCurrentProfileLoad()) return;

    if (isMissingColumnError(error, 'app_language') || isMissingProfileExperienceColumnError(error)) {
      const fallbackResult = await protectedRequest(
        () => supabase
          .from('profiles')
          .select('username, avatar_path, profile_avatar_id')
          .eq('user_id', user.id)
          .maybeSingle(),
        'profile-load-fallback',
      );
      profile = fallbackResult.data;
      error = fallbackResult.error;
      if (!isCurrentProfileLoad()) return;
    }

    if (error && error.code !== 'PGRST116') {
      console.warn('[Bookshelf profile] Profile fetch failed', { userId: user.id, error });
      if (keepCurrentProfileVisible) {
        if (!isAuthSessionError(error)) showNotice(t('profileRefreshFailed'), 'warning');
      } else {
        setProfileLoadError(isAuthSessionError(error) ? t('sessionExpired') : t(friendlyErrorKey(error, 'profileLoadFailed')));
        setProfileReady(false);
      }
      return;
    }

    if (shouldCreateProfile({ queryCompleted: true, profile, error })) {
      let { data: inserted, error: insertError } = await protectedRequest(
        () => supabase
          .from('profiles')
          .upsert({
            user_id: user.id,
            username: fallbackUsername,
            profile_avatar_id: fallbackAvatarId,
            avatar_path: null,
            app_language: 'en',
            onboarding_completed_at: null,
            last_seen_release: initialLastSeenRelease,
          })
          .select('username, avatar_path, profile_avatar_id, app_language, onboarding_completed_at, last_seen_release')
          .single(),
        'profile-create',
      );
      if (isMissingColumnError(insertError, 'app_language') || isMissingProfileExperienceColumnError(insertError)) {
        const fallbackInsert = await protectedRequest(
          () => supabase
            .from('profiles')
            .upsert({
              user_id: user.id,
              username: fallbackUsername,
              profile_avatar_id: fallbackAvatarId,
              avatar_path: null,
            })
            .select('username, avatar_path, profile_avatar_id')
            .single(),
          'profile-create-fallback',
        );
        inserted = fallbackInsert.data;
        insertError = fallbackInsert.error;
      }
      if (!isCurrentProfileLoad()) return;
      if (insertError) {
        console.warn('[Bookshelf profile] Profile creation failed', { userId: user.id, error: insertError });
        if (keepCurrentProfileVisible) {
          showNotice(t('profileRefreshFailed'), 'warning');
        } else {
          setProfileLoadError(t(friendlyErrorKey(insertError, 'profileLoadFailed')));
          setProfileReady(false);
        }
        return;
      }
      profile = inserted;
    }

    if (profile && profileCountryColumnsAvailableRef.current !== false) {
      // Country fields are optional and loaded separately so a missing column never blocks the profile.
      const countryResult = await (countryPromise || protectedRequest(
        () => supabase.from('profiles').select(PROFILE_COUNTRY_SELECT).eq('user_id', userId).maybeSingle(),
        'profile-country-load',
      ));
      if (!isCurrentProfileLoad()) return;
      if (isMissingCountryColumnError(countryResult.error)) {
        profileCountryColumnsAvailableRef.current = false;
      } else if (countryResult.error) {
        // Unknown state: do not let auto-detection overwrite a country that may already be saved.
        countryDetectionAttemptRef.current = userId;
        console.warn('[Bookshelf profile] Country fields could not load', { code: countryResult.error?.code || 'unknown' });
      } else {
        profileCountryColumnsAvailableRef.current = true;
        profile = mergeProfileData(profile, countryResult.data);
        setCountryCode(normalizeCountryCode(profile.country_code || ''));
        setCountryInitializedAt(profile.country_initialized_at || '');
        setLanguageInitializedAt(profile.language_initialized_at || '');
      }
    }

    if (!profile || !isCurrentProfileLoad()) return;
    const pendingLanguage = pendingAuthLanguageRef.current;
    applyProfileFields(profile, fallbackUsername, fallbackAvatarId, pendingLanguage);
    setProfileLoadError('');
    setProfileReady(true);
    try { localStorage.setItem(profileSnapshotKey(userId), JSON.stringify({ username: profile.username || fallbackUsername, app_language: profile.app_language || '', onboarding_completed_at: profile.onboarding_completed_at || '', last_seen_release: profile.last_seen_release || '', avatar_path: profile.avatar_path || '', profile_avatar_id: profile.profile_avatar_id || '', country_code: profile.country_code || '' })); } catch { /* Storage may be unavailable. */ }

    if (pendingLanguage) {
      pendingAuthLanguageRef.current = null;
      localStorage.removeItem(preAuthLanguageKey);
      if (pendingLanguage !== normalizeAppLanguage(profile.app_language || 'en')) {
        const { error: languageSyncError } = await protectedRequest(
          () => supabase.from('profiles').upsert({ user_id: user.id, app_language: pendingLanguage }),
          'profile-language-sync',
        );
        if (languageSyncError && !isMissingColumnError(languageSyncError, 'app_language')) {
          showNotice(t('profileRefreshFailed'), 'warning');
        }
      }
    }

    if (!isCurrentProfileLoad()) return;

    if (profile.avatar_path) {
      const signedUrl = await getAvatarSignedUrl(profile.avatar_path);
      if (isCurrentProfileLoad()) {
        setProfileImage(signedUrl || '');
      }
    } else if (isCurrentProfileLoad()) {
      setProfileImage('');
    }
  }

  async function getAvatarSignedUrl(path) {
    if (!supabase || !path) return '';
    const cache = await ensureLocalCache();
    if(cache) return cache.resolveImage('avatars',path,'path-v1',()=>resolveAvatarUrl(path));
    return resolveAvatarUrl(path);
  }

  async function resolveAvatarUrl(path) {
    return storageUrlCacheRef.current.resolve(currentUserIdRef.current, 'avatars', path, async () => {
      const { data, error } = await protectedRequest(
        () => supabase.storage.from('avatars').createSignedUrl(path, 60 * 60),
        'avatar-signed-url',
      );
      if (error) {
        if (isAuthSessionError(error)) return '';
        console.warn('[Bookshelf profile] Signed avatar URL failed', { path, error });
        showNotice(t('profilePictureLoadFailed'), 'warning');
        return '';
      }
      return data?.signedUrl || '';
    });
  }

  function clearSelection() {
    setSelectedIds(new Set());
    setSelectionMode(false);
    setBulkProgress('');
  }

  function toggleSelection(bookId) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(bookId)) next.delete(bookId);
      else next.add(bookId);
      if (next.size === 0) setSelectionMode(false);
      return next;
    });
  }

  async function saveProfileChanges(nextProfile) {
    if (!supabase || !session?.user) return false;

    let nextAvatarPath = nextProfile.profileAvatarPath || '';
    let nextAvatarUrl = '';
    const previousAvatarPath = profileAvatarPath;
    const uploadingCustomAvatar = nextProfile.avatarMode === 'custom_upload';

    if (uploadingCustomAvatar) {
      if (!nextProfile.profileFile) {
      showNotice(t('chooseImageBeforeSavingProfile'), 'warning');
        return false;
      }
      try {
        const compressedAvatar = await prepareAvatarUpload(nextProfile.profileFile);
        nextAvatarPath = `${session.user.id}/avatar-${Date.now()}.webp`;
        const { error: uploadError } = await protectedRequest(
          () => supabase.storage
            .from('avatars')
            .upload(nextAvatarPath, compressedAvatar, {
              contentType: 'image/webp',
              cacheControl: '60',
              upsert: true,
            }),
          'avatar-upload',
        );
        if (uploadError) throw uploadError;
      } catch (error) {
        console.warn('[Bookshelf profile] Custom avatar upload failed', { error });
        showNotice(t(friendlyErrorKey(error, 'profilePictureUploadFailed')), 'error');
        return false;
      }
    }

    let { data, error } = await protectedRequest(
      () => supabase
        .from('profiles')
        .upsert({
          user_id: session.user.id,
          username: nextProfile.username,
          avatar_path: nextAvatarPath || null,
          profile_avatar_id: nextAvatarPath ? null : nextProfile.profileAvatarId,
          app_language: normalizeAppLanguage(nextProfile.appLanguage),
        })
        .select('username, avatar_path, profile_avatar_id, app_language')
        .single(),
      'profile-save',
    );

    if (isMissingColumnError(error, 'app_language')) {
      const fallbackSave = await protectedRequest(
        () => supabase
          .from('profiles')
          .upsert({
            user_id: session.user.id,
            username: nextProfile.username,
            avatar_path: nextAvatarPath || null,
            profile_avatar_id: nextAvatarPath ? null : nextProfile.profileAvatarId,
          })
          .select('username, avatar_path, profile_avatar_id')
          .single(),
        'profile-save-fallback',
      );
      data = fallbackSave.data;
      error = fallbackSave.error;
      if (!error) {
        showNotice(t('appLanguageNeedsMigration'), 'warning');
      }
    }

    if (error) {
      if (uploadingCustomAvatar && nextAvatarPath) {
        await supabase.storage.from('avatars').remove([nextAvatarPath]);
      }
      console.warn('[Bookshelf profile] Profile save failed', { error });
      const duplicateUsername = error.code === '23505' || /profiles_username_ci_key|duplicate|unique/i.test(error.message || '');
      showNotice(duplicateUsername ? t('usernameTaken') : t(friendlyErrorKey(error)), 'error');
      return false;
    }

    if (data.avatar_path) {
      nextAvatarUrl = await getAvatarSignedUrl(data.avatar_path);
      if (!nextAvatarUrl) {
        showNotice(t('profilePictureLoadWarning'), 'warning');
      }
    }

    if (previousAvatarPath && previousAvatarPath !== data.avatar_path) {
      await supabase.storage.from('avatars').remove([previousAvatarPath]);
    }

    const cleanupResult = await protectedRequest(
      () => supabase.auth.updateUser({
        data: { profileImage: null, profile_image: null, avatarData: null, avatar_data: null },
      }),
      'auth-profile-metadata-cleanup',
    );
    if (!cleanupResult.error && cleanupResult.data?.user) {
      setSession((current) => (current ? { ...current, user: cleanupResult.data.user } : current));
    }

    setUsername(data.username || nextProfile.username);
    setAppLanguage(normalizeAppLanguage(data.app_language || nextProfile.appLanguage || appLanguage));
    setProfileAvatarPath(data.avatar_path || '');
    setProfileImage(data.avatar_path ? nextAvatarUrl : '');
    setProfileAvatarId(data.avatar_path ? '' : (data.profile_avatar_id || nextProfile.profileAvatarId));
    const saved = JSON.parse(localStorage.getItem(preferenceKey) || '{}');
    localStorage.setItem(
      preferenceKey,
      JSON.stringify({
        ...saved,
        themePreference,
        viewMode,
      }),
    );
    showNotice(t('profileSaved'), 'success');
    return {
      username: data.username || nextProfile.username,
      profileImage: data.avatar_path ? nextAvatarUrl : '',
      profileAvatarId: data.avatar_path ? '' : (data.profile_avatar_id || nextProfile.profileAvatarId),
      profileAvatarPath: data.avatar_path || '',
      appLanguage: normalizeAppLanguage(data.app_language || nextProfile.appLanguage || appLanguage),
    };
  }

  async function prepareAvatarUpload(file) {
    if (!file?.type?.startsWith('image/')) throw new Error(t('chooseImageFile'));
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) throw new Error(t('profileImageType'));

    const image = await loadImageForCanvas(file);
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new Error(t('imagePrepareFailed'));

    const sourceSize = Math.min(image.naturalWidth || image.width, image.naturalHeight || image.height);
    const sourceX = ((image.naturalWidth || image.width) - sourceSize) / 2;
    const sourceY = ((image.naturalHeight || image.height) - sourceSize) / 2;
    context.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, size, size);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
    if (!blob) throw new Error(t('imageCompressFailed'));
    return blob;
  }

  async function prepareBookCoverUpload(file) {
    if (!file?.type?.startsWith('image/')) throw new Error(t('chooseImageFile'));
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) throw new Error(t('coverUploadType'));
    if (file.size > 12 * 1024 * 1024) throw new Error(t('coverUploadTooLarge'));

    const image = await loadImageForCanvas(file);
    const sourceWidth = image.naturalWidth || image.width;
    const sourceHeight = image.naturalHeight || image.height;
    const maxWidth = 900;
    const maxHeight = 1400;
    const scale = Math.min(1, maxWidth / sourceWidth, maxHeight / sourceHeight);
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error(t('imagePrepareFailed'));
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.88));
    if (!blob) throw new Error(t('imageCompressFailed'));
    return blob;
  }

  async function removeBookCoverIfUnreferenced(path, currentBookId = '') {
    if (!supabase || !path) return;
    const { data, error } = await protectedRequest(
      () => supabase
        .from('books')
        .select('id')
        .eq('cover_path', path)
        .limit(2),
      'book-cover-reference-check',
    );
    if (isMissingColumnError(error, 'cover_path')) return;
    if (error) {
      console.warn('[Bookshelf covers] Could not check cover references', { path, error });
      return;
    }
    const stillReferenced = (data || []).some((book) => book.id !== currentBookId);
    if (!stillReferenced) {
      await supabase.storage.from(bookCoverBucket).remove([path]);
    }
  }

  function loadImageForCanvas(file) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      let objectUrl = '';
      image.onload = () => {
        revokeLocalObjectUrl(objectUrl);
        resolve(image);
      };
      image.onerror = () => {
        revokeLocalObjectUrl(objectUrl);
        reject(new Error(t('imageOpenFailed')));
      };
      if (canUseObjectUrls()) {
        objectUrl = createLocalObjectUrl(file);
        image.src = objectUrl;
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          image.src = String(reader.result || '');
        };
        reader.onerror = () => reject(new Error(t('imageOpenFailed')));
        reader.readAsDataURL(file);
      }
    });
  }

  function openAddBook() {
    // Already adding: go back to the search and keep it (see BookModal addSearchRequest).
    if (modal === 'add') { setAddSearchRequest((count) => count + 1); return; }
    const nextDraft = { ...emptyDraft };
    setModal('add');
    setCommunityEntity(null);
    setDraft(nextDraft);
    setDraftBaseline(nextDraft);
    setBookLookup('');
    setSuggestions([]);
    setCoverCandidates([]);
    setSelectedBookNotice(false);
    setSuggestionsOpen(false);
    setOpenMenuId(null);
    setAccountMenuOpen(false);
    setFilterMenuOpen(false);
  }

  function initializeBookModal(book, mode = 'view') {
    const nextDraft = {
      id: book.id,
      preview_suggested: Boolean(book.preview_suggested),
      external: Boolean(book.external),
      description: book.description || '',
      recommendation_source: book.recommendation_source,
      title: book.title,
      author: book.author,
      cover_url: book.cover_url || '',
      cover_path: book.cover_path || '',
      cover_display_url: book.cover_display_url || '',
      coverFile: null,
      coverPreviewUrl: '',
      removeCover: false,
      language: normalizeBookLanguage(book.language || ''),
      publisher: book.publisher || '',
      publication_year: book.publication_year || '',
      isbn: book.isbn || '',
      barcode: book.barcode || '',
      media_type: normalizeBookMediaType(book.media_type || ''),
      series: book.series || '',
      issue_number: book.issue_number || '',
      status: book.status,
      is_read: Boolean(book.is_read),
      lent_to: book.lent_to || '',
      tags: (Array.isArray(book.tags) ? book.tags : []).map(tag => typeof tag === 'string' ? { name: tag } : tag).filter((tag) => tag?.name && !isMetadataTag(tag.name)).map((tag) => tag.name),
      tagInput: '',
      metadataTags: (Array.isArray(book.tags) ? book.tags : []).map(tag => typeof tag === 'string' ? { name: tag } : tag).filter((tag) => tag?.name && isMetadataTag(tag.name)).map((tag) => tag.name.replace(/^meta:/i, '')),
    };
    setModal(mode);
    setDraft(nextDraft);
    setCommunityEntity(canonicalBook(book));
    setDraftBaseline(nextDraft);
    setBookLookup(book.title);
    setSuggestions([]);
    setCoverCandidates([]);
    setSelectedBookNotice(false);
    setSuggestionsOpen(false);
    setOpenMenuId(null);
    setAccountMenuOpen(false);
    setFilterMenuOpen(false);
  }

  function openBookDetail(book) {
    // Computers: clicking the book that is already open in the side panel closes the panel.
    if (modal === 'view' && !mobileTourLayout && book?.id && draft.id === book.id) { closeBookModal(true); return; }
    noteChecklist('opened');
    initializeBookModal(book, 'view');
  }

  // Discover's search: Add Book with the typed words already searching.
  function searchToAdd(query) {
    openAddBook();
    setBookLookup(query);
    setSuggestionsOpen(true);
  }

  // A book found online (Hot Topic): open Add Book with its details, one Save away from the shelf.
  function addExternalBook(book) {
    openAddBook();
    const { title, author, publisher, isbn, language, publication_year, cover_url } = book;
    setDraft((current) => ({ ...current, title, author, publisher, isbn, language: normalizeBookLanguage(language || ''), publication_year, cover_url }));
    setBookLookup(title);
  }

  function openBookEditor(book, { fromDetail = false } = {}) {
    setEditFromDetail(fromDetail);
    initializeBookModal(book, 'edit');
  }

  // Edit opened from Book Detail: Back returns there (asking first if there are unsaved changes).
  function backToBookDetail() {
    if (isBookDraftDirty(draft, draftBaseline)) { requestCloseBookModal(); return; }
    revokeLocalObjectUrl(draft.coverPreviewUrl);
    const original = books.find((book) => book.id === draft.id);
    if (original) openBookDetail(original); else closeBookModal(true);
  }

  function requestCloseBookModal() {
    if (modal !== 'view' && isBookDraftDirty(draft, draftBaseline)) {
      setConfirmRequest({
        title: t('discardChanges'),
        message: t('discardChangesMessage'),
        confirmLabel: t('discard'),
        danger: true,
        onConfirm: () => {
          setConfirmRequest(null);
          if(modal==='edit') {
            revokeLocalObjectUrl(draft.coverPreviewUrl);
            const original=books.find(book=>book.id===draft.id);
            if(original) openBookDetail(original);else closeBookModal(true);
          } else closeBookModal(true);
        },
      });
      return;
    }
    closeBookModal(true);
  }

  function closeBookModal(force = false) {
    recordDismissDebug('book-close-request', { mode:modal, bookSelected:Boolean(draft.id), force });
    if (!force && isBookDraftDirty(draft, draftBaseline)) {
      requestCloseBookModal();
      return;
    }
    blurActiveFormControl();
    revokeLocalObjectUrl(draft.coverPreviewUrl);
    setModal(null);
    setDraft(emptyDraft);
    setDraftBaseline(emptyDraft);
    setBookLookup('');
    setSuggestions([]);
    setCoverCandidates([]);
    setSelectedBookNotice(false);
    setSuggestionsOpen(false);
  }

  function useSuggestion(book) {
    setCommunityEntity(canonicalBook(book, { allowMetadata: false }));
    window.clearTimeout(lookupTimer.current);
    lookupAbort.current?.abort();
    setLookupLoading(false);
    const metadata = selectedBookMetadata(book);
    const selectedTitle = metadata.title;
    const selectedLanguage = normalizeBookLanguage(metadata.language);
    preloadCoverUrl(metadata.cover_url);
    setDraft((current) => ({
      ...current,
      ...metadata,
      cover_path: '',
      cover_display_url: '',
      coverFile: null,
      coverPreviewUrl: '',
      removeCover: false,
      language: selectedLanguage,
      barcode: metadata.barcode,
      media_type: normalizeBookMediaType(metadata.media_type),
    }));
    setBookLookup(selectedTitle);
    setSuggestionsOpen(false);
    setSelectedBookNotice(true);
    window.clearTimeout(selectedBookNoticeTimer.current);
    selectedBookNoticeTimer.current = window.setTimeout(() => setSelectedBookNotice(false), 1500);
    if (!metadata.cover_url) {
      fetchSuggestionCover(book).then((cover) => {
        if (!cover) return;
        setDraft((current) => current.title === selectedTitle && !current.cover_url && !current.coverFile && !current.cover_path && !current.removeCover
          ? { ...current, cover_url: cover.url }
          : current);
      });
    }
  }

  // Terms and Privacy: accounts that haven't accepted the current version are asked once.
  async function acceptLegalTerms() {
    if (!supabase || legalSaving) return;
    setLegalSaving(true);
    try {
      const { data, error } = await supabase.auth.updateUser({ data: { legal_version: LEGAL_VERSION, legal_accepted_at: new Date().toISOString() } });
      if (error) { showNotice(t(friendlyErrorKey(error)), 'error'); return; }
      if (data?.user) setSession((current) => (current ? { ...current, user: data.user } : current));
    } finally {
      setLegalSaving(false);
    }
  }

  // The username step saved the profile (and, if asked, the Terms acceptance).
  function finishUsernameSetup(nextUsername, nextUser) {
    setUsername(nextUsername);
    if (nextUser) setSession((current) => (current ? { ...current, user: nextUser } : current));
  }

  async function signOut(scope = 'local') {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut(scope === 'global' ? { scope: 'global' } : undefined);
    if (error) {
      showNotice(t(friendlyErrorKey(error)), 'error');
      return;
    }
    setAccountMenuOpen(false);
    setAccountMenuView('main');
    setModal(null);
    resetSignedOutState();
    setSession(null);
    // Signing out always ends on the sign-in page, wherever it started (a profile page was drawn
    // on the server for the signed-in reader, so it is left behind).
    if (window.location.pathname !== '/') window.location.assign('/');
  }

  async function changeEmailAddress(nextEmail) {
    if (!supabase || !session?.user) return false;
    const emailToSave = nextEmail.trim().toLowerCase();
    if (!emailToSave || emailToSave === session.user.email?.toLowerCase()) {
      showNotice(t('enterDifferentEmail'), 'warning');
      return false;
    }
    const redirectTo = `${window.location.origin}/auth/confirm`;
    const { data, error } = await protectedRequest(
      () => supabase.auth.updateUser(
        { email: emailToSave },
        { emailRedirectTo: redirectTo },
      ),
      'email-change-request',
    );
    if (error) {
      showNotice(t(friendlyErrorKey(error)), 'error');
      return false;
    }
    if (data?.user) setSession((current) => (current ? { ...current, user: data.user } : current));
    showNotice(t('emailChangeSubmitted'), 'success');
    setModal(null);
    return true;
  }

  async function bookIdentifierColumnsAvailable() {
    if (bookIdentifierColumnsAvailableRef.current !== null) {
      return bookIdentifierColumnsAvailableRef.current;
    }
    const { error } = await protectedRequest(
      () => supabase.from('books').select('barcode, media_type, series, issue_number').limit(1),
      'book-identifier-schema-check',
    );
    if (!error) {
      bookIdentifierColumnsAvailableRef.current = true;
      return true;
    }
    if (isMissingBookIdentifierColumnError(error)) {
      bookIdentifierColumnsAvailableRef.current = false;
      return false;
    }
    throw error;
  }

  async function saveBook(event) {
    event?.preventDefault?.();
    if (!session?.user) {
      showNotice(t('signInFirst'), 'warning');
      return false;
    }
    if (!draft.title.trim()) {
      showNotice(t('addBookTitleFirst'), 'warning');
      return false;
    }
    if (!draft.author?.trim()) {
      showNotice(t('addBookAuthorFirst'), 'warning');
      return false;
    }
    if (draft.status === 'lent' && !draft.lent_to.trim()) {
      showNotice(t('lentNeedsName'), 'warning');
      return false;
    }

    const previousBook = books.find((item) => item.id === draft.id);
    const previousCoverPath = previousBook?.cover_path || draft.cover_path || '';
    const previousCoverUrl = previousBook?.cover_url || '';
    const externalCoverUrl = !draft.coverFile && !draft.removeCover ? draft.cover_url.trim() : '';
    const externalCoverChanged = Boolean(
      previousBook
      && !draft.coverFile
      && !draft.removeCover
      && externalCoverUrl !== previousCoverUrl,
    );
    const shouldImportExternalCover = Boolean(externalCoverUrl && (!draft.id || externalCoverChanged));
    let nextCoverPath = draft.removeCover || externalCoverChanged ? '' : previousCoverPath;
    let uploadedCoverPath = '';

    if (draft.coverFile) {
      try {
        const compressedCover = await prepareBookCoverUpload(draft.coverFile);
        uploadedCoverPath = `${session.user.id}/cover-${Date.now()}.webp`;
        const { error: uploadError } = await protectedRequest(
          () => supabase.storage
            .from(bookCoverBucket)
            .upload(uploadedCoverPath, compressedCover, {
              contentType: 'image/webp',
              cacheControl: '3600',
              upsert: true,
            }),
          'book-cover-upload',
        );
        if (uploadError) throw uploadError;
      nextCoverPath = uploadedCoverPath;
      } catch (error) {
        showNotice(t(friendlyErrorKey(error, 'coverUploadFailed')), 'error');
        return false;
      }
    }

    let identifierColumnsAvailable = false;
    try {
      identifierColumnsAvailable = await bookIdentifierColumnsAvailable();
    } catch (error) {
      console.warn('[Bookshelf metadata] Identifier schema check failed', { code: error?.code || 'unknown' });
    }
    let metadataSyncWarning = '';
    const payload = {
      user_id: session.user.id,
      title: draft.title.trim(),
      author: draft.author.trim() || 'Unknown author',
      cover_url: draft.removeCover ? null : (draft.cover_url.trim() || null),
      cover_path: nextCoverPath || null,
      language: normalizeBookLanguage(draft.language) || null,
      publisher: draft.publisher.trim() || null,
      publication_year: draft.publication_year.trim() || null,
      isbn: draft.isbn.trim() || null,
      status: draft.status,
      is_read: Boolean(draft.is_read),
      lent_to: draft.status === 'lent' ? draft.lent_to.trim() : null,
    };
    if (identifierColumnsAvailable) {
      Object.assign(payload, {
        barcode: draft.barcode.trim() || null,
        media_type: normalizeBookMediaType(draft.media_type) || null,
        series: draft.series.trim() || null,
        issue_number: draft.issue_number.trim() || null,
      });
    } else if (draft.barcode.trim() || draft.series.trim() || draft.issue_number.trim() || !['', 'book'].includes(draft.media_type)) {
      metadataSyncWarning = t('bookIdentifierNeedsMigration');
    }

    let { data: book, error } = draft.id
      ? await protectedRequest(
        () => supabase.from('books').update(payload).eq('id', draft.id).select().single(),
        'book-save',
      )
      : await protectedRequest(
        () => supabase.from('books').insert(payload).select().single(),
        'book-save',
      );

    if (isMissingBookMetadataColumnError(error) || isMissingBookIdentifierColumnError(error) || isMissingColumnError(error, 'cover_path')) {
      const missingIdentifierColumns = isMissingBookIdentifierColumnError(error);
      if (isMissingColumnError(error, 'cover_path') && draft.coverFile) {
        if (uploadedCoverPath) await supabase.storage.from(bookCoverBucket).remove([uploadedCoverPath]);
        showNotice(t('bookCoverNeedsMigration'), 'error');
        return false;
      }
      const fallbackPayload = { ...payload };
      const missingMetadataColumns = isMissingBookMetadataColumnError(error);
      const missingCoverPathColumn = isMissingColumnError(error, 'cover_path');
      if (missingMetadataColumns) {
        delete fallbackPayload.language;
        delete fallbackPayload.publisher;
        delete fallbackPayload.publication_year;
        delete fallbackPayload.isbn;
      }
      if (missingIdentifierColumns) {
        delete fallbackPayload.barcode;
        delete fallbackPayload.media_type;
        delete fallbackPayload.series;
        delete fallbackPayload.issue_number;
        bookIdentifierColumnsAvailableRef.current = false;
        metadataSyncWarning = t('bookIdentifierNeedsMigration');
      }
      if (missingCoverPathColumn) delete fallbackPayload.cover_path;
      const fallbackResult = draft.id
        ? await protectedRequest(
          () => supabase.from('books').update(fallbackPayload).eq('id', draft.id).select().single(),
          'book-save-fallback',
        )
        : await protectedRequest(
          () => supabase.from('books').insert(fallbackPayload).select().single(),
          'book-save-fallback',
        );
      book = fallbackResult.data;
      error = fallbackResult.error;
      if (!error && missingMetadataColumns) metadataSyncWarning = t('bookMetadataNeedsMigration');
    }

    if (error) {
      if (uploadedCoverPath) await supabase.storage.from(bookCoverBucket).remove([uploadedCoverPath]);
      showNotice(t(friendlyErrorKey(error)), 'error');
      return false;
    }

    let coverBackupWarning = '';
    if (shouldImportExternalCover && book?.id) {
      try {
        const imported = await importExternalBookCover(book.id, externalCoverUrl);
        book = { ...book, cover_path: imported.coverPath };
      } catch (error) {
        coverBackupWarning = t('coverBackupSkipped');
        console.warn('[Bookshelf covers] External cover backup skipped', { code: error?.code || 'import_failed' });
      }
    }

    let nextTags;
    try {
      nextTags = await syncBookTags(book.id, draft.tags);
    } catch (syncError) {
      showNotice(t(friendlyErrorKey(syncError)), 'error');
      return false;
    }

    rememberNewTags(nextTags);
    if (previousCoverPath && previousCoverPath !== book.cover_path) {
      await removeBookCoverIfUnreferenced(previousCoverPath, book.id);
    }
    if (book.cover_path) {
      const signedCoverUrl = await getBookCoverSignedUrl(book.cover_path);
      book = { ...book, cover_display_url: signedCoverUrl || '' };
    }
    const hydratedBook = {
      ...previousBook,
      ...book,
      tags: nextTags,
      categories: previousBook?.categories || [],
    };
    closeBookModal(true);
    const noticeMessage = metadataSyncWarning || coverBackupWarning || (draft.id ? t('bookUpdated') : t('bookAdded'));
    showNotice(noticeMessage, metadataSyncWarning || coverBackupWarning ? 'warning' : 'success');
    setBooks((currentBooks) =>
      draft.id
        ? currentBooks.map((item) => (item.id === book.id ? hydratedBook : item))
        : [hydratedBook, ...currentBooks],
    );
    if (draft.id) openBookDetail(hydratedBook);
    return true;
  }

  async function syncBookTags(bookId, rawTags) {
    const names = [
      ...new Set([
        ...normalizeTagList(rawTags),
        ...draft.metadataTags.map((tag) => `meta:${tag}`).filter(Boolean),
      ]),
    ];
    const { error: deleteError } = await protectedRequest(
      () => supabase.from('book_tags').delete().eq('book_id', bookId),
      'book-tags-delete',
    );
    if (deleteError) throw deleteError;
    if (names.length === 0) return [];

    const tagRows = [];
    for (const name of names) {
      const existing = tags.find((tag) => normalizeSearchText(tag.name) === normalizeSearchText(name));
      if (existing) {
        tagRows.push(existing);
        continue;
      }
      const { data, error } = await protectedRequest(
        () => supabase
          .from('tags')
          .insert({ user_id: session.user.id, name })
          .select()
          .single(),
        'tag-create',
      );
      if (error) throw error;
      tagRows.push(data);
    }

    const { error } = await protectedRequest(
      () => supabase
        .from('book_tags')
        .insert(tagRows.map((tag) => ({ book_id: bookId, tag_id: tag.id }))),
      'book-tags-insert',
    );
    if (error) throw error;
    return tagRows;
  }

  async function updateBookStatus(book, status) {
    if (status === 'lent') {
      setOpenMenuId(null);
      setLendingRequest({ type: 'single', books: [book], defaultName: book.lent_to || '' });
      return;
    }

    const { data: versions, error } = await protectedRequest(
      () => supabase
        .from('books')
        .update({ status, lent_to: null })
        .eq('id', book.id).select('id,updated_at'),
      'book-status-update',
    );
    if (error) {
      showNotice(t(friendlyErrorKey(error)), 'error');
      return;
    }
    setOpenMenuId(null);
    showNotice(status === 'lent' ? t('bookMarkedLent') : t('bookStatusUpdated'), 'success');
    updateBookInState(book.id, { status, lent_to: null, updated_at: versions?.[0]?.updated_at || book.updated_at });
    // An open Book page shows the new state (its Lend / Returned button).
    setDraft((current) => (current.id === book.id ? { ...current, status, lent_to: '' } : current));
  }

  // Flips at once (the chip on a card is tapped often); a failed save flips it back.
  async function updateReadStatus(book, isRead) {
    setOpenMenuId(null);
    updateBookInState(book.id, { is_read: isRead });
    const { data: versions, error } = await protectedRequest(
      () => supabase.from('books').update({ is_read: isRead }).eq('id', book.id).select('id,updated_at'),
      'book-read-status-update',
    );
    if (error) {
      updateBookInState(book.id, { is_read: book.is_read });
      showNotice(t(friendlyErrorKey(error)), 'error');
      return false;
    }
    updateBookInState(book.id, { updated_at: versions?.[0]?.updated_at || book.updated_at });
    return true;
  }

  async function findCoverCandidate(book) {
    const params = new URLSearchParams({
      title: book.title || '',
      author: book.author || '',
      coverOnly: '1',
      language: 'all',
      locale: appLanguage,
    });
    const response = await fetch(`/api/book-search?${params}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || t('coverSearchFailed'));
    return (data.results || []).find((result) => result.cover_url)?.cover_url || '';
  }

  async function findAndSaveCover(book) {
    if (book.cover_url) return { status: 'skipped' };
    const cover = await findCoverCandidate(book);
    if (!cover) return { status: 'not-found' };

    const { data: versions, error } = await protectedRequest(
      () => supabase.from('books').update({ cover_url: cover }).eq('id', book.id).select('id,updated_at'),
      'book-cover-update',
    );
    if (error) return { status: 'failed', error };
    return { status: 'found', cover, updated_at: versions?.[0]?.updated_at || book.updated_at };
  }

  async function findSingleCover(book) {
    setOpenMenuId(null);
    setBulkProgress(t('findingCoverFor', { title: book.title }));
    try {
      const result = await findAndSaveCover(book);
      if (result.status === 'found') {
        showNotice(t('coverFound'), 'success');
        updateBookInState(book.id, { cover_url: result.cover, updated_at: result.updated_at });
      } else if (result.status === 'not-found') {
        showNotice(t('coverNotFoundShort'), 'warning');
      }
    } catch (error) {
      showNotice(t(friendlyErrorKey(error)), 'error');
    } finally {
      setBulkProgress('');
    }
  }

  async function bulkUpdateReadStatus(isRead) {
    const ids = selectedVisibleBooks.map((book) => book.id);
    if (ids.length === 0) return;

    const { data: versions, error } = await protectedRequest(
      () => supabase.from('books').update({ is_read: isRead }).in('id', ids).select('id,updated_at'),
      'books-read-status-bulk-update',
    );
    if (error) {
      showNotice(t(friendlyErrorKey(error)), 'error');
      return;
    }
    showNotice(isRead ? t('selectedBooksMarkedRead') : t('selectedBooksMarkedUnread'), 'success');
    setBooks((currentBooks) => currentBooks.map((book) => (ids.includes(book.id) ? { ...book, is_read: isRead, updated_at: versions?.find(row=>row.id===book.id)?.updated_at || book.updated_at } : book)));
    clearSelection();
  }

  async function bulkMarkLent() {
    const lendableBooks = selectedVisibleBooks.filter((book) => book.status !== 'borrowed');
    if (lendableBooks.length === 0) {
      showNotice(t('borrowedCannotLend'), 'warning');
      return;
    }
    setLendingRequest({ type: 'bulk', books: lendableBooks, defaultName: '' });
  }

  async function confirmLending(lentTo) {
    const name = lentTo.trim();
    if (!name || !lendingRequest?.books?.length) return;
    const { data: versions, error } = await protectedRequest(
      () => supabase
        .from('books')
        .update({ status: 'lent', lent_to: name })
        .in('id', lendingRequest.books.map((book) => book.id)).select('id,updated_at'),
      'books-lending-update',
    );
    if (error) {
      showNotice(t(friendlyErrorKey(error)), 'error');
      return;
    }
    if (lendingRequest.type === 'bulk') {
      const skipped = selectedVisibleBooks.length - lendingRequest.books.length;
      showNotice(skipped ? t('booksMarkedLentWithSkipped', { count: skipped }) : t('selectedBooksMarkedLent'), 'success');
      clearSelection();
    } else {
      showNotice(t('bookMarkedLent'), 'success');
    }
    setBooks((currentBooks) =>
      currentBooks.map((book) =>
        lendingRequest.books.some((lentBook) => lentBook.id === book.id)
          ? { ...book, status: 'lent', lent_to: name, updated_at: versions?.find(row=>row.id===book.id)?.updated_at || book.updated_at }
          : book,
      ),
    );
    setDraft((current) => (lendingRequest.books.some((lentBook) => lentBook.id === current.id) ? { ...current, status: 'lent', lent_to: name } : current));
    setLendingRequest(null);
  }

  async function bulkFindCovers() {
    const candidates = selectedVisibleBooks.filter((book) => !book.cover_display_url && !book.cover_url);
    if (candidates.length === 0) {
      showNotice(t('selectedAlreadyHaveCovers'), 'info');
      return;
    }

    let found = 0;
    let notFound = 0;
    let failed = 0;
    const coverUpdates = new Map();
    for (const [index, book] of candidates.entries()) {
      setBulkProgress(t('findingCoversProgress', { current: index + 1, total: candidates.length }));
      try {
        const result = await findAndSaveCover(book);
        if (result.status === 'found') {
          found += 1;
          coverUpdates.set(book.id, {cover_url: result.cover, updated_at: result.updated_at});
        }
        else if (result.status === 'not-found') notFound += 1;
        else if (result.status === 'failed') failed += 1;
      } catch {
        failed += 1;
      }
    }

    setBulkProgress('');
    showNotice(t('coverSearchFinished', { found, missing: notFound + failed }), found ? 'success' : 'warning');
    if (coverUpdates.size > 0) {
      setBooks((currentBooks) =>
        currentBooks.map((book) => (coverUpdates.has(book.id) ? { ...book, ...coverUpdates.get(book.id) } : book)),
      );
    }
    clearSelection();
  }

  async function bulkDeleteBooks() {
    const ids = selectedVisibleBooks.map((book) => book.id);
    if (ids.length === 0) return;
    setConfirmRequest({
      title: t('confirmDeleteBulk'),
      message: t('confirmDeleteBulkMessage'),
      confirmLabel: t('delete'),
      danger: true,
      onConfirm: async () => {
        setConfirmRequest(null);
        await deleteSelectedBooks(ids);
      },
    });
  }

  async function deleteSelectedBooks(ids) {
    const coverPaths = books.filter((book) => ids.includes(book.id)).map((book) => book.cover_path).filter(Boolean);
    const { error } = await protectedRequest(
      () => supabase.from('books').delete().in('id', ids),
      'books-delete-bulk',
    );
    if (error) {
      showNotice(t(friendlyErrorKey(error)), 'error');
      return;
    }
    await Promise.all(coverPaths.map((path) => removeBookCoverIfUnreferenced(path)));
    showNotice(t('selectedBooksDeleted'), 'success');
    removeBooksFromState(ids);
    clearSelection();
  }

  async function deleteBook(bookId) {
    setOpenMenuId(null);
    setConfirmRequest({
      title: t('confirmDelete'),
      message: t('confirmDeleteMessage'),
      confirmLabel: t('delete'),
      danger: true,
      onConfirm: async () => {
        setConfirmRequest(null);
        await deleteConfirmedBook(bookId);
      },
    });
  }

  async function deleteConfirmedBook(bookId) {
    const coverPath = books.find((book) => book.id === bookId)?.cover_path || '';
    const { error } = await protectedRequest(
      () => supabase.from('books').delete().eq('id', bookId),
      'book-delete',
    );
    if (error) {
      showNotice(t(friendlyErrorKey(error)), 'error');
      return;
    }
    setOpenMenuId(null);
    await removeBookCoverIfUnreferenced(coverPath);
    removeBooksFromState([bookId]);
    if (modal && draft.id === bookId) closeBookModal(true);
    showNotice(t('bookDeleted'), 'success');
  }

  async function exportLibraryToExcel() {
    if (!supabase || !session?.user) return;
    setBulkProgress(t('preparingExcelExport'));
    try {
      const { data, error } = await protectedRequest(
        () => supabase
          .from('books')
          .select('*, book_tags(tags(*)), book_categories(categories(*))')
          .order('created_at', { ascending: false }),
        'books-export',
      );
      if (error) throw error;

      const ExcelJS = await import('exceljs');
      const Workbook = ExcelJS.Workbook || ExcelJS.default?.Workbook;
      const workbook = new Workbook();
      workbook.creator = 'Liquid Bookshelf';
      workbook.created = new Date();
      workbook.modified = new Date();

      const librarySheet = workbook.addWorksheet('Library', {
        views: [{ state: 'frozen', ySplit: 1 }],
      });
      librarySheet.columns = [
        { header: 'Title', key: 'title', width: 34 },
        { header: 'Author', key: 'author', width: 24 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Lent To', key: 'lentTo', width: 20 },
        { header: 'Reading Status', key: 'readingStatus', width: 16 },
        { header: 'Tags', key: 'tags', width: 30 },
        { header: 'Language', key: 'language', width: 14 },
        { header: 'Publisher', key: 'publisher', width: 24 },
        { header: 'Publication Year', key: 'year', width: 16 },
        { header: 'ISBN', key: 'isbn', width: 18 },
      ];

      const rows = (data || []).map((book) => {
        const tagNames = (book.book_tags || []).map((row) => row.tags?.name).filter(Boolean);
        const regularTags = tagNames.filter((name) => !isMetadataTag(name));
        const metadataTags = tagNames.filter(isMetadataTag).map((name) => name.replace(/^meta:/i, ''));
        const inferred = inferMetadataFromTags(metadataTags);
        return {
          title: book.title,
          author: book.author,
          status: book.status === 'lent' ? 'Lent' : book.status === 'borrowed' ? 'Borrowed' : 'Owned',
          lentTo: book.status === 'lent' ? book.lent_to || '' : '',
          readingStatus: book.is_read ? 'Read' : 'Unread',
          tags: regularTags.join(', '),
          language: localizeBookLanguageLabel(normalizeBookLanguage(book.language), t) || inferred.language,
          publisher: book.publisher || inferred.publisher,
          year: book.publication_year || inferred.year,
          isbn: book.isbn || inferred.isbn,
        };
      });

      librarySheet.addRows(rows);
      librarySheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: Math.max(rows.length + 1, 1), column: librarySheet.columns.length },
      };
      librarySheet.getRow(1).font = { bold: true };
      librarySheet.getRow(1).alignment = { vertical: 'middle' };
      librarySheet.getRow(1).height = 22;
      librarySheet.eachRow((row, rowNumber) => {
        row.eachCell((cell) => {
          cell.alignment = { vertical: 'top', wrapText: true };
          cell.border = { bottom: { style: 'thin', color: { argb: rowNumber === 1 ? 'FF9FB4C0' : 'FFE0E7EB' } } };
        });
      });
      const summarySheet = workbook.addWorksheet('Summary');
      const totalBooks = rows.length;
      const read = rows.filter((row) => row.readingStatus === 'Read').length;
      summarySheet.columns = [
        { header: 'Metric', key: 'metric', width: 24 },
        { header: 'Value', key: 'value', width: 18 },
      ];
      summarySheet.addRows([
        { metric: 'Total Books', value: totalBooks },
        { metric: 'Owned', value: rows.filter((row) => row.status === 'Owned').length },
        { metric: 'Borrowed', value: rows.filter((row) => row.status === 'Borrowed').length },
        { metric: 'Lent', value: rows.filter((row) => row.status === 'Lent').length },
        { metric: 'Read', value: read },
        { metric: 'Unread', value: rows.filter((row) => row.readingStatus === 'Unread').length },
        { metric: 'Percentage Read', value: totalBooks ? read / totalBooks : 0 },
      ]);
      summarySheet.getRow(1).font = { bold: true };
      summarySheet.getCell('B8').numFmt = '0%';

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const timestamp = formatExportTimestamp(new Date());
      const filenameUser = sanitizeFilenamePart(username) || 'LiquidBookshelf';
      if (!canUseObjectUrls()) throw new Error(t('excelExportFailed'));
      const url = createLocalObjectUrl(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${filenameUser}-liquidBookshelf-${timestamp}.xlsx`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => revokeLocalObjectUrl(url), 1000);
      showNotice(t('excelExportReady'), 'success');
    } catch (error) {
      showNotice(t(friendlyErrorKey(error, 'excelExportFailed')), 'error');
    } finally {
      setBulkProgress('');
    }
  }

  const sortMenuOptions = [
    ...localizedSortOptions.map(([value, label]) => ({ value, label, section: t('sort') })),
    ...[['all', t('readingAll')], ['read', t('read')], ['unread', t('unread')]].map(([value, label]) => ({ value: `show:${value}`, label, section: t('filterGroupReading'), selected: readFilter === value })),
  ];
  const sortMenuLabel = readFilter === 'all' ? null : `${localizedSortOptions.find(([value]) => value === sortBy)?.[1] || ''} · ${t(readFilter)}`;
  function chooseSortMenu(value) {
    if (value.startsWith('show:')) setReadFilter(value.slice(5));
    else setSortBy(value);
  }
  const typeLabels = { book: t('mediaBook'), comics: t('filterComics'), manga: t('mediaManga') };
  const typeOptions = bookTypes.map(([value]) => ({ value, label: typeLabels[value], active: typeFilter === value }));
  const chooseType = (value) => setTypeFilter((current) => (current === value ? 'all' : value));
  const libraryHasOtherKinds = useMemo(() => books.some((book) => ['comic', 'graphic_novel', 'manga'].includes(book.media_type)), [books]);
  // The server gate already excludes Production; hosted Preview needs no local hostname.
  const localSocialEnabled = liveSocialEnabled && typeof window !== 'undefined' && (hostedSocial || ['localhost','127.0.0.1','[::1]'].includes(window.location.hostname));
  const demoSocial = usePreviewSocial({ enabled: !localSocialEnabled && discoveryDemo && authReady && hydrationState === 'ready', userId: session?.user?.id, books });
  const liveSocial = useLiveSocial({ enabled: localSocialEnabled && authReady && hydrationState === 'ready', userId: session?.user?.id, onBooksAdded: (added, ownerId) => {
    if(currentUserIdRef.current !== ownerId)return;
    setBooks(current => [...new Map([...added, ...current].map(book=>[book.id,book])).values()]);
  }});
  const social = localSocialEnabled ? liveSocial : demoSocial;

  useEffect(() => startDismissDebug(discoveryDemo), [discoveryDemo]);
  // Getting-started checklist (components/getting-started.js): steps the data can't show
  // (opened a book, changed the view) are remembered in this browser.
  // Accounts that haven't accepted the current Terms and Privacy Policy are asked once.
  const legalPending = Boolean(session?.user) && hydrationState === 'ready' && session.user.user_metadata?.legal_version !== LEGAL_VERSION;
  // Accounts without a username (Google sign-ups) choose one before anything else.
  const usernamePending = Boolean(session?.user) && hydrationState === 'ready' && profileReady && !username.trim();
  const accountSetupPending = legalPending || usernamePending;
  // On a profile page, its own menu asks the app to open account settings here (the event is
  // cancelled to say it was handled), so nothing navigates back to the library.
  useEffect(() => {
    // Accounts still choosing a username or accepting the Terms finish that in the library first.
    if (!embedded || !session?.user || hydrationState !== 'ready' || accountSetupPending) return undefined;
    const open = (event) => {
      const kind = event.detail?.kind;
      if (kind === 'profile') { setProfileFromSettings(false); setModal('profile'); }
      else if (kind === 'settings') openSettings();
      else if (kind === 'profile') { setProfileFromSettings(false); setModal('profile'); }
      else if (kind === 'add') openAddBook();
      // From a profile: your own book opens its page; someone else's opens the Discover-style preview.
      else if (kind === 'book') { const found = books.find((book) => book.id === event.detail.bookId); if (!found) return; openBookDetail(found); }
      else if (kind === 'external-book' && event.detail.book?.title) openBookDetail({ external: true, ...event.detail.book });
      else if (['friends', 'inbox'].includes(kind) && social.active) social.open({ kind });
      // From a friend's profile: share one of your books with them, or end the friendship.
      else if (kind === 'pick-book' && social.active && event.detail.friendId) social.open({ kind: 'pick-book', friendId: event.detail.friendId });
      else if (kind === 'unfriend' && social.active && event.detail.userId) {
        const { userId: friendId, username: friendName } = event.detail;
        setConfirmRequest({
          title: t('profileUnfriendConfirm', { name: friendName || t('readerFallback') }),
          confirmLabel: t('profileUnfriend'),
          danger: true,
          onConfirm: async () => { setConfirmRequest(null); await social.act({ type: 'remove-friend', id: friendId }); window.dispatchEvent(new Event(FRIENDSHIP_CHANGED_EVENT)); },
        });
      }
      else return;
      event.preventDefault();
    };
    window.addEventListener(SHELL_OPEN_EVENT, open);
    return () => window.removeEventListener(SHELL_OPEN_EVENT, open);
  });
  // The profile page's account link is /?open=profile: open the window once, then tidy the URL.
  useEffect(() => {
    if (!session?.user || hydrationState !== 'ready' || accountSetupPending) return;
    const open = new URLSearchParams(window.location.search).get('open');
    if (!['profile', 'settings'].includes(open)) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (open === 'settings') openSettings(); else { setProfileFromSettings(false); setModal('profile'); }
  }, [session?.user, hydrationState, accountSetupPending]);
  // Friend invite links (/?invite=TOKEN): kept in this browser until the reader is signed in with
  // a finished account (so sign-up in between works), then sent once; the server makes them friends.
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('invite');
    if (!token) return;
    try { localStorage.setItem(pendingInviteKey, token); } catch { /* private mode: still tried below */ }
    pendingInviteRef.current = token;
    const params = new URLSearchParams(window.location.search);
    params.delete('invite');
    window.history.replaceState(window.history.state, '', window.location.pathname + (params.size ? `?${params}` : ''));
  }, []);
  useEffect(() => {
    if (!session?.user || hydrationState !== 'ready' || accountSetupPending || inviteTriedRef.current) return;
    let token = pendingInviteRef.current;
    try { token = localStorage.getItem(pendingInviteKey) || token; } catch { /* use the ref */ }
    if (!token) return;
    inviteTriedRef.current = true;
    const forget = () => { pendingInviteRef.current = ''; try { localStorage.removeItem(pendingInviteKey); } catch { /* nothing kept */ } };
    fetch('/api/invite', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          forget();
          if (data.result === 'friends') {
            showNotice(t('socialInviteAdded', { name: data.username || t('readerFallback') }), 'success');
            window.dispatchEvent(new Event(FRIENDSHIP_CHANGED_EVENT));
          }
        } else if (data.error === 'expired') { forget(); showNotice(t('socialInviteExpired'), 'warning'); }
        // Anything else (offline, busy, account not finished) keeps the link for the next visit.
      })
      .catch(() => {});
  }, [session?.user, hydrationState, accountSetupPending]);
  // Sign-up fields outlined in red once Create Account was pressed; each clears as soon as it's fixed.
  const signupInvalid = {
    username: signupTried && (!isValidUsernameValue(username) || usernameAvailability === 'taken'),
    email: signupTried && !/^\S+@\S+\.\S+$/.test(email.trim()),
    password: signupTried && !password,
    confirm: signupTried && (!confirmPassword || confirmPassword !== password),
    legal: signupTried && !acceptLegal,
  };
  const [checklistTick, setChecklistTick] = useState(0);
  // How many books the library shows before "Show more": a page per screen size, reset when
  // the filter, search or sort changes.
  const [bookLimit, setBookLimit] = useState(() => bookPageSize());
  useEffect(() => { setBookLimit(bookPageSize()); }, [activeTab, readFilter, searchText, sortBy, typeFilter]);
  // Set once the account's saved tours and checklist state have loaded (see loadAccountTours).
  const [toursLoadedFor, setToursLoadedFor] = useState('');
  const checklistUserId = session?.user?.id || '';
  function noteChecklist(field) {
    if (!checklistUserId || readChecklistState(checklistUserId)[field]) return;
    markChecklist(checklistUserId, field);
    setChecklistTick((tick) => tick + 1);
  }
  const checklistSaved = useMemo(() => (checklistUserId ? readChecklistState(checklistUserId) : {}), [checklistUserId, checklistTick]);
  const gettingStarted = checklistModel({
    createdAt: session?.user?.created_at, forceShow: checklistPreview,
    // Wait for the account's saved state and the friends list, so nothing flashes on refresh.
    ready: toursLoadedFor === checklistUserId && (!social.live || Boolean(social.state?.loaded)),
    completed: seenContextTours().has('getting-started'), remembered: checklistSaved.steps || {},
    hasBooks: books.length > 0, openedBook: Boolean(checklistSaved.opened),
    hasFriend: (social.state?.friends?.length || 0) + (social.state?.sentRequests?.length || 0) > 0,
    hasAvatar: Boolean(profileAvatarId || profileAvatarPath), socialEnabled: social.active,
  });
  const checklistDoneIds = gettingStarted.steps.filter((step) => step.done).map((step) => step.id).join(',');
  useEffect(() => {
    if (!checklistUserId || toursLoadedFor !== checklistUserId) return;
    const saved = readChecklistState(checklistUserId);
    const steps = { ...(saved.steps || {}) };
    let changed = false;
    for (const id of checklistDoneIds.split(',').filter(Boolean)) if (!steps[id]) { steps[id] = true; changed = true; }
    if (changed) { try { localStorage.setItem(`liquid-bookshelf:getting-started:${checklistUserId}`, JSON.stringify({ ...saved, steps })); } catch { /* Storage may be unavailable. */ } }
    // Finished once means finished for good, on every device.
    if (gettingStarted.allDone && !seenContextTours().has('getting-started')) markContextTourSeen('getting-started');
  }, [checklistUserId, checklistDoneIds, gettingStarted.allDone, toursLoadedFor]);
  const checklistActions = {
    book: openAddBook,
    open: () => { if (books[0]) openBookDetail(books[0]); else openAddBook(); },
    friend: () => social.open({ kind: 'friends' }),
    avatar: () => { setProfileFromSettings(false); setModal('profile'); },
  };
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId || !profileReady) return undefined;
    let active = true;
    loadAccountTours(userId).then(() => { if (active) setToursLoadedFor(userId); });
    return () => { active = false; };
  }, [session?.user?.id, profileReady]);
  const contextTourKind = selectionMode ? 'selection'
    : modal === 'view' && !draft.external ? 'detail'
      : modal === 'add' ? 'add'
        : ['friends', 'inbox'].includes(social.state.panel?.kind) ? social.state.panel.kind : null;
  useEffect(() => {
    if (!contextTourKind || tourActive || contextTour || accountSetupPending || toursLoadedFor !== session?.user?.id || seenContextTours().has(contextTourKind)) return undefined;
    // Give the menu a moment to render its controls before the tour measures them.
    const timer = window.setTimeout(() => { setContextTourStep(0); setContextTour(contextTourKind); }, 450);
    return () => window.clearTimeout(timer);
  }, [contextTourKind, tourActive, contextTour, accountSetupPending, toursLoadedFor, session?.user?.id]);
  // The menu closing ends its tour; it then counts as seen, like Skip or Finish.
  useEffect(() => { if (contextTour && contextTourKind !== contextTour) { markContextTourSeen(contextTour); setContextTour(null); } }, [contextTour, contextTourKind]);
  const finishContextTour = useCallback(() => { setContextTour((current) => { if (current) markContextTourSeen(current); return null; }); }, []);
  const contextSteps = useMemo(() => (contextTour ? contextTourSteps(contextTour, mobileTourLayout, t) : null), [contextTour, mobileTourLayout, t]);

  useEffect(() => { recordDismissDebug('app-state', { modal, socialKind:social.state.panel?.kind || null, depth:social.state.panelStack.length, bookSelected:Boolean(draft.id), accountMenuOpen, filterMenuOpen, quickMenuOpen:Boolean(openMenuId), feedbackOpen:Boolean(feedbackModal) }); }, [modal, social.state.panel?.kind, social.state.panelStack.length, draft.id, accountMenuOpen, filterMenuOpen, openMenuId, feedbackModal]);
  useEffect(() => {
    // Computers: a book is a panel beside the library, which stays scrollable.
    const bookPanel = modal === 'view' && !mobileTourLayout;
    if ((!modal || bookPanel) && !feedbackModal && !updateSplashOpen && !tourActive && !lendingRequest && !confirmRequest) return undefined;
    return lockBodyScroll();
  }, [modal, mobileTourLayout, feedbackModal, updateSplashOpen, tourActive, lendingRequest, confirmRequest]);
  const displayBooks = useMemo(() => [...books, ...social.suggested], [books, social.suggested]);
  // Computers: the chip row under the header (Sort, Read / Unread, ownership, View).
  const deskChipGroups = [
    { id: 'sort', tour: 'sort', label: t('sort'), options: localizedSortOptions.map(([value, label]) => ({ value, label, active: sortBy === value })), onChoose: setSortBy },
    { id: 'reading', label: t('filterGroupReading'), options: [['read', t('read')], ['unread', t('unread')]].map(([value, label]) => ({ value, label, active: readFilter === value })), onChoose: (value) => setReadFilter((current) => (current === value ? 'all' : value)) },
    { id: 'ownership', label: t('filterGroupOwnership'), options: localizedTabs.filter((tab) => tab.group === 'ownership').map((tab) => ({ value: tab.id, label: tab.name, active: activeTab === tab.id })), onChoose: (value) => setActiveTab((current) => (current === value ? 'all' : value)) },
    { id: 'view', tour: 'view-switcher', label: t('libraryViewMode'), options: localizedViewOptions.map(([value, label, Icon]) => ({ value, label, icon: <Icon size={16} />, active: viewMode === value })), onChoose: setViewMode },
  ];
  // Phones: the same groups in the filter sheet, plus the kind of book once the library has comics
  // or manga (computers have Books / Comics / Manga in the side bar).
  const filterSheetGroups = [
    ...deskChipGroups.slice(0, 3),
    ...(libraryHasOtherKinds || typeFilter !== 'all' ? [{ id: 'type', label: t('filterGroupType'), options: typeOptions, onChoose: chooseType }] : []),
    deskChipGroups[3],
  ];
  const filtersActive = readFilter !== 'all' || activeTab !== 'all' || typeFilter !== 'all';
  function resetFilters() { setReadFilter('all'); setActiveTab('all'); setTypeFilter('all'); }
  const navFriends = useMemo(() => {
    if (!social.active) return [];
    const friendIds = new Set(social.state.friends || []);
    return (social.state.users || []).filter((user) => friendIds.has(user.id))
      .sort((a, b) => (social.state.lastActivity?.[b.id] || '').localeCompare(social.state.lastActivity?.[a.id] || '') || (a.username || '').localeCompare(b.username || ''));
  }, [social.active, social.state.friends, social.state.users, social.state.lastActivity]);
  useEffect(() => {
    const userId = session?.user?.id;
    if (!supabase || !userId || hydrationState !== 'ready') return undefined;
    let cancelled = false;
    supabase.from('profiles').select('favorite_book_ids').eq('user_id', userId).maybeSingle()
      .then(({ data }) => { if (!cancelled && Array.isArray(data?.favorite_book_ids)) setFavoriteIds(data.favorite_book_ids); }, () => {});
    return () => { cancelled = true; };
  }, [supabase, session?.user?.id, hydrationState]);
  async function toggleFavorite(book) {
    const userId = session?.user?.id;
    if (!supabase || !userId || !book?.id) return;
    // Read the saved list first: Profile & Account or another device may have changed it since this
    // app loaded it, and writing our old copy back would drop their picks.
    const { data: saved, error: readError } = await supabase.from('profiles').select('favorite_book_ids').eq('user_id', userId).maybeSingle();
    if (readError) { showNotice(t('favoriteSaveFailed'), 'warning'); return; }
    const before = saved?.favorite_book_ids || [];
    // What the star showed decides the action, so a tap never does the opposite of what it says.
    const on = favoriteIds.includes(book.id);
    if (on !== before.includes(book.id)) { setFavoriteIds(before); return; }
    if (!on && before.length >= FAVORITES_LIMIT) { showNotice(t('profileFavoritesFull'), 'warning'); return; }
    const next = on ? before.filter((id) => id !== book.id) : [...before, book.id];
    setFavoriteIds(next);
    const { error } = await supabase.from('profiles').update({ favorite_book_ids: next }).eq('user_id', userId);
    if (error) { setFavoriteIds(before); showNotice(t('favoriteSaveFailed'), 'warning'); return; }
    showNotice(t(on ? 'favoriteRemoved' : 'favoriteAdded'), 'success');
    window.dispatchEvent(new Event(FAVORITES_CHANGED_EVENT));
  }
  // Computers: the sidebar's shelves (the same filters as the Home chips) with their counts.
  const shelfCounts = useMemo(() => {
    const counts = { all: books.length, unread: 0, read: 0, lent: 0, borrowed: 0 };
    for (const book of books) {
      if (book.is_read) counts.read += 1; else counts.unread += 1;
      if (book.status === 'lent') counts.lent += 1;
      else if (book.status === 'borrowed') counts.borrowed += 1;
    }
    return counts;
  }, [books]);
  const searchProps = {
    books: displayBooks,
    onEmpty: () => setSearchText(''),
    onSubmit: (value) => setSearchText(value.trim()),
    onClear: () => setSearchText(''),
    onPick: (book) => openBookDetail(book),
    renderCover: (book) => <Cover book={book} />,
    placeholder: t('searchBooks'),
    t,
  };
  // Changing the sort or the filter shuffles the cards to their new places.
  const libraryViewRef = useRef(null);
  useReorderAnimation(libraryViewRef, `${sortBy}|${activeTab}|${readFilter}|${typeFilter}`);

  // What a shelf card's buttons do. The cards only redraw when their own book or state changes
  // (see LibraryBookCard), so they call through this ref, which always holds this render's
  // functions; a card that skipped a redraw can never act on old state.
  const cardActions = useRef(null);
  useLayoutEffect(() => {
    cardActions.current = {
      toggleMenu: (book) => { setFilterMenuOpen(false); setAccountMenuOpen(false); setOpenMenuId((current) => (current === book.id ? null : book.id)); },
      open: (book) => openBookDetail(book),
      edit: (book) => openBookEditor(book),
      delete: (book) => {
        if (!book.preview_suggested) { deleteBook(book.id); return; }
        setOpenMenuId(null);
        setConfirmRequest({ title: t('confirmDelete'), message: t('confirmDeleteMessage'), confirmLabel: t('delete'), danger: true, onConfirm: () => { setConfirmRequest(null); social.act({ type: 'delete-suggested', id: book.id }); } });
      },
      status: (book, status) => (book.preview_suggested ? social.act({ type: 'mark-owned', id: book.id }) : updateBookStatus(book, status)),
      readStatus: (book, isRead) => (book.preview_suggested ? social.act({ type: 'mark-read', id: book.id, value: isRead }) : updateReadStatus(book, isRead)),
      share: (book) => social.open({ kind: 'share', book }),
      findCover: (book) => findSingleCover(book),
      select: (book) => toggleSelection(book.id),
      enterSelection: (book) => { setOpenMenuId(null); setSelectionMode(true); setSelectedIds(new Set([book.id])); },
    };
  });

  const visibleBooks = useMemo(() => {
    const needle = normalizeSearchText(searchText);
    const filtered = displayBooks.filter((book) => {
      const matchesSearch = !needle || bookSearchText(book).includes(needle);
      const matchesTab =
        activeTab === 'all' ||
        (activeTab === 'lent' && book.status === 'lent') ||
        (activeTab === 'borrowed' && book.status === 'borrowed') ||
        (activeTab === 'owned' && book.status !== 'borrowed' && book.status !== 'suggested' && !book.preview_suggested);
      const matchesRead = readFilter === 'all' || (readFilter === 'read') === Boolean(book.is_read);
      return matchesSearch && matchesTab && matchesRead && (typeFilter === 'all' || bookMatchesType(book, typeFilter));
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'title-asc') return a.title.localeCompare(b.title);
      if (sortBy === 'title-desc') return b.title.localeCompare(a.title);
      if (sortBy === 'author-asc') return a.author.localeCompare(b.author);
      if (sortBy === 'author-desc') return b.author.localeCompare(a.author);
      return new Date(b.created_at) - new Date(a.created_at);
    });
  }, [activeTab, displayBooks, readFilter, searchText, sortBy, typeFilter]);

  const dailyBook = useMemo(() => dailyLock && dailyLock.user_id === session?.user?.id && dailyLock.local_date === dailyDate
    ? books.find(book=>book.id===dailyLock.selected_book_id) || null : null,[books,dailyLock,dailyDate,session?.user?.id]);
  useEffect(() => {
    if(!authReady || !booksLoaded || !session?.user?.id) return;
    let cancelled=false;
    const userId=session.user.id;
    const previousDate=previousLocalDateKey(new Date(`${dailyDate}T12:00:00`));
    (async()=>{
      const cache=await ensureLocalCache();
      const [storedToday,storedYesterday]=await Promise.all([cache?.getDaily(dailyDate),cache?.getDaily(previousDate)]);
      if(cancelled || currentUserIdRef.current !== userId) return;
      const runtime=dailyLockRef.current;
      const today=storedToday || (runtime?.local_date===dailyDate?runtime:null);
      const yesterday=storedYesterday || (runtime?.local_date===previousDate?runtime:null);
      if(!librarySynced && !today) return;
      const next=lockDailyBook(books,userId,dailyDate,today,yesterday);
      dailyLockRef.current=next;setDailyLock(next);
      if(next && next.selected_book_id !== storedToday?.selected_book_id) await cache?.saveDaily(next);
    })();
    return()=>{cancelled=true;};
  },[books,booksLoaded,librarySynced,dailyDate,authReady,session?.user?.id]);
  const coverCacheContext=useMemo(()=>libraryCache?{cache:libraryCache,resolveCover:getBookCoverSignedUrl}:null,[libraryCache]);

  useEffect(() => {
    const now = new Date();
    const nextLocalDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = window.setTimeout(
      () => setDailyDate(localDateKey()),
      nextLocalDay.getTime() - now.getTime() + 1000,
    );
    return () => window.clearTimeout(timer);
  }, [dailyDate]);

  const selectedVisibleBooks = useMemo(
    () => visibleBooks.filter((book) => selectedIds.has(book.id)),
    [selectedIds, visibleBooks],
  );

  useEffect(() => {
    if (!session?.user || !profileReady || updateSplashOpen || tourActive || accountSetupPending) return;
    if (lastSeenRelease === currentReleaseId) return;
    setUpdateSplashOpen(true);
  }, [lastSeenRelease, profileReady, session?.user, tourActive, updateSplashOpen, accountSetupPending]);

  useEffect(() => {
    if (!session?.user || !profileReady || updateSplashOpen || tourActive || accountSetupPending) return;
    if (lastSeenRelease !== currentReleaseId) return;
    if (onboardingCompleted) return;
    if (autoOnboardingHandledRef.current) return;
    autoOnboardingHandledRef.current = true;
    setTourReplayMode(false);
    setTourActive(true);
    setTourStep(0);
  }, [lastSeenRelease, onboardingCompleted, profileReady, session?.user, tourActive, updateSplashOpen, accountSetupPending]);

  async function acknowledgeReleaseSplash() {
    if (!supabase || !session?.user) return;
    setLastSeenRelease(currentReleaseId);
    setUpdateSplashOpen(false);
    const { data, error } = await protectedRequest(
      () => supabase
        .from('profiles')
        .upsert({ user_id: session.user.id, last_seen_release: currentReleaseId })
        .select('last_seen_release')
        .single(),
      'release-splash-acknowledge',
    );
    if (isMissingProfileExperienceColumnError(error)) {
      showNotice(formatSupabaseProfileSyncError(error, t), 'warning');
      return;
    }
    if (error) {
      showNotice(formatSupabaseProfileSyncError(error, t), 'warning');
      return;
    }
    setLastSeenRelease(data?.last_seen_release || currentReleaseId);
  }

  function selectAllVisible() {
    setSelectionMode(true);
    setSelectedIds(new Set(visibleBooks.map((book) => book.id)));
  }

  async function persistOnboardingState() {
    if (!supabase || !session?.user) return false;
    // Never before the tour's revision, so a device clock running behind can't make it repeat.
    const timestamp = new Date(Math.max(Date.now(), Date.parse(TOUR_REVISION_AT))).toISOString();
    const payload = { onboarding_completed_at: timestamp };
    const { data, error } = await protectedRequest(
      () => supabase
        .from('profiles')
        .upsert({ user_id: session.user.id, ...payload })
        .select('onboarding_completed_at')
        .single(),
      'onboarding-state-save',
    );
    if (isMissingProfileExperienceColumnError(error)) {
      showNotice(formatSupabaseProfileSyncError(error, t), 'warning');
      return false;
    }
    if (error) {
      showNotice(formatSupabaseProfileSyncError(error, t), 'warning');
      return false;
    }
    setOnboardingCompleted(onboardingDone(data?.onboarding_completed_at));
    return true;
  }

  async function finishOnboarding() {
    const isReplay = tourReplayMode;
    autoOnboardingHandledRef.current = true;
    if (tourOpenedFilterMenu.current) {
      tourOpenedFilterMenu.current = false;
      setFilterMenuOpen(false);
    }
    setTourActive(false);
    setTourStep(0);
    if (isReplay) {
      setTourReplayMode(false);
      return;
    }
    await persistOnboardingState();
  }

  const signedOut = configured && !session;
  useEffect(() => {
    if (!signedOut || !window.matchMedia?.('(pointer: coarse)').matches) return undefined;
    return keepFocusedFieldVisible(authWelcomeRef.current, '.auth-field');
  }, [signedOut]);

  function restartOnboarding({ replay = false } = {}) {
    setTourStep(0);
    setTourReplayMode(replay);
    setTourActive(true);
    setModal(null);
    setAccountMenuOpen(false);
    setAccountMenuView('main');
  }

  function closeAccountMenu() { setAccountMenuOpen(false); setAccountMenuView('main'); }
  function closeSettings() { setSettingsOpen(false); setSettingsView('main'); }
  const socialPanelKind = social.state.panel?.kind || null;
  // Phones: Friends and Inbox are pages; switching from one to the other replaces it, so
  // there is no Back step between them.
  function openSocialPage(kind) {
    if (modal === 'view') closeBookModal(true);
    setFilterMenuOpen(false); setArrangeMenuOpen(false); setOpenMenuId(null); closeAccountMenu(); closeSettings();
    if (socialPanelKind === kind && !social.state.panelStack?.length) return;
    if (social.state.panel) social.close();
    social.open({ kind });
  }
  function openSettings() {
    if (modal === 'view') closeBookModal(true);
    setFilterMenuOpen(false); setArrangeMenuOpen(false); setOpenMenuId(null); closeAccountMenu();
    if (social.state.panel) social.close();
    setSettingsView('main'); setSettingsOpen(true);
  }
  // The account menu (computers) and the Settings page share their rows and actions.
  function accountPanelProps(close, setView) {
    return {
      dismissGuard: dismissInteractionGuardRef.current,
      onOpenFeedback: (kind) => { close(); setFeedbackModal({ kind, userId: session.user.id }); },
      isFeedbackAdmin,
      email: session.user.email,
      username,
      profileImage,
      profileAvatarId,
      themePreference,
      onThemeChange: handleThemePreferenceChange,
      appLanguage,
      onLanguageChange: handleAppLanguageQuickChange,
      countryCode,
      onCountryChange: async (nextCountry) => { if (await saveCountryPreference(nextCountry)) setView('main'); },
      onEditProfile: () => { close(); setProfileFromSettings(close === closeSettings); setModal('profile'); },
      onExport: () => { close(); exportLibraryToExcel(); },
      onOpenTesterTools: session?.user?.app_metadata?.tester === true || isFeedbackAdmin ? () => { close(); setModal('tester'); } : undefined,
      testerButtonShown: !testerButtonHidden,
      onToggleTesterButton: toggleTesterButton,
      onSignOut: () => {
        close();
        setConfirmRequest({
          title: t('confirmSignOut'),
          confirmLabel: t('yesSignOut'),
          danger: true,
          onConfirm: async () => { setConfirmRequest(null); await signOut(); },
        });
      },
      t,
    };
  }
  // Back (the phone's swipe, or the browser's button) steps out of what is open before it leaves
  // the page: each window, sheet or nested view adds one history entry at the same address, and
  // going back closes the top one (Friends → a friend's library → back → Friends). Closing a
  // window with its own button removes its entries again, so history never fills with stale ones.
  const overlayLevel = (arrangeMenuOpen ? 1 : 0)
    + (settingsOpen ? (settingsView === 'main' ? 1 : 2) : 0)
    + (modal ? ((modal === 'profile' && profileFromSettings) || (modal === 'edit' && editFromDetail) ? 2 : 1) : 0)
    + (social.state.panel ? 1 + (social.state.panelStack?.length || 0) : 0);
  const historyRef = useRef({ pushed: 0, ignoreNextPop: false, path: pathname, leaving: false });
  const stepBackRef = useRef(() => {});
  stepBackRef.current = () => {
    if (confirmRequest) { setConfirmRequest(null); return; }
    if (arrangeMenuOpen) { setArrangeMenuOpen(false); return; }
    if (modal === 'add' || modal === 'view') { closeBookModal(); return; }
    if (modal === 'edit') { if (editFromDetail) backToBookDetail(); else closeBookModal(); return; }
    if (modal === 'profile') { setModal(null); if (profileFromSettings) { setProfileFromSettings(false); openSettings(); } return; }
    if (modal) { setModal(null); return; }
    if (settingsOpen) { if (settingsView !== 'main') setSettingsView('main'); else closeSettings(); return; }
    if (social.state.panel) { if (social.state.panelStack?.length) social.back(); else social.close(); }
  };
  useEffect(() => {
    const history = historyRef.current;
    // A page change leaves the old page's entries behind; they belong to that page now. Windows
    // still open close because of the page change (see the pathname effect below), and that
    // closing must not step history back, or the new page would be undone.
    if (history.path !== pathname) { history.path = pathname; history.pushed = 0; history.leaving = overlayLevel > 0; }
    if (history.leaving) { if (overlayLevel === 0) history.leaving = false; return; }
    if (overlayLevel > history.pushed) {
      for (let level = history.pushed + 1; level <= overlayLevel; level += 1) window.history.pushState({ ...window.history.state, liquidOverlay: level }, '');
      history.pushed = overlayLevel;
    } else if (overlayLevel < history.pushed) {
      const steps = history.pushed - overlayLevel;
      history.pushed = overlayLevel;
      history.ignoreNextPop = true;
      window.history.go(-steps);
    }
  }, [overlayLevel, pathname]);
  useEffect(() => {
    const onPop = () => {
      const history = historyRef.current;
      if (history.ignoreNextPop) { history.ignoreNextPop = false; return; }
      if (history.pushed <= 0) return;
      history.pushed -= 1;
      stepBackRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const lastPathRef = useRef(pathname);
  useEffect(() => {
    if (lastPathRef.current === pathname) return;
    lastPathRef.current = pathname;
    setFilterMenuOpen(false); setArrangeMenuOpen(false); setOpenMenuId(null); closeAccountMenu(); closeSettings();
    setProfileFromSettings(false);
    if (modal === 'profile') setModal(null);
    // An open book (the side panel on computers) belongs to the page it was opened on; this covers
    // links too (friends and You in the sidebar), not only the sidebar's own buttons.
    if (modal === 'view') closeBookModal(true);
    if (social.state.panel) social.close();
    window.scrollTo(0, 0);
  });
  const Shell = embedded ? 'div' : 'main';
  // Password reset: the email's link signs in only so a new password can be saved. While that
  // session is open (the reset flag, or a session whose token says it came from a recovery
  // link, even after a reload) the app shows nothing but the new-password page. Saving signs
  // out everywhere and returns to Sign in; leaving signs out too.
  const recoveryMode = Boolean(session?.user) && (passwordResetOpen || isRecoverySession(session));
  if (configured && recoveryMode) {
    return (
      <main className="app-shell">
        <RecoveryPage
          t={t}
          appLanguage={appLanguage}
          onLanguageChange={handlePreAuthLanguageChange}
          dismissGuard={dismissInteractionGuardRef.current}
          onSubmit={async (nextPassword) => {
            const { error } = await protectedRequest(() => supabase.auth.updateUser({ password: nextPassword }), 'password-reset');
            if (error) return { ok: false, error: t(friendlyErrorKey(error)) };
            setPasswordResetOpen(false);
            await signOut('global');
            setAuthMode('signin');
            setPassword('');
            showNotice(t('passwordResetDone'), 'success');
            return { ok: true };
          }}
          onCancel={async () => { setPasswordResetOpen(false); await signOut(); setAuthMode('signin'); }}
        />
        {notice && createPortal(<button className={`notice ${notice.type || 'info'}`} onClick={() => setNotice(null)}>{notice.message}</button>, document.body)}
      </main>
    );
  }
  const homeChip = activeHomeChip(readFilter, activeTab);
  function chooseHomeChip(id) {
    if (id === 'all') { setReadFilter('all'); setActiveTab('all'); }
    else if (id === 'read' || id === 'unread') { setActiveTab('all'); setReadFilter(id); }
    else { setReadFilter('all'); setActiveTab(id); }
  }
  // Computers: a book open in the side panel belongs to the page it was opened on; going elsewhere closes it.
  function closeBookPanel() { if (modal === 'view') closeBookModal(true); }
  function goHome() { closeBookPanel(); setDiscoverOpen(false); closeSettings(); if (social.state.panel) social.close(); setOpenMenuId(null); }
  // Sidebar on a profile page: open windows (Inbox, Friends, Settings) have history entries. Step
  // back over them first and only then change page; closing them in the same moment as the page
  // change made the late step back undo the new page (one click went back, a second was needed).
  function leaveForLibrary(then) {
    const history = historyRef.current;
    if (history.pushed > 0) {
      const steps = history.pushed;
      history.pushed = 0;
      history.ignoreNextPop = true;
      const arrived = () => { window.removeEventListener('popstate', arrived); then(); };
      window.addEventListener('popstate', arrived);
      window.history.go(-steps);
    } else then();
  }
  function deskGo(action) {
    if (!embedded) { goHome(); action(); window.scrollTo({ top: 0 }); return; }
    leaveForLibrary(() => { goHome(); action(); router.push('/'); });
  }
  const deskReady = configured && session && hydrationState === 'ready';
  const deskPlace = settingsOpen ? 'settings' : socialPanelKind === 'friends' ? 'friends' : socialPanelKind === 'inbox' ? 'inbox' : embedded ? (profilePath(username) && safeDecodePath(pathname) === profilePath(username) ? 'you' : null) : discoverOpen ? 'discover' : 'home';
  const deskSidebar = deskReady && (
    <DeskSidebar
      search={<LibrarySearch variant="desktop" {...searchProps} placeholder={t('deskSearchLibrary')} />}
      places={{
        current: deskPlace,
        onHome: () => deskGo(() => {}),
        onDiscover: () => deskGo(() => setDiscoverOpen(true)),
        onFriends: social.active ? () => openSocialPage('friends') : null,
        onInbox: social.active ? () => openSocialPage('inbox') : null,
        inboxCount: social.count,
        youHref: profilePath(username) || '',
        onYou: () => { setProfileFromSettings(false); setModal('profile'); },
      }}
      shelves={[['all', t('homeAllBooks')], ['unread', t('unread')], ['read', t('read')], ['lent', t('lent')], ['borrowed', t('borrowed')]].map(([id, label]) => ({
        id, label, count: shelfCounts[id], active: deskPlace === 'home' && homeChip === id,
        onChoose: () => deskGo(() => chooseHomeChip(id)),
      }))}
      friends={navFriends}
      renderAvatar={(person) => <SocialAvatar person={person} />}
      profileHref={(person) => (social.live ? profilePath(person.username) : '')}
      onAdd={openAddBook}
      onSettings={openSettings}
      me={{ name: username || t('profile'), avatar: <Avatar email={session?.user?.email} src={profileImage} avatarId={profileAvatarId} username={username} /> }}
      t={t}
    />
  );
  const shellClass = embedded ? `app-embedded${deskSidebar ? ' has-desk' : ''}` : configured && session && ['loading', 'ready'].includes(hydrationState) ? 'app-shell has-desk' : 'app-shell';
  return (
    <PrivateCoverCacheContext.Provider value={coverCacheContext}><Shell className={shellClass}>
      {!configured && (
        <section className="setup-banner">{t('supabaseSetup')}</section>
      )}

      {embedded && deskSidebar}
      {embedded && children}

      {configured && !session && !embedded && (
        <section className="auth-welcome" ref={authWelcomeRef}>
          <div className="auth-language-control auth-language-control-page">
            <Dropdown
              value={appLanguage}
              options={appLanguages.map(([value, label]) => ({ value, label }))}
              onChange={handlePreAuthLanguageChange}
              label={t('language')}
              leadingIcon={<Globe2 size={15} />}
              dismissGuard={dismissInteractionGuardRef.current}
              compact
            />
          </div>
          <div className="auth-layout">
            <div className="auth-copy">
              <span className="auth-brand">
                <AppLogo />
                {t('appName')}
              </span>
              <h1>{t('privateLibraryCopy')}</h1>
              <p>{t('privateLibraryDescription')}</p>
            </div>
            <div className="glass auth-card">
            <div className="auth-page-heading">
              <h1>{t(authMode === 'signup' ? 'createLibrary' : authMode === 'forgot' ? 'resetPasswordTitle' : 'welcomeBack')}</h1>
              <p>{t('privateLibraryDescription')}</p>
            </div>
            {authMode === 'signup' ? (
              <>
                <OAuthButtons onProvider={continueWithProvider} t={t} />
                <div className="oauth-divider"><span>{t('or')}</span></div>
                {/* One form, all four fields at once. The username note sits on the label row,
                    so it never pushes the next field down. */}
                <form onSubmit={signUp} onKeyDown={enterToNextField} noValidate className="auth-stack">
                  <label className={`auth-field${signupInvalid.username ? ' invalid' : ''}`} htmlFor="signup-username">
                    {t('username')}
                    <UsernameInput id="signup-username" name="signup_username" value={username} onChange={setUsername} status={usernameAvailability} invalid={signupInvalid.username} t={t} />
                  </label>
                  <label className={`auth-field${signupInvalid.email ? ' invalid' : ''}`} htmlFor="signup-email">
                    {t('email')}
                    <input id="signup-email" name="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t('email')} type="email" aria-invalid={signupInvalid.email || undefined} />
                  </label>
                  <label className={`auth-field${signupInvalid.password ? ' invalid' : ''}`} htmlFor="signup-password">
                    {t('password')}
                    <PasswordField
                      id="signup-password"
                      name="password"
                      autoComplete="new-password"
                      value={password}
                      onValueChange={setPassword}
                      placeholder={t('password')}
                      visible={showPassword}
                      onToggle={() => setShowPassword((current) => !current)}
                      invalid={signupInvalid.password}
                      t={t}
                    />
                  </label>
                  <label className={`auth-field${signupInvalid.confirm ? ' invalid' : ''}`} htmlFor="signup-confirm-password">
                    {t('confirmPassword')}
                    <PasswordField
                      id="signup-confirm-password"
                      name="confirm_password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onValueChange={setConfirmPassword}
                      placeholder={t('confirmPassword')}
                      visible={showConfirmPassword}
                      onToggle={() => setShowConfirmPassword((current) => !current)}
                      invalid={signupInvalid.confirm}
                      t={t}
                    />
                  </label>
                  <label className={`legal-accept${signupInvalid.legal ? ' invalid' : ''}`}>
                    <input type="checkbox" checked={acceptLegal} onChange={(event) => setAcceptLegal(event.target.checked)} aria-invalid={signupInvalid.legal || undefined} />
                    <span>{t('legalAgreePrefix')} <a href="/terms" target="_blank" rel="noopener">{t('termsOfService')}</a> {t('legalAnd')} <a href="/privacy" target="_blank" rel="noopener">{t('privacyPolicy')}</a>{t('legalAgreeSuffix')}</span>
                  </label>
                  <button type="submit" className="primary-button" disabled={signupBusy}><BusyLabel busy={signupBusy} label={t('createAccount')} /></button>
                </form>
              </>
            ) : authMode === 'forgot' ? (
              resetEmailState === 'sent' ? (
                <div className="auth-stack">
                  <p className="auth-reset-sent" role="status">{t('resetLinkSent')}</p>
                  <button type="button" className="primary-button" onClick={() => { setResetEmailState(''); setAuthMode('signin'); }}>{t('backToSignIn')}</button>
                </div>
              ) : (
                <form onSubmit={requestPasswordReset} noValidate className="auth-stack">
                  <p className="auth-reset-hint">{t('resetPasswordHint')}</p>
                  <label className="auth-field" htmlFor="reset-email">
                    {t('email')}
                    <input id="reset-email" name="email" autoComplete="email" autoCapitalize="none" spellCheck={false} inputMode="email" enterKeyHint="send" value={resetEmail} onChange={(event) => setResetEmail(event.target.value)} placeholder={t('email')} type="email" autoFocus />
                  </label>
                  <p className="login-error" role="alert">{loginError}</p>
                  <button type="submit" className="primary-button" disabled={resetEmailState === 'sending'}><BusyLabel busy={resetEmailState === 'sending'} label={t('sendResetLink')} /></button>
                  <button type="button" className="auth-footer-action auth-back-button" onClick={() => { setLoginError(''); setAuthMode('signin'); }}><ChevronLeft size={16} /> {t('backToSignIn')}</button>
                </form>
              )
            ) : (
              <>
                <OAuthButtons onProvider={continueWithProvider} t={t} />
                <div className="oauth-divider"><span>{t('or')}</span></div>
                <form onSubmit={signIn} noValidate className="auth-stack" aria-busy={signInLoading || !authReady} data-auth-ready={authReady}>
                <label className="auth-field" htmlFor="signin-identifier">
                  {t('usernameOrEmail')}
                  <input id="signin-identifier" name="signin_identifier" autoComplete="username" autoCapitalize="none" spellCheck={false} enterKeyHint="next" value={email} onChange={(event) => setEmail(event.target.value)} onKeyDown={(event) => { if (event.key !== 'Enter') return; event.preventDefault(); if (signInPasswordRef.current?.value || password) event.currentTarget.form?.requestSubmit(); else { setLoginError(''); signInPasswordRef.current?.focus(); } }} placeholder={t('usernameOrEmail')} type="text" required />
                </label>
                <label className="auth-field" htmlFor="signin-password">
                  {t('password')}
                  <PasswordField
                    id="signin-password"
                    name="password"
                    autoComplete="current-password"
                    value={password}
                    onValueChange={setPassword}
                    placeholder={t('password')}
                    visible={showSigninPassword}
                    onToggle={() => setShowSigninPassword((current) => !current)}
                    t={t}
                    required
                    inputRef={signInPasswordRef}
                    enterKeyHint="go"
                    onEnter={(event) => event.currentTarget.form?.requestSubmit()}
                  />
                </label>
                <button type="button" className="auth-footer-action auth-forgot-link" onClick={() => { setLoginError(''); setResetEmailState(''); setResetEmail(email.includes('@') ? email.trim() : ''); setAuthMode('forgot'); }}>{t('forgotPassword')}</button>
                <p className="login-error" role="alert">{loginError}</p><button type="submit" className="primary-button signin-submit" disabled={signInLoading || !authReady}>{(signInLoading || !authReady) && <LoaderCircle size={18} className="auth-spinner" aria-hidden="true" />}<span role={signInLoading || !authReady ? 'status' : undefined}>{t(!authReady ? 'preparingSignIn' : signInLoading ? 'signingIn' : 'signIn')}</span></button>
                </form>
              </>
            )}
            {authMode !== 'forgot' && <div className="auth-footer">
              <span>{t(authMode === 'signup' ? 'alreadyHaveAccount' : 'dontHaveAccount')}</span>
              <button
                type="button"
                className="auth-footer-action"
                onClick={() => {
                  setSignupTried(false);
                  // The sign-in box takes a username or an email: carry it to the matching sign-up field, and back.
                  if (authMode === 'signup') {
                    if (!email.trim() && username.trim()) setEmail(username.trim());
                  } else {
                    const identifier = email.trim();
                    const carried = carriedUsernameRef.current;
                    if (identifier && !identifier.includes('@')) {
                      setUsername(identifier);
                      setEmail('');
                      carriedUsernameRef.current = identifier;
                    } else if (carried && username.trim() === carried) {
                      setUsername('');
                      carriedUsernameRef.current = '';
                    }
                  }
                  setAuthMode(authMode === 'signup' ? 'signin' : 'signup');
                }}
              >
                {t(authMode === 'signup' ? 'signIn' : 'createAccount')}
              </button>
            </div>}
            </div>
          </div>
          {/* Readable without an account, for visitors and Google's sign-in branding check. */}
          <footer className="app-footer">
            <a href="/about">{t('aboutApp')}</a>
            <a href="/terms">{t('termsOfService')}</a>
            <a href="/privacy">{t('privacyPolicy')}</a>
          </footer>
        </section>
      )}

      {configured && session && hydrationState === 'loading' && !embedded && <LibrarySkeleton label={t('loadingLibrary')} />}
      {configured && session && !embedded && ['profile-error', 'books-error'].includes(hydrationState) && (
        <section className="empty-state library-hydration-state" aria-live="polite">
          {hydrationState === 'profile-error' && <p>{profileLoadError}</p>}
          {hydrationState === 'books-error' && <p>{libraryLoadError}</p>}
        </section>
      )}

      {configured && session && hydrationState === 'ready' && !embedded && (
        <>
          {/* Computers: the sidebar (hidden on phones by CSS). */}
          {deskSidebar}
          <PinnedToolbar><section className="toolbar glass" data-tour="controls">
            <div className="toolbar-group toolbar-left">
            {/* Phones: the logo where the menu was; it takes you to the top of the library (Settings
                are on your profile page). */}
            <Link href="/" className="toolbar-logo" aria-label="Liquid Bookshelf" data-tour="filters" onClick={() => { setDiscoverOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
              <span className="app-logo"><img src="/liquid-bookshelf-icon.png" alt="" /></span>
            </Link>
            {discoverOpen ? <DiscoverSearch t={t} onSearch={searchToAdd} /> : <LibrarySearch variant="mobile" {...searchProps} />}
            {/* Phones: the filter sheet (sort, Read/Unread, ownership, kind, view) opens from the
                button at the right end of the bar; a dot shows when a filter is on. */}
            {!discoverOpen && <div className="filter-popover-root arrange-popover-root" data-tour="arrange">
              <button
                type="button"
                className={arrangeMenuOpen ? 'filter-menu-button arrange-menu-button active' : 'filter-menu-button arrange-menu-button'}
                onClick={() => { setAccountMenuOpen(false); setOpenMenuId(null); setFilterMenuOpen(false); setArrangeMenuOpen((current) => !current); }}
                aria-expanded={arrangeMenuOpen}
                aria-controls="library-arrange-menu"
                aria-label={t('filtersTitle')}
                title={t('filtersTitle')}
              >
                <SlidersHorizontal size={18} />
                {filtersActive && <span className="filter-active-dot" aria-hidden="true" />}
              </button>
              {arrangeMenuOpen && createPortal(
                <FilterSheet
                  groups={filterSheetGroups}
                  count={visibleBooks.length}
                  canReset={filtersActive}
                  onReset={resetFilters}
                  onClose={() => setArrangeMenuOpen(false)}
                  t={t}
                />,
                document.body,
              )}
            </div>}
            {/* Phones: the Inbox opens from the bell at the right end of the header. */}
            {social.active && (
              <button
                type="button"
                className="filter-menu-button toolbar-bell"
                data-tour="tab-inbox"
                aria-label={social.count > 0 ? t(social.count === 1 ? 'socialNotificationsOne' : 'socialNotifications', { count: social.count }) : t('socialInbox')}
                title={t('socialInbox')}
                onClick={() => openSocialPage('inbox')}
              >
                <Bell size={18} />
                {social.count > 0 && <span className="social-count" aria-hidden="true">{socialBadgeText(social.count)}</span>}
              </button>
            )}
            </div>
            <div className="toolbar-group toolbar-center">
            <div className="toolbar-sort-wrapper" data-tour="sort">
              <Dropdown
                className="sort-control"
                value={sortBy}
                options={sortMenuOptions}
                displayLabel={sortMenuLabel}
                onChange={chooseSortMenu}
                label={t('sort')}
                leadingIcon={<ArrowDownAZ size={16} />}
                dismissGuard={dismissInteractionGuardRef.current}
                onOpen={() => { setFilterMenuOpen(false); setAccountMenuOpen(false); setOpenMenuId(null); }}
              />
            </div>
            <div className="toolbar-view-wrapper" data-tour="view-switcher">
              <Dropdown menuSize="view" className="view-control" value={viewMode} options={localizedViewOptions.map(([value, label, Icon]) => ({ value, label, icon:<Icon size={16}/> }))} onChange={value => setViewMode(value)} label={t('libraryViewMode')} leadingIcon={<ActiveViewIcon size={16}/>} dismissGuard={dismissInteractionGuardRef.current} onOpen={() => { setFilterMenuOpen(false); setAccountMenuOpen(false); setOpenMenuId(null); }} />
            </div>

            </div>
            <div className="toolbar-group toolbar-right">
            {social.active && <SocialToolbar t={t} count={social.count} onOpen={kind => { setFilterMenuOpen(false); setOpenMenuId(null); setAccountMenuOpen(false); social.open({ kind }); }} />}
            <button className="add-button toolbar-add-button" onClick={openAddBook} data-tour="add-book" data-interaction-debug="add-book">
              <BookPlus size={18} /> <span>{t('addBook')}</span>
            </button>
            {/* Your picture opens your profile page; Settings live in the ☰ menu and on your profile. */}
            <div className="account-popover-root">
              {profilePath(username) ? (
                <Link ref={accountButtonRef} href={profilePath(username)} className="profile-button" title={t('viewProfile')} aria-label={t('viewProfile')} data-tour="profile" data-interaction-debug="account-trigger">
                  <Avatar email={session.user.email} src={profileImage} avatarId={profileAvatarId} username={username} />
                </Link>
              ) : (
                <button ref={accountButtonRef} type="button" className="profile-button" onClick={() => { setProfileFromSettings(false); setModal('profile'); }} title={t('profile')} data-tour="profile" data-interaction-debug="account-trigger">
                  <Avatar email={session.user.email} src={profileImage} avatarId={profileAvatarId} username={username} />
                </button>
              )}
            </div>
            </div>
          </section></PinnedToolbar>

          {openMenuId && createPortal(
            <div
              className="book-menu-dismiss-backdrop"
              aria-hidden="true"
              data-interaction-debug="menu-backdrop"
              onPointerDownCapture={closeBookMenuFromBackdropClick}
              onPointerUp={(event) => event.stopPropagation()}
              onPointerCancel={cancelDismissInteraction}
              onClick={closeBookMenuFromBackdropClick}
              onContextMenu={switchBookMenuFromBackdrop}
            />,
            document.body,
          )}

          {selectionMode && (
            <BulkActionBar
              selectedCount={selectedVisibleBooks.length}
              totalVisible={visibleBooks.length}
              progress={bulkProgress}
              onSelectAll={selectAllVisible}
              onClear={clearSelection}
              onMarkRead={() => bulkUpdateReadStatus(true)}
              onMarkUnread={() => bulkUpdateReadStatus(false)}
              onShare={() => social.open({ kind: 'share', books: selectedVisibleBooks })}
              onFindCovers={bulkFindCovers}
              onMarkLent={bulkMarkLent}
              onDelete={bulkDeleteBooks}
              t={t}
            />
          )}

          {discoverOpen ? (
            <DiscoverPage t={t} books={books} dailyBook={dailyBook} onOpenBook={openBookDetail} onMarkRead={(book) => updateReadStatus(book, true)} onSearch={searchToAdd} />
          ) : (<>
          <LibraryHighlights
            discoveryDemo={discoveryDemo}
            dailyBook={dailyBook}
            books={books}
            renderCover={(book, options) => <Cover book={book} large priority full={Boolean(options?.full)} />}
            renderBadges={book => <Badges book={book} compact readOnly t={t} />}
            cover={dailyBook ? <Cover book={dailyBook} large priority /> : null}
            badges={dailyBook ? <Badges book={dailyBook} compact readOnly t={t} /> : null}
            onOpen={book => openBookDetail(book || dailyBook)}
            languageLabel={code => localizeBookLanguageLabel(code, t)}
            searching={Boolean(searchText.trim())}
            t={t}
          />

          <HomeTop
            t={t}
            books={books}
            count={visibleBooks.length}
            readFilter={readFilter}
            activeTab={activeTab}
            onChip={chooseHomeChip}
            tools={<>
              <Dropdown className="sort-control" value={sortBy} options={sortMenuOptions} displayLabel={sortMenuLabel} onChange={chooseSortMenu} label={t('sort')} leadingIcon={<ArrowDownAZ size={16} />} dismissGuard={dismissInteractionGuardRef.current} />
              <Dropdown menuSize="view" className="view-control" value={viewMode} options={localizedViewOptions.map(([value, label, Icon]) => ({ value, label, icon:<Icon size={16}/> }))} onChange={value => setViewMode(value)} label={t('libraryViewMode')} leadingIcon={<ActiveViewIcon size={16}/>} dismissGuard={dismissInteractionGuardRef.current} />
            </>}
            renderCover={(book) => <Cover book={book} large />}
            onOpen={openBookDetail}
            recentInGrid={sortBy === 'recent'}
            showRows={!searchText.trim() && readFilter === 'all' && activeTab === 'all' && books.length > 0}
          />

          <section ref={libraryViewRef} className={`library-view ${viewMode}`}>
              {loading && <div className="empty-state">{t('loadingLibrary')}</div>}
            {!loading && libraryLoadError && (
              <div className="empty-state library-load-error">
                <Library size={42} />
                <p>{libraryLoadError}</p>
              </div>
            )}
            {!loading &&
              !libraryLoadError &&
              visibleBooks.slice(0, bookLimit).map((book, index) => (
                <LibraryBookCard
                  key={book.id}
                  index={index}
                  book={book}
                  viewMode={viewMode}
                  menuOpen={openMenuId === book.id}
                  canShare={social.active}
                  selectionMode={selectionMode}
                  selected={selectedIds.has(book.id)}
                  actions={cardActions}
                  t={t}
                />
              ))}
            {!loading && !libraryLoadError && visibleBooks.length === 0 && (
              books.length === 0 ? (
                // A fully empty library: one clear place to start, in the middle of the page.
                <div className="empty-state empty-library-start" data-tour="empty-library">
                  <Library size={42} />
                  <h2>{t('emptyLibraryTitle')}</h2>
                  <p>{t('emptyLibraryBody')}</p>
                  <button type="button" className="primary-button empty-library-add" onClick={openAddBook}><BookPlus size={18} /> {t('addBook')}</button>
                </div>
              ) : (
                <div className="empty-state">
                  <Library size={42} />
                  <p>{t('noBooksMatch')}</p>
                </div>
              )
            )}
          </section>
          {/* Long libraries show a page at a time, so the footer (Terms, Privacy) stays reachable. */}
          {!loading && !libraryLoadError && visibleBooks.length > bookLimit && (
            <div className="library-more">
              <button type="button" className="soft-button" onClick={() => setBookLimit((limit) => limit + bookPageSize())}>{t('showMoreBooks', { count: visibleBooks.length - bookLimit })}</button>
            </div>
          )}
          </>)}
          <footer className="app-footer">
            <a href="/terms" target="_blank" rel="noopener">{t('termsOfService')}</a>
            <a href="/privacy" target="_blank" rel="noopener">{t('privacyPolicy')}</a>
            <span>© {new Date().getFullYear()} Liquid Bookshelf</span>
          </footer>
          <GettingStarted userId={checklistUserId} model={gettingStarted} actions={checklistActions} t={t} suspended={tourActive || Boolean(contextTour) || accountSetupPending} />
        </>
      )}

      {configured && session && hydrationState === 'ready' && !accountSetupPending && !selectionMode && (
        <MobileTabBar
          embedded={embedded}
          current={settingsOpen ? 'settings' : ['friends', 'inbox'].includes(socialPanelKind) ? socialPanelKind : embedded ? (profilePath(username) && safeDecodePath(pathname) === profilePath(username) ? 'you' : null) : discoverOpen ? 'discover' : 'home'}
          onHome={() => { setDiscoverOpen(false); setFilterMenuOpen(false); setArrangeMenuOpen(false); closeAccountMenu(); closeSettings(); setOpenMenuId(null); if (social.state.panel) social.close(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
          onDiscover={() => {
            setFilterMenuOpen(false); setArrangeMenuOpen(false); closeAccountMenu(); closeSettings(); setOpenMenuId(null);
            if (social.state.panel) social.close();
            setDiscoverOpen(true);
            if (embedded) router.push('/'); else window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onFriends={social.active ? () => openSocialPage('friends') : null}
          onAdd={() => { setArrangeMenuOpen(false); closeSettings(); if (social.state.panel) social.close(); openAddBook(); }}
          profileHref={profilePath(username)}
          // Already on your profile (say with Inbox open over it): the link has nowhere to go, so
          // the tap closes what is open and returns to the top of the page instead.
          onProfile={(event) => {
            if (safeDecodePath(pathname) !== profilePath(username)) return;
            event.preventDefault();
            setFilterMenuOpen(false); setArrangeMenuOpen(false); setOpenMenuId(null); closeAccountMenu(); closeSettings();
            if (modal === 'profile') setModal(null);
            if (social.state.panel) social.close();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onAccount={() => { setFilterMenuOpen(false); setArrangeMenuOpen(false); setOpenMenuId(null); closeSettings(); setProfileFromSettings(false); setModal('profile'); }}
          avatar={<Avatar email={session.user.email} src={profileImage} avatarId={profileAvatarId} username={username} />}
          t={t}
        />
      )}

      {configured && session && hydrationState === 'ready' && accountMenuOpen && createPortal(
            <>
              <div
                className="menu-dismiss-backdrop"
                aria-hidden="true"
                data-interaction-debug="menu-backdrop"
                onPointerDownCapture={closeAccountMenuFromBackdropClick}
                onPointerUp={(event) => event.stopPropagation()}
                onPointerCancel={cancelDismissInteraction}
                onClick={closeAccountMenuFromBackdropClick}
              />
              <AccountMenu
                {...accountPanelProps(closeAccountMenu, setAccountMenuView)}
                refObject={accountMenuRef}
                style={accountMenuPosition}
                view={accountMenuView}
                setView={setAccountMenuView}
              />
            </>,
            document.body,
          )}

      {configured && session && hydrationState === 'ready' && settingsOpen && createPortal(
        <AccountMenu variant="page" onClose={closeSettings} {...accountPanelProps(closeSettings, setSettingsView)} view={settingsView} setView={setSettingsView} />,
        document.body,
      )}

      {modal === 'add' && (
        <BookModal
          communityEntity={communityEntity}
          locale={appLanguage}
          mode="add"
          viewerProfile={{ username, avatarId: profileAvatarId, avatarUrl: profileImage }}
          draft={draft}
          setDraft={setDraft}
          bookLookup={bookLookup}
          addSearchRequest={addSearchRequest}
          setBookLookup={setBookLookup}
          searchLanguage={searchLanguage}
          countryCode={countryCode}
          onSearchLanguageChange={handleSearchLanguageChange}
          setSuggestionsOpen={setSuggestionsOpen}
          suggestionsOpen={suggestionsOpen}
          suggestions={suggestions}
          coverCandidates={coverCandidates}
          selectedBookNotice={selectedBookNotice}
          lookupLoading={lookupLoading}
          lookupDeepLoading={lookupDeepLoading}
          lookupDiagnostics={lookupDiagnostics}
          deepLookupAvailable={deepLookupAvailable}
          onShowMoreEditions={showMoreEditions}
          onLookupIdentifier={lookupBookIdentifier}
          onSelectSuggestion={useSuggestion}
          dismissGuard={dismissInteractionGuardRef.current}
          onClose={requestCloseBookModal}
          onSubmit={saveBook}
          t={t}
        />
      )}

      {feedbackModal && feedbackModal.userId === session?.user?.id && createPortal(
        <FeedbackForm
          key={feedbackModal.userId + feedbackModal.kind}
          kind={feedbackModal.kind}
          t={t}
          dismissGuard={dismissInteractionGuardRef.current}
          onClose={() => setFeedbackModal(null)}
          onSuccess={(message) => { setFeedbackModal(null); showNotice(message, 'success'); }}
        />, document.body
      )}

      {['edit', 'view'].includes(modal) && (
        <BookModal
          communityEntity={communityEntity}
          locale={appLanguage}
          onEditMode={draft.preview_suggested || draft.external ? undefined : () => {
            const original = books.find(book => book.id === draft.id);
            if (original) openBookEditor(original, { fromDetail: true });
          }}
          onBack={modal === 'edit' && editFromDetail ? backToBookDetail : undefined}
          readOnly={Boolean(draft.preview_suggested || draft.external)}
          onAddToLibrary={draft.external ? () => addExternalBook(draft) : undefined}
          favorite={favoriteIds.includes(draft.id)}
          onToggleFavorite={modal === 'view' && draft.id && !draft.preview_suggested && !draft.external ? () => toggleFavorite(draft) : undefined}
          onToggleRead={draft.preview_suggested || draft.external ? undefined : async () => {
            const original = books.find(book => book.id === draft.id);
            if (!original) return;
            setDraft(current => ({ ...current, is_read: !original.is_read }));
            if (!await updateReadStatus(original, !original.is_read)) setDraft(current => ({ ...current, is_read: original.is_read }));
          }}
          onDelete={draft.preview_suggested || draft.external ? undefined : () => deleteBook(draft.id)}
          onSetStatus={draft.preview_suggested || draft.external ? undefined : (status) => {
            const original = books.find(book => book.id === draft.id);
            if (original) updateBookStatus(original, status);
          }}
          notesStore={draft.preview_suggested || draft.external ? null : notesStore}
          communityMode={social.active && !social.live ? 'demo' : 'live'}
          onShare={social.active && !draft.external ? () => social.open({ kind: 'share', book: draft }) : undefined}
          viewerProfile={{ username, avatarId: profileAvatarId, avatarUrl: profileImage }}
          onCancelEdit={() => { revokeLocalObjectUrl(draft.coverPreviewUrl); setDraft({ ...draftBaseline }); setModal('view'); setSuggestionsOpen(false); }}
          mode={modal}
          draft={draft}
          setDraft={setDraft}
          bookLookup={bookLookup}
          setBookLookup={setBookLookup}
          searchLanguage={searchLanguage}
          countryCode={countryCode}
          onSearchLanguageChange={handleSearchLanguageChange}
          setSuggestionsOpen={setSuggestionsOpen}
          suggestionsOpen={suggestionsOpen}
          suggestions={suggestions}
          coverCandidates={coverCandidates}
          selectedBookNotice={selectedBookNotice}
          lookupLoading={lookupLoading}
          lookupDeepLoading={lookupDeepLoading}
          lookupDiagnostics={lookupDiagnostics}
          deepLookupAvailable={deepLookupAvailable}
          onShowMoreEditions={showMoreEditions}
          onLookupIdentifier={lookupBookIdentifier}
          onSelectSuggestion={useSuggestion}
          dismissGuard={dismissInteractionGuardRef.current}
          onOutsideDismiss={() => appendInteractionDebugEvent('EDIT_CLOSE')}
          onClose={requestCloseBookModal}
          onSubmit={saveBook}
          t={t}
        />
      )}

      {social.active && social.state.panel && createPortal(<PreviewSocialPanel t={t} dismissGuard={dismissInteractionGuardRef.current} social={social} tourExample={['friends', 'inbox'].includes(contextTour) ? contextTour : null} profileHref={social.live ? profilePath(username) : ''} onOpenBook={book => { social.close(); openBookDetail(book); }} books={displayBooks} renderCover={book => <Cover book={book} large />} renderAvatar={person => <SocialAvatar person={person} />} />, document.body)}
      {social.active && social.state.notice && !social.state.panel && <div className="social-toast" role="status">{socialNoticeText(social.state,t)}</div>}

      {configured && session && hydrationState === 'ready' && !accountSetupPending && (session.user.app_metadata?.tester === true || isFeedbackAdmin) && !testerButtonHidden && modal !== 'tester' && (
        <TesterFab label={t('testerTools')} onOpen={() => { setFilterMenuOpen(false); setArrangeMenuOpen(false); setOpenMenuId(null); closeSettings(); if (social.state.panel) social.close(); setModal('tester'); }} />
      )}

      {modal === 'tester' && (
        <TesterTools
          t={t}
          onClose={() => setModal(null)}
          // Reset tutorials: every menu tour shows again, and the welcome tour starts now (in the
          // library; on a profile page it starts once you are back there).
          onReplayTutorial={() => {
            setModal(null);
            resetContextTours();
            setContextTour(null);
            if (embedded) { router.push('/'); }
            restartOnboarding({ replay: true });
          }}
          onChanged={async (changed) => {
            if (changed !== 'social') await refreshLibrary();
            if (changed !== 'library') social.refresh?.();
          }}
          onReset={async () => {
            // The server reset the account; clear this browser's copies too, then start the
            // welcome tour. The refreshed session brings back the Terms prompt.
            const userId = session?.user?.id;
            resetContextTours();
            try { localStorage.removeItem(`liquid-bookshelf:getting-started:${userId}`); } catch { /* Storage may be unavailable. */ }
            setChecklistTick((tick) => tick + 1);
            await (await ensureLocalCache())?.clearLibrary();
            await supabase?.auth.refreshSession();
            await refreshLibrary();
            social.refresh?.();
            restartOnboarding();
          }}
        />
      )}
      {modal === 'profile' && (
        <ProfileModal
          fromSettings={profileFromSettings}
          email={session?.user?.email}
          profileImage={profileImage}
          profileAvatarId={profileAvatarId}
          profileAvatarPath={profileAvatarPath}
          username={username}
          onClose={() => { setModal(null); if (profileFromSettings) { setProfileFromSettings(false); openSettings(); } }}
          onSave={saveProfileChanges}
          appLanguage={appLanguage}
          identities={authIdentities}
          onConnectProvider={connectProvider}
          onDisconnectProvider={disconnectProvider}
          onSubmitEmailChange={changeEmailAddress}
          onSubmitPasswordChange={async (currentPassword, nextPassword) => {
            if (!supabase || !session?.user?.email) return false;
            const { error: reauthError } = await supabase.auth.signInWithPassword({
              email: session.user.email,
              password: currentPassword,
            });
            if (reauthError) {
              return { ok: false, error: t('currentPasswordIncorrect') };
            }
            const { error } = await supabase.auth.updateUser({ password: nextPassword });
            if (error) {
              showNotice(t(friendlyErrorKey(error)), 'error');
              return { ok: false, error: t('passwordChangeFailed') };
            }
            showNotice(t('passwordChanged'), 'success');
            return { ok: true };
          }}
          t={t}
        />
      )}

      {lendingRequest && (
        <LendingDialog
          request={lendingRequest}
          onClose={() => setLendingRequest(null)}
          onConfirm={confirmLending}
          t={t}
        />
      )}

      {confirmRequest && (
        <ConfirmDialog
          request={confirmRequest}
          onClose={() => setConfirmRequest(null)}
          t={t}
        />
      )}

      {updateSplashOpen && !embedded && (
        <ReleaseSplash
          onContinue={acknowledgeReleaseSplash}
          t={t}
        />
      )}

      {usernamePending && !embedded && (
        <UsernameSetupPrompt supabase={supabase} userId={session.user.id} legalPending={legalPending} onDone={finishUsernameSetup} onSignOut={signOut} t={t} />
      )}

      {legalPending && !usernamePending && !embedded && (
        <div className="modal-backdrop legal-prompt-backdrop" role="dialog" aria-modal="true" aria-labelledby="legal-prompt-title">
          <section className="legal-prompt">
            <h2 id="legal-prompt-title">{t('legalPromptTitle')}</h2>
            <p>{t('legalPromptBody')}</p>
            <p className="legal-prompt-links"><a href="/terms" target="_blank" rel="noopener">{t('termsOfService')}</a> · <a href="/privacy" target="_blank" rel="noopener">{t('privacyPolicy')}</a></p>
            <div className="legal-prompt-actions">
              <button type="button" className="ghost-button" onClick={signOut} disabled={legalSaving}>{t('signOut')}</button>
              <button type="button" className="primary-button" onClick={acceptLegalTerms} disabled={legalSaving}><BusyLabel busy={legalSaving} label={t('legalAccept')} /></button>
            </div>
          </section>
        </div>
      )}

      {contextSteps && !tourActive && (
        <OnboardingTour
          key={contextTour}
          step={contextTourStep}
          setStep={setContextTourStep}
          onSkip={finishContextTour}
          onFinish={finishContextTour}
          mobileTargets={mobileTourLayout}
          customSteps={contextSteps}
          t={t}
        />
      )}

      {tourActive && !embedded && (
        <OnboardingTour
          step={tourStep}
          setStep={setTourStep}
          onSkip={() => finishOnboarding()}
          onFinish={() => finishOnboarding()}
          mobileTargets={mobileTourLayout}
          hasBooks={books.length > 0}
          socialEnabled={social.active}
          t={t}
        />
      )}

      {notice && createPortal(
        <button className={`notice ${notice.type || 'info'}`} onClick={() => setNotice(null)}>
          {notice.message}
        </button>,
        document.body,
      )}

      {interactionDebugEnabled && (
        <InteractionDebugPanel
          events={interactionEvents}
          menuOpen={interactionMenuOpenRef.current}
          onClear={() => setInteractionEvents([])}
        />
      )}
    </Shell></PrivateCoverCacheContext.Provider>
  );
}

// Books per page in the library: fewer on phones (memory and scrolling), more on computers.
// Long libraries show this many books at a time (then "Show more"), the same on every screen,
// so the footer stays within reach.
// One book on the library shelf. memo() skips the redraw unless this card's own props change
// (its book, view, menu, selection, language), so typing in the search box or opening one
// book's menu no longer redraws every card. The buttons go through `actions`, a ref the app
// refreshes after every render, so they always use the current state.
const LibraryBookCard = memo(function LibraryBookCard({ book, actions, canShare, ...props }) {
  return (
    <BookCard
      {...props}
      book={book}
      readOnly={false}
      onToggleMenu={() => actions.current.toggleMenu(book)}
      onOpen={() => actions.current.open(book)}
      onEdit={() => actions.current.edit(book)}
      onDelete={() => actions.current.delete(book)}
      onStatus={(status) => actions.current.status(book, status)}
      onReadStatus={(isRead) => actions.current.readStatus(book, isRead)}
      onShare={canShare ? () => actions.current.share(book) : undefined}
      onFindCover={() => actions.current.findCover(book)}
      onSelect={() => actions.current.select(book)}
      onEnterSelection={() => actions.current.enterSelection(book)}
    />
  );
});

function bookPageSize() {
  return 120;
}

// Menu tours, shown once per menu (Skip, Finish or closing the menu all count). Seen tours
// are saved in the account (profiles.seen_tours, so every device knows) and in the browser.
// Bump the key's version to show every menu tour again to everyone (v2: v3.1.1).
const contextTourKey = 'liquid-bookshelf:context-tours-v2';
const pendingInviteKey = 'liquid-bookshelf:pending-invite';

// The signed-in account's seen tours, or null while unknown or when the column is missing
// (an older database): then the browser copy alone decides, as before.
let accountTours = null;

let accountToursUser = '';

function localContextTours() {
  try { return new Set(JSON.parse(localStorage.getItem(contextTourKey) || '[]')); } catch { return new Set(); }
}

function seenContextTours() {
  return new Set([...localContextTours(), ...(accountTours || [])]);
}

async function loadAccountTours(userId) {
  accountTours = null;
  accountToursUser = userId;
  try {
    const { data, error } = await supabase.from('profiles').select('seen_tours').eq('user_id', userId).maybeSingle();
    if (!error && accountToursUser === userId) accountTours = new Set(Array.isArray(data?.seen_tours) ? data.seen_tours : []);
  } catch { /* Offline or older database: the browser copy decides. */ }
}

function saveAccountTours() {
  if (!accountTours || !accountToursUser) return;
  supabase.from('profiles').update({ seen_tours: [...accountTours] }).eq('user_id', accountToursUser).then(() => {}, () => {});
}

function markContextTourSeen(kind) {
  try { localStorage.setItem(contextTourKey, JSON.stringify([...localContextTours().add(kind)])); } catch { /* Storage may be unavailable. */ }
  if (accountTours && !accountTours.has(kind)) { accountTours.add(kind); saveAccountTours(); }
}

function resetContextTours() {
  try { localStorage.removeItem(contextTourKey); } catch { /* Storage may be unavailable. */ }
  if (accountTours) { accountTours.clear(); saveAccountTours(); }
}

function contextTourSteps(kind, mobile, t) {
  const step = (target, key, fallbackTarget) => ({ target, fallbackTarget, title: t(`${key}Title`), body: t(key) });
  switch (kind) {
    case 'selection': return [step('bulk-bar', 'contextTourSelection'), step(mobile ? 'bulk-bar' : 'bulk-more', 'contextTourSelectionActions', 'bulk-bar')];
    case 'detail': return [step('detail-actions', 'contextTourDetail'), step('detail-rating', 'contextTourDetailRating'), step('detail-community', 'contextTourDetailNotes')];
    // Top to bottom as the editor is laid out: the cover comes first, then the fields.
    case 'add': return [step('add-cover', 'contextTourAddCover'), step('add-fields', 'contextTourAdd')];
    case 'friends': return [step('friends-search', 'contextTourFriends'), step('friends-visibility', 'contextTourFriendsVisibility', 'friends-list'), step('friends-actions', 'contextTourFriendsActions', 'friends-list')];
    case 'inbox': return [step('inbox-requests', 'contextTourInbox', 'inbox-feed'), step('inbox-feed', 'contextTourInboxBooks'), step('inbox-actions', 'contextTourInboxAdd', 'inbox-feed')];
    default: return null;
  }
}

// Library search, tags and lookup keys share one folding (see lib/search-fold.js).
const normalizeSearchText = foldSearchText;
