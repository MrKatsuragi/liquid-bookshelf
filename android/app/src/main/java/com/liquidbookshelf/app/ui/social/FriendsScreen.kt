package com.liquidbookshelf.app.ui.social

import com.liquidbookshelf.app.ui.pressScale
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.LocalIndication
import com.liquidbookshelf.app.ui.roomCard
import com.liquidbookshelf.app.ui.Lucide
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import com.liquidbookshelf.app.ui.GlassIconButton
import com.liquidbookshelf.app.ui.glass
import androidx.compose.foundation.layout.Arrangement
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
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.Nav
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

/** The website's dark popup menu (.social-friend-menu): bar fill, 1 dp edge, radius 14. */
@Composable
fun LbMenu(expanded: Boolean, onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) =
    DropdownMenu(
        expanded, onDismiss, shape = RoundedCornerShape(14.dp), containerColor = palette.bar, tonalElevation = 0.dp, shadowElevation = 6.dp,
        border = BorderStroke(1.dp, palette.barBorder), content = content,
    )

/** One menu row as in .social-friend-menu: 44 dp tall, 12 dp side padding, 16 dp icon, bold 14 sp label. */
@Composable
fun LbMenuItem(label: String, icon: ImageVector, tone: Color, onClick: () -> Unit) =
    DropdownMenuItem(
        { Text(label, color = tone, fontSize = 14.sp, fontWeight = FontWeight.Bold) }, onClick, Modifier.height(44.dp),
        leadingIcon = { Icon(icon, null, Modifier.size(16.dp), tint = tone) }, contentPadding = PaddingValues(horizontal = 12.dp),
    )

/** Glass card used for every person row on the friends page. */
@Composable
private fun PersonCard(content: @Composable () -> Unit) =
    Column(Modifier.fillMaxWidth().roomCard(RoundedCornerShape(16.dp)).padding(12.dp)) { content() }

@Composable
private fun Segment(label: String, selected: Boolean, onClick: () -> Unit) {
    val colors = palette
    Box(
        Modifier.height(30.dp).clip(RoundedCornerShape(8.dp)).background(if (selected) colors.accent else Color.Transparent)
            .clickable(onClick = onClick).padding(horizontal = 10.dp),
        contentAlignment = Alignment.Center,
    ) { Text(label, color = if (selected) colors.panel else colors.roomMuted, fontSize = 12.sp, fontWeight = FontWeight.Bold) }
}

