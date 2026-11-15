// The Home tab: search bar, shelf feed, book cards in three views, quick menu, filters and bulk selection.
package com.liquidbookshelf.app.ui.library

import com.liquidbookshelf.app.ui.Lucide
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.interaction.MutableInteractionSource
import com.liquidbookshelf.app.ui.pressScale
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.R
import com.liquidbookshelf.app.data.Book
import com.liquidbookshelf.app.data.LoadState
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.ui.BookCover
import com.liquidbookshelf.app.ui.ConfirmDialog
import com.liquidbookshelf.app.ui.DangerButton
import com.liquidbookshelf.app.ui.EmptyState
import com.liquidbookshelf.app.ui.GlassIconButton
import com.liquidbookshelf.app.ui.LbChip
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.LocalBottomBarSpace
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.SkeletonBox
import com.liquidbookshelf.app.ui.SkeletonLine
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.feed.FeedSkeleton
import com.liquidbookshelf.app.ui.feed.HomeFeed
import com.liquidbookshelf.app.ui.glass
import com.liquidbookshelf.app.ui.guarded
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import kotlinx.coroutines.launch

/** The Home tab: glass search bar, shelf feed, the three views, quick menu and selection mode. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LibraryScreen() {
    val books by Library.books.collectAsState()
    val state by Library.state.collectAsState()
    val cached by Library.showingCache.collectAsState()
    val scope = rememberCoroutineScope()
    val ui = LibraryUi
    val hay = remember(books) { books.associate { it.id to haystack(it) } }
    val filtered = remember(books, ui.sort, ui.read, ui.own, ui.type) { filterBooks(books, ui.sort, ui.read, ui.own, ui.type) }
    val needle = fold(ui.applied)
    val visible = remember(filtered, hay, needle) { if (needle.isEmpty()) filtered else filtered.filter { hay[it.id]?.contains(needle) == true } }
    val typedNeedle = fold(ui.typed)
    val suggestions = if (typedNeedle.isEmpty() || ui.typed.trim() == ui.applied) emptyList()
    else filtered.filter { hay[it.id]?.contains(typedNeedle) == true }.take(6)
    val hasComics = books.any { it.mediaType == "comic" || it.mediaType == "graphic_novel" || it.mediaType == "manga" }
    val columns = if (ui.viewMode == "list") 1 else 2
    val rows = remember(visible, columns) { visible.chunked(columns) }

    var refreshing by remember { mutableStateOf(false) }
    var showFilters by remember { mutableStateOf(false) }
    var menuBook by remember { mutableStateOf<Book?>(null) }
    var deleteIds by remember { mutableStateOf<List<String>?>(null) }
    var lendIds by remember { mutableStateOf<List<String>?>(null) }
    BackHandler(enabled = ui.selecting) { ui.endSelection() }

    fun run(block: suspend () -> Unit) = scope.launch { guarded(block) }

    val statusBar = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()
    val barSpace = statusBar + 8.dp + 62.dp + 12.dp
    val pull = rememberPullToRefreshState()
    val padding = PaddingValues(start = 12.dp, end = 12.dp, top = barSpace, bottom = LocalBottomBarSpace.current + if (ui.selecting) 150.dp else 24.dp)

    Box(Modifier.fillMaxSize()) {
        PullToRefreshBox(
            refreshing, { scope.launch { refreshing = true; try { Library.refresh() } finally { refreshing = false } } },
            Modifier.fillMaxSize(), state = pull,
            indicator = {
                PullToRefreshDefaults.Indicator(pull, refreshing, Modifier.align(Alignment.TopCenter).padding(top = barSpace - 8.dp),
                    containerColor = palette.panel, color = palette.accent)
            },
        ) {
            when {
                state == LoadState.Loading && books.isEmpty() -> LibrarySkeleton(padding, ui.viewMode)
                state == LoadState.Error && books.isEmpty() -> EmptyState(
                    t("libraryLoadFailed"), modifier = Modifier.verticalScroll(rememberScrollState()).padding(top = barSpace),
                    action = { SoftButton(t("profileTryAgain"), { scope.launch { Library.refresh() } }) },
                )
                else -> LazyColumn(Modifier.fillMaxSize(), contentPadding = padding, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (needle.isEmpty()) item(key = "feed") { Box(Modifier.padding(top = 8.dp, bottom = 6.dp)) { HomeFeed() } }
                    if (cached) item(key = "cached") { Text(t("cachedLibraryShown"), color = palette.muted, fontSize = 13.sp) }
                    if (books.isEmpty()) item(key = "empty") {
                        EmptyState(t("emptyLibraryTitle"), t("emptyLibraryBody"), action = { PrimaryButton(t("addBook"), { Nav.go(Screen.EditBook()) }) })
                    } else if (visible.isEmpty()) item(key = "nomatch") { EmptyState(t("noBooksMatch")) }
                    items(rows, key = { it.first().id }) { row ->
                        // Both cards of a row take the height of the taller one, so the boxes line up.
                        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            row.forEach { book ->
                                BookCard(book, ui.viewMode, ui.selecting, book.id in ui.selected, Modifier.weight(1f).fillMaxHeight(),
                                    onTap = { if (ui.selecting) ui.toggle(book.id) else Nav.go(Screen.BookDetail(book.id)) },
                                    onHold = { if (!ui.selecting) menuBook = book })
                            }
                            if (row.size < columns) Spacer(Modifier.weight(1f))
                        }
                    }
                }
            }
        }

        // Opaque strip so scrolled cards never show behind the status bar or around the bar.
        Box(Modifier.fillMaxWidth().height(statusBar + 8.dp + 62.dp + 6.dp).background(palette.bg))
        Column(Modifier.fillMaxWidth().padding(top = statusBar + 8.dp, start = 12.dp, end = 12.dp)) {
            val shape = RoundedCornerShape(8.dp)
            Row(
                Modifier.fillMaxWidth().height(62.dp).clip(shape).background(palette.bar).border(.8.dp, palette.barBorder, shape)
                    .padding(horizontal = 8.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp),
            ) {
                Image(painterResource(R.drawable.ic_foreground), null, Modifier.size(44.dp).clip(RoundedCornerShape(12.dp)))
                SearchBox(ui.typed, { ui.typed = it; if (it.isBlank()) ui.applied = "" }, { ui.applied = ui.typed.trim() },
                    { ui.typed = ""; ui.applied = "" }, Modifier.weight(1f))
                Box {
                    val press = remember { MutableInteractionSource() }
                    Box(
                        Modifier.pressScale(press).size(44.dp).clip(RoundedCornerShape(8.dp)).background(palette.control)
                            .border(.8.dp, palette.controlBorder, RoundedCornerShape(8.dp)).clickable(press, LocalIndication.current) { showFilters = true },
                        contentAlignment = Alignment.Center,
                    ) { Icon(Lucide.SlidersHorizontal, t("filtersTitle"), Modifier.size(20.dp), tint = palette.controlText) }
                    if (ui.filtersActive) Box(Modifier.align(Alignment.TopEnd).padding(7.dp).size(9.dp).clip(CircleShape).background(palette.dangerAccent))
                }
            }
            if (suggestions.isNotEmpty()) Column(Modifier.fillMaxWidth().padding(top = 6.dp).glass(RoundedCornerShape(16.dp), palette.panel)) {
                suggestions.forEach { book ->
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable { Nav.go(Screen.BookDetail(book.id)) }.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        BookCover(book, Modifier.width(28.dp))
                        Column(Modifier.weight(1f)) {
                            Text(book.title, color = palette.text, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(book.author, color = palette.muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }

        if (ui.selecting) BulkBar(
            Modifier.align(Alignment.BottomCenter).padding(bottom = LocalBottomBarSpace.current),
            visible, onRead = { read ->
                run { val ids = ui.selectedIn(visible); Library.setRead(ids, read)
                    Toasts.show(tr(if (read) "selectedBooksMarkedRead" else "selectedBooksMarkedUnread"), ToastKind.Success) }
            },
            onLend = { lendIds = ui.selectedIn(visible) },
            onDelete = { deleteIds = ui.selectedIn(visible) },
        )
    }

    if (showFilters) FiltersSheet(visible.size, hasComics) { showFilters = false }
    menuBook?.let { book ->
        QuickMenu(book, onDismiss = { menuBook = null }, onDelete = { deleteIds = listOf(book.id) }, run = { run(it) })
    }
    deleteIds?.let { ids ->
        val bulk = ids.size > 1 || ui.selecting
        ConfirmDialog(
            t(if (bulk) "confirmDeleteBulk" else "confirmDelete"), t(if (bulk) "confirmDeleteBulkMessage" else "confirmDeleteMessage"),
            t("delete"), danger = true, onDismiss = { deleteIds = null },
            onConfirm = { run { Library.delete(ids); ui.endSelection(); Toasts.show(tr(if (bulk) "selectedBooksDeleted" else "bookDeleted"), ToastKind.Success) } },
        )
    }
    lendIds?.let { ids -> LendDialog(ids.size > 1, onDismiss = { lendIds = null }) { name -> run { lendBooks(ids, name); ui.endSelection() } } }
}

/** The website's quiet search field: magnifier, placeholder, clear button. */
@Composable
private fun SearchBox(value: String, onChange: (String) -> Unit, onSearch: () -> Unit, onClear: () -> Unit, modifier: Modifier) {
    val colors = palette
    val shape = RoundedCornerShape(8.dp)
    BasicTextField(
        value, onChange, modifier.height(44.dp), singleLine = true,
        textStyle = TextStyle(color = colors.controlText, fontSize = 16.sp), cursorBrush = SolidColor(colors.accent),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), keyboardActions = KeyboardActions(onSearch = { onSearch() }),
        decorationBox = { field ->
            Row(
                Modifier.fillMaxSize().clip(shape).background(colors.control).border(.8.dp, colors.controlBorder, shape).padding(start = 10.dp, end = 4.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(Lucide.Search, null, Modifier.size(18.dp), tint = colors.muted)
                Box(Modifier.weight(1f)) {
                    if (value.isEmpty()) Text(t("searchBooks"), color = colors.muted, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    field()
                }
                if (value.isNotEmpty()) Box(Modifier.size(36.dp).clip(CircleShape).clickable(onClick = onClear), contentAlignment = Alignment.Center) {
                    Icon(Lucide.X, t("clearSearch"), Modifier.size(18.dp), tint = colors.muted)
                }
            }
        },
    )
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun BookCard(book: Book, mode: String, selecting: Boolean, selected: Boolean, modifier: Modifier, onTap: () -> Unit, onHold: () -> Unit) {
    val colors = palette
    val shape = RoundedCornerShape(14.dp)
    val press = remember { MutableInteractionSource() }
    val frame = modifier.pressScale(press, .985f).glass(shape)
        .then(if (selected) Modifier.border(2.dp, colors.accent, shape) else Modifier)
        .combinedClickable(press, LocalIndication.current, onClick = onTap, onLongClick = onHold).padding(8.dp)
    @Composable fun check(mod: Modifier = Modifier) {
        if (selecting) Icon(Lucide.CheckCircle2, null, mod.size(24.dp), tint = if (selected) colors.accent else colors.muted.copy(alpha = .45f))
    }
    when (mode) {
        // List: text only.
        "list" -> Row(frame, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(book.title, color = colors.text, fontWeight = FontWeight.Bold, fontSize = 15.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text("- " + book.author, color = colors.muted, fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                BookBadges(book, compact = true)
            }
            check()
        }
        // Covers: the cover is the card.
        "cover" -> Column(frame, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Box {
                BookCover(book, Modifier.fillMaxWidth())
                check(Modifier.align(Alignment.TopEnd).padding(6.dp))
            }
            Text(book.title, color = colors.text, fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(book.author, color = colors.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            BookBadges(book)
        }
        // Grid: small cover on the left, title, author and badges beside it.
        else -> Row(frame, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            Box {
                BookCover(book, Modifier.width(42.dp), corner = 5.dp)
                check(Modifier.align(Alignment.TopStart).padding(2.dp))
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(book.title, color = colors.text, fontWeight = FontWeight.Bold, fontSize = 14.sp, lineHeight = 18.2.sp, maxLines = 3, overflow = TextOverflow.Ellipsis)
                Text(book.author, color = colors.muted, fontSize = 12.sp, lineHeight = 16.2.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                BookBadges(book)
            }
        }
    }
}

/**
 * The Home skeleton as a whole page, for the moment before the session and profile are known: the real top bar's
 * frame (logo, search box, filter button), the library placeholder, and the bottom tab bar's outline.
 */
@Composable
fun HomeSkeleton() {
    val top = WindowInsets.statusBars.asPaddingValues().calculateTopPadding() + 8.dp
    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().padding(start = 12.dp, end = 12.dp, top = top)) {
            val shape = RoundedCornerShape(8.dp)
            Row(
                Modifier.fillMaxWidth().height(62.dp).clip(shape).background(palette.bar).border(.8.dp, palette.barBorder, shape).padding(horizontal = 8.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp),
            ) {
                SkeletonBox(Modifier.size(44.dp), RoundedCornerShape(12.dp))
                SkeletonBox(Modifier.weight(1f).height(44.dp))
                SkeletonBox(Modifier.size(44.dp))
            }
            LibrarySkeleton(PaddingValues(top = 12.dp), LibraryUi.viewMode)
        }
        Box(
            Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(start = 12.dp, end = 12.dp, bottom = 10.dp)
                .widthIn(max = 520.dp).fillMaxWidth().height(64.dp).clip(CircleShape).background(palette.bar).border(.8.dp, palette.barBorder, CircleShape),
        )
    }
}

/** Skeleton of the Home page in the reader's chosen view, shown while the library loads for the first time. */
@Composable
private fun LibrarySkeleton(padding: PaddingValues, mode: String) {
    // Same spacing as the real list: feed with 8/6 dp around it, then rows and cards 8 dp apart.
    Column(Modifier.fillMaxSize().padding(padding), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(Modifier.padding(top = 8.dp, bottom = 6.dp)) { FeedSkeleton() }
        repeat(if (mode == "cover") 2 else 4) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                repeat(if (mode == "list") 1 else 2) {
                    val card = Modifier.weight(1f).glass(RoundedCornerShape(14.dp)).padding(8.dp)
                    when (mode) {
                        "list" -> Column(card, verticalArrangement = Arrangement.spacedBy(8.dp)) { SkeletonLine(180.dp, 14.dp); SkeletonLine(120.dp); SkeletonLine(70.dp, 18.dp) }
                        "cover" -> Column(card, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            SkeletonBox(Modifier.fillMaxWidth().height(230.dp)); SkeletonLine(110.dp, 14.dp); SkeletonLine(80.dp)
                        }
                        // Grid card: 42x63 cover, then two title lines, the author and one badge (a typical real card).
                        else -> Row(card, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                            SkeletonBox(Modifier.size(42.dp, 63.dp), RoundedCornerShape(5.dp))
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                SkeletonBox(Modifier.fillMaxWidth(.92f).height(15.dp), RoundedCornerShape(6.dp))
                                SkeletonBox(Modifier.fillMaxWidth(.6f).height(15.dp), RoundedCornerShape(6.dp))
                                SkeletonBox(Modifier.fillMaxWidth(.7f).height(13.dp), RoundedCornerShape(6.dp))
                                SkeletonBox(Modifier.padding(top = 2.dp).size(74.dp, 22.dp), RoundedCornerShape(7.dp))
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SheetRow(label: String, icon: ImageVector, danger: Boolean = false, onClick: () -> Unit) {
    val color = if (danger) palette.dangerAccent else palette.text
    Row(
        Modifier.fillMaxWidth().heightIn(min = 54.dp).clickable(onClick = onClick).padding(horizontal = 24.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Icon(icon, null, Modifier.size(22.dp), tint = if (danger) color else palette.muted)
        Text(label, color = color, fontWeight = FontWeight.Bold, fontSize = 16.sp)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun QuickMenu(book: Book, onDismiss: () -> Unit, onDelete: () -> Unit, run: (suspend () -> Unit) -> Unit) {
    ModalBottomSheet(onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = palette.panel) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 12.dp)) {
            Text(book.title, Modifier.padding(horizontal = 24.dp, vertical = 8.dp), color = palette.muted, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            SheetRow(t("socialShare"), Lucide.Share2) { onDismiss(); Nav.go(Screen.Share(listOf(book.id))) }
            SheetRow(t(if (book.isRead) "markUnread" else "markRead"), Lucide.CheckCircle2) { onDismiss(); run { Library.setRead(listOf(book.id), !book.isRead) } }
            if (book.status == "suggested") SheetRow(t("socialMarkOwned"), Lucide.Library) { onDismiss(); run { markOwned(book.id); Toasts.show(tr("bookStatusUpdated"), ToastKind.Success) } }
            SheetRow(t("edit"), Lucide.Pencil) { onDismiss(); Nav.go(Screen.EditBook(book.id)) }
            SheetRow(t("select"), Lucide.ListChecks) { onDismiss(); LibraryUi.selecting = true; LibraryUi.selected.clear(); LibraryUi.selected.add(book.id) }
            SheetRow(t("delete"), Lucide.Trash2, danger = true) { onDismiss(); onDelete() }
        }
    }
}

@Composable
private fun BulkBar(modifier: Modifier, visible: List<Book>, onRead: (Boolean) -> Unit, onLend: () -> Unit, onDelete: () -> Unit) {
    val ui = LibraryUi
    val count = ui.selectedIn(visible).size
    Column(
        modifier.fillMaxWidth().padding(horizontal = 12.dp).glass(RoundedCornerShape(20.dp), palette.bar).padding(10.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("$count ${t("selected")}", Modifier.weight(1f), color = palette.text, fontWeight = FontWeight.Bold)
            TextButton({ ui.selected.clear(); ui.selected.addAll(visible.map { it.id }) }) { Text(t("selectAllVisible"), color = palette.accent) }
            TextButton({ ui.endSelection() }) { Text(t("clearSelection"), color = palette.muted) }
        }
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SoftButton(t("markRead"), { onRead(true) }, enabled = count > 0)
            SoftButton(t("markUnread"), { onRead(false) }, enabled = count > 0)
            SoftButton(t("socialShare"), { Nav.go(Screen.Share(ui.selectedIn(visible))) }, enabled = count > 0, icon = Lucide.Share2)
            SoftButton(t("markLent"), onLend, enabled = count > 0)
            DangerButton(t("delete"), onDelete, enabled = count > 0, icon = Lucide.Trash2)
        }
    }
}

@Composable
private fun LendDialog(many: Boolean, onDismiss: () -> Unit, onLend: (String) -> Unit) {
    var name by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss, containerColor = palette.panel, titleContentColor = palette.text,
        title = { Text(t(if (many) "lentToQuestionMany" else "lentToQuestionOne"), fontWeight = FontWeight.Bold) },
        text = { LbTextField(name, { name = it }, t("lentTo")) },
        confirmButton = { TextButton({ onDismiss(); onLend(name) }, enabled = name.isNotBlank()) { Text(t("markLent"), color = palette.accent, fontWeight = FontWeight.Bold) } },
        dismissButton = { TextButton(onDismiss) { Text(t("cancel"), color = palette.muted) } },
    )
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun FiltersSheet(count: Int, hasComics: Boolean, onDismiss: () -> Unit) {
    val ui = LibraryUi
    @Composable fun group(title: String, content: @Composable () -> Unit) {
        Text(title.uppercase(), Modifier.padding(top = 8.dp), color = palette.text.copy(alpha = .7f), fontWeight = FontWeight.Bold, fontSize = 11.sp, letterSpacing = .9.sp)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { content() }
    }
    ModalBottomSheet(onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = palette.panel, dragHandle = null) {
        Column(Modifier.navigationBarsPadding().padding(horizontal = 20.dp).padding(top = 18.dp, bottom = 16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(t("filtersTitle"), Modifier.weight(1f), color = palette.text, fontWeight = FontWeight.ExtraBold, fontSize = 22.sp)
                if (ui.filtersActive) TextButton({ ui.resetFilters() }) { Text(t("filtersReset"), color = palette.accent, fontWeight = FontWeight.Bold) }
                GlassIconButton(Lucide.X, t("close"), onDismiss)
            }
            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                group(t("sort")) {
                    listOf("recent" to "recentlyAdded", "title-asc" to "sortTitleAsc", "title-desc" to "sortTitleDesc", "author-asc" to "sortAuthorAsc", "author-desc" to "sortAuthorDesc")
                        .forEach { (id, key) -> LbChip(t(key), ui.sort == id, { ui.sort = id }) }
                }
                group(t("filterGroupReading")) {
                    LbChip(t("read"), ui.read == "read", { ui.read = if (ui.read == "read") "all" else "read" })
                    LbChip(t("unread"), ui.read == "unread", { ui.read = if (ui.read == "unread") "all" else "unread" })
                }
                group(t("filterGroupOwnership")) {
                    listOf("owned" to "filterOwned", "lent" to "lent", "borrowed" to "borrowed")
                        .forEach { (id, key) -> LbChip(t(key), ui.own == id, { ui.own = if (ui.own == id) "all" else id }) }
                }
                if (hasComics || ui.type != "all") group(t("filterGroupType")) {
                    listOf("book" to "mediaBook", "comics" to "filterComics", "manga" to "mediaManga")
                        .forEach { (id, key) -> LbChip(t(key), ui.type == id, { ui.type = if (ui.type == id) "all" else id }) }
                }
                group(t("libraryViewMode")) {
                    LbChip(t("list"), ui.viewMode == "list", { ui.setView("list") }, icon = Lucide.Rows3)
                    LbChip(t("grid"), ui.viewMode == "medium", { ui.setView("medium") }, icon = Lucide.Grid2X2)
                    LbChip(t("covers"), ui.viewMode == "cover", { ui.setView("cover") }, icon = Lucide.ImageIcon)
                }
            }
            PrimaryButton(if (count == 1) t("filtersShowOne") else t("filtersShow", "count" to count), onDismiss, Modifier.fillMaxWidth().padding(top = 8.dp).height(54.dp))
        }
    }
}
