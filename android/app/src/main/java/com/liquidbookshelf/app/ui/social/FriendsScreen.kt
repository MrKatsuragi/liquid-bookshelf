package com.liquidbookshelf.app.ui.social

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.ui.Badge
import com.liquidbookshelf.app.ui.ConfirmDialog
import com.liquidbookshelf.app.ui.LbChip
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.LoadingBox
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.Panel
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.ScreenScaffold
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun FriendsScreen() {
    val dash by Social.dash.collectAsState()
    val scope = rememberCoroutineScope()
    val me = Session.userId.orEmpty()
    var query by rememberSaveable { mutableStateOf("") }
    var recent by rememberSaveable { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf<Pair<Friendship, Identity>?>(null) }
    var found by remember { mutableStateOf<SearchResponse?>(null) }
    var tick by remember { mutableIntStateOf(0) }
    val trimmed = query.trim()

    LaunchedEffect(Unit) { Social.loadDashboard() }
    LaunchedEffect(trimmed, tick) {
        if (trimmed.length < 3) { found = null; return@LaunchedEffect }
        delay(300)
        try { found = Social.search(trimmed) } catch (e: CancellationException) { throw e } catch (e: Exception) { found = null; Toasts.error(e) }
    }

    fun act(block: suspend () -> Unit) {
        if (busy) return
        busy = true
        scope.launch { guarded(block); busy = false; tick++ }
    }

    ScreenScaffold(t("socialFriends"), onBack = null) {
        when {
            dash.unavailable -> SocialOff()
            dash.failed && dash.friendships.isEmpty() -> SocialFailed { scope.launch { Social.loadDashboard() } }
            !dash.loaded -> LoadingBox()
            else -> LazyColumn(
                Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                item {
                    LbTextField(query, { query = it.take(32) }, t("socialAddUsername"), Modifier.fillMaxWidth(), placeholder = t("socialSearch"))
                }
                if (trimmed.isNotEmpty()) {
                    item { SectionTitle(t("socialMatching")) }
                    val result = found
                    when {
                        trimmed.length < 3 -> item { Text(t("socialThreeChars"), color = palette.muted) }
                        result == null -> item { Text(t("socialLooking"), color = palette.muted) }
                        result.users.isEmpty() -> item { Text(t("socialNoMatches"), color = palette.muted) }
                        else -> items(result.users, key = { it.id }) { user ->
                            val rel = result.friendships.firstOrNull { it.requesterId == user.id || it.recipientId == user.id }
                            Panel {
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    PersonAvatar(user)
                                    Text(user.username, Modifier.weight(1f).clickable { openProfile(user) }, color = palette.text,
                                        fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    when {
                                        rel?.status == "accepted" -> Badge(t("socialFriend"), palette.softBg, palette.softText)
                                        rel != null && rel.requesterId == me ->
                                            SoftButton(t("socialCancelRequest"), { act { Social.friendshipAction("cancel", rel.id) } }, enabled = !busy)
                                        rel != null -> PrimaryButton(t("socialAcceptRequest"), { act { Social.friendshipAction("accept", rel.id) } }, enabled = !busy)
                                        else -> PrimaryButton(t("socialAddFriend"), { act { Social.friendshipAction("request", user.id) } }, enabled = !busy)
                                    }
                                }
                            }
                        }
                    }
                } else {
                    val friends = dash.friends(me, recent)
                    item {
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(t("socialYourFriends") + " (${friends.size})" + if (dash.next != null) t("socialLoaded") else "",
                                Modifier.weight(1f), color = palette.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                            if (friends.size > 1) {
                                LbChip(t("socialSortRecent"), recent, { recent = true })
                                LbChip(t("socialSortName"), !recent, { recent = false })
                            }
                        }
                    }
                    if (friends.isEmpty()) item { Text("No friends yet. Search for a username above to add one.", color = palette.muted) }
                    items(friends, key = { it.first.id }) { (friendship, person) ->
                        val shared = dash.libraryShares[person.id] == true
                        Panel {
                            Row(Modifier.fillMaxWidth().clickable { openProfile(person) }, verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                PersonAvatar(person)
                                Text(person.username, color = palette.text, fontWeight = FontWeight.Bold, fontSize = 17.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                            Text(t("socialShareLibraryWith", "name" to person.username), Modifier.padding(top = 10.dp), color = palette.muted, fontSize = 12.sp)
                            FlowRow(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                LbChip(t(if (shared) "socialLibraryShared" else "socialLibraryHidden"), shared, { act { Social.setLibraryShare(person.id, !shared) } })
                                LbChip(t("socialViewLibrary"), false, { Nav.go(Screen.FriendLibrary(person.id, person.username)) })
                                LbChip(t("socialShareBooks"), false, { Nav.go(Screen.Share(emptyList(), person.id)) })
                                LbChip(t("socialUnfriend"), false, { removing = friendship to person })
                            }
                        }
                    }
                    val sent = dash.friendships.filter { it.status == "pending" && it.requesterId == me }
                    if (sent.isNotEmpty()) {
                        item { SectionTitle(t("socialSentRequests") + " (${sent.size})") }
                        items(sent, key = { it.id }) { rel ->
                            val person = dash.identity(rel.recipientId)
                            Panel {
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    PersonAvatar(person)
                                    Text(person.username, Modifier.weight(1f).clickable { openProfile(person) }, color = palette.text,
                                        fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    SoftButton(t("socialCancelRequest"), { act { Social.friendshipAction("cancel", rel.id) } }, enabled = !busy)
                                }
                            }
                        }
                    }
                    if (dash.next != null) item {
                        SoftButton(t("socialMoreReaders"), { act { Social.loadDashboard(true) } }, Modifier.fillMaxWidth(), enabled = !busy)
                    }
                }
            }
        }
    }

    removing?.let { (friendship, person) ->
        ConfirmDialog(
            title = t("socialRemoveTitle", "name" to person.username), message = t("socialRemoveBody", "name" to person.username),
            confirmLabel = t("socialRemoveFriend"), danger = true,
            onConfirm = { act { Social.friendshipAction("remove", friendship.id) } }, onDismiss = { removing = null },
        )
    }
}
