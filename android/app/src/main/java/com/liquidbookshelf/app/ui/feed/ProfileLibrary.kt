package com.liquidbookshelf.app.ui.feed

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.BookDraft
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.ui.CoverImage
import com.liquidbookshelf.app.ui.EmptyState
import com.liquidbookshelf.app.ui.LbChip
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.LoadingBox
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.ReadBadge
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t

/** Filters, paging and the loaded rows of one reader's library. The newest request wins (sequence counter). */
class ProfileLibraryState {
    var query by mutableStateOf(LibraryQuery())
    var search by mutableStateOf("")
    val books = mutableStateListOf<ProfileBook>()
    var next by mutableStateOf<Int?>(null)
    var loading by mutableStateOf(false)
    /** null, "more" (page failed) or "private" (server says the library is not visible). */
    var error by mutableStateOf<String?>(null)
    private var seq = 0

    suspend fun load(handle: String, more: Boolean) {
        val offset = if (more) next ?: return else 0
        val mine = ++seq
        loading = true
        try {
            val rows = fetchProfileBooks(handle, query, offset)
            if (mine != seq) return
            if (!more) books.clear()
            val have = books.map { it.id }.toHashSet()
            books.addAll(rows.filter { have.add(it.id) })
            next = if (rows.size == 48) offset + 48 else null
            error = null
        } catch (e: Exception) {
            if (mine != seq) return
            val text = e.message.orEmpty()
            error = if ("42501" in text || "unavailable" in text.lowercase()) "private" else "more"
        } finally { if (mine == seq) loading = false }
    }
}

private fun coverFor(owner: String, b: ProfileBook): String? =
    b.coverUrl?.takeIf { it.startsWith("https://") } ?: profileImageUrl(owner, "cover", b.coverRevision, b.id)

private fun openBook(own: Boolean, b: ProfileBook, cover: String?) {
    if (own && Library.byId(b.id) != null) Nav.go(Screen.BookDetail(b.id))
    else Nav.go(Screen.ExternalBook(BookDraft(title = b.title, author = b.author, coverUrl = cover, mediaType = b.mediaType ?: "book")))
}

/** Favourites: up to 8 covers, four per row on phones. */
fun LazyListScope.favoriteRows(owner: String, own: Boolean, favorites: List<ProfileBook>) {
    items(favorites.chunked(4)) { row ->
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            row.forEach { b ->
                val url = coverFor(owner, b)
                CoverImage(url, b.title, b.author, Modifier.weight(1f).clickable { openBook(own, b, url) }, "pcover:${b.id}:${b.coverRevision}")
            }
            repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
        }
    }
}

/** Filter bar and the 3-column grid of the library. `onMore` and `onChange` are called from the screen's scope. */
fun LazyListScope.libraryItems(
    owner: String, name: String, own: Boolean, state: ProfileLibraryState, onChange: () -> Unit, onMore: () -> Unit,
) {
    item {
        Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("all" to t("profileAllBooks"), "read" to t("read"), "unread" to t("unread")).forEach { (v, label) ->
                    LbChip(label, state.query.read == v, { state.query = state.query.copy(read = v); onChange() })
                }
                listOf("recent" to "profileSortRecent", "title" to "profileSortTitle", "author" to "profileSortAuthor").forEach { (v, key) ->
                    LbChip(t(key), state.query.sort == v, { state.query = state.query.copy(sort = v); onChange() })
                }
            }
            LbTextField(state.search, { state.search = it }, t("profileSearchBooks"))
        }
    }
    items(state.books.chunked(3)) { row ->
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            row.forEach { b ->
                val url = coverFor(owner, b)
                Column(Modifier.weight(1f).clickable { openBook(own, b, url) }, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    CoverImage(url, b.title, b.author, Modifier.fillMaxWidth(), "pcover:${b.id}:${b.coverRevision}")
                    Text(b.title, color = palette.text, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(b.author, color = palette.muted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    ReadBadge(b.isRead)
                }
            }
            repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
        }
    }
    item {
        when {
            state.error == "private" -> EmptyState(t("profileLibraryPrivate", "name" to name))
            state.loading && state.books.isEmpty() -> LoadingBox()
            state.books.isEmpty() && state.error == null ->
                EmptyState(t(if (state.query.read == "all" && state.query.search.isBlank()) "profileEmptyLibrary" else "profileNoMatches"))
            else -> Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (state.error == "more") Text(t("profileBooksLoadFailed"), color = palette.dangerAccent, fontSize = 13.sp)
                if (state.next != null) SoftButton(t("profileMoreBooks"), onMore, Modifier.fillMaxWidth(), busy = state.loading)
            }
        }
    }
}
