package com.liquidbookshelf.app.ui.feed

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.ui.Avatar
import com.liquidbookshelf.app.ui.ConfirmDialog
import com.liquidbookshelf.app.ui.EmptyState
import com.liquidbookshelf.app.ui.LoadingBox
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.Panel
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.ScreenScaffold
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
fun ProfileScreen(username: String) {
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val mine by Session.profile.collectAsState()
    val isTab = username.equals(mine?.username, ignoreCase = true)
    var reload by remember { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(true) }
    var failed by remember { mutableStateOf(false) }
    var profile by remember { mutableStateOf<ReaderProfile?>(null) }
    var relation by remember { mutableStateOf("none") }
    var editing by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var qr by remember { mutableStateOf(false) }
    var unfriend by remember { mutableStateOf(false) }
    val lib = remember(username) { ProfileLibraryState() }

    LaunchedEffect(username, reload) {
        loading = profile == null; failed = false
        try {
            profile = fetchReaderProfile(username)
            relation = profile?.relation ?: "none"
        } catch (e: Exception) { failed = profile == null }
        loading = false
    }
    val p = profile
    val own = p?.access == "self" || (p == null && isTab)
    val showLibrary = p != null && p.access != "limited" && p.libraryVisible
    LaunchedEffect(p?.userId, lib.query, showLibrary, reload) { if (showLibrary) lib.load(p!!.username, false) }
    LaunchedEffect(lib.search) {
        if (lib.search.trim() != lib.query.search) { delay(300); lib.query = lib.query.copy(search = lib.search.trim()) }
    }

    val canShare = p != null && p.username.isNotBlank() && (own || p.access == "full")
    ScreenScaffold(p?.username ?: username, onBack = if (isTab) null else ({ Nav.back() }), actions = {
        if (own && !editing) IconButton({ Nav.go(Screen.Settings) }) { Icon(Icons.Filled.Settings, t("settingsTitle"), tint = palette.text) }
        if (canShare) Box {
            IconButton({ menu = true }) { Icon(Icons.Filled.MoreVert, t("profileShareMenu"), tint = palette.text) }
            DropdownMenu(menu, { menu = false }) {
                val name = p!!.username
                if (relation == "friend") DropdownMenuItem(text = { Text(t("profileShareBook")) }, onClick = {
                    menu = false; Nav.go(Screen.Share(emptyList(), p.userId))
                })
                DropdownMenuItem(text = { Text(t("profileShareLinkItem")) }, onClick = { menu = false; shareProfileLink(context, name) })
                DropdownMenuItem(text = { Text(t("profileCopyLink")) }, onClick = { menu = false; copyProfileLink(context, name) })
                DropdownMenuItem(text = { Text(t("profileShareQrItem")) }, onClick = { menu = false; qr = true })
                if (!own && relation == "none" && p.signedIn()) DropdownMenuItem(text = { Text(t("profileAddFriend")) }, onClick = {
                    menu = false; scope.launch { addFriend(p.userId) { relation = "sent" } }
                })
                if (relation == "friend") DropdownMenuItem(text = { Text(t("profileUnfriend"), color = palette.dangerAccent) },
                    onClick = { menu = false; unfriend = true })
                if (own && !p.public) DropdownMenuItem(text = { Text(t("profileShareFriendsOnly"), fontSize = 12.sp, color = palette.muted) },
                    onClick = {}, enabled = false)
            }
        }
    }) {
        when {
            editing && p != null -> ProfileEditor(p, { editing = false }, { editing = false; reload++ })
            loading -> LoadingBox()
            failed -> EmptyState(tr("errorGeneric"), action = { SoftButton(t("profileTryAgain"), { reload++ }) })
            p == null -> EmptyState(t("profileNotFound"), t("profileNotFoundBody"))
            else -> ProfileBody(p, own, relation, lib, onEdit = { editing = true }, onAddFriend = {
                scope.launch { addFriend(p.userId) { relation = "sent" } }
            }, onMore = { scope.launch { lib.load(p.username, true) } }, onChange = { })
        }
    }
    if (qr && p != null) QrDialog(p.username) { qr = false }
    if (unfriend && p != null) ConfirmDialog(
        t("profileUnfriend"), t("profileUnfriendConfirm", "name" to p.username), t("profileUnfriend"),
        onConfirm = {
            scope.launch {
                try {
                    SiteApi.post("/api/social", buildJsonObject { put("action", "remove"); put("targetId", p.userId) })
                    relation = "none"; reload++
                } catch (e: Exception) { Toasts.error(e) }
            }
        }, onDismiss = { unfriend = false }, danger = true,
    )
}

private fun ReaderProfile.signedIn() = Session.userId != null

