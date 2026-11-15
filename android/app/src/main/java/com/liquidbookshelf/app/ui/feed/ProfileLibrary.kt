package com.liquidbookshelf.app.ui.feed

import com.liquidbookshelf.app.ui.Lucide
import com.liquidbookshelf.app.ui.social.LbMenu
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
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
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.ReadBadge
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.SkeletonBox
import com.liquidbookshelf.app.ui.SkeletonLine
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.glass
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

private val tightText = TextStyle(lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.Both))

/** Full-width search under the filter row: magnifier, placeholder, clear button; 46 dp, radius 10. */
@Composable
private fun ProfileSearchBox(value: String, onChange: (String) -> Unit, placeholder: String) {
    val colors = palette
    val shape = RoundedCornerShape(10.dp)
    BasicTextField(
        value, onChange, Modifier.fillMaxWidth().height(46.dp), singleLine = true,
        textStyle = TextStyle(color = colors.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold), cursorBrush = SolidColor(colors.accent),
        decorationBox = { field ->
            Row(
                Modifier.fillMaxSize().clip(shape).background(colors.text.copy(alpha = .06f)).border(.8.dp, colors.text.copy(alpha = .12f), shape).padding(start = 12.dp, end = 4.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(Lucide.Search, null, Modifier.size(18.dp), tint = colors.roomMuted)
                Box(Modifier.weight(1f)) {
                    if (value.isEmpty()) Text(placeholder, color = colors.roomMuted.copy(alpha = .75f), fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    field()
                }
                if (value.isNotEmpty()) Box(Modifier.size(38.dp).clip(CircleShape).clickable { onChange("") }, contentAlignment = Alignment.Center) {
                    Icon(Lucide.X, null, Modifier.size(18.dp), tint = colors.roomMuted)
                }
            }
        },
    )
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
        Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Row(Modifier.clip(RoundedCornerShape(12.dp)).border(.8.dp, palette.roomEdge, RoundedCornerShape(12.dp)).padding(3.dp)) {
                    listOf("all" to t("profileAllBooks"), "read" to t("read"), "unread" to t("unread")).forEach { (v, label) ->
                        val on = state.query.read == v
                        Box(
                            Modifier.heightIn(min = 36.dp).clip(RoundedCornerShape(9.dp))
                                .background(if (on) palette.accent else Color.Transparent)
                                .clickable { state.query = state.query.copy(read = v); onChange() }.padding(horizontal = 12.dp),
                            contentAlignment = Alignment.Center,
                        ) { Text(label, color = if (on) palette.panel else palette.text, fontSize = 13.sp, fontWeight = FontWeight.Bold, maxLines = 1) }
                    }
                }
                val sorts = listOf("recent" to "profileSortRecent", "title" to "profileSortTitle", "author" to "profileSortAuthor")
                var open by remember { mutableStateOf(false) }
                Box {
                    Row(
                        Modifier.height(44.dp).clip(RoundedCornerShape(10.dp)).background(palette.text.copy(alpha = .08f))
                            .clickable { open = true }.padding(horizontal = 12.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(Lucide.ArrowDownAZ, null, Modifier.size(18.dp), tint = palette.text)
                        Text(t(sorts.first { it.first == state.query.sort }.second), color = palette.text, fontSize = 15.sp, fontWeight = FontWeight.Bold, maxLines = 1)
                        Icon(Lucide.ChevronDown, null, Modifier.size(16.dp), tint = palette.text)
                    }
                    LbMenu(open, { open = false }) {
                        sorts.forEach { (v, key) ->
                            DropdownMenuItem(
                                { Text(t(key), color = if (state.query.sort == v) palette.accent else palette.text, fontSize = 14.sp, fontWeight = FontWeight.Bold) },
                                { open = false; state.query = state.query.copy(sort = v); onChange() }, Modifier.height(44.dp),
                                contentPadding = PaddingValues(horizontal = 12.dp),
                            )
                        }
                    }
                }
            }
            ProfileSearchBox(state.search, { state.search = it }, t("profileSearchBooks"))
        }
    }
    items(state.books.chunked(3)) { row ->
        Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 16.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            row.forEach { b ->
                val url = coverFor(owner, b)
                Column(Modifier.weight(1f).clickable { openBook(own, b, url) }, verticalArrangement = Arrangement.spacedBy(0.dp)) {
                    CoverImage(url, b.title, b.author, Modifier.fillMaxWidth(), "pcover:${b.id}:${b.coverRevision}")
                    // Trim.Both drops the font's own top/bottom padding so title and author sit tight.
                    Text(b.title, Modifier.padding(top = 6.dp), color = palette.text, fontSize = 13.sp, lineHeight = 17.sp, fontWeight = FontWeight.Bold,
                        maxLines = 2, overflow = TextOverflow.Ellipsis, style = tightText)
                    Text(b.author, Modifier.padding(top = 2.dp), color = palette.roomMuted, fontSize = 12.8.sp, lineHeight = 16.sp, maxLines = 1,
                        overflow = TextOverflow.Ellipsis, style = tightText)
                    ReadBadge(b.isRead, Modifier.padding(top = 6.dp))
                }
            }
            repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
        }
    }
    item {
        when {
            state.error == "private" -> EmptyState(t("profileLibraryPrivate", "name" to name))
            state.loading && state.books.isEmpty() -> LibraryGridSkeleton(Modifier.padding(top = 16.dp))
            state.books.isEmpty() && state.error == null ->
                EmptyState(t(if (state.query.read == "all" && state.query.search.isBlank()) "profileEmptyLibrary" else "profileNoMatches"))
            else -> Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (state.error == "more") Text(t("profileBooksLoadFailed"), color = palette.dangerAccent, fontSize = 13.sp)
                if (state.next != null) SoftButton(t("profileMoreBooks"), onMore, Modifier.fillMaxWidth(), busy = state.loading)
            }
        }
    }
}

/** Six placeholder books in three columns (cover, title, author), shown while the first page loads. */
@Composable
fun LibraryGridSkeleton(modifier: Modifier = Modifier) = Column(modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
    repeat(2) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            repeat(3) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    SkeletonBox(Modifier.fillMaxWidth().aspectRatio(2f / 3f), RoundedCornerShape(6.dp))
                    SkeletonLine(80.dp, 12.dp); SkeletonLine(56.dp, 10.dp)
                }
            }
        }
    }
}
