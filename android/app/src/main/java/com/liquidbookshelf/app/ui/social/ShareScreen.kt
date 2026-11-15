package com.liquidbookshelf.app.ui.social

import com.liquidbookshelf.app.ui.roomCard
import com.liquidbookshelf.app.ui.Lucide
import androidx.compose.foundation.background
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.ui.BookCover
import com.liquidbookshelf.app.ui.Display
import com.liquidbookshelf.app.ui.EmptyState
import com.liquidbookshelf.app.ui.GhostButton
import com.liquidbookshelf.app.ui.LbChip
import com.liquidbookshelf.app.ui.LbTextField
import androidx.compose.material3.Icon
import com.liquidbookshelf.app.ui.glass
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.ScreenScaffold
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import kotlinx.coroutines.launch
import java.util.UUID

private const val MAX_BOOKS = 20
private const val MAX_MESSAGE = 400

/** Share flow: 0 = books, 1 = friend, 2 = check and send. A friend passed in skips step 1. */
@Composable
fun ShareScreen(bookIds: List<String>, friendId: String?) {
    val dash by Social.dash.collectAsState()
    val library by Library.books.collectAsState()
    val scope = rememberCoroutineScope()
    val me = Session.userId.orEmpty()
    val locked = friendId != null
    val selected = remember { mutableStateListOf<String>().apply { addAll(bookIds.distinct().take(MAX_BOOKS)) } }
    var friend by remember { mutableStateOf(friendId) }
    var step by rememberSaveable { mutableStateOf(if (bookIds.isEmpty()) 0 else if (locked) 2 else 1) }
    var message by rememberSaveable { mutableStateOf("") }
    var filter by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    // One key per intended send; reused on retry, replaced when the content changes (the server rejects a changed payload).
    var sendKey by remember { mutableStateOf(UUID.randomUUID().toString() to "") }

    LaunchedEffect(Unit) { Social.loadDashboard() }

    fun reachable(target: Int) = when (target) { 0 -> true; 1 -> selected.isNotEmpty(); else -> selected.isNotEmpty() && friend != null }
    val friends = dash.friends(me, true)
    val friendIdentity = friend?.let { id -> dash.users[id] ?: Identity(id) }

    fun send() {
        val target = friend ?: return
        if (busy || selected.isEmpty()) return
        val text = message.trim()
        val fingerprint = "$target|${selected.joinToString(",")}|$text"
        if (sendKey.second != fingerprint) sendKey = UUID.randomUUID().toString() to fingerprint
        busy = true
        scope.launch {
            val count = selected.size
            if (guarded { Social.sendShare(target, selected.toList(), text, sendKey.first) }) {
                val name = friendIdentity?.username ?: tr("socialFriend")
                Toasts.show(tr(if (count == 1) "noticeSentOne" else "noticeSent", "count" to count, "name" to name), ToastKind.Success)
                Nav.back()
            }
            busy = false
        }
    }

    ScreenScaffold(t("socialShareTitle"), panel = true) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(0 to "socialBooks", 1 to "socialChooseFriend", 2 to "socialSend").forEach { (index, key) ->
                if (index == 1 && locked) return@forEach
                LbChip(if (index == 1) t("socialFriend") else t(key), step == index, { if (reachable(index)) step = index })
            }
        }
        when {
            dash.unavailable -> SocialOff()
            step == 0 -> Column(Modifier.weight(1f)) {
                LbTextField(filter, { filter = it }, t("search"), Modifier.fillMaxWidth().padding(horizontal = 16.dp), trailing = { Icon(Lucide.Search, null, tint = palette.muted) })
                if (library.isEmpty()) EmptyState(t("profileEmptyLibrary"))
                val shown = library.filter { filter.isBlank() || it.title.contains(filter, true) || it.author.contains(filter, true) }
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(shown, key = { it.id }) { book ->
                        val on = book.id in selected
                        Row(
                            Modifier.fillMaxWidth().roomCard(RoundedCornerShape(14.dp)).clickable {
                                if (on) selected.remove(book.id)
                                else if (selected.size >= MAX_BOOKS) Toasts.show("You can share up to $MAX_BOOKS books at once.")
                                else selected.add(book.id)
                            }.padding(8.dp),
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Checkbox(on, null, colors = CheckboxDefaults.colors(checkedColor = palette.primary, checkmarkColor = palette.onPrimary, uncheckedColor = palette.softBorder))
                            BookCover(book, Modifier.width(44.dp))
                            Column(Modifier.weight(1f)) {
                                Text(book.title, color = palette.text, fontFamily = Display, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                Text(book.author, color = palette.muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                }
            }
            step == 1 -> when {
                !dash.loaded -> SkeletonCards()
                friends.isEmpty() -> EmptyState(t("socialFriends"), "Add a friend first, then you can share books with them.")
                else -> LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(friends, key = { it.first.id }) { (_, person) ->
                        Row(
                            Modifier.fillMaxWidth().roomCard(RoundedCornerShape(14.dp)).clickable { friend = person.id }.padding(8.dp),
                            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            RadioButton(friend == person.id, null, colors = RadioButtonDefaults.colors(selectedColor = palette.primary, unselectedColor = palette.softBorder))
                            PersonAvatar(person)
                            Text(person.username, Modifier.weight(1f), color = palette.text, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                    if (dash.next != null) item {
                        SoftButton(t("socialMoreReaders"), { scope.launch { guarded { Social.loadDashboard(true) } } }, Modifier.fillMaxWidth())
                    }
                }
            }
            else -> Column(Modifier.weight(1f).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    t(if (selected.size == 1) "socialSendingOne" else "socialSending", "count" to selected.size),
                    color = palette.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold,
                )
                if (friendIdentity != null) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    PersonAvatar(friendIdentity)
                    Text(friendIdentity.username, color = palette.text, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                }
                val titles = selected.mapNotNull { id -> library.firstOrNull { it.id == id }?.title }
                Text(titles.joinToString(" · "), color = palette.text, fontFamily = Display, maxLines = 4, overflow = TextOverflow.Ellipsis)
                LbTextField(
                    message, { message = it.take(MAX_MESSAGE) }, t("socialPersonalNote"), Modifier.fillMaxWidth(),
                    placeholder = t("socialMessagePlaceholder"), singleLine = false, minLines = 3,
                )
                Text("${message.length}/$MAX_MESSAGE", color = palette.muted, fontSize = 12.sp)
                SoftButton(t("socialAddMore"), { step = 0 })
            }
        }
        Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            if (step > 0) GhostButton(t("previous"), { step = if (step == 2 && locked) 0 else step - 1 })
            Text(
                if (selected.size == 1) t("socialSelectedOne", "count" to 1) else t("socialSelectedCount", "count" to selected.size),
                Modifier.weight(1f), color = palette.muted, fontSize = 12.sp, maxLines = 2,
            )
            if (step < 2) PrimaryButton(
                t("continue"), { step = if (step == 0 && locked) 2 else step + 1 },
                enabled = if (step == 0) selected.isNotEmpty() else friend != null, icon = Lucide.ArrowRight,
            ) else PrimaryButton(
                t(if (selected.size == 1) "socialSendOne" else "socialSendCount", "count" to selected.size), { send() },
                enabled = selected.isNotEmpty() && friend != null, busy = busy, icon = Lucide.Send,
            )
        }
    }
}