private suspend fun addFriend(targetId: String, onDone: () -> Unit) {
    try {
        SiteApi.post("/api/social", buildJsonObject { put("action", "request"); put("targetId", targetId) })
        onDone(); Toasts.show(tr("profileRequestSent"), ToastKind.Success)
    } catch (e: Exception) { Toasts.show(tr("profileTryAgain"), ToastKind.Error) }
}

@Composable
private fun ProfileBody(
    p: ReaderProfile, own: Boolean, relation: String, lib: ProfileLibraryState,
    onEdit: () -> Unit, onAddFriend: () -> Unit, onMore: () -> Unit, onChange: () -> Unit,
) {
    val mine by Session.profile.collectAsState()
    val avatarUrl by produceState<String?>(null, p.userId, p.avatarRevision, mine?.avatarPath) {
        value = if (own) mine?.avatarPath?.takeIf { it.isNotBlank() }?.let { Library.signedUrl("avatars", it) }
        else profileImageUrl(p.userId, "avatar", p.avatarRevision)
    }
    val bannerUrl by produceState<String?>(null, p.userId, p.bannerRevision, mine?.bannerPath) {
        value = if (own) mine?.bannerPath?.takeIf { it.isNotBlank() }?.let { Library.signedUrl("avatars", it) }
        else profileImageUrl(p.userId, "banner", p.bannerRevision)
    }
    val full = p.access != "limited"
    var bioOpen by remember { mutableStateOf(false) }
    val listState = rememberLazyListState()
    LazyColumn(Modifier.fillMaxSize(), listState) {
        item {
            Box(Modifier.fillMaxWidth().height(176.dp).background(Brush.linearGradient(listOf(Color(0xFF2F5550), Color(0xFF1F3A40), Color(0xFF3B3530))))) {
                if (bannerUrl != null) AsyncImage(bannerUrl, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xAA000000)))))
                Row(Modifier.align(Alignment.BottomStart).padding(16.dp), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Avatar(p.username, size = 76.dp, url = avatarUrl, avatarId = p.avatarId)
                    Text(p.username, color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
        item {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                when {
                    own -> SoftButton(t("profileEdit"), onEdit)
                    relation == "friend" -> Text(t("profileFriendChip"), color = palette.accent, fontWeight = FontWeight.Bold)
                    relation == "sent" -> Text(t("profileRequestSent"), color = palette.muted, fontWeight = FontWeight.Bold)
                    relation == "received" -> Text(t("profileRequestReceived"), color = palette.muted, fontWeight = FontWeight.Bold)
                    Session.userId != null -> PrimaryButton(t("profileAddFriend"), onAddFriend)
                }
                if (!full) Panel { Text(t("profileLimited", "name" to p.username), color = palette.text) }
                else {
                    if (p.bio.isNotBlank()) Text(p.bio, color = palette.text, maxLines = if (bioOpen) Int.MAX_VALUE else 3,
                        overflow = TextOverflow.Ellipsis, modifier = Modifier.clickable { bioOpen = !bioOpen })
                    else if (own) Text(t("profileNoBio"), color = palette.muted, fontSize = 13.sp)
                    memberSince(p.memberSince)?.let { Text(t("profileReaderSince", "date" to it), color = palette.muted, fontSize = 13.sp) }
                    p.stats?.let { s ->
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Stat(s.books, t("profileBooks")); Stat(s.thisYear, t("profileThisYear"))
                            Stat(s.read, t("profileRead")); Stat(s.friends, t("profileFriends"))
                        }
                    }
                }
            }
        }
        if (full) {
            if (p.favorites.isNotEmpty() || own) item { Heading(t("profileFavoriteBooks")) }
            if (p.favorites.isEmpty() && own) item {
                Text(t("profileFavoritesNudge"), color = palette.muted, modifier = Modifier.padding(horizontal = 16.dp).clickable(onClick = onEdit))
            }
            favoriteRows(p.userId, own, p.favorites)
            item { Heading(t("profileLibrary") + (p.stats?.let { " (${it.books})" } ?: "")) }
            if (p.libraryVisible) libraryItems(p.userId, p.username, own, lib, onChange, onMore)
            else item { EmptyState(t("profileLibraryPrivate", "name" to p.username)) }
        }
        item { Box(Modifier.height(24.dp)) }
    }
}

@Composable
private fun Heading(text: String) =
    Text(text, color = palette.text, fontSize = 17.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 18.dp, bottom = 6.dp))

@Composable
private fun Stat(value: Int, label: String) = Column(horizontalAlignment = Alignment.CenterHorizontally) {
    Text("$value", color = palette.text, fontSize = 22.sp, fontWeight = FontWeight.Bold)
    Text(label, color = palette.muted, fontSize = 12.sp)
}

private fun memberSince(iso: String?): String? = runCatching {
    OffsetDateTime.parse(iso).format(DateTimeFormatter.ofPattern("LLLL yyyy", Locale.forLanguageTag(Session.language.value)))
}.getOrNull()
