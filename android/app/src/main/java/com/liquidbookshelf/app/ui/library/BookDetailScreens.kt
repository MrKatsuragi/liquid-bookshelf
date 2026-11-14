package com.liquidbookshelf.app.ui.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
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
import com.liquidbookshelf.app.ui.DangerButton
import com.liquidbookshelf.app.ui.Display
import com.liquidbookshelf.app.ui.EmptyState
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.ScreenScaffold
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
private fun Facts(rows: List<Pair<String, String>>) {
    rows.filter { it.second.isNotBlank() }.forEach { (label, value) ->
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(label, Modifier.width(96.dp), color = palette.muted, fontSize = 14.sp)
            Text(value, Modifier.weight(1f), color = palette.text, fontSize = 14.sp)
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BookDetailScreen(bookId: String) {
    val books by Library.books.collectAsState()
    val book = books.firstOrNull { it.id == bookId }
    val scope = rememberCoroutineScope()
    var confirmDelete by remember { mutableStateOf(false) }
    fun run(block: suspend () -> Unit) = scope.launch { try { block() } catch (e: Exception) { Toasts.error(e) } }

    ScreenScaffold(book?.title ?: t("openBook")) {
        if (book == null) { EmptyState(t("noBooksMatch")); return@ScreenScaffold }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            BookCover(book, Modifier.width(190.dp).align(Alignment.CenterHorizontally))
            Text(book.title, color = palette.text, fontFamily = Display, fontWeight = FontWeight.Bold, fontSize = 24.sp)
            Text(book.author, color = palette.muted, fontSize = 16.sp)
            BookBadges(book, detail = true)
            Facts(listOf(
                t("publisher") to book.publisher.orEmpty(), t("language") to languageLabel(book.language), t("year") to book.publicationYear.orEmpty(),
                t("series") to (book.series.orEmpty() + if (!book.series.isNullOrBlank() && !book.issueNumber.isNullOrBlank()) " #${book.issueNumber}" else ""),
                t("isbn") to book.isbn.orEmpty(),
            ))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SoftButton(t(if (book.isRead) "markUnread" else "markRead"), { run { Library.setRead(listOf(book.id), !book.isRead) } })
                if (book.status == "suggested") SoftButton(t("socialMarkOwned"), { run { markOwned(book.id); Toasts.show(tr("bookStatusUpdated"), ToastKind.Success) } })
                SoftButton(t("edit"), { Nav.go(Screen.EditBook(book.id)) })
                SoftButton(t("socialShare"), { Nav.go(Screen.Share(listOf(book.id))) })
                DangerButton(t("delete"), { confirmDelete = true })
            }
            BookNotes(book.id)
            GoogleRating(book.isbn)
            CommunitySection(book)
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
    ScreenScaffold(draft.title) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            CoverImage(draft.coverUrl?.let { SiteApi.url(it) }, draft.title, draft.author, Modifier.width(190.dp).align(Alignment.CenterHorizontally))
            Text(draft.title, color = palette.text, fontFamily = Display, fontWeight = FontWeight.Bold, fontSize = 24.sp)
            Text(draft.author, color = palette.muted, fontSize = 16.sp)
            Facts(listOf(
                t("publisher") to draft.publisher.orEmpty(), t("language") to languageLabel(draft.language), t("year") to draft.publicationYear.orEmpty(),
                t("series") to draft.series.orEmpty(), t("isbn") to draft.isbn.orEmpty(),
            ))
            if (!draft.description.isNullOrBlank()) {
                Text(t("aboutThisBook"), color = palette.text, fontWeight = FontWeight.Bold)
                Text(draft.description, color = palette.muted, fontSize = 14.sp)
            }
            PrimaryButton(t("addToLibrary"), { Nav.go(Screen.EditBook(prefill = draft)) }, Modifier.fillMaxWidth())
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
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(t("personalNotes"), Modifier.weight(1f), color = palette.text, fontWeight = FontWeight.Bold)
            Text(t(model.status), color = palette.muted, fontSize = 13.sp)
        }
        LbTextField(
            model.text, { if (it.length <= 2000) model.text = it }, t("personalNotes"), Modifier.fillMaxWidth(),
            placeholder = t("notesPlaceholder"), singleLine = false, minLines = 3, enabled = model.loaded,
        )
    }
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
            Icon(Icons.Filled.Star, null, Modifier.size(20.dp), tint = palette.accent)
            Text(String.format("%.1f", average), color = palette.text, fontWeight = FontWeight.Bold)
            Text(t("googleRating", "count" to String.format("%,d", count)), color = palette.muted, fontSize = 13.sp, textAlign = TextAlign.Start)
        }
    }
}
