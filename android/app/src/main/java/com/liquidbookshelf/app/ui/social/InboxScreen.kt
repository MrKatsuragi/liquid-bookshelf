package com.liquidbookshelf.app.ui.social

import androidx.compose.material3.Icon
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.fillMaxHeight
import com.liquidbookshelf.app.ui.roomCard
import com.liquidbookshelf.app.ui.Lucide
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.Book
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.ui.CoverImage
import com.liquidbookshelf.app.ui.Display
import com.liquidbookshelf.app.ui.EmptyState
import com.liquidbookshelf.app.ui.GhostButton
import androidx.compose.foundation.shape.RoundedCornerShape
import com.liquidbookshelf.app.ui.glass
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.ScreenScaffold
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import kotlinx.coroutines.launch

private fun norm(value: String?) = value.orEmpty().lowercase().filter { it.isLetterOrDigit() }

private fun onShelf(book: ShareBook, mine: List<Book>): Boolean {
    val isbn = norm(book.isbn)
    val title = norm(book.title)
    return mine.any {
        (isbn.length >= 10 && norm(it.isbn) == isbn) || (title.isNotEmpty() && norm(it.title) == title && norm(it.author) == norm(book.author))
    }
}

@Composable
fun InboxScreen() {
    val dash by Social.dash.collectAsState()
    val inbox by Social.inbox.collectAsState()
    val mine by Library.books.collectAsState()
    val scope = rememberCoroutineScope()
    val me = Session.userId.orEmpty()
    var busyId by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        launch { Social.loadDashboard() }
        launch { Social.loadInbox() }
    }

    fun act(id: String, block: suspend () -> Unit) {
        if (busyId != null) return
        busyId = id
        scope.launch { guarded(block); busyId = null }
    }

    fun accept(rec: Recommendation, positions: List<Int>?) = act(rec.id) {
        val result = Social.acceptShare(rec.id, positions)
        when {
            result.added > 0 -> Toasts.show(tr(if (result.added == 1) "noticeAddedOne" else "noticeAdded", "count" to result.added), ToastKind.Success)
            result.alreadyProcessed -> Toasts.show(tr("noticeAlreadyAccepted"))
            else -> Toasts.show(tr("noticeDuplicate"))
        }
        scope.launch { Library.refresh() }
    }

    val incoming = dash.friendships.filter { it.status == "pending" && it.recipientId == me }

    ScreenScaffold(t("socialInboxTitle"), onBack = null, panel = true) {
        when {
            dash.unavailable && inbox.unavailable || (dash.unavailable && !inbox.loaded) -> SocialOff()
            !dash.loaded || !inbox.loaded -> SkeletonCards()
            dash.failed && inbox.failed -> SocialFailed { scope.launch { launch { Social.loadDashboard() }; launch { Social.loadInbox() } } }
            incoming.isEmpty() && inbox.items.isEmpty() -> Column(
                Modifier.fillMaxWidth().fillMaxHeight(.62f), horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(18.dp, Alignment.CenterVertically),
            ) {
                Icon(Lucide.Inbox, null, Modifier.size(36.dp), tint = palette.roomMuted)
                Text(t("socialCaughtUp"), color = palette.roomMuted, fontSize = 18.sp, fontWeight = FontWeight.Bold)
            }
            else -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                if (incoming.isNotEmpty()) {
                    item { SectionTitle(t("socialIncoming"), count = incoming.size) }
                    items(incoming, key = { "r" + it.id }) { rel ->
                        val person = dash.identity(rel.requesterId)
                        Column(Modifier.fillMaxWidth().roomCard(RoundedCornerShape(16.dp)).padding(12.dp)) {
                            Row(Modifier.fillMaxWidth().clickable { openProfile(person) }, verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                PersonAvatar(person, 36.dp)
                                Text(person.username, color = palette.text, fontWeight = FontWeight.Bold, fontSize = 16.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                            Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                PrimaryButton(t("socialAccept"), { act(rel.id) { Social.friendshipAction("accept", rel.id) } }, Modifier.weight(1f),
                                    enabled = busyId == null, busy = busyId == rel.id, icon = Lucide.Check)
                                SoftButton(t("socialIgnore"), { act(rel.id) { Social.friendshipAction("ignore", rel.id) } }, Modifier.weight(1f),
                                    enabled = busyId == null, icon = Lucide.X)
                            }
                        }
                    }
                }
                if (inbox.items.isNotEmpty()) {
                    item { SectionTitle(t("socialThoughtOfYou"), count = inbox.total) }
                    items(inbox.items, key = { it.id }) { rec ->
                        RecommendationCard(
                            rec, inbox.users[rec.senderId] ?: dash.users[rec.senderId] ?: Identity(rec.senderId), mine,
                            busy = busyId == rec.id, enabled = busyId == null,
                            onAccept = { accept(rec, it) }, onIgnore = { act(rec.id) { Social.ignoreShare(rec.id); Toasts.show(tr("noticeLiveIgnored")) } },
                        )
                    }
                    if (inbox.next != null) item {
                        SoftButton(t("socialMoreRecommendations"), { act("more") { Social.loadInbox(true) } }, Modifier.fillMaxWidth(), enabled = busyId == null)
                    }
                }
            }
        }
    }
}

