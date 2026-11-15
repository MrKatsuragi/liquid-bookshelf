package com.liquidbookshelf.app.ui.library

import com.liquidbookshelf.app.ui.pressScale
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.LocalIndication
import com.liquidbookshelf.app.ui.Lucide
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.Book
import com.liquidbookshelf.app.data.BookDraft
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.data.obj
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.BookCover
import com.liquidbookshelf.app.ui.ConfirmDialog
import com.liquidbookshelf.app.ui.CoverImage
import com.liquidbookshelf.app.ui.EmptyState
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.Panel
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.GlassIconButton
import com.liquidbookshelf.app.ui.LocalBottomBarSpace
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.postgrest.query.Columns
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put

@Composable
private fun Facts(rows: List<Pair<String, String>>, modifier: Modifier = Modifier) {
    Column(modifier) {
        rows.filter { it.second.isNotBlank() }.forEachIndexed { i, (label, value) ->
            if (i > 0) Box(Modifier.fillMaxWidth().height(1.dp).background(palette.hairline))
            Row(Modifier.fillMaxWidth().padding(vertical = 7.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(label, Modifier.width(84.dp), color = palette.muted, fontSize = 13.sp)
                Text(value, Modifier.weight(1f), color = palette.text, fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

/** One line that rests on its start, slides left just far enough to show the end, and back (website `sliding-title`). */
@Composable
private fun SlidingTitle(text: AnnotatedString, modifier: Modifier = Modifier) {
    var boxW by remember { mutableStateOf(0) }
    var textW by remember { mutableStateOf(0) }
    val offset = remember { Animatable(0f) }
    val density = LocalDensity.current
    val resolver = LocalContext.current.contentResolver
    val travel = (textW - boxW).coerceAtLeast(0)
    LaunchedEffect(travel) {
        offset.snapTo(0f)
        val scale = android.provider.Settings.Global.getFloat(resolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
        if (travel <= 0 || scale == 0f) return@LaunchedEffect
        val ms = maxOf(2000, (travel / density.density / 30f * 1000).toInt())
        while (true) {
            delay(1500); offset.animateTo(-travel.toFloat(), tween(ms, easing = FastOutSlowInEasing))
            delay(1500); offset.animateTo(0f, tween(ms, easing = FastOutSlowInEasing))
        }
    }
    Box(modifier.clip(RoundedCornerShape(0.dp)).onSizeChanged { boxW = it.width }) {
        Text(
            text, Modifier.wrapContentWidth(Alignment.Start, unbounded = true).onSizeChanged { textW = it.width }.graphicsLayer { translationX = offset.value },
            fontSize = 18.4.sp, maxLines = 1, softWrap = false,
        )
    }
}

/** Panel frame with the website's one-line header: bold title, " – Author" muted, sliding sideways when too long. */
@Composable
private fun DetailFrame(title: String, author: String, content: @Composable ColumnScope.() -> Unit) {
    val line = buildAnnotatedString {
        withStyle(SpanStyle(color = palette.text, fontWeight = FontWeight.Bold)) { append(title) }
        if (author.isNotBlank()) withStyle(SpanStyle(color = palette.muted, fontWeight = FontWeight.Medium)) { append(" – $author") }
    }
    Column(Modifier.fillMaxSize().background(palette.panel).statusBarsPadding().imePadding()) {
        Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = 13.dp), verticalAlignment = Alignment.CenterVertically) {
            SlidingTitle(line, Modifier.weight(1f).padding(start = 7.dp, end = 8.dp))
            GlassIconButton(Lucide.X, t("close"), { Nav.back() })
        }
        Box(Modifier.fillMaxWidth().height(.8.dp).background(palette.text.copy(alpha = .12f)))
        Column(Modifier.fillMaxSize().padding(bottom = LocalBottomBarSpace.current), content = content)
    }
}

/** Quarter-width action: icon over a one-line 13 sp label, so four fit in a row on a phone. */
@Composable
private fun ActionTile(text: String, icon: ImageVector, onClick: () -> Unit, modifier: Modifier, container: Color, content: Color, border: Color) {
    val shape = RoundedCornerShape(10.dp)
    val press = remember { MutableInteractionSource() }
    // One line, icon then label, like the website's row of four.
    Row(
        modifier.pressScale(press).heightIn(min = 46.dp).clip(shape).background(container).border(.8.dp, border, shape)
            .clickable(press, LocalIndication.current, onClick = onClick).padding(horizontal = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, null, Modifier.size(16.dp), tint = content)
        Text(text, color = content, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun BookDetailScreen(bookId: String) {
    val books by Library.books.collectAsState()
    val book = books.firstOrNull { it.id == bookId }
    val scope = rememberCoroutineScope()
    var confirmDelete by remember { mutableStateOf(false) }
    fun run(block: suspend () -> Unit) = scope.launch { try { block() } catch (e: Exception) { Toasts.error(e) } }

    DetailFrame(book?.title ?: t("openBook"), book?.author.orEmpty()) {
        if (book == null) { EmptyState(t("noBooksMatch")); return@DetailFrame }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                BookCover(book, Modifier.width(130.dp))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    BookBadges(book, detail = true)
                    Facts(listOf(
                        t("publisher") to book.publisher.orEmpty(), t("language") to languageLabel(book.language), t("year") to book.publicationYear.orEmpty(),
                        t("series") to (book.series.orEmpty() + if (!book.series.isNullOrBlank() && !book.issueNumber.isNullOrBlank()) " #${book.issueNumber}" else ""),
                        t("isbn") to book.isbn.orEmpty(),
                    ))
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                ActionTile(t("edit"), Lucide.Pencil, { Nav.go(Screen.EditBook(book.id)) }, Modifier.weight(1f),
                    palette.softBg, palette.softText, palette.softBorder)
                ActionTile(t("socialShare"), Lucide.Share2, { Nav.go(Screen.Share(listOf(book.id))) }, Modifier.weight(1f),
                    palette.softBg, palette.softText, palette.softBorder)
                ActionTile(t(if (book.isRead) "markUnread" else "markRead"), Lucide.CheckCircle2, { run { Library.setRead(listOf(book.id), !book.isRead) } }, Modifier.weight(1f),
                    palette.softBg, if (book.isRead) palette.unreadFg else palette.readFg, palette.softBorder)
                ActionTile(t("delete"), Lucide.Trash2, { confirmDelete = true }, Modifier.weight(1f),
                    palette.dangerBg, palette.danger, palette.dangerAccent.copy(alpha = .35f))
            }
            if (book.status == "suggested") SoftButton(t("socialMarkOwned"), { run { markOwned(book.id); Toasts.show(tr("bookStatusUpdated"), ToastKind.Success) } }, Modifier.fillMaxWidth())
            GoogleRating(book.isbn)
            CommunitySection(book) { BookNotes(book.id) }
        }
        if (confirmDelete) ConfirmDialog(
            t("confirmDelete"), t("confirmDeleteMessage"), t("delete"), danger = true, onDismiss = { confirmDelete = false },
            onConfirm = { run { Library.delete(listOf(book.id)); Toasts.show(tr("bookDeleted"), ToastKind.Success); Nav.back() } },
        )
    }
}

/** A book that is not in the library yet (Hot Topic, a friend's book): read-only, with "Add to library". */
@Composable
fun ExternalBookScreen(draft: BookDraft) {
    DetailFrame(draft.title, draft.author) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                CoverImage(draft.coverUrl?.let { SiteApi.url(it) }, draft.title, draft.author, Modifier.width(130.dp))
                Facts(listOf(
                    t("publisher") to draft.publisher.orEmpty(), t("language") to languageLabel(draft.language), t("year") to draft.publicationYear.orEmpty(),
                    t("series") to draft.series.orEmpty(), t("isbn") to draft.isbn.orEmpty(),
                ), Modifier.weight(1f))
            }
            if (!draft.description.isNullOrBlank()) {
                Text(t("aboutThisBook"), color = palette.text, fontWeight = FontWeight.Bold)
                Text(draft.description, color = palette.muted, fontSize = 14.sp)
            }
            PrimaryButton(t("addToLibrary"), { Nav.go(Screen.EditBook(prefill = draft)) }, Modifier.fillMaxWidth(), icon = Lucide.Plus)
        }
    }
}

// ---------- Personal notes (contract 7.4) ----------

@Serializable
private data class NoteRow(val body: String = "")

private class NotesModel(val bookId: String) {
    var text by mutableStateOf("")
    var saved = ""
    var loaded by mutableStateOf(false)
    var status by mutableStateOf("notesPrivate")

    suspend fun save() {
        val body = text.trim()
        val uid = Session.userId ?: return
        if (!loaded || body == saved) return
        status = "notesSaving"
        try {
            if (body.isEmpty()) supabase.from("book_notes").delete { filter { eq("book_id", bookId) } }
            else supabase.from("book_notes").upsert(buildJsonObject {
                put("book_id", bookId); put("user_id", uid); put("body", body); put("updated_at", java.time.Instant.now().toString())
            })
            saved = body
            status = "notesSaved"
        } catch (e: Exception) { status = "notesError" }
    }
}

@Composable
private fun BookNotes(bookId: String) {
    val model = remember(bookId) { NotesModel(bookId) }
    LaunchedEffect(bookId) {
        try {
            val row = supabase.from("book_notes").select(Columns.list("body")) { filter { eq("book_id", bookId) } }.decodeList<NoteRow>().firstOrNull()
            model.text = row?.body.orEmpty(); model.saved = model.text.trim(); model.loaded = true
        } catch (e: Exception) { model.status = "notesError" }
    }
    LaunchedEffect(model.text) {
        if (model.loaded && model.text.trim() != model.saved) { delay(900); model.save() }
    }
    DisposableEffect(model) { onDispose { Session.scope.launch { model.save() } } }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(t("personalNotes"), Modifier.weight(1f), color = palette.text, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            Text(t(model.status), color = palette.roomMuted, fontSize = 12.sp)
        }
        OutlinedArea(
            model.text, { if (it.length <= 2000) model.text = it }, t("notesPlaceholder"), Modifier.fillMaxWidth().heightIn(min = 150.dp), enabled = model.loaded,
        )
    }
}

/** The website's outlined multi-line field: transparent fill, 1 dp border, radius 12. `trailing` sits inside at the bottom right. */
@Composable
internal fun OutlinedArea(
    value: String, onValueChange: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier, enabled: Boolean = true,
    minHeight: androidx.compose.ui.unit.Dp = 0.dp, trailing: (@Composable () -> Unit)? = null,
) {
    val shape = RoundedCornerShape(12.dp)
    BasicTextField(
        value, onValueChange, modifier, enabled = enabled,
        textStyle = TextStyle(color = palette.text, fontSize = 14.sp, lineHeight = 20.sp), cursorBrush = SolidColor(palette.accent),
        decorationBox = { field ->
            Row(Modifier.fillMaxWidth().heightIn(min = minHeight).border(1.dp, palette.text.copy(alpha = .16f), shape), verticalAlignment = Alignment.Top) {
                Box(Modifier.weight(1f).padding(start = 14.dp, end = 8.dp, top = 14.dp, bottom = 14.dp)) {
                    if (value.isEmpty()) Text(placeholder, color = palette.text.copy(alpha = .4f), fontSize = 14.sp, lineHeight = 20.sp)
                    field()
                }
                if (trailing != null) Box(Modifier.align(Alignment.Bottom).padding(end = 7.dp, bottom = 7.dp)) { trailing() }
            }
        },
    )
}

// ---------- Google rating (contract 7.5) ----------

@Composable
private fun GoogleRating(isbn: String?) {
    if (isbn.isNullOrBlank()) return
    val result by produceState<Pair<Double, Int>?>(null, isbn) {
        value = try {
            val answer = SiteApi.get("/api/book-rating", mapOf("isbn" to isbn)).obj
            val average = (answer["average"] as? JsonPrimitive)?.doubleOrNull
            val count = (answer["count"] as? JsonPrimitive)?.intOrNull ?: 0
            if (average != null && count > 0) average to count else null
        } catch (e: Exception) { null }
    }
    result?.let { (average, count) ->
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Icon(Lucide.StarFilled, null, Modifier.size(20.dp), tint = palette.accent)
            Text(String.format("%.1f", average), color = palette.text, fontWeight = FontWeight.Bold)
            Text(t("googleRating", "count" to String.format("%,d", count)), color = palette.muted, fontSize = 13.sp, textAlign = TextAlign.Start)
        }
    }
}
