// Home's filter, sort, search and selection state and rules, plus the book badges used on several pages.
package com.liquidbookshelf.app.ui.library

import androidx.compose.ui.layout.IntrinsicMeasurable
import androidx.compose.ui.layout.IntrinsicMeasureScope
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasurePolicy
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.constrainHeight
import androidx.compose.ui.unit.constrainWidth
import com.liquidbookshelf.app.ui.Lucide
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.liquidbookshelf.app.data.Book
import com.liquidbookshelf.app.data.AuthState
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.ui.Badge
import com.liquidbookshelf.app.ui.Toasts
import androidx.compose.runtime.snapshotFlow
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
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
    var viewMode by mutableStateOf("medium")
        private set
    var selecting by mutableStateOf(false)
    val selected = mutableStateListOf<String>()

    fun setView(mode: String) { viewMode = mode }

    // ---- Per-reader viewing options, kept in Auth user metadata `libraryPreferences` (the website keeps only
    // viewMode, in localStorage, so there is nothing shared to match) plus a local copy per user id. ----
    private const val PREFS_KEY = "libraryPreferences"
    private val allowed = mapOf(
        "sort" to listOf("recent", "title-asc", "title-desc", "author-asc", "author-desc"),
        "view" to listOf("medium", "list", "cover"),
        "read" to listOf("all", "read", "unread"),
        "own" to listOf("all", "owned", "lent", "borrowed"),
        "type" to listOf("all", "book", "comics", "manga"),
    )
    /** The reader whose options are on screen; changes are only ever saved for them. */
    private var owner by mutableStateOf<String?>(null)
    /** Last value known to be in the account, so applying it does not write it straight back. */
    private var synced: JsonObject? = null

    private fun current() = buildJsonObject { put("sort", sort); put("view", viewMode); put("read", read); put("own", own); put("type", type) }

    private fun load(uid: String?) {
        val account = Session.metadata.value[PREFS_KEY] as? JsonObject
        val local = uid?.let { id -> runCatching { Json.parseToJsonElement(Session.prefs.getString("$PREFS_KEY:$id", null)!!) as JsonObject }.getOrNull() }
        val source = if (uid == null) null else account ?: local
        fun pick(key: String) = allowed.getValue(key).let { ok ->
            source?.get(key)?.let { runCatching { it.jsonPrimitive.content }.getOrNull() }?.takeIf { it in ok } ?: ok.first()
        }
        sort = pick("sort"); viewMode = pick("view"); read = pick("read"); own = pick("own"); type = pick("type")
        typed = ""; applied = ""; endSelection()
        // A local copy the account lacks (e.g. an earlier failed save) is pushed up; defaults are not written.
        synced = if (account != null || local == null) current() else null
        owner = uid
    }

    init {
        Session.scope.launch {
            Session.auth.collect { state ->
                val uid = (state as? AuthState.SignedIn)?.userId
                if (state !is AuthState.Loading && uid != owner) load(uid)
            }
        }
        watchChanges()
    }

    @OptIn(FlowPreview::class)
    private fun watchChanges() {
        Session.scope.launch {
            snapshotFlow { owner?.let { it to current() } }.filterNotNull().distinctUntilChanged()
                .onEach { (uid, value) -> Session.prefs.edit().putString("$PREFS_KEY:$uid", value.toString()).apply() }
                .debounce(800)
                .collect { (uid, value) ->
                    if (uid != Session.userId || value == synced) return@collect
                    try { Session.updateMetadata(buildJsonObject { put(PREFS_KEY, value) }); synced = value }
                    catch (e: Exception) { Toasts.error(e) } // the local copy stays; the next change retries
                }
        }
    }
    val filtersActive: Boolean get() = read != "all" || own != "all" || type != "all"
    fun resetFilters() { read = "all"; own = "all"; type = "all" }
    fun endSelection() { selecting = false; selected.clear() }
    /** The selected ids whose books are on screen right now (filters can hide selected books). */
    fun selectedIn(visible: List<Book>): List<String> = selected.filter { id -> visible.any { it.id == id } }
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
@Composable
fun BookBadges(book: Book, modifier: Modifier = Modifier, compact: Boolean = false, detail: Boolean = false) {
    val colors = palette
    WrapRow(modifier, 5.dp) {
        ReadBadge(book.isRead)
        when (book.mediaType) {
            "comic" -> Badge(t("mediaComic"), colors.mediaBg, colors.mediaFg)
            "graphic_novel" -> Badge(t("mediaGraphicNovel"), colors.mediaBg, colors.mediaFg)
            "manga" -> Badge(t("mediaManga"), colors.mediaBg, colors.mediaFg)
        }
        if (book.status == "suggested") Badge(t("socialSuggested"), colors.sugBg, colors.sugFg, caps = false, border = colors.sugBorder)
        if (book.status == "borrowed") Badge(t("borrowed"), colors.borrowedBg, colors.borrowedFg, icon = Lucide.BookOpen)
        if (book.status == "lent") {
            val text = if (detail || book.lentTo.isNullOrBlank()) t("lent") else t("lentTo") + " " + book.lentTo
            Badge(text, colors.lentBg, colors.lentFg, icon = Lucide.UserRound)
        }
        if (!compact) {
            val tags = visibleTags(book)
            tags.take(3).forEach { Badge(it, colors.tagBg, colors.tagFg) }
            if (!detail && tags.size > 3) Badge("+${tags.size - 3}", colors.tagBg, colors.tagFg)
            if (detail) tags.drop(3).forEach { Badge(it, colors.tagBg, colors.tagFg) }
        }
    }
}

/**
 * Badges that wrap onto more lines. Unlike FlowRow it reports its wrapped height when a parent asks in advance,
 * which the library needs to give both cards of a row the same height.
 */
@Composable
private fun WrapRow(modifier: Modifier, gap: Dp, content: @Composable () -> Unit) {
    Layout(content, modifier, object : MeasurePolicy {
        override fun MeasureScope.measure(measurables: List<Measurable>, constraints: Constraints): MeasureResult {
            val space = gap.roundToPx()
            val placeables = measurables.map { it.measure(constraints.copy(minWidth = 0, minHeight = 0)) }
            var x = 0; var y = 0; var line = 0; var width = 0
            val spots = placeables.map { item ->
                if (x > 0 && x + item.width > constraints.maxWidth) { x = 0; y += line + space; line = 0 }
                val spot = IntOffset(x, y)
                x += item.width + space; line = maxOf(line, item.height); width = maxOf(width, x - space)
                spot
            }
            return layout(constraints.constrainWidth(width), constraints.constrainHeight(y + line)) {
                placeables.forEachIndexed { index, item -> item.place(spots[index]) }
            }
        }

        private fun IntrinsicMeasureScope.wrappedHeight(items: List<IntrinsicMeasurable>, width: Int): Int {
            val space = gap.roundToPx()
            var x = 0; var y = 0; var line = 0
            items.forEach { item ->
                val itemWidth = item.maxIntrinsicWidth(Constraints.Infinity).coerceAtMost(width)
                if (x > 0 && x + itemWidth > width) { x = 0; y += line + space; line = 0 }
                x += itemWidth + space; line = maxOf(line, item.maxIntrinsicHeight(itemWidth))
            }
            return y + line
        }

        override fun IntrinsicMeasureScope.maxIntrinsicHeight(measurables: List<IntrinsicMeasurable>, width: Int) = wrappedHeight(measurables, width)
        override fun IntrinsicMeasureScope.minIntrinsicHeight(measurables: List<IntrinsicMeasurable>, width: Int) = wrappedHeight(measurables, width)
    })
}
