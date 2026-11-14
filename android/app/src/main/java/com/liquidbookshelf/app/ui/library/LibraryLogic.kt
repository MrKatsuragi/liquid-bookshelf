package com.liquidbookshelf.app.ui.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.liquidbookshelf.app.data.Book
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.ui.Badge
import com.liquidbookshelf.app.ui.ReadBadge
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import java.text.Collator
import java.text.Normalizer
import java.util.Locale

/** Filter, sort, search and selection state; an object so it survives opening a book and coming back. */
object LibraryUi {
    var sort by mutableStateOf("recent")
    var read by mutableStateOf("all")
    var own by mutableStateOf("all")
    var type by mutableStateOf("all")
    /** What the box shows while typing, and what is actually applied (set on submit). */
    var typed by mutableStateOf("")
    var applied by mutableStateOf("")
    var viewMode by mutableStateOf(runCatching { Session.prefs.getString("viewMode", "medium") }.getOrNull() ?: "medium")
        private set
    var selecting by mutableStateOf(false)
    val selected = mutableStateListOf<String>()

    fun setView(mode: String) { viewMode = mode; Session.prefs.edit().putString("viewMode", mode).apply() }
    val filtersActive: Boolean get() = read != "all" || own != "all" || type != "all"
    fun resetFilters() { read = "all"; own = "all"; type = "all" }
    fun endSelection() { selecting = false; selected.clear() }
    fun toggle(id: String) {
        if (id in selected) selected.remove(id) else selected.add(id)
        if (selected.isEmpty()) selecting = false
    }
}

// ---------- Search folding (contract 3.2, lib/search-fold.js) ----------

private val marks = Regex("[\\u0300-\\u036f]")
private val nonWord = Regex("[^\\p{L}\\p{N}]+")
private val foldPairs = listOf("ı" to "i", "ß" to "ss", "æ" to "ae", "œ" to "oe", "ø" to "o", "đ" to "d", "ł" to "l", "þ" to "th")

fun fold(value: String?): String {
    var s = Normalizer.normalize((value ?: "").lowercase(Locale.forLanguageTag("tr")), Normalizer.Form.NFD).replace(marks, "")
    for ((from, to) in foldPairs) s = s.replace(from, to)
    return s.replace(nonWord, " ").trim()
}

val metaPrefix = Regex("^meta:", RegexOption.IGNORE_CASE)
fun isMeta(tag: String) = tag.startsWith("meta:", ignoreCase = true)
fun visibleTags(book: Book) = book.tags.map { it.name }.filterNot(::isMeta)

fun haystack(book: Book): String = fold(
    listOf(book.title, book.author, book.language.orEmpty(), book.publisher.orEmpty(), book.publicationYear.orEmpty(), book.isbn.orEmpty(),
        if (book.isRead) "read" else "unread").plus(book.tags.map { it.name.replace(metaPrefix, "") }).joinToString(" "),
)

private fun typeMatches(book: Book, type: String): Boolean {
    val media = book.mediaType.orEmpty()
    return when (type) {
        "book" -> media == "" || media == "book"
        "comics" -> media == "comic" || media == "graphic_novel"
        "manga" -> media == "manga"
        else -> true
    }
}

private fun ownMatches(book: Book, own: String) = when (own) {
    "owned" -> book.status != "borrowed" && book.status != "suggested"
    "lent" -> book.status == "lent"
    "borrowed" -> book.status == "borrowed"
    else -> true
}

/** The list shown on Home for the current filters (contract 3.1) without the search text. */
fun filterBooks(all: List<Book>, sort: String, read: String, own: String, type: String): List<Book> {
    val collator = Collator.getInstance()
    val kept = all.filter { b ->
        (read == "all" || (read == "read") == b.isRead) && ownMatches(b, own) && typeMatches(b, type)
    }
    return when (sort) {
        "title-asc" -> kept.sortedWith { a, b -> collator.compare(a.title, b.title) }
        "title-desc" -> kept.sortedWith { a, b -> collator.compare(b.title, a.title) }
        "author-asc" -> kept.sortedWith { a, b -> collator.compare(a.author, b.author) }
        "author-desc" -> kept.sortedWith { a, b -> collator.compare(b.author, a.author) }
        else -> kept.sortedByDescending { it.createdAt }
    }
}

fun languageLabel(code: String?): String = when (code) {
    "tr" -> tr("languageTurkish"); "en" -> tr("languageEnglish"); "de" -> tr("languageGerman"); "other" -> tr("languageOther")
    else -> ""
}

// ---------- Shared pieces ----------

/** Badges exactly as contract 3.3. `compact` = list rows (no tags); `detail` shows LENT instead of the name. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BookBadges(book: Book, modifier: Modifier = Modifier, compact: Boolean = false, detail: Boolean = false) {
    val colors = palette
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(4.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        ReadBadge(book.isRead)
        when (book.mediaType) {
            "comic" -> Badge(t("mediaComic"), colors.mediaBg, colors.mediaFg)
            "graphic_novel" -> Badge(t("mediaGraphicNovel"), colors.mediaBg, colors.mediaFg)
            "manga" -> Badge(t("mediaManga"), colors.mediaBg, colors.mediaFg)
        }
        if (book.status == "suggested") Badge(t("socialSuggested"), colors.softBg, colors.softText)
        if (book.status == "borrowed") Badge(t("borrowed"), colors.borrowedBg, colors.borrowedFg)
        if (book.status == "lent") {
            val text = if (detail || book.lentTo.isNullOrBlank()) t("lent") else t("lentTo") + " " + book.lentTo
            Badge(text, colors.lentBg, colors.lentFg)
        }
        if (!compact) {
            val tags = visibleTags(book)
            tags.take(3).forEach { Badge(it, colors.tagBg, colors.tagFg) }
            if (!detail && tags.size > 3) Badge("+${tags.size - 3}", colors.tagBg, colors.tagFg)
            if (detail) tags.drop(3).forEach { Badge(it, colors.tagBg, colors.tagFg) }
        }
    }
}
