import { socialMessages } from './social/messages.js';
export const appLanguages = [
  ['en', 'English'],
  ['tr', 'Türkçe'],
  ['de', 'Deutsch'],
];

export const dictionaries = {
  en: {
    bookDeleted: 'Book removed from your shelf.',
    libraryHighlights: 'Library highlights',
    todaysPick: "Today's Pick",
    shelfPickedForYou: 'Your shelf picked something for you.',
    shelfNominatedThisOne: 'Your shelf nominated this one.',
    openBook: 'Open Book',
    appName: 'Liquid Bookshelf',

    addBook: 'Add Book',
    editBook: 'Edit Book',
    findBook: 'Find a book or comic, or add it manually',
    updateBook: 'Update Book',

    searchPlaceholder: 'Search title, author, ISBN, or barcode',
    searchBooks: 'Search books',
    titleSearchPlaceholder: 'Start typing a title…',
    authorSearchPlaceholder: 'Start typing an author…',
    fieldSearching: 'Searching…',
    fieldNoMatches: 'No matches yet. Keep typing to add it manually.',
    search: 'Search',
    allEditions: 'All Editions',
    bookDiscoveryMethod: 'Book discovery method',
    scanBarcode: 'Scan Barcode',
    enterIsbn: 'Enter ISBN',
    isbnPlaceholder: 'ISBN-10 or ISBN-13',
    lookUpIsbn: 'Look Up',
    lookingUpIsbn: 'Looking up ISBN...',
    invalidIsbn: 'Enter a valid ISBN-10 or ISBN-13.',
    invalidIdentifier: 'Enter a title, author, ISBN, or barcode.',
    isbn10Detected: 'ISBN-10 detected',
    isbn13Detected: 'ISBN-13 detected',
    comicBarcodeDetected: 'Comic barcode detected',
    barcodeDetected: 'Barcode detected',
    numericIdentifierDetected: 'Numeric identifier detected',
    lookingUpEdition: 'Looking up edition...',
    lookingUpIdentifier: 'Looking up identifier...',
    barcodeMetadataNotFound: 'This barcode was scanned, but no matching edition was found. Complete the details manually.',
    isbnMetadataNotFound: "We couldn't find metadata for this edition. The ISBN is filled in so you can complete the details manually.",
    bookSearchFailed: 'Book search failed.',
    cameraPreview: 'Camera preview',
    startingCamera: 'Starting camera...',
    bookFound: 'Barcode found',
    cameraPermissionRequired: 'Camera permission is required.',
    cameraUnavailable: "Couldn't access the camera.",
    cameraManualFallback: 'You can type the identifier in the search field instead.',
    barcodeScannerHelp: 'Place a book or comic barcode inside the frame.',

    title: 'Title',
    author: 'Author',
    language: 'Language',
    publisher: 'Publisher',
    year: 'Year',
    isbn: 'ISBN',
    barcode: 'Barcode',
    mediaType: 'Media type',
    mediaBook: 'Book',
    mediaComic: 'Comic',
    mediaGraphicNovel: 'Graphic novel',
    mediaManga: 'Manga',
    series: 'Series',
    issueNumber: 'Issue number',

    otherCovers: 'Other Covers',
    customCoverUrl: 'Custom Cover URL',
    customCoverPlaceholder: 'Paste a cover URL',

    owned: 'Owned',
    borrowed: 'Borrowed',
    lent: 'Lent',
    lentTo: 'Lent To',

    lentToQuestionOne: 'Who did you lend this book to?',
    lentToQuestionMany: 'Who did you lend these books to?',
    name: 'Name',
    personName: "Person's name",

    read: 'Read',
    unread: 'Unread',

    saveBook: 'Save Book',
    saveChanges: 'Save Changes',

    delete: 'Delete',
    confirmDeleteMessage: 'Are you sure you want to delete this book? This cannot be undone.',

    export: 'Export',
    exportLibrary: 'Export Library',

    save: 'Save',
    select: 'Select',
    cancel: 'Cancel',
    confirm: 'Confirm',

    recentlyAdded: 'Recently Added',
    all: 'All',
    myLibrary: 'My Library',

    profile: 'Profile',

    signIn: 'Sign In',
    signingIn: 'Signing in…',
    preparingSignIn: 'Getting ready…',
    capsLockOn: 'Caps Lock is on.',
    signUp: 'Sign Up',
    signOut: 'Sign Out',
    createAccount: 'Create Account',

    theme: 'Theme',
    light: 'Light',
    dark: 'Dark',
    system: 'System',

    appLanguage: 'App Language',
    bookSearchLanguage: 'Book Language',
    bookLanguageAuto: 'Auto',
    countryRegion: 'Country / Region',
    currentCountry: 'Current country',
    countrySetupEyebrow: 'A little local help',
    countryPromptTitle: 'Help us find the right editions',
    countryPromptBody: 'We only need your country to prioritize editions commonly available there. We do not need your exact location.',
    useMyCountry: 'Use My Country',
    notNow: 'Not Now',
    continueAnyway: 'Continue Anyway',
    countryDetectionUnavailable: 'We could not detect a country safely. You can choose one manually or continue without it.',
    countrySearchPlaceholder: 'Search countries',
    countryUnset: 'Not set',
    globalSearch: 'Global search',
    countryUpdated: 'Country preference updated.',
    countrySaveFailed: 'Country preference could not be saved.',
    countryPrivacyNote: 'Only a country code is saved. No GPS coordinates or location history.',

    libraryFilters: 'Library Filters',

    list: 'List',
    grid: 'Grid',
    covers: 'Covers',

    loadingLibrary: 'Loading your library...',
    noBooksMatch: 'No books found.',

    selected: 'selected',
    selectedBook: 'Book Selected',

    selectAllVisible: 'Select All',
    clearSelection: 'Clear Selection',

    markRead: 'Read',
    markUnread: 'Unread',
    autoFindCovers: 'Find Covers',

    markLent: 'Lend',
    markReturned: 'Return',
    markOwned: 'Owned',
    markBorrowed: 'Borrow',

    findCover: 'Find Cover',

    edit: 'Edit',
    bookActions: 'Book Actions',
    close: 'Close',

    tags: 'Tags',
    addTag: 'Add Tag',
    tagPlaceholder: 'Novel, Fantasy',

    unknownAuthor: 'Unknown Author',

    searchingEditions: 'Searching...',
    searchingBooks: 'Searching for books...',
    noSearchResults: 'No matching books found. You can still add this book manually.',
    typeToSearch: 'Type at least 3 characters to search.',
    showMoreEditions: 'Show More',
    searchingDeeper: 'Searching for more editions...',

    email: 'Email',
    username: 'Username',
    usernameOrEmail: 'Username or Email',
    password: 'Password',
    confirmPassword: 'Confirm Password',
    showPassword: 'Show password',
    hidePassword: 'Hide password',

    privateLibraryCopy: 'Your private library, everywhere.',
    privateLibraryDescription: 'Keep track of the books you own, borrow, lend, read, and organize.',
    createLibrary: 'Create your library',
    welcomeBack: 'Welcome back',
    alreadyHaveAccount: 'Already have an account?',
    dontHaveAccount: "Don't have an account?",

    supabaseSetup: 'Sign-in and storage are not configured yet.',

    enterSignin: 'Enter your email and password.',
    signedIn: 'Signed in.',
    sessionExpired: 'Your session expired. Please sign in again.',
    deviceClockIncorrect: 'Your device date and time appear to be incorrect. Set them automatically and try again.',

    enterSignup: 'Enter your email and password to create an account.',
    enterSignupFields: 'Enter your email and password to create your account.',
    chooseUsername: 'Choose a username.',
    chooseUsernameBeforeSignup: 'Choose a username before creating your account.',
    usernameRules: 'Use 3–32 letters, numbers, dots, dashes, or underscores.',
    usernameAvailable: 'Username is available.',
    usernameTaken: 'That username is already taken.',
    usernameAvailabilityUnavailable: 'Username availability could not be checked yet.',
    invalidCredentials: 'Invalid username/email or password.',
    enterIdentifierAndPassword: 'Enter your username/email and password.',
    signupFailed: 'Account could not be created. Please try again.',
    validEmail: 'Enter a valid email address.',
    passwordsMustMatch: 'Passwords do not match.',

    accountCreated: 'Account created. Check your email to confirm your Liquid Bookshelf account.',

    signInFirst: 'Sign in first.',
    addBookTitleFirst: 'Enter a book title first.',

    lentNeedsName: 'Enter the name of the person you lent this book to.',

    bookUpdated: 'Book updated.',
    bookAdded: 'Book added.',

    selectedBooksMarkedRead: 'Selected books marked as read.',
    selectedBooksMarkedUnread: 'Selected books marked as unread.',

    borrowedCannotLend: 'A borrowed book cannot be lent.',

    selectedBooksMarkedLent: 'Selected books marked as lent.',
    booksMarkedLentSkipped: '{count} borrowed books were skipped.',

    selectedAlreadyHaveCovers: 'Selected books already have covers.',
    selectedBooksDeleted: 'Selected books deleted.',

    profileSaved: 'Profile saved.',

    confirmDelete: 'Delete this book?',
    confirmDeleteBulk: 'Delete selected books?',
    confirmDeleteBulkMessage: 'These books will be removed from your shelf.',

    confirmSignOut: 'Are you sure you want to sign out?',
    yesSignOut: 'Sign Out',

    discardChanges: 'Discard unsaved changes?',
    discard: 'Discard',

    languageTurkish: 'Turkish',
    languageEnglish: 'English',
    languageGerman: 'German',
    languageOther: 'Other',
    languageUnknown: 'Unknown',

    sort: 'Sort',

    uploadCover: 'Upload Cover',
    removeCover: 'Remove Cover',

    coverUploadFailed: 'Cover upload failed. Your current cover was not changed.',
    coverBackupSkipped: 'Book saved, but the cover backup could not be completed. The original cover is still being used.',
    bookCoverNeedsMigration: 'Cover uploads are temporarily unavailable.',
    bookMetadataNeedsMigration: 'Book saved. Some details could not be synced.',
    bookIdentifierNeedsMigration: 'Book saved, but comic identifiers require the pending database migration.',

    chooseImageFile: 'Choose an image file.',
    coverUploadType: 'Use a JPEG, PNG, or WebP image.',
    coverUploadTooLarge: 'Choose an image smaller than 12 MB.',

    profileImageType: 'Use a JPEG, PNG, or WebP image.',
    profileImageTooLarge: 'Choose an image smaller than 8 MB.',

    imagePrepareFailed: 'The image could not be prepared.',
    imageCompressFailed: 'The image could not be compressed.',

    chooseImageBeforeSavingProfile: 'Choose an image first.',

    profilePictureUploadFailed: 'Profile picture upload failed. Your current picture was not changed.',
    profilePictureLoadWarning: 'Profile picture saved. Refresh if it does not appear yet.',

    themeSaveFailed: 'Theme could not be saved: {message}',

    appLanguageNeedsMigration: 'Language preference could not be synced yet.',
    onboardingNeedsMigration: 'Tutorial progress could not be synced yet.',

    findingCoversProgress: 'Finding covers {current}/{total}...',
    coverSearchFinished: '{found} covers found. {missing} not found.',

    preparingExcelExport: 'Preparing export...',
    excelExportReady: 'Export ready.',
    excelExportFailed: 'Export failed.',

    libraryViewMode: 'Library View',

    cancelSelection: 'Cancel Selection',
    selectBooks: 'Select Books',
    bulkActions: 'Bulk Actions',

    chooseAnotherCover: 'Choose Another Cover',
    useCoverFrom: 'Use cover from {title}',

    changeProfilePicture: 'Change Profile Picture',

    customImageSelected: 'Image selected. Save changes to upload it.',

    avatarSavedToServer: 'Avatar saved',
    avatarNotSaved: 'Avatar not saved',
    savingAvatarToServer: 'Saving avatar...',

    avatarsSyncNote: 'Your avatar syncs across your devices after saving.',

    useDefaultAvatar: 'Use Default Avatar',

    discardChangesMessage: 'Your unsaved changes will be lost.',

    onboardingTour: 'Welcome Tour',
    onboardingStep: 'Step {current} of {total}',
    whatsNewEyebrow: "What's New",
    whatsNewTitle: 'Liquid Bookshelf 2.3.2',
    whatsNewIntro: 'A sturdier little bookshelf, especially on mobile.',
    whatsNewHighlightExperience: 'More reliable book and edition search fallback',
    whatsNewHighlightLanguages: 'Stronger regional and language-aware discovery',
    whatsNewHighlightDiscovery: 'Google session identity now settles more safely',
    whatsNewHighlightCovers: 'Smoother cover and edition enrichment',
    whatsNewHighlightProfiles: 'More dependable protected library loading',
    whatsNewHighlightExport: 'Mobile menus now finish their taps cleanly',
    whatsNewHighlightEditing: 'Edit Book outside-taps behave properly on iPad',
    viewFullUpdateNotes: 'View Full Update Notes',
    gotIt: 'Got it',

    tourWelcomeTitle: 'Welcome to Liquid Bookshelf',
    tourWelcome: 'Here is a quick look at the main features.',

    tourAddBookTitle: 'Add Your First Book',
    tourAddBook: 'Search for a book, choose a cover, and add it to your library.',

    tourSearchTitle: 'Search Your Library',
    tourSearch: 'Search your books by title, author, ISBN, tags, and more.',

    tourFiltersTitle: 'Filter Your Library',
    tourFilters: 'Quickly show owned, lent, borrowed, read, or unread books.',

    tourSortTitle: 'Sort Your Library',
    tourSort: 'Sort your books by date, title, or author.',

    tourViewTitle: 'Change the View',
    tourView: 'Switch between List, Grid, and Cover views.',

    tourBookCardTitle: 'Edit a Book',
    tourBookCard: 'Tap a book to edit its details, cover, tags, and status.',
    tourEmptyLibraryTitle: 'Your Library',
    tourEmptyLibrary: 'Your books will appear here after you add them. Once you have a book, tap it to edit its details, cover, tags, and status.',

    tourProfileTitle: 'Profile & Settings',
    tourProfile: 'Manage your profile, theme, language, email, and exports here.',
    tourReplayTitle: 'Replay the Tutorial',
    tourReplay: 'Use Replay Tutorial in the account menu whenever you want to review this tour again.',

    tourFinishTitle: "You're Ready",
    tourFinish: "That's it. You're ready to build your library.",

    skipTour: 'Skip Tour',
    startTour: 'Start Tour',
    back: 'Back',
    next: 'Next',
    finish: 'Finish',
    restartTour: 'Restart Tour',
    replayTutorial: 'Replay Tutorial',

    editYourProfile: 'Edit Profile',
    appearance: 'Appearance',

    changeEmailAddress: 'Change Email Address',
    currentEmail: 'Current Email',
    newEmail: 'New Email',

    emailChangeExplanation: 'You may need to confirm your new email address before it changes.',
    emailChangeConfirmation: 'Change your email address?',
    confirmEmailChange: 'Change Email',
    emailChangeSubmitted: 'Email change requested. Check your inbox to confirm it.',

    enterDifferentEmail: 'Enter a different email address.',

    continue: 'Continue',
    signupStepOne: 'Step 1 of 2',
    signupStepTwo: 'Step 2 of 2',
    saving: 'Saving...',
    or: 'or',
    continueWithGoogle: 'Continue with Google',
    oauthCouldNotStart: 'Could not start sign-in. Please try again.',
    oauthFailed: 'Authentication was not completed. Please try again.',
    oauthCouldNotConnect: 'Could not connect this account. Please try again.',
    oauthCouldNotDisconnect: 'Could not disconnect this account.',
    googleAlreadyConnected: 'This Google account is already connected to another Liquid Bookshelf account.',
    googleDisconnected: 'Google account disconnected.',
    editProfile: 'Edit Profile',
    editProfilePicture: 'Edit Profile Picture',
    usernameAvailable: 'Username is available.',
    checkingAvailability: 'Checking availability...',
    changePassword: 'Change Password',
    currentPassword: 'Current Password',
    currentPasswordIncorrect: 'Current password is incorrect.',
    currentPasswordHint: 'Enter your current password to verify your identity.',
    newPassword: 'New Password',
    passwordChanged: 'Password changed.',
    passwordChangeFailed: 'Password could not be changed.',
    passwordRules: 'Password must be at least 8 characters.',
    profilePictureSaveFailed: "Couldn't save profile picture. Your previous picture is still active.",
    connectedAccounts: 'Connected Accounts',
    connectedAccountsDescription: 'Manage sign-in methods for this account.',
    connected: 'Connected',
    notConnected: 'Not connected',
    connect: 'Connect',
    disconnect: 'Disconnect',
    cannotDisconnectOnlyMethod: 'Keep another sign-in method connected before disconnecting this one.',
  },
  tr: {
    bookDeleted: 'Kitap rafından kaldırıldı.',
    libraryHighlights: 'Kitaplık önerileri',
    todaysPick: 'Bugünün Seçimi',
    shelfPickedForYou: 'Kitaplığın senin için bir seçim yaptı.',
    shelfNominatedThisOne: 'Kitaplığın bunu aday gösterdi.',
    openBook: 'Kitabı Aç',
    appName: 'Liquid Bookshelf',

    addBook: 'Kitap Ekle',
    editBook: 'Kitabı Düzenle',
    findBook: 'Bir kitap veya çizgi roman bul ya da elle ekle',
    updateBook: 'Kitabı Güncelle',

    searchPlaceholder: 'Başlık, yazar, ISBN veya barkod ara',
    searchBooks: 'Kitap ara',
    titleSearchPlaceholder: 'Kitap adını yazmaya başla…',
    authorSearchPlaceholder: 'Yazar adını yazmaya başla…',
    fieldSearching: 'Aranıyor…',
    fieldNoMatches: 'Henüz eşleşme yok. Elle eklemek için yazmaya devam et.',
    search: 'Ara',
    allEditions: 'Tüm Baskılar',
    bookDiscoveryMethod: 'Kitap bulma yöntemi',
    scanBarcode: 'Barkod Tara',
    enterIsbn: 'ISBN Gir',
    isbnPlaceholder: 'ISBN-10 veya ISBN-13',
    lookUpIsbn: 'ISBN Ara',
    lookingUpIsbn: 'ISBN aranıyor...',
    invalidIsbn: 'Geçerli bir ISBN-10 veya ISBN-13 girin.',
    invalidIdentifier: 'Bir başlık, yazar, ISBN veya barkod girin.',
    isbn10Detected: 'ISBN-10 algılandı',
    isbn13Detected: 'ISBN-13 algılandı',
    comicBarcodeDetected: 'Çizgi roman barkodu algılandı',
    barcodeDetected: 'Barkod algılandı',
    numericIdentifierDetected: 'Sayısal tanımlayıcı algılandı',
    lookingUpEdition: 'Baskı aranıyor...',
    lookingUpIdentifier: 'Tanımlayıcı aranıyor...',
    barcodeMetadataNotFound: 'Bu barkod tarandı ancak eşleşen bir baskı bulunamadı. Bilgileri elle tamamlayabilirsiniz.',
    isbnMetadataNotFound: 'Bu baskı için metadata bulamadık. ISBN dolduruldu; bilgileri elle tamamlayabilirsiniz.',
    bookSearchFailed: 'Kitap araması başarısız oldu.',
    cameraPreview: 'Kamera önizlemesi',
    startingCamera: 'Kamera başlatılıyor...',
    bookFound: 'Barkod bulundu',
    cameraPermissionRequired: 'Kamera izni gerekli.',
    cameraUnavailable: 'Kameraya erişilemedi.',
    cameraManualFallback: 'Bunun yerine tanımlayıcıyı arama alanına yazabilirsiniz.',
    barcodeScannerHelp: 'Kitap veya çizgi roman barkodunu çerçevenin içine hizalayın.',

    title: 'Başlık',
    author: 'Yazar',
    language: 'Dil',
    publisher: 'Yayınevi',
    year: 'Yıl',
    isbn: 'ISBN',
    barcode: 'Barkod',
    mediaType: 'Yayın türü',
    mediaBook: 'Kitap',
    mediaComic: 'Çizgi roman',
    mediaGraphicNovel: 'Grafik roman',
    mediaManga: 'Manga',
    series: 'Seri',
    issueNumber: 'Sayı numarası',

    otherCovers: 'Diğer Kapaklar',
    customCoverUrl: 'Özel Kapak URL',
    customCoverPlaceholder: 'Kapak URL’si yapıştır',

    owned: 'Benim',
    borrowed: 'Ödünç Alındı',
    lent: 'Ödünç Verildi',
    lentTo: 'Verilen Kişi',

    lentToQuestionOne: 'Bu kitabı kime ödünç verdin?',
    lentToQuestionMany: 'Bu kitapları kime ödünç verdin?',
    name: 'İsim',
    personName: 'Kişinin adı',

    read: 'Okundu',
    unread: 'Okunmadı',

    saveBook: 'Kitabı Kaydet',
    saveChanges: 'Değişiklikleri Kaydet',

    delete: 'Sil',
    confirmDeleteMessage: 'Bu kitabı silmek istediğine emin misin? Bu işlem geri alınamaz.',

    export: 'Dışa Aktar',
    exportLibrary: 'Kütüphaneyi Dışa Aktar',

    save: 'Kaydet',
    select: 'Seç',
    cancel: 'İptal',
    confirm: 'Onayla',

    recentlyAdded: 'Son Eklenen',
    all: 'Tümü',
    myLibrary: 'Kütüphanem',

    profile: 'Profil',

    signIn: 'Giriş Yap',
    signingIn: 'Giriş yapılıyor…',
    preparingSignIn: 'Hazırlanıyor…',
    capsLockOn: 'Caps Lock açık.',
    signUp: 'Kaydol',
    signOut: 'Çıkış Yap',
    createAccount: 'Hesap Oluştur',

    theme: 'Tema',
    light: 'Açık',
    dark: 'Koyu',
    system: 'Sistem',

    appLanguage: 'Uygulama Dili',
    bookSearchLanguage: 'Kitap Dili',
    bookLanguageAuto: 'Otomatik',
    countryRegion: 'Ülke / Bölge',
    currentCountry: 'Mevcut ülke',
    countrySetupEyebrow: 'Küçük bir yerel yardım',
    countryPromptTitle: 'Doğru baskıları bulmamıza yardım edin',
    countryPromptBody: 'Yalnızca ülkenize göre orada bulunması daha olası baskıları öne çıkarmamız gerekiyor. Kesin konumunuza ihtiyacımız yok.',
    useMyCountry: 'Ülkemi Kullan',
    notNow: 'Şimdi Değil',
    continueAnyway: 'Devam Et',
    countryDetectionUnavailable: 'Ülkenizi güvenli bir şekilde algılayamadık. İsterseniz elle seçebilir veya ülke belirtmeden devam edebilirsiniz.',
    countrySearchPlaceholder: 'Ülke ara',
    countryUnset: 'Ayarlanmadı',
    globalSearch: 'Genel arama',
    countryUpdated: 'Ülke tercihi güncellendi.',
    countrySaveFailed: 'Ülke tercihi kaydedilemedi.',
    countryPrivacyNote: 'Yalnızca ülke kodu kaydedilir. GPS koordinatı veya konum geçmişi tutulmaz.',

    libraryFilters: 'Kütüphane Filtreleri',

    list: 'Liste',
    grid: 'Izgara',
    covers: 'Kapaklar',

    loadingLibrary: 'Kütüphanen yükleniyor...',
    noBooksMatch: 'Kitap bulunamadı.',

    selected: 'seçili',
    selectedBook: 'Kitap Seçildi',

    selectAllVisible: 'Tümünü Seç',
    clearSelection: 'Seçimi Temizle',

    markRead: 'Okundu',
    markUnread: 'Okunmadı',
    autoFindCovers: 'Kapakları Bul',

    markLent: 'Ödünç Ver',
    markReturned: 'Geri Al',
    markOwned: 'Benim',
    markBorrowed: 'Ödünç Al',

    findCover: 'Kapak Bul',

    edit: 'Düzenle',
    bookActions: 'Kitap İşlemleri',
    close: 'Kapat',

    tags: 'Etiketler',
    addTag: 'Etiket Ekle',
    tagPlaceholder: 'Roman, Fantastik',

    unknownAuthor: 'Bilinmeyen Yazar',

    searchingEditions: 'Aranıyor...',
    searchingBooks: 'Kitaplar aranıyor...',
    noSearchResults: 'Eşleşen kitap bulunamadı. Bu kitabı yine de manuel ekleyebilirsin.',
    typeToSearch: 'Aramak için en az 3 karakter yaz.',
    showMoreEditions: 'Daha Fazla Göster',
    searchingDeeper: 'Daha fazla baskı aranıyor...',

    email: 'E-posta',
    username: 'Kullanıcı Adı',
    usernameOrEmail: 'Kullanıcı adı veya e-posta',
    password: 'Şifre',
    confirmPassword: 'Şifreyi Onayla',
    showPassword: 'Şifreyi göster',
    hidePassword: 'Şifreyi gizle',

    privateLibraryCopy: 'Özel kütüphanen, her yerde.',
    privateLibraryDescription: 'Sahip olduğun, ödünç aldığın, ödünç verdiğin ve okuduğun kitapları tek yerde takip et.',
    createLibrary: 'Kütüphaneni oluştur',
    welcomeBack: 'Tekrar hoş geldin',
    alreadyHaveAccount: 'Zaten hesabın var mı?',
    dontHaveAccount: 'Hesabın yok mu?',

    supabaseSetup: 'Giriş ve depolama henüz yapılandırılmadı.',

    enterSignin: 'E-posta ve şifreni gir.',
    signedIn: 'Giriş yapıldı.',
    sessionExpired: 'Oturumunun süresi doldu. Lütfen tekrar giriş yap.',
    deviceClockIncorrect: 'Cihazının tarih ve saati yanlış görünüyor. Otomatik ayarla ve tekrar dene.',

    enterSignup: 'Hesap oluşturmak için e-posta ve şifreni gir.',
    enterSignupFields: 'Hesabını oluşturmak için e-posta ve şifreni gir.',
    chooseUsername: 'Bir kullanıcı adı seç.',
    chooseUsernameBeforeSignup: 'Hesap oluşturmadan önce bir kullanıcı adı seç.',
    usernameRules: '3–32 harf, rakam, nokta, tire veya alt çizgi kullan.',
    usernameAvailable: 'Kullanıcı adı kullanılabilir.',
    usernameTaken: 'Bu kullanıcı adı zaten alınmış.',
    usernameAvailabilityUnavailable: 'Kullanıcı adı uygunluğu henüz kontrol edilemedi.',
    invalidCredentials: 'Geçersiz kullanıcı adı/e-posta veya şifre.',
    enterIdentifierAndPassword: 'Kullanıcı adı/e-posta ve şifreni gir.',
    signupFailed: 'Hesap oluşturulamadı. Lütfen tekrar dene.',
    validEmail: 'Geçerli bir e-posta adresi gir.',
    passwordsMustMatch: 'Şifreler eşleşmiyor.',

    accountCreated: 'Hesap oluşturuldu. Liquid Bookshelf hesabını onaylamak için e-postanı kontrol et.',

    signInFirst: 'Önce giriş yap.',
    addBookTitleFirst: 'Önce kitap başlığını gir.',

    lentNeedsName: 'Bu kitabı ödünç verdiğin kişinin adını gir.',

    bookUpdated: 'Kitap güncellendi.',
    bookAdded: 'Kitap eklendi.',

    selectedBooksMarkedRead: 'Seçilen kitaplar okundu olarak işaretlendi.',
    selectedBooksMarkedUnread: 'Seçilen kitaplar okunmadı olarak işaretlendi.',

    borrowedCannotLend: 'Ödünç alınan bir kitap başkasına ödünç verilemez.',

    selectedBooksMarkedLent: 'Seçilen kitaplar ödünç verildi.',
    booksMarkedLentSkipped: '{count} ödünç alınan kitap atlandı.',

    selectedAlreadyHaveCovers: 'Seçilen kitapların zaten kapağı var.',
    selectedBooksDeleted: 'Seçilen kitaplar silindi.',

    profileSaved: 'Profil kaydedildi.',

    confirmDelete: 'Bu kitap silinsin mi?',
    confirmDeleteBulk: 'Seçilen kitaplar silinsin mi?',
    confirmDeleteBulkMessage: 'Bu kitaplar rafından kaldırılacak.',

    confirmSignOut: 'Çıkış yapmak istediğine emin misin?',
    yesSignOut: 'Çıkış Yap',

    discardChanges: 'Kaydedilmemiş değişiklikler silinsin mi?',
    discard: 'Sil',

    languageTurkish: 'Türkçe',
    languageEnglish: 'İngilizce',
    languageGerman: 'Almanca',
    languageOther: 'Diğer',
    languageUnknown: 'Bilinmiyor',

    sort: 'Sırala',

    uploadCover: 'Kapak Yükle',
    removeCover: 'Kapağı Kaldır',

    coverUploadFailed: 'Kapak yüklenemedi. Mevcut kapak değiştirilmedi.',
    coverBackupSkipped: 'Kitap kaydedildi ancak kapak yedeği tamamlanamadı. Mevcut kapak kullanılmaya devam ediyor.',
    bookCoverNeedsMigration: 'Kapak yükleme şu anda kullanılamıyor.',
    bookMetadataNeedsMigration: 'Kitap kaydedildi. Bazı bilgiler henüz senkronize edilemedi.',
    bookIdentifierNeedsMigration: 'Kitap kaydedildi ancak çizgi roman tanımlayıcıları bekleyen veritabanı geçişini gerektiriyor.',

    chooseImageFile: 'Bir görsel dosyası seç.',
    coverUploadType: 'JPEG, PNG veya WebP görsel kullan.',
    coverUploadTooLarge: '12 MB’dan küçük bir görsel seç.',

    profileImageType: 'JPEG, PNG veya WebP görsel kullan.',
    profileImageTooLarge: '8 MB’dan küçük bir görsel seç.',

    imagePrepareFailed: 'Görsel hazırlanamadı.',
    imageCompressFailed: 'Görsel sıkıştırılamadı.',

    chooseImageBeforeSavingProfile: 'Önce bir görsel seç.',

    profilePictureUploadFailed: 'Profil fotoğrafı yüklenemedi. Mevcut fotoğrafın değiştirilmedi.',
    profilePictureLoadWarning: 'Profil fotoğrafı kaydedildi. Görünmüyorsa sayfayı yenile.',

    themeSaveFailed: 'Tema kaydedilemedi: {message}',

    appLanguageNeedsMigration: 'Dil tercihi henüz senkronize edilemedi.',
    onboardingNeedsMigration: 'Tur ilerlemesi henüz senkronize edilemedi.',

    findingCoversProgress: 'Kapaklar bulunuyor {current}/{total}...',
    coverSearchFinished: '{found} kapak bulundu. {missing} bulunamadı.',

    preparingExcelExport: 'Dışa aktarma hazırlanıyor...',
    excelExportReady: 'Dışa aktarma hazır.',
    excelExportFailed: 'Dışa aktarma başarısız.',

    libraryViewMode: 'Kütüphane Görünümü',

    cancelSelection: 'Seçimi İptal Et',
    selectBooks: 'Kitapları Seç',
    bulkActions: 'Toplu İşlemler',

    chooseAnotherCover: 'Başka Kapak Seç',
    useCoverFrom: '{title} kapağını kullan',

    changeProfilePicture: 'Profil Fotoğrafını Değiştir',

    customImageSelected: 'Görsel seçildi. Yüklemek için değişiklikleri kaydet.',

    avatarSavedToServer: 'Avatar kaydedildi',
    avatarNotSaved: 'Avatar kaydedilmedi',
    savingAvatarToServer: 'Avatar kaydediliyor...',

    avatarsSyncNote: 'Avatarın kaydettikten sonra tüm cihazlarında senkronize olur.',

    useDefaultAvatar: 'Varsayılan Avatarı Kullan',

    discardChangesMessage: 'Kaydedilmemiş değişikliklerin kaybolacak.',

    onboardingTour: 'Hoş Geldin Turu',
    onboardingStep: 'Adım {current} / {total}',
    whatsNewEyebrow: 'Yenilikler',
    whatsNewTitle: 'Liquid Bookshelf 2.3.2',
    whatsNewIntro: 'Özellikle mobilde daha sağlam, daha uslu bir kitaplık.',
    whatsNewHighlightExperience: 'Daha güvenilir kitap ve baskı arama geri dönüşü',
    whatsNewHighlightLanguages: 'Daha güçlü bölgesel ve dil odaklı keşif',
    whatsNewHighlightDiscovery: 'Google oturum kimliği artık daha güvenli şekilde oturuyor',
    whatsNewHighlightCovers: 'Daha akıcı kapak ve baskı zenginleştirmesi',
    whatsNewHighlightProfiles: 'Korumalı kitaplık yüklemesi daha güvenilir',
    whatsNewHighlightExport: 'Mobil menüler artık dokunuşlarını düzgün tamamlıyor',
    whatsNewHighlightEditing: 'iPad’de Kitabı Düzenle dışına dokunma artık doğru çalışıyor',
    viewFullUpdateNotes: 'Tüm Güncelleme Notlarını Gör',
    gotIt: 'Tamam',

    tourWelcomeTitle: "Liquid Bookshelf'e Hoş Geldin",
    tourWelcome: 'Ana özelliklere hızlıca göz atalım.',

    tourAddBookTitle: 'İlk Kitabını Ekle',
    tourAddBook: 'Bir kitap ara, kapağını seç ve kütüphanene ekle.',

    tourSearchTitle: 'Kütüphanende Ara',
    tourSearch: 'Kitaplarını başlık, yazar, ISBN, etiket ve daha fazlasıyla ara.',

    tourFiltersTitle: 'Kütüphaneni Filtrele',
    tourFilters: 'Kitaplarını sahip olunan, ödünç verilen, ödünç alınan, okunan veya okunmayan olarak filtrele.',

    tourSortTitle: 'Kütüphaneni Sırala',
    tourSort: 'Kitaplarını tarih, başlık veya yazara göre sırala.',

    tourViewTitle: 'Görünümü Değiştir',
    tourView: 'Liste, Izgara ve Kapak görünümleri arasında geçiş yap.',

    tourBookCardTitle: 'Kitabı Düzenle',
    tourBookCard: 'Bir kitaba dokunarak bilgilerini, kapağını, etiketlerini ve durumunu düzenle.',
    tourEmptyLibraryTitle: 'Kütüphanen',
    tourEmptyLibrary: 'Kitap ekledikten sonra burada görünür. Bir kitabın olduğunda bilgilerini, kapağını, etiketlerini ve durumunu düzenlemek için ona dokun.',

    tourProfileTitle: 'Profil ve Ayarlar',
    tourProfile: 'Profil, tema, dil, e-posta ve dışa aktarma ayarlarını buradan yönet.',
    tourReplayTitle: 'Turu Yeniden Oynat',
    tourReplay: 'Bu turu tekrar görmek istediğinde hesap menüsündeki Turu Yeniden Oynat seçeneğini kullan.',

    tourFinishTitle: 'Hazırsın',
    tourFinish: 'Hepsi bu kadar. Kütüphaneni oluşturmaya hazırsın.',

    skipTour: 'Turu Atla',
    startTour: 'Turu Başlat',
    back: 'Geri',
    next: 'İleri',
    finish: 'Bitir',
    restartTour: 'Turu Yeniden Başlat',
    replayTutorial: 'Turu Yeniden Oynat',

    editYourProfile: 'Profili Düzenle',
    appearance: 'Görünüm',

    changeEmailAddress: 'E-posta Adresini Değiştir',
    currentEmail: 'Mevcut E-posta',
    newEmail: 'Yeni E-posta',

    emailChangeExplanation: 'Adres değişmeden önce yeni e-posta adresini onaylaman gerekebilir.',
    emailChangeConfirmation: 'E-posta adresin değiştirilsin mi?',
    confirmEmailChange: 'E-postayı Değiştir',
    emailChangeSubmitted: 'E-posta değişikliği istendi. Onaylamak için gelen kutunu kontrol et.',

    enterDifferentEmail: 'Farklı bir e-posta adresi gir.',

    continue: 'Devam Et',
    signupStepOne: '1. Adım / 2',
    signupStepTwo: '2. Adım / 2',
    saving: 'Kaydediliyor...',
    or: 'veya',
    continueWithGoogle: 'Google ile devam et',
    oauthCouldNotStart: 'GiriÅŸ baÅŸlatÄ±lamadÄ±. LÃ¼tfen tekrar dene.',
    oauthFailed: 'Kimlik doÄŸrulama tamamlanamadÄ±. LÃ¼tfen tekrar dene.',
    oauthCouldNotConnect: 'Bu hesap baÄŸlanamadÄ±. LÃ¼tfen tekrar dene.',
    oauthCouldNotDisconnect: 'Bu hesap baÄŸlantÄ±sÄ± kesilemedi.',
    googleAlreadyConnected: 'Bu Google hesabÄ± baÅŸka bir Liquid Bookshelf hesabÄ±na baÄŸlÄ±.',
    googleDisconnected: 'Google hesabÄ± baÄŸlantÄ±sÄ± kesildi.',
    editProfile: 'Profili Düzenle',
    editProfilePicture: 'Profil Fotoğrafını Düzenle',
    usernameAvailable: 'Kullanıcı adı uygun.',
    checkingAvailability: 'Uygunluk kontrol ediliyor...',
    changePassword: 'Şifreyi Değiştir',
    currentPassword: 'Mevcut Şifre',
    currentPasswordIncorrect: 'Mevcut şifre yanlış.',
    currentPasswordHint: 'Kimliğinizi doğrulamak için mevcut şifrenizi girin.',
    newPassword: 'Yeni Şifre',
    passwordChanged: 'Şifre değiştirildi.',
    passwordChangeFailed: 'Şifre değiştirilemedi.',
    passwordRules: 'Şifre en az 8 karakter olmalı.',
    profilePictureSaveFailed: 'Profil fotoğrafı kaydedilemedi. Önceki fotoğrafın kullanılmaya devam ediyor.',
    connectedAccounts: 'Bağlı Hesaplar',
    connectedAccountsDescription: 'Bu hesap iÃ§in giriÅŸ yÃ¶ntemlerini yÃ¶net.',
    connected: 'BaÄŸlÄ±',
    notConnected: 'BaÄŸlÄ± deÄŸil',
    connect: 'BaÄŸla',
    disconnect: 'BaÄŸlantÄ±yÄ± kes',
    cannotDisconnectOnlyMethod: 'Bunu ayÄ±rmadan Ã¶nce baÅŸka bir giriÅŸ yÃ¶ntemini baÄŸlÄ± tut.',
  },
  de: {
    bookDeleted: 'Buch aus deinem Regal entfernt.',
    libraryHighlights: 'Bibliotheks-Highlights',
    todaysPick: 'Heutige Auswahl',
    shelfPickedForYou: 'Dein Regal hat etwas für dich ausgesucht.',
    shelfNominatedThisOne: 'Dein Regal hat dieses Buch nominiert.',
    openBook: 'Buch öffnen',
    appName: 'Liquid Bookshelf',

    addBook: 'Buch hinzufügen',
    editBook: 'Buch bearbeiten',
    findBook: 'Buch oder Comic suchen oder manuell hinzufügen',
    updateBook: 'Buch aktualisieren',

    searchPlaceholder: 'Titel, Autor, ISBN oder Barcode suchen',
    searchBooks: 'Bücher suchen',
    titleSearchPlaceholder: 'Titel eingeben…',
    authorSearchPlaceholder: 'Autor eingeben…',
    fieldSearching: 'Suche…',
    fieldNoMatches: 'Noch keine Treffer. Tippe weiter, um es manuell hinzuzufügen.',
    search: 'Suchen',
    allEditions: 'Alle Ausgaben',
    bookDiscoveryMethod: 'Methode zur Buchsuche',
    scanBarcode: 'Barcode scannen',
    enterIsbn: 'ISBN eingeben',
    isbnPlaceholder: 'ISBN-10 oder ISBN-13',
    lookUpIsbn: 'Nachschlagen',
    lookingUpIsbn: 'ISBN wird gesucht...',
    invalidIsbn: 'Gib eine gültige ISBN-10 oder ISBN-13 ein.',
    invalidIdentifier: 'Gib einen Titel, Autor, eine ISBN oder einen Barcode ein.',
    isbn10Detected: 'ISBN-10 erkannt',
    isbn13Detected: 'ISBN-13 erkannt',
    comicBarcodeDetected: 'Comic-Barcode erkannt',
    barcodeDetected: 'Barcode erkannt',
    numericIdentifierDetected: 'Numerische Kennung erkannt',
    lookingUpEdition: 'Ausgabe wird gesucht...',
    lookingUpIdentifier: 'Kennung wird gesucht...',
    barcodeMetadataNotFound: 'Dieser Barcode wurde gescannt, aber keine passende Ausgabe gefunden. Ergänze die Angaben manuell.',
    isbnMetadataNotFound: 'Für diese Ausgabe wurden keine Metadaten gefunden. Die ISBN ist eingetragen; ergänze die Angaben manuell.',
    bookSearchFailed: 'Die Buchsuche ist fehlgeschlagen.',
    cameraPreview: 'Kameravorschau',
    startingCamera: 'Kamera wird gestartet...',
    bookFound: 'Barcode gefunden',
    cameraPermissionRequired: 'Kamerazugriff ist erforderlich.',
    cameraUnavailable: 'Auf die Kamera konnte nicht zugegriffen werden.',
    cameraManualFallback: 'Du kannst die Kennung stattdessen in das Suchfeld eingeben.',
    barcodeScannerHelp: 'Richte einen Buch- oder Comic-Barcode im Rahmen aus.',

    title: 'Titel',
    author: 'Autor',
    language: 'Sprache',
    publisher: 'Verlag',
    year: 'Jahr',
    isbn: 'ISBN',
    barcode: 'Barcode',
    mediaType: 'Medientyp',
    mediaBook: 'Buch',
    mediaComic: 'Comic',
    mediaGraphicNovel: 'Graphic Novel',
    mediaManga: 'Manga',
    series: 'Reihe',
    issueNumber: 'Heftnummer',

    otherCovers: 'Andere Cover',
    customCoverUrl: 'Eigene Cover-URL',
    customCoverPlaceholder: 'Cover-URL einfügen',

    owned: 'Eigen',
    borrowed: 'Geliehen',
    lent: 'Verliehen',
    lentTo: 'Verliehen an',

    lentToQuestionOne: 'An wen hast du dieses Buch verliehen?',
    lentToQuestionMany: 'An wen hast du diese Bücher verliehen?',
    name: 'Name',
    personName: 'Name der Person',

    read: 'Gelesen',
    unread: 'Ungelesen',

    saveBook: 'Buch speichern',
    saveChanges: 'Änderungen speichern',

    delete: 'Löschen',
    confirmDeleteMessage: 'Möchtest du dieses Buch wirklich löschen? Diese Aktion kann nicht rückgängig gemacht werden.',

    export: 'Exportieren',
    exportLibrary: 'Bibliothek exportieren',

    save: 'Speichern',
    select: 'Auswählen',
    cancel: 'Abbrechen',
    confirm: 'Bestätigen',

    recentlyAdded: 'Zuletzt hinzugefügt',
    all: 'Alle',
    myLibrary: 'Meine Bibliothek',

    profile: 'Profil',

    signIn: 'Anmelden',
    signingIn: 'Anmeldung läuft…',
    preparingSignIn: 'Wird vorbereitet…',
    capsLockOn: 'Feststelltaste ist aktiv.',
    signUp: 'Registrieren',
    signOut: 'Abmelden',
    createAccount: 'Konto erstellen',

    theme: 'Design',
    light: 'Hell',
    dark: 'Dunkel',
    system: 'System',

    appLanguage: 'App-Sprache',
    bookSearchLanguage: 'Buchsprache',
    bookLanguageAuto: 'Automatisch',
    countryRegion: 'Land / Region',
    currentCountry: 'Aktuelles Land',
    countrySetupEyebrow: 'Eine kleine lokale Hilfe',
    countryPromptTitle: 'Hilf uns, die passenden Ausgaben zu finden',
    countryPromptBody: 'Wir benötigen nur dein Land, um dort häufig verfügbare Ausgaben hervorzuheben. Deinen genauen Standort brauchen wir nicht.',
    useMyCountry: 'Mein Land verwenden',
    notNow: 'Nicht jetzt',
    continueAnyway: 'Trotzdem fortfahren',
    countryDetectionUnavailable: 'Wir konnten kein Land sicher erkennen. Du kannst eines manuell auswählen oder ohne Land fortfahren.',
    countrySearchPlaceholder: 'Länder suchen',
    countryUnset: 'Nicht festgelegt',
    globalSearch: 'Globale Suche',
    countryUpdated: 'Ländereinstellung aktualisiert.',
    countrySaveFailed: 'Ländereinstellung konnte nicht gespeichert werden.',
    countryPrivacyNote: 'Nur ein Ländercode wird gespeichert. Keine GPS-Koordinaten oder Standortchronik.',

    libraryFilters: 'Bibliotheksfilter',

    list: 'Liste',
    grid: 'Raster',
    covers: 'Cover',

    loadingLibrary: 'Deine Bibliothek wird geladen...',
    noBooksMatch: 'Keine Bücher gefunden.',

    selected: 'ausgewählt',
    selectedBook: 'Buch ausgewählt',

    selectAllVisible: 'Alle auswählen',
    clearSelection: 'Auswahl aufheben',

    markRead: 'Gelesen',
    markUnread: 'Ungelesen',
    autoFindCovers: 'Cover finden',

    markLent: 'Verleihen',
    markReturned: 'Zurückgeben',
    markOwned: 'Eigen',
    markBorrowed: 'Ausleihen',

    findCover: 'Cover finden',

    edit: 'Bearbeiten',
    bookActions: 'Buchaktionen',
    close: 'Schließen',

    tags: 'Tags',
    addTag: 'Tag hinzufügen',
    tagPlaceholder: 'Roman, Fantasy',

    unknownAuthor: 'Unbekannter Autor',

    searchingEditions: 'Suche läuft...',
    searchingBooks: 'Bücher werden gesucht...',
    noSearchResults: 'Keine passenden Bücher gefunden. Du kannst das Buch trotzdem manuell hinzufügen.',
    typeToSearch: 'Gib mindestens 3 Zeichen ein, um zu suchen.',
    showMoreEditions: 'Mehr anzeigen',
    searchingDeeper: 'Weitere Ausgaben werden gesucht...',

    email: 'E-Mail',
    username: 'Benutzername',
    usernameOrEmail: 'Benutzername oder E-Mail',
    password: 'Passwort',
    confirmPassword: 'Passwort bestätigen',
    showPassword: 'Passwort anzeigen',
    hidePassword: 'Passwort ausblenden',

    privateLibraryCopy: 'Deine private Bibliothek, überall.',
    privateLibraryDescription: 'Behalte den Überblick über deine eigenen, geliehenen, verliehenen und gelesenen Bücher.',
    createLibrary: 'Erstelle deine Bibliothek',
    welcomeBack: 'Willkommen zurück',
    alreadyHaveAccount: 'Du hast bereits ein Konto?',
    dontHaveAccount: 'Du hast noch kein Konto?',

    supabaseSetup: 'Anmeldung und Speicher sind noch nicht eingerichtet.',

    enterSignin: 'Gib deine E-Mail-Adresse und dein Passwort ein.',
    signedIn: 'Angemeldet.',
    sessionExpired: 'Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.',
    deviceClockIncorrect: 'Datum und Uhrzeit deines Geräts scheinen falsch zu sein. Stelle sie automatisch ein und versuche es erneut.',

    enterSignup: 'Gib deine E-Mail-Adresse und dein Passwort ein, um ein Konto zu erstellen.',
    enterSignupFields: 'Gib deine E-Mail-Adresse und dein Passwort ein, um dein Konto zu erstellen.',
    chooseUsername: 'Wähle einen Benutzernamen.',
    chooseUsernameBeforeSignup: 'Wähle vor der Kontoerstellung einen Benutzernamen.',
    usernameRules: 'Verwende 3–32 Buchstaben, Zahlen, Punkte, Bindestriche oder Unterstriche.',
    usernameAvailable: 'Benutzername ist verfügbar.',
    usernameTaken: 'Dieser Benutzername ist bereits vergeben.',
    usernameAvailabilityUnavailable: 'Die Verfügbarkeit konnte noch nicht geprüft werden.',
    invalidCredentials: 'Ungültiger Benutzername/E-Mail oder Passwort.',
    enterIdentifierAndPassword: 'Gib deinen Benutzernamen/deine E-Mail und dein Passwort ein.',
    signupFailed: 'Konto konnte nicht erstellt werden. Bitte versuche es erneut.',
    validEmail: 'Gib eine gültige E-Mail-Adresse ein.',
    passwordsMustMatch: 'Die Passwörter stimmen nicht überein.',

    accountCreated: 'Konto erstellt. Prüfe deine E-Mails, um dein Liquid Bookshelf-Konto zu bestätigen.',

    signInFirst: 'Melde dich zuerst an.',
    addBookTitleFirst: 'Gib zuerst einen Buchtitel ein.',

    lentNeedsName: 'Gib den Namen der Person ein, an die du das Buch verliehen hast.',

    bookUpdated: 'Buch aktualisiert.',
    bookAdded: 'Buch hinzugefügt.',

    selectedBooksMarkedRead: 'Ausgewählte Bücher als gelesen markiert.',
    selectedBooksMarkedUnread: 'Ausgewählte Bücher als ungelesen markiert.',

    borrowedCannotLend: 'Ein geliehenes Buch kann nicht verliehen werden.',

    selectedBooksMarkedLent: 'Ausgewählte Bücher wurden verliehen.',
    booksMarkedLentSkipped: '{count} geliehene Bücher wurden übersprungen.',

    selectedAlreadyHaveCovers: 'Die ausgewählten Bücher haben bereits Cover.',
    selectedBooksDeleted: 'Ausgewählte Bücher gelöscht.',

    profileSaved: 'Profil gespeichert.',

    confirmDelete: 'Dieses Buch löschen?',
    confirmDeleteBulk: 'Ausgewählte Bücher löschen?',
    confirmDeleteBulkMessage: 'Diese Bücher werden aus deinem Regal entfernt.',

    confirmSignOut: 'Möchtest du dich wirklich abmelden?',
    yesSignOut: 'Abmelden',

    discardChanges: 'Ungespeicherte Änderungen verwerfen?',
    discard: 'Verwerfen',

    languageTurkish: 'Türkisch',
    languageEnglish: 'Englisch',
    languageGerman: 'Deutsch',
    languageOther: 'Andere',
    languageUnknown: 'Unbekannt',

    sort: 'Sortieren',

    uploadCover: 'Cover hochladen',
    removeCover: 'Cover entfernen',

    coverUploadFailed: 'Cover konnte nicht hochgeladen werden. Das aktuelle Cover wurde nicht geändert.',
    coverBackupSkipped: 'Das Buch wurde gespeichert, aber das Cover konnte nicht gesichert werden. Das ursprüngliche Cover wird weiter verwendet.',
    bookCoverNeedsMigration: 'Cover-Uploads sind derzeit nicht verfügbar.',
    bookMetadataNeedsMigration: 'Buch gespeichert. Einige Angaben konnten noch nicht synchronisiert werden.',
    bookIdentifierNeedsMigration: 'Buch gespeichert, aber Comic-Kennungen benötigen noch die ausstehende Datenbankmigration.',

    chooseImageFile: 'Wähle eine Bilddatei.',
    coverUploadType: 'Verwende ein JPEG-, PNG- oder WebP-Bild.',
    coverUploadTooLarge: 'Wähle ein Bild kleiner als 12 MB.',

    profileImageType: 'Verwende ein JPEG-, PNG- oder WebP-Bild.',
    profileImageTooLarge: 'Wähle ein Bild kleiner als 8 MB.',

    imagePrepareFailed: 'Das Bild konnte nicht vorbereitet werden.',
    imageCompressFailed: 'Das Bild konnte nicht komprimiert werden.',

    chooseImageBeforeSavingProfile: 'Wähle zuerst ein Bild.',

    profilePictureUploadFailed: 'Profilbild konnte nicht hochgeladen werden. Dein aktuelles Bild wurde nicht geändert.',
    profilePictureLoadWarning: 'Profilbild gespeichert. Aktualisiere die Seite, falls es noch nicht angezeigt wird.',

    themeSaveFailed: 'Design konnte nicht gespeichert werden: {message}',

    appLanguageNeedsMigration: 'Die Spracheinstellung konnte noch nicht synchronisiert werden.',
    onboardingNeedsMigration: 'Der Fortschritt der Einführung konnte noch nicht synchronisiert werden.',

    findingCoversProgress: 'Cover werden gesucht {current}/{total}...',
    coverSearchFinished: '{found} Cover gefunden. {missing} nicht gefunden.',

    preparingExcelExport: 'Export wird vorbereitet...',
    excelExportReady: 'Export bereit.',
    excelExportFailed: 'Export fehlgeschlagen.',

    libraryViewMode: 'Bibliotheksansicht',

    cancelSelection: 'Auswahl abbrechen',
    selectBooks: 'Bücher auswählen',
    bulkActions: 'Mehrfachaktionen',

    chooseAnotherCover: 'Anderes Cover auswählen',
    useCoverFrom: 'Cover von {title} verwenden',

    changeProfilePicture: 'Profilbild ändern',

    customImageSelected: 'Bild ausgewählt. Speichere die Änderungen, um es hochzuladen.',

    avatarSavedToServer: 'Avatar gespeichert',
    avatarNotSaved: 'Avatar nicht gespeichert',
    savingAvatarToServer: 'Avatar wird gespeichert...',

    avatarsSyncNote: 'Dein Avatar wird nach dem Speichern auf allen Geräten synchronisiert.',

    useDefaultAvatar: 'Standardavatar verwenden',

    discardChangesMessage: 'Deine ungespeicherten Änderungen gehen verloren.',

    onboardingTour: 'Willkommenstour',
    onboardingStep: 'Schritt {current} von {total}',
    whatsNewEyebrow: 'Neuigkeiten',
    whatsNewTitle: 'Liquid Bookshelf 2.3.2',
    whatsNewIntro: 'Ein stabileres kleines Bücherregal, besonders auf Mobilgeräten.',
    whatsNewHighlightExperience: 'Zuverlässigere Fallback-Suche nach Büchern und Ausgaben',
    whatsNewHighlightLanguages: 'Stärkere regionale und sprachbewusste Suche',
    whatsNewHighlightDiscovery: 'Die Google-Sitzungsidentität wird jetzt sicherer synchronisiert',
    whatsNewHighlightCovers: 'Flüssigere Anreicherung von Covern und Ausgaben',
    whatsNewHighlightProfiles: 'Zuverlässigeres Laden geschützter Bibliotheksdaten',
    whatsNewHighlightExport: 'Mobile Menüs schließen ihre Eingaben jetzt sauber ab',
    whatsNewHighlightEditing: 'Das Tippen außerhalb von „Buch bearbeiten“ funktioniert auf dem iPad korrekt',
    viewFullUpdateNotes: 'Alle Update-Notizen anzeigen',
    gotIt: 'Verstanden',

    tourWelcomeTitle: 'Willkommen bei Liquid Bookshelf',
    tourWelcome: 'Hier ist ein kurzer Überblick über die wichtigsten Funktionen.',

    tourAddBookTitle: 'Füge dein erstes Buch hinzu',
    tourAddBook: 'Suche nach einem Buch, wähle ein Cover und füge es deiner Bibliothek hinzu.',

    tourSearchTitle: 'Deine Bibliothek durchsuchen',
    tourSearch: 'Suche nach Titel, Autor, ISBN, Tags und mehr.',

    tourFiltersTitle: 'Bibliothek filtern',
    tourFilters: 'Zeige schnell eigene, verliehene, geliehene, gelesene oder ungelesene Bücher an.',

    tourSortTitle: 'Bibliothek sortieren',
    tourSort: 'Sortiere deine Bücher nach Datum, Titel oder Autor.',

    tourViewTitle: 'Ansicht ändern',
    tourView: 'Wechsle zwischen Listen-, Raster- und Coveransicht.',

    tourBookCardTitle: 'Buch bearbeiten',
    tourBookCard: 'Tippe auf ein Buch, um Details, Cover, Tags und Status zu bearbeiten.',
    tourEmptyLibraryTitle: 'Deine Bibliothek',
    tourEmptyLibrary: 'Deine Bücher erscheinen hier, nachdem du sie hinzugefügt hast. Sobald du ein Buch hast, tippe darauf, um Details, Cover, Tags und Status zu bearbeiten.',

    tourProfileTitle: 'Profil & Einstellungen',
    tourProfile: 'Verwalte hier dein Profil, Design, Sprache, E-Mail und Exporte.',
    tourReplayTitle: 'Tour erneut starten',
    tourReplay: 'Mit Tour erneut starten im Kontomenü kannst du diese Tour jederzeit wiederholen.',

    tourFinishTitle: 'Du bist bereit',
    tourFinish: 'Das war’s. Du kannst jetzt deine Bibliothek aufbauen.',

    skipTour: 'Tour überspringen',
    startTour: 'Tour starten',
    back: 'Zurück',
    next: 'Weiter',
    finish: 'Fertig',
    restartTour: 'Tour neu starten',
    replayTutorial: 'Tour erneut starten',

    editYourProfile: 'Profil bearbeiten',
    appearance: 'Darstellung',

    changeEmailAddress: 'E-Mail-Adresse ändern',
    currentEmail: 'Aktuelle E-Mail',
    newEmail: 'Neue E-Mail',

    emailChangeExplanation: 'Möglicherweise musst du deine neue E-Mail-Adresse bestätigen, bevor sie geändert wird.',
    emailChangeConfirmation: 'E-Mail-Adresse ändern?',
    confirmEmailChange: 'E-Mail ändern',
    emailChangeSubmitted: 'E-Mail-Änderung angefordert. Prüfe deinen Posteingang zur Bestätigung.',

    enterDifferentEmail: 'Gib eine andere E-Mail-Adresse ein.',

    continue: 'Weiter',
    signupStepOne: 'Schritt 1 von 2',
    signupStepTwo: 'Schritt 2 von 2',
    saving: 'Wird gespeichert...',
    or: 'oder',
    continueWithGoogle: 'Mit Google fortfahren',
    oauthCouldNotStart: 'Die Anmeldung konnte nicht gestartet werden. Bitte versuche es erneut.',
    oauthFailed: 'Die Anmeldung wurde nicht abgeschlossen. Bitte versuche es erneut.',
    oauthCouldNotConnect: 'Dieses Konto konnte nicht verbunden werden. Bitte versuche es erneut.',
    oauthCouldNotDisconnect: 'Dieses Konto konnte nicht getrennt werden.',
    googleAlreadyConnected: 'Dieses Google-Konto ist bereits mit einem anderen Liquid Bookshelf-Konto verbunden.',
    googleDisconnected: 'Google-Konto getrennt.',
    editProfile: 'Profil bearbeiten',
    editProfilePicture: 'Profilbild bearbeiten',
    usernameAvailable: 'Benutzername ist verfügbar.',
    checkingAvailability: 'Verfügbarkeit wird geprüft...',
    changePassword: 'Passwort ändern',
    currentPassword: 'Aktuelles Passwort',
    currentPasswordIncorrect: 'Das aktuelle Passwort ist falsch.',
    currentPasswordHint: 'Gib dein aktuelles Passwort ein, um deine Identität zu bestätigen.',
    newPassword: 'Neues Passwort',
    passwordChanged: 'Passwort geändert.',
    passwordChangeFailed: 'Passwort konnte nicht geändert werden.',
    passwordRules: 'Das Passwort muss mindestens 8 Zeichen haben.',
    profilePictureSaveFailed: 'Profilbild konnte nicht gespeichert werden. Dein bisheriges Bild bleibt aktiv.',
    connectedAccounts: 'Verbundene Konten',
    connectedAccountsDescription: 'Verwalte die Anmeldemethoden dieses Kontos.',
    connected: 'Verbunden',
    notConnected: 'Nicht verbunden',
    connect: 'Verbinden',
    disconnect: 'Trennen',
    cannotDisconnectOnlyMethod: 'Lass eine andere Anmeldemethode verbunden, bevor du diese trennst.',
  },
};

for (const language of Object.keys(socialMessages)) Object.assign(dictionaries[language], socialMessages[language]);

export function normalizeAppLanguage(value) {
  return ['en', 'tr', 'de'].includes(value) ? value : 'en';
}

export function createTranslator(language) {
  const dictionary = dictionaries[normalizeAppLanguage(language)] || dictionaries.en;
  return function translate(key, replacements = {}) {
    const template = dictionary[key] || dictionaries.en[key] || key;
    return Object.entries(replacements).reduce(
      (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
      template,
    );
  };
}
