// The shelf card at the top of Home: Today's Pick, Read Again and Hot Topics.
package com.liquidbookshelf.app.ui.feed

import com.liquidbookshelf.app.ui.Lucide
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.vector.ImageVector
import com.liquidbookshelf.app.ui.pressScale
import kotlinx.coroutines.delay
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import com.liquidbookshelf.app.ui.SkeletonBox
import com.liquidbookshelf.app.ui.SkeletonLine
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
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
import com.liquidbookshelf.app.data.string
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
        val cards = list.mapNotNull { el ->
            val o = el as? JsonObject ?: return@mapNotNull null
            if (o["external"]?.jsonPrimitive?.booleanOrNull != true || o.string("title").isBlank()) return@mapNotNull null
            val cover = o.string("cover_url").ifBlank { null }
            FeedCard(
                "hot", hotLanguage = o.string("hotLanguage"), title = o.string("title"), author = o.string("author"), coverUrl = cover,
                draft = BookDraft(
                    title = o.string("title"), author = o.string("author"), coverUrl = cover, language = o.string("language").ifBlank { null },
                    publisher = o.string("publisher").ifBlank { null }, publicationYear = o.string("publication_year").ifBlank { null },
                    isbn = o.string("isbn").ifBlank { null }, description = o.string("description").ifBlank { null },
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
    // `index` is where the reader wants to go; `shown` is the book that is currently pulled out.
    var index by rememberSaveable { mutableIntStateOf(0) }
    var shown by remember { mutableIntStateOf(index.coerceIn(0, cards.lastIndex)) }
    val open = remember { Animatable(1f) }
    var busy by remember { mutableStateOf(false) }
    fun show(target: Int) { if (!busy) index = (target % cards.size + cards.size) % cards.size }
    fun open(card: FeedCard) {
        card.book?.let { Nav.go(Screen.BookDetail(it.id)) } ?: card.draft?.let { Nav.go(Screen.ExternalBook(it)) }
    }
    // The website's page turn: the open book closes (380 ms), the shelf slides (460 ms), the new book opens (480 ms).
    LaunchedEffect(index, cards.size) {
        val target = index.coerceIn(0, cards.lastIndex)
        if (shown > cards.lastIndex) shown = target
        if (target == shown) return@LaunchedEffect
        busy = true
        try {
            open.animateTo(0f, tween(380, easing = CubicBezierEasing(.4f, 0f, .2f, 1f)))
            shown = target
            delay(460)
            open.animateTo(1f, tween(480, easing = CubicBezierEasing(.22f, 1f, .36f, 1f)))
        } finally { busy = false }
    }
    val current = shown.coerceIn(0, cards.lastIndex)
    val card = cards[current]
    val swipe = with(LocalDensity.current) { 48.dp.toPx() }
    var dragged by remember { mutableFloatStateOf(0f) }
    val shape = RoundedCornerShape(20.dp)

    Row(
        Modifier.fillMaxWidth().clip(shape).background(palette.panel).border(.8.dp, palette.feedBorder, shape)
            // Keyed on `current` so a second swipe starts from the book now shown. The drag consumes its
            // pointer changes, so a swipe that starts on this card never reaches the tab pager in AppRoot.
            .pointerInput(cards.size, current) {
                detectHorizontalDragGestures(
                    onDragStart = { dragged = 0f },
                    onDragEnd = { if (dragged <= -swipe) show(current + 1) else if (dragged >= swipe) show(current - 1) },
                ) { _, amount -> dragged += amount }
            }
            .padding(horizontal = 12.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        // The shelf: the active book faces out, the others stand as spines. Tap a spine to pull it out.
        Column(Modifier.padding(top = 6.dp, bottom = 3.dp)) {
            Row(Modifier.height(ShelfHeight), horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.Bottom) {
                cards.forEachIndexed { position, item ->
                    val active = position == current
                    val width by animateDpAsState(if (active) CoverWidth else SpineWidth, tween(460, easing = CubicBezierEasing(.65f, 0f, .35f, 1f)), label = "shelfWidth")
                    Box(Modifier.width(width).height(ShelfHeight).clickable(enabled = !busy) { if (active) open(item) else show(position) }) {
                        // The spine turns away while the cover swings open around its left edge.
                        Box(Modifier.width(SpineWidth).fillMaxHeight().graphicsLayer {
                            val turned = if (active) open.value else 0f
                            alpha = 1f - turned; rotationY = 80f * turned; cameraDistance = 16f * density
                        }) { Spine(item.title) }
                        if (active) Box(Modifier.requiredWidth(CoverWidth).align(Alignment.CenterStart).graphicsLayer {
                            alpha = (open.value * 4f).coerceIn(0f, 1f); rotationY = -88f * (1f - open.value)
                            transformOrigin = TransformOrigin(0f, .5f); cameraDistance = 16f * density
                        }) {
                            val cover = Modifier.fillMaxWidth()
                            if (item.book != null) BookCover(item.book, cover, corner = 3.dp) else CoverImage(item.coverUrl, item.title, item.author, cover, corner = 3.dp)
                        }
                    }
                }
            }
            Box(Modifier.padding(top = 3.dp).width(CoverWidth + (SpineWidth + 3.dp) * (cards.size - 1)).height(4.dp)
                .clip(RoundedCornerShape(2.dp)).background(palette.text.copy(alpha = .14f)))
        }
        Column(Modifier.weight(1f).heightIn(min = ShelfHeight + 16.dp), verticalArrangement = Arrangement.SpaceBetween) {
            AnimatedContent(
                card, Modifier.padding(bottom = 6.dp),
                transitionSpec = { (fadeIn(tween(260)) + slideInVertically(tween(260)) { it / 8 }) togetherWith fadeOut(tween(120)) },
                label = "feedDetails",
            ) { details -> FeedDetails(details) { open(details) } }
            if (cards.size > 1) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                NavButton(Lucide.ChevronLeft, t("discoveryPrevious", "title" to cards[(current - 1 + cards.size) % cards.size].title)) { show(current - 1) }
                Text("${current + 1} / ${cards.size}", color = palette.text.copy(alpha = .72f), fontSize = 13.6.sp)
                NavButton(Lucide.ChevronRight, t("discoveryNext", "title" to cards[(current + 1) % cards.size].title)) { show(current + 1) }
            }
        }
    }
}

private val ShelfHeight = 120.dp
private val CoverWidth = 80.dp
private val SpineWidth = 13.dp

/** Previous / next: the website's 44 x 36 soft icon button. */
@Composable
private fun NavButton(icon: ImageVector, label: String, onClick: () -> Unit) {
    val press = remember { MutableInteractionSource() }
    Box(
        Modifier.pressScale(press).size(44.dp, 36.dp).clip(RoundedCornerShape(8.dp)).background(palette.text.copy(alpha = .1f))
            .clickable(press, LocalIndication.current, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { Icon(icon, label, Modifier.size(18.dp), tint = palette.text) }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FeedDetails(card: FeedCard, onOpen: () -> Unit) {
    val label = when (card.kind) {
        "today" -> t("todaysPick")
        "again" -> t("discoveryReadAgain")
        else -> t("hotTopicLabel", "language" to languageName(card.hotLanguage))
    }
    val icon = when (card.kind) { "today" -> Lucide.Sparkles; "again" -> Lucide.BookCheck; else -> Lucide.Flame }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                Icon(icon, null, Modifier.size(15.dp), tint = palette.accent)
                Text(label, color = palette.text, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (card.book != null) ReadBadge(card.book.isRead)
        }
        Text(card.title, Modifier.padding(top = 2.dp).clickable(onClick = onOpen), color = palette.text, fontFamily = Display, fontWeight = FontWeight.Bold,
            fontSize = 16.8.sp, lineHeight = 20.2.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
        Text(card.author, color = palette.text.copy(alpha = .8f), fontSize = 13.6.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

private val spineColors = listOf(0xFF365A5C, 0xFF6D4C3B, 0xFF46566E, 0xFF5A6847, 0xFF76555B, 0xFF3E5148, 0xFF6B5F45, 0xFF4D4766)

/** A cloth book spine with gilt bands, shaded like the shelf on the website. */
@Composable
private fun Spine(seed: String) {
    val color = Color(spineColors[seed.sumOf { it.code } % spineColors.size])
    val gilt = Color(0x99E8D9A8)
    Column(
        Modifier.fillMaxSize().clip(RoundedCornerShape(topStart = 4.dp, bottomStart = 4.dp, topEnd = 2.dp, bottomEnd = 2.dp)).background(color)
            .background(Brush.horizontalGradient(0f to Color(0x38000000), .28f to Color(0x0FFFFFFF), .5f to Color(0x1FFFFFFF), .72f to Color(0x14000000), 1f to Color(0x42000000)))
            .padding(vertical = 12.dp),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) { repeat(2) { Box(Modifier.fillMaxWidth().height(1.dp).background(gilt)) } }
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) { repeat(2) { Box(Modifier.fillMaxWidth().height(1.dp).background(gilt)) } }
    }
}

/** Placeholder with the feed card's exact layout (same paddings, shelf, text block and ◀ 1/5 ▶ row), shown while loading. */
@Composable
fun FeedSkeleton() {
    val shape = RoundedCornerShape(20.dp)
    Row(
        Modifier.fillMaxWidth().clip(shape).background(palette.panel).border(.8.dp, palette.feedBorder, shape).padding(horizontal = 12.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.padding(top = 6.dp, bottom = 3.dp)) {
            Row(Modifier.height(ShelfHeight), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                SkeletonBox(Modifier.size(CoverWidth, ShelfHeight), RoundedCornerShape(3.dp))
                repeat(4) { SkeletonBox(Modifier.size(SpineWidth, ShelfHeight), RoundedCornerShape(3.dp)) }
            }
            SkeletonBox(Modifier.padding(top = 3.dp).width(CoverWidth + (SpineWidth + 3.dp) * 4).height(4.dp), RoundedCornerShape(2.dp))
        }
        Column(Modifier.weight(1f).heightIn(min = ShelfHeight + 16.dp), verticalArrangement = Arrangement.SpaceBetween) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                SkeletonLine(130.dp, 16.dp); SkeletonLine(140.dp, 22.dp); SkeletonLine(90.dp, 14.dp)
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SkeletonBox(Modifier.size(44.dp, 36.dp)); SkeletonLine(30.dp, 12.dp); SkeletonBox(Modifier.size(44.dp, 36.dp))
            }
        }
    }
}

@Composable
private fun languageName(code: String): String = when (code) {
    "tr" -> t("languageTurkish"); "de" -> t("languageGerman"); "en" -> t("languageEnglish"); else -> t("languageOther")
}