/** The website's compact soft button inside friend cards (44 high, 13 px text). */
@Composable
private fun CardButton(label: String, icon: ImageVector?, onClick: () -> Unit, modifier: Modifier = Modifier, round: Boolean = false, tone: Color = palette.text, heavy: Boolean = false) {
    val colors = palette
    val shape = RoundedCornerShape(if (round) 999.dp else 10.dp)
    val press = remember { MutableInteractionSource() }
    Row(
        modifier.pressScale(press).height(44.dp).clip(shape).background(colors.softBg).border(.8.dp, colors.softBorder, shape)
            .clickable(press, LocalIndication.current, onClick = onClick).padding(horizontal = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) Icon(icon, null, Modifier.size(16.dp), tint = tone)
        Text(label, color = tone, fontSize = 13.sp, fontWeight = if (heavy) FontWeight.ExtraBold else FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun FriendsScreen() {
    val dash by Social.dash.collectAsState()
    val scope = rememberCoroutineScope()
    val me = Session.userId.orEmpty()
    var query by rememberSaveable { mutableStateOf("") }
    var recent by rememberSaveable { mutableStateOf(true) }
    var busy by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf<Pair<Friendship, Identity>?>(null) }
    var menuFor by remember { mutableStateOf<String?>(null) }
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

    ScreenScaffold(t("socialFriends"), onBack = null, panel = true) {
        when {
            dash.unavailable -> SocialOff()
            dash.failed && dash.friendships.isEmpty() -> SocialFailed { scope.launch { Social.loadDashboard() } }
            !dash.loaded -> SkeletonCards()
            else -> LazyColumn(
                Modifier.fillMaxSize(), contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(t("socialAddUsername"), color = palette.text, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                        SocialSearchBox(query, { query = it.take(32) }, t("socialSearch"))
                    }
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
                            PersonCard {
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    PersonAvatar(user, 36.dp)
                                    Text(user.username, Modifier.weight(1f).clickable { openProfile(user) }, color = palette.text,
                                        fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    when {
                                        rel?.status == "accepted" -> Badge(t("socialFriend"), palette.softBg, palette.softText)
                                        rel != null && rel.requesterId == me ->
                                            SoftButton(t("socialCancelRequest"), { act { Social.friendshipAction("cancel", rel.id) } }, enabled = !busy)
                                        rel != null -> PrimaryButton(t("socialAcceptRequest"), { act { Social.friendshipAction("accept", rel.id) } }, enabled = !busy)
                                        else -> PrimaryButton(t("socialAddFriend"), { act { Social.friendshipAction("request", user.id) } }, enabled = !busy,
                                            icon = Lucide.UserPlus)
                                    }
                                }
                            }
                        }
                    }
                } else {
                    val friends = dash.friends(me, recent)
                    item {
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(t("socialYourFriends"), color = palette.text, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                            Text("${friends.size}" + if (dash.next != null) t("socialLoaded") else "", Modifier.weight(1f), color = palette.roomMuted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            if (friends.size > 1) Row(Modifier.clip(RoundedCornerShape(10.dp)).border(.8.dp, palette.roomEdge, RoundedCornerShape(10.dp)).padding(2.dp)) {
                                Segment(t("socialSortRecent"), recent) { recent = true }
                                Segment(t("socialSortName"), !recent) { recent = false }
                            }
                        }
                    }
                    if (friends.isEmpty()) item { Text("No friends yet. Search for a username above to add one.", color = palette.muted) }
                    items(friends, key = { it.first.id }) { (friendship, person) ->
                        val shared = dash.libraryShares[person.id] == true
                        PersonCard {
                            Row(Modifier.fillMaxWidth().clickable { openProfile(person) }, verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                PersonAvatar(person, 36.dp)
                                Text(person.username, color = palette.text, fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                            Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                CardButton(t(if (shared) "socialLibraryShared" else "socialLibraryHidden"), if (shared) Lucide.Eye else Lucide.EyeOff,
                                    { act { Social.setLibraryShare(person.id, !shared) } }, Modifier.weight(1f), round = true,
                                    tone = if (shared) palette.shared else palette.roomMuted, heavy = true)
                                CardButton(t("socialViewLibrary"), Lucide.BookOpen, { openProfile(person) })
                                Box {
                                    GlassIconButton(Lucide.MoreHorizontal, t("bookActions"), { menuFor = friendship.id })
                                    LbMenu(menuFor == friendship.id, { menuFor = null }) {
                                        LbMenuItem(t("socialShareBooks"), Lucide.Send, palette.text) { menuFor = null; Nav.go(Screen.Share(emptyList(), person.id)) }
                                        LbMenuItem(t("socialUnfriend"), Lucide.UserMinus, palette.danger) { menuFor = null; removing = friendship to person }
                                    }
                                }
                            }
                        }
                    }
                    val sent = dash.friendships.filter { it.status == "pending" && it.requesterId == me }
                    if (sent.isNotEmpty()) {
                        item { SectionTitle(t("socialSentRequests"), count = sent.size) }
                        items(sent, key = { it.id }) { rel ->
                            val person = dash.identity(rel.recipientId)
                            PersonCard {
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    PersonAvatar(person, 36.dp)
                                    Text(person.username, Modifier.weight(1f).clickable { openProfile(person) }, color = palette.text,
                                        fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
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
