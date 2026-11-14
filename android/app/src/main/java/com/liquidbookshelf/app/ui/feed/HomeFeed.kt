package com.liquidbookshelf.app.ui.feed

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.border
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.Book
import com.liquidbookshelf.app.data.BookDraft
import com.liquidbookshelf.app.data.LoadState
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.ui.BookCover
import com.liquidbookshelf.app.ui.CoverImage
import com.liquidbookshelf.app.ui.Display
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.ReadBadge
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.time.LocalDate

private class FeedCard(
    val kind: String, // today | again | hot
    val book: Book? = null,
    val draft: BookDraft? = null,
    val hotLanguage: String = "",
    val title: String, val author: String, val coverUrl: String? = null,
)

/** FNV-1a over UTF-16 code units, exactly like lib/daily-book.js. */
private fun fnv(text: String): Long {
    var h = 2166136261L
    for (c in text) { h = h xor c.code.toLong(); h = (h * 16777619L) and 0xFFFFFFFFL }
    return h
}

private fun eligible(books: List<Book>) = books.filter {
    it.id.isNotBlank() && it.title.isNotBlank() && it.author.isNotBlank() && it.status != "lent" && it.status != "borrowed"
}.sortedBy { it.id }

private fun pool(books: List<Book>): List<Book> { val all = eligible(books); return all.filter { !it.isRead }.ifEmpty { all } }

/** Locked once per local day and reader: SharedPreferences "daily:<uid>" = "<date>|<bookId>". */
private fun lockDaily(books: List<Book>, uid: String, today: LocalDate): String? {
    val dateKey = today.toString()
    val key = "daily:$uid"
    val stored = Session.prefs.getString(key, null)?.split("|", limit = 2)
    if (stored != null && stored.size == 2 && stored[0] == dateKey && eligible(books).any { it.id == stored[1] }) return stored[1]
    val candidates = pool(books)
    if (candidates.isEmpty()) return null
    var pick = candidates[(fnv("$uid:$dateKey") % candidates.size).toInt()]
    if (candidates.size > 1 && stored != null && stored.size == 2 && stored[0] == today.minusDays(1).toString() && pick.id == stored[1]) {
        pick = candidates[(candidates.indexOf(pick) + 1) % candidates.size]
    }
    Session.prefs.edit().putString(key, "$dateKey|${pick.id}").apply()
    return pick.id
}

private object HotCache { var date: String? = null; var cards: List<FeedCard> = emptyList() }

private suspend fun loadHot(date: String): List<FeedCard> {
    if (HotCache.date == date) return HotCache.cards
    return try {
        val list = (SiteApi.get("/api/hot-topics") as? JsonObject)?.get("books") as? JsonArray ?: return emptyList()
        fun JsonObject.s(k: String) = (get(k) as? kotlinx.serialization.json.JsonPrimitive)?.takeIf { it !is kotlinx.serialization.json.JsonNull }?.content.orEmpty()
        val cards = list.mapNotNull { el ->
            val o = el as? JsonObject ?: return@mapNotNull null
            if (o["external"]?.jsonPrimitive?.booleanOrNull != true || o.s("title").isBlank()) return@mapNotNull null
            val cover = o.s("cover_url").ifBlank { null }
            FeedCard(
                "hot", hotLanguage = o.s("hotLanguage"), title = o.s("title"), author = o.s("author"), coverUrl = cover,
                draft = BookDraft(
                    title = o.s("title"), author = o.s("author"), coverUrl = cover, language = o.s("language").ifBlank { null },
                    publisher = o.s("publisher").ifBlank { null }, publicationYear = o.s("publication_year").ifBlank { null },
                    isbn = o.s("isbn").ifBlank { null }, description = o.s("description").ifBlank { null },
                ),
            )
        }
        HotCache.date = date; HotCache.cards = cards
        cards
    } catch (e: Exception) { emptyList() }
}

@Composable
fun HomeFeed() {
    val books by Library.books.collectAsState()
    val state by Library.state.collectAsState()
    val uid = Session.userId
    val dateKey = LocalDate.now().toString()
    var hot by remember { mutableStateOf(HotCache.cards) }
    LaunchedEffect(dateKey, uid) { if (uid != null) hot = loadHot(dateKey) }
    if (uid == null || books.isEmpty()) return

    val dailyId = remember(books, uid, dateKey, state) {
        val hasLock = Session.prefs.getString("daily:$uid", null)?.startsWith("$dateKey|") == true
        if (state != LoadState.Ready && !hasLock) null else lockDaily(books, uid, LocalDate.now())
    }
    val daily = books.firstOrNull { it.id == dailyId } ?: return
    val again = remember(books, dailyId, dateKey) {
        books.filter { it.id != dailyId && it.isRead && it.status != "lent" && it.status != "borrowed" && it.id.isNotBlank() }
            .minWithOrNull(compareBy<Book>({ fnv("$dateKey:again:${it.id}") }, { it.id }))
    }
    val cards = buildList {
        add(FeedCard("today", book = daily, title = daily.title, author = daily.author))
        again?.let { add(FeedCard("again", book = it, title = it.title, author = it.author)) }
        addAll(hot)
    }
    val pager = rememberPagerState { cards.size }
    Column(Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 12.dp)) {
        HorizontalPager(
            pager, contentPadding = PaddingValues(horizontal = 28.dp), pageSpacing = 10.dp,
            modifier = Modifier.fillMaxWidth(),
        ) { page -> FeedCardView(cards[page], active = pager.currentPage == page) }
        if (cards.size > 1) Text(
            "${pager.currentPage + 1} / ${cards.size}", color = palette.muted, fontSize = 12.sp,
            modifier = Modifier.align(Alignment.CenterHorizontally).padding(top = 6.dp),
        )
    }
}

@Composable
private fun FeedCardView(card: FeedCard, active: Boolean) {
    val label = when (card.kind) {
        "today" -> t("todaysPick")
        "again" -> t("discoveryReadAgain")
        else -> t("hotTopicLabel", "language" to languageName(card.hotLanguage))
    }
    val copy = when (card.kind) {
        "today" -> t("discoveryDailyCopy")
        "again" -> t("discoveryAgainCopy")
        else -> t("hotTopicCopy", "language" to languageName(card.hotLanguage))
    }
    fun open() {
        card.book?.let { Nav.go(Screen.BookDetail(it.id)) } ?: card.draft?.let { Nav.go(Screen.ExternalBook(it)) }
    }
    val shape = RoundedCornerShape(20.dp)
    Row(
        Modifier.fillMaxWidth().height(168.dp).clip(shape).background(palette.panel)
            .border(BorderStroke(1.dp, palette.hairline), shape).clickable(onClick = ::open).padding(14.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        val coverMod = Modifier.width(86.dp)
        if (card.book != null) BookCover(card.book, coverMod) else CoverImage(card.coverUrl, card.title, card.author, coverMod)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, color = palette.accent, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(card.title, color = palette.text, fontFamily = Display, fontWeight = FontWeight.Bold, fontSize = 17.sp,
                maxLines = 3, overflow = TextOverflow.Ellipsis)
            Text(card.author, color = palette.muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (active) Text(copy, color = palette.muted, fontSize = 12.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (card.book != null) ReadBadge(card.book.isRead)
        }
    }
}

@Composable
private fun languageName(code: String): String = when (code) {
    "tr" -> t("languageTurkish"); "de" -> t("languageGerman"); "en" -> t("languageEnglish"); else -> t("languageOther")
}
