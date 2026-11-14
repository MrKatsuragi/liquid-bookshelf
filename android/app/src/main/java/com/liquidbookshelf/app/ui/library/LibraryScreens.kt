package com.liquidbookshelf.app.ui.library

import androidx.activity.compose.BackHandler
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
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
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
import com.liquidbookshelf.app.ui.DangerButton
import com.liquidbookshelf.app.ui.Display
import com.liquidbookshelf.app.ui.EmptyState
import com.liquidbookshelf.app.ui.ConfirmDialog
import com.liquidbookshelf.app.ui.LbChip
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.LoadingBox
import com.liquidbookshelf.app.ui.LocalBottomBarSpace
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.feed.HomeFeed
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import kotlinx.coroutines.launch

/** The Home tab: search, filters, the three views, quick menu and selection mode. */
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

    var refreshing by remember { mutableStateOf(false) }
    var showFilters by remember { mutableStateOf(false) }
    var menuBook by remember { mutableStateOf<Book?>(null) }
    var deleteIds by remember { mutableStateOf<List<String>?>(null) }
    var lendIds by remember { mutableStateOf<List<String>?>(null) }
    BackHandler(enabled = ui.selecting) { ui.endSelection() }

    fun run(block: suspend () -> Unit) = scope.launch { try { block() } catch (e: Exception) { Toasts.error(e) } }

    Box(Modifier.fillMaxSize().statusBarsPadding()) {
        Column(Modifier.fillMaxSize()) {
            Row(Modifier.fillMaxWidth().padding(start = 12.dp, end = 4.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Image(painterResource(R.drawable.ic_foreground), null, Modifier.size(40.dp).clip(RoundedCornerShape(10.dp)))
                LbTextField(
                    ui.typed, { ui.typed = it; if (it.isBlank()) ui.applied = "" }, t("searchBooks"),
                    Modifier.weight(1f).padding(horizontal = 8.dp), imeAction = ImeAction.Search,
                    onImeAction = { ui.applied = ui.typed.trim() },
                    trailing = if (ui.typed.isNotEmpty()) ({
                        IconButton({ ui.typed = ""; ui.applied = "" }) { Icon(Icons.Filled.Close, t("clearSearch"), tint = palette.muted) }
                    }) else null,
                )
                Box(Modifier.size(48.dp).clickable { showFilters = true }, contentAlignment = Alignment.Center) {
                    Icon(Icons.Filled.Tune, t("filtersTitle"), tint = palette.text)
                    if (ui.filtersActive) Box(Modifier.align(Alignment.TopEnd).padding(10.dp).size(9.dp).clip(CircleShape).background(palette.dangerAccent))
                }
            }
            if (suggestions.isNotEmpty()) Column(
                Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp).clip(RoundedCornerShape(14.dp)).background(palette.panel)
                    .border(1.dp, palette.hairline, RoundedCornerShape(14.dp)),
            ) {
                suggestions.forEach { book ->
                    Column(Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable { Nav.go(Screen.BookDetail(book.id)) }.padding(horizontal = 14.dp, vertical = 8.dp)) {
                        Text(book.title, color = palette.text, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(book.author, color = palette.muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
            PullToRefreshBox(refreshing, { scope.launch { refreshing = true; try { Library.refresh() } finally { refreshing = false } } }, Modifier.weight(1f)) {
                when {
                    state == LoadState.Loading && books.isEmpty() -> LoadingBox(text = t("loadingLibrary"))
                    state == LoadState.Error && books.isEmpty() -> EmptyState(
                        t("libraryLoadFailed"), modifier = Modifier.verticalScroll(rememberScrollState()),
                        action = { SoftButton(t("profileTryAgain"), { scope.launch { Library.refresh() } }) },
                    )
                    else -> LazyVerticalGrid(
                        GridCells.Fixed(if (ui.viewMode == "list") 1 else 2), Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(start = 12.dp, end = 12.dp, top = 8.dp, bottom = LocalBottomBarSpace.current + if (ui.selecting) 150.dp else 24.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        if (needle.isEmpty()) item(span = { GridItemSpan(maxLineSpan) }) { HomeFeed() }
                        if (cached) item(span = { GridItemSpan(maxLineSpan) }) { Text(t("cachedLibraryShown"), color = palette.muted, fontSize = 13.sp) }
                        if (books.isEmpty()) item(span = { GridItemSpan(maxLineSpan) }) {
                            EmptyState(t("emptyLibraryTitle"), t("emptyLibraryBody"), action = { PrimaryButton(t("addBook"), { Nav.go(Screen.EditBook()) }) })
                        } else if (visible.isEmpty()) item(span = { GridItemSpan(maxLineSpan) }) { EmptyState(t("noBooksMatch")) }
                        items(visible, key = { it.id }) { book ->
                            BookCard(book, ui.viewMode, ui.selecting, book.id in ui.selected,
                                onTap = { if (ui.selecting) ui.toggle(book.id) else Nav.go(Screen.BookDetail(book.id)) },
                                onHold = { if (!ui.selecting) menuBook = book })
                        }
                    }
                }
            }
        }
        if (ui.selecting) BulkBar(
            Modifier.align(Alignment.BottomCenter).padding(bottom = LocalBottomBarSpace.current),
            visible, onRead = { read ->
                run { val ids = ui.selected.filter { id -> visible.any { it.id == id } }; Library.setRead(ids, read)
                    Toasts.show(tr(if (read) "selectedBooksMarkedRead" else "selectedBooksMarkedUnread"), ToastKind.Success) }
            },
            onLend = { lendIds = ui.selected.filter { id -> visible.any { it.id == id } } },
            onDelete = { deleteIds = ui.selected.filter { id -> visible.any { it.id == id } } },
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

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun BookCard(book: Book, mode: String, selecting: Boolean, selected: Boolean, onTap: () -> Unit, onHold: () -> Unit) {
    val colors = palette
    val shape = RoundedCornerShape(14.dp)
    val frame = Modifier.fillMaxWidth().clip(shape).background(colors.panel)
        .border(if (selected) 2.dp else 1.dp, if (selected) colors.accent else colors.hairline, shape)
        .combinedClickable(onClick = onTap, onLongClick = onHold).padding(8.dp)
    if (mode == "list") {
        Column(frame, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(book.title + " - " + book.author, Modifier.weight(1f), color = colors.text, fontFamily = Display, fontWeight = FontWeight.Bold,
                    fontSize = 15.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                if (selecting) Icon(Icons.Filled.CheckCircle, null, tint = if (selected) colors.accent else colors.hairline)
            }
            BookBadges(book, compact = true)
        }
        return
    }
    Column(frame, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Box {
            BookCover(book, Modifier.fillMaxWidth())
            if (selecting) Icon(Icons.Filled.CheckCircle, null, Modifier.align(Alignment.TopEnd).padding(6.dp).size(26.dp), tint = if (selected) colors.accent else Color(0x88FFFFFF))
        }
        val covers = mode == "cover"
        Text(book.title, color = colors.text, fontFamily = Display, fontWeight = FontWeight.Bold, fontSize = 14.sp,
            maxLines = if (covers) 1 else 3, overflow = TextOverflow.Ellipsis)
        Text(book.author, color = colors.muted, fontSize = 12.sp, maxLines = if (covers) 1 else 2, overflow = TextOverflow.Ellipsis)
        BookBadges(book)
    }
}

@Composable
private fun SheetRow(label: String, danger: Boolean = false, onClick: () -> Unit) {
    Text(label, Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable(onClick = onClick).padding(horizontal = 24.dp, vertical = 15.dp),
        color = if (danger) palette.dangerAccent else palette.text, fontWeight = FontWeight.Bold, fontSize = 16.sp)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun QuickMenu(book: Book, onDismiss: () -> Unit, onDelete: () -> Unit, run: (suspend () -> Unit) -> Unit) {
    ModalBottomSheet(onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = palette.panel) {
        Column(Modifier.navigationBarsPadding().padding(bottom = 12.dp)) {
            Text(book.title, Modifier.padding(horizontal = 24.dp, vertical = 8.dp), color = palette.muted, fontFamily = Display, maxLines = 1, overflow = TextOverflow.Ellipsis)
            SheetRow(t("socialShare")) { onDismiss(); Nav.go(Screen.Share(listOf(book.id))) }
            SheetRow(t(if (book.isRead) "markUnread" else "markRead")) { onDismiss(); run { Library.setRead(listOf(book.id), !book.isRead) } }
            if (book.status == "suggested") SheetRow(t("socialMarkOwned")) { onDismiss(); run { markOwned(book.id); Toasts.show(tr("bookStatusUpdated"), ToastKind.Success) } }
            SheetRow(t("edit")) { onDismiss(); Nav.go(Screen.EditBook(book.id)) }
            SheetRow(t("select")) { onDismiss(); LibraryUi.selecting = true; LibraryUi.selected.clear(); LibraryUi.selected.add(book.id) }
            SheetRow(t("delete"), danger = true) { onDismiss(); onDelete() }
        }
    }
}

@Composable
private fun BulkBar(modifier: Modifier, visible: List<Book>, onRead: (Boolean) -> Unit, onLend: () -> Unit, onDelete: () -> Unit) {
    val ui = LibraryUi
    val count = ui.selected.count { id -> visible.any { it.id == id } }
    Column(
        modifier.fillMaxWidth().padding(horizontal = 12.dp).clip(RoundedCornerShape(18.dp)).background(palette.bar)
            .border(1.dp, palette.barBorder, RoundedCornerShape(18.dp)).padding(10.dp),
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
            SoftButton(t("socialShare"), { Nav.go(Screen.Share(ui.selected.filter { id -> visible.any { it.id == id } })) }, enabled = count > 0)
            SoftButton(t("markLent"), onLend, enabled = count > 0)
            DangerButton(t("delete"), onDelete, enabled = count > 0)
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
        Text(title, color = palette.muted, fontWeight = FontWeight.Bold, fontSize = 13.sp)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { content() }
    }
    ModalBottomSheet(onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = palette.panel) {
        Column(Modifier.navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(t("filtersTitle"), color = palette.text, fontFamily = Display, fontWeight = FontWeight.Bold, fontSize = 20.sp)
            group(t("sort")) {
                listOf("recent" to "recentlyAdded", "title-asc" to "sortTitleAsc", "title-desc" to "sortTitleDesc", "author-asc" to "sortAuthorAsc", "author-desc" to "sortAuthorDesc")
                    .forEach { (id, key) -> LbChip(t(key), ui.sort == id, { ui.sort = id }) }
            }
            group(t("filterGroupReading")) {
                LbChip(t("readingAll"), ui.read == "all", { ui.read = "all" })
                LbChip(t("read"), ui.read == "read", { ui.read = if (ui.read == "read") "all" else "read" })
                LbChip(t("unread"), ui.read == "unread", { ui.read = if (ui.read == "unread") "all" else "unread" })
            }
            group(t("filterGroupOwnership")) {
                listOf("all" to "myLibrary", "owned" to "filterOwned", "lent" to "lent", "borrowed" to "borrowed")
                    .forEach { (id, key) -> LbChip(t(key), ui.own == id, { ui.own = if (ui.own == id) "all" else id }) }
            }
            if (hasComics || ui.type != "all") group(t("filterGroupType")) {
                listOf("book" to "mediaBook", "comics" to "filterComics", "manga" to "mediaManga")
                    .forEach { (id, key) -> LbChip(t(key), ui.type == id, { ui.type = if (ui.type == id) "all" else id }) }
            }
            group(t("libraryViewMode")) {
                listOf("list" to "list", "medium" to "grid", "cover" to "covers").forEach { (id, key) -> LbChip(t(key), ui.viewMode == id, { ui.setView(id) }) }
            }
            Spacer(Modifier.height(4.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SoftButton(t("filtersReset"), { ui.resetFilters() }, enabled = ui.filtersActive)
                PrimaryButton(if (count == 1) t("filtersShowOne") else t("filtersShow", "count" to count), onDismiss, Modifier.weight(1f))
            }
        }
    }
}
