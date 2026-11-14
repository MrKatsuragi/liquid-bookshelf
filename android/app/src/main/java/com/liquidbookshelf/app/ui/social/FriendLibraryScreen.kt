package com.liquidbookshelf.app.ui.social

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.ApiError
import com.liquidbookshelf.app.data.BookDraft
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.ui.CoverImage
import com.liquidbookshelf.app.ui.Display
import com.liquidbookshelf.app.ui.EmptyState
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.LoadingBox
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.ReadBadge
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.ScreenScaffold
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

private enum class LibraryState { Loading, Ready, Private, Off, Failed }

@Composable
fun FriendLibraryScreen(friendId: String, name: String) {
    val scope = rememberCoroutineScope()
    var books by remember { mutableStateOf(emptyList<LibraryBook>()) }
    var next by remember { mutableStateOf<Cursor?>(null) }
    var state by remember { mutableStateOf(LibraryState.Loading) }
    var loadingMore by remember { mutableStateOf(false) }
    var filter by rememberSaveable { mutableStateOf("") }

    suspend fun load(more: Boolean) {
        try {
            val page = Social.friendLibrary(friendId, if (more) next else null)
            books = if (more) (books + page.books).distinctBy { it.id } else page.books
            next = page.next
            state = LibraryState.Ready
        } catch (e: CancellationException) { throw e } catch (e: Exception) {
            val status = (e as? ApiError)?.status
            when {
                status == 403 -> state = LibraryState.Private
                status == 503 -> state = LibraryState.Off
                more -> Toasts.error(e)
                else -> state = LibraryState.Failed
            }
        }
    }
    LaunchedEffect(friendId) { load(false) }

    ScreenScaffold(t("socialLibraryTitle", "name" to name)) {
        when (state) {
            LibraryState.Loading -> LoadingBox(text = t("socialOpeningShelf"))
            LibraryState.Private -> EmptyState(t("socialPrivateShelf"))
            LibraryState.Off -> SocialOff()
            LibraryState.Failed -> SocialFailed { state = LibraryState.Loading; scope.launch { load(false) } }
            LibraryState.Ready -> {
                val shown = books.filter { filter.isBlank() || it.title.contains(filter, true) || it.author.contains(filter, true) }
                LazyVerticalGrid(
                    GridCells.Fixed(2), Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    item(span = { GridItemSpan(maxLineSpan) }) {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(t("socialReadOnly", "count" to books.size), color = palette.muted, fontSize = 13.sp)
                            LbTextField(filter, { filter = it }, t("search"), Modifier.fillMaxWidth())
                        }
                    }
                    if (shown.isEmpty()) item(span = { GridItemSpan(maxLineSpan) }) { EmptyState(t("profileEmptyLibrary")) }
                    items(shown, key = { it.id }) { book ->
                        Column(
                            Modifier.clickable { Nav.go(Screen.ExternalBook(BookDraft(title = book.title, author = book.author, isRead = book.isRead))) },
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            CoverImage(book.coverUrl?.let { SiteApi.url(it) }, book.title, book.author, Modifier.fillMaxWidth(),
                                cacheKey = book.coverUrl?.let { "friend:$friendId:${book.id}:${book.coverVersion}" })
                            Text(book.title, color = palette.text, fontFamily = Display, fontWeight = FontWeight.Bold, maxLines = 3, overflow = TextOverflow.Ellipsis)
                            Text(book.author, color = palette.muted, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            ReadBadge(book.isRead)
                        }
                    }
                    if (next != null) item(span = { GridItemSpan(maxLineSpan) }) {
                        SoftButton(t("socialMoreBooks"), {
                            if (!loadingMore) { loadingMore = true; scope.launch { load(true); loadingMore = false } }
                        }, Modifier.fillMaxWidth().padding(top = 4.dp), busy = loadingMore)
                    }
                }
            }
        }
    }
}