@Composable
private fun RecommendationCard(
    rec: Recommendation, sender: Identity, mine: List<Book>, busy: Boolean, enabled: Boolean,
    onAccept: (List<Int>?) -> Unit, onIgnore: () -> Unit,
) {
    val items = rec.items.sortedBy { it.position }
    var choosing by remember { mutableStateOf(false) }
    val picked = remember { mutableStateListOf<Int>() }
    fun toggle(position: Int) { if (position in picked) picked.remove(position) else picked.add(position) }
    Column(Modifier.fillMaxWidth().roomCard(RoundedCornerShape(16.dp)).padding(12.dp)) {
        Row(Modifier.fillMaxWidth().clickable { openProfile(sender) }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            PersonAvatar(sender, 36.dp)
            Column {
                Text(sender.username, color = palette.text, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(if (items.size == 1) t("socialRecommendedOne") else t("socialRecommendedMany", "count" to items.size), color = palette.muted, fontSize = 13.sp)
            }
        }
        if (rec.message.isNotBlank()) Text("“${rec.message}”", Modifier.padding(top = 10.dp), color = palette.text, fontFamily = Display)
        items.forEach { item ->
            val duplicate = onShelf(item.book, mine)
            Row(Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (choosing) Checkbox(
                    item.position in picked, { toggle(item.position) }, enabled = !duplicate,
                    colors = CheckboxDefaults.colors(checkedColor = palette.primary, checkmarkColor = palette.onPrimary, uncheckedColor = palette.softBorder),
                )
                CoverImage(item.book.coverUrl?.let { SiteApi.url(it) }, item.book.title, item.book.author, Modifier.width(48.dp),
                    cacheKey = item.book.coverUrl?.let { "$it|${item.book.coverVersion}" })
                Column(Modifier.weight(1f)) {
                    Text(item.book.title, color = palette.text, fontFamily = Display, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(item.book.author, color = palette.muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(t(if (duplicate) "socialDuplicate" else "socialSuggestedState"), color = palette.accent, fontSize = 12.sp)
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            if (choosing) {
                PrimaryButton(t("socialAddSelected", "count" to picked.size), { onAccept(picked.toList().sorted()) }, Modifier.weight(1f), enabled = enabled && picked.isNotEmpty(), busy = busy, icon = Lucide.Check)
                GhostButton(t("cancel"), { choosing = false }, Modifier.weight(1f), enabled = enabled, icon = Lucide.X)
            } else {
                PrimaryButton(t("socialAddAll"), { onAccept(null) }, Modifier.weight(1f), enabled = enabled, busy = busy, icon = Lucide.BookPlus)
                if (items.size > 1) SoftButton(t("socialChooseBooks"), {
                    picked.clear(); picked.addAll(items.filter { !onShelf(it.book, mine) }.map { it.position }); choosing = true
                }, Modifier.weight(1f), enabled = enabled, icon = Lucide.ListChecks)
                GhostButton(t("socialIgnore"), onIgnore, Modifier.weight(1f), enabled = enabled, icon = Lucide.X)
            }
        }
    }
}
