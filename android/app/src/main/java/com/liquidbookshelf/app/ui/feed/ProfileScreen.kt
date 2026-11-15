package com.liquidbookshelf.app.ui.feed

import com.liquidbookshelf.app.ui.Lucide
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.liquidbookshelf.app.R
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.ui.Avatar
import com.liquidbookshelf.app.ui.ConfirmDialog
import com.liquidbookshelf.app.ui.EmptyState
import com.liquidbookshelf.app.ui.GlassIconButton
import com.liquidbookshelf.app.ui.LocalBottomBarSpace
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.Panel
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.SkeletonBox
import com.liquidbookshelf.app.ui.SkeletonLine
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.glass
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.social.LbMenu
import com.liquidbookshelf.app.ui.social.LbMenuItem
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
    Column(Modifier.fillMaxSize().statusBarsPadding().imePadding()) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp).height(60.dp).glass(RoundedCornerShape(16.dp)),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (!isTab) IconButton({ Nav.back() }) { Icon(Lucide.ArrowLeft, t("back"), tint = palette.text) }
            else Spacer(Modifier.width(12.dp))
            Image(painterResource(R.drawable.ic_foreground), null, Modifier.size(36.dp).clip(RoundedCornerShape(10.dp)))
            Text("Liquid Bookshelf", Modifier.weight(1f).padding(horizontal = 10.dp), color = palette.text, fontSize = 15.sp,
                fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (own && !editing) GlassIconButton(Lucide.Settings, t("settingsTitle"), { Nav.go(Screen.Settings) }, Modifier.padding(end = 10.dp), size = 40.dp)
        }
        Column(Modifier.fillMaxSize()) {
            when {
                editing && p != null -> ProfileEditor(p, { editing = false }, { editing = false; reload++ })
                loading -> ProfileSkeleton()
                failed -> EmptyState(tr("errorGeneric"), action = { SoftButton(t("profileTryAgain"), { reload++ }) })
                p == null -> EmptyState(t("profileNotFound"), t("profileNotFoundBody"))
                else -> ProfileBody(p, own, relation, lib, onEdit = { editing = true }, onAddFriend = {
                    scope.launch { addFriend(p.userId) { relation = "sent" } }
                }, onMore = { scope.launch { lib.load(p.username, true) } }, onChange = { }, trailing = {
                    if (canShare) Box {
                        GlassIconButton(Lucide.MoreHorizontal, t("profileShareMenu"), { menu = true }, size = 36.dp)
                        LbMenu(menu, { menu = false }) {
                            val name = p.username
                            if (relation == "friend") LbMenuItem(t("profileShareBook"), Lucide.Send, palette.text) {
                                menu = false; Nav.go(Screen.Share(emptyList(), p.userId))
                            }
                            LbMenuItem(t("profileShareLinkItem"), Lucide.Share2, palette.text) { menu = false; shareProfileLink(context, name) }
                            LbMenuItem(t("profileCopyLink"), Lucide.Share2, palette.text) { menu = false; copyProfileLink(context, name) }
                            LbMenuItem(t("profileShareQrItem"), Lucide.QrCode, palette.text) { menu = false; qr = true }
                            if (!own && relation == "none" && p.signedIn()) LbMenuItem(t("profileAddFriend"), Lucide.UserPlus, palette.text) {
                                menu = false; scope.launch { addFriend(p.userId) { relation = "sent" } }
                            }
                            if (relation == "friend") LbMenuItem(t("profileUnfriend"), Lucide.UserMinus, palette.danger) { menu = false; unfriend = true }
                            if (own && !p.public) DropdownMenuItem(text = { Text(t("profileShareFriendsOnly"), fontSize = 12.sp, color = palette.muted) },
                                onClick = {}, enabled = false)
                        }
                    }
                })
            }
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
    onEdit: () -> Unit, onAddFriend: () -> Unit, onMore: () -> Unit, onChange: () -> Unit, trailing: @Composable () -> Unit,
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
            Box(Modifier.fillMaxWidth().padding(horizontal = 12.dp)) {
                Box(Modifier.fillMaxWidth().height(150.dp).clip(RoundedCornerShape(20.dp))
                    .background(Brush.linearGradient(listOf(Color(0xFF2F5550), Color(0xFF1F3A40), Color(0xFF3B3530))))) {
                    if (bannerUrl != null) AsyncImage(bannerUrl, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xB3000000)))))
                    Row(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(start = 110.dp, end = 10.dp, bottom = 10.dp),
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(p.username, Modifier.weight(1f), color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold,
                            maxLines = 1, overflow = TextOverflow.Ellipsis)
                        when {
                            own -> CompactButton(t("profileEdit"), onEdit)
                            relation == "friend" -> RelationChip(t("profileFriendChip"))
                            relation == "sent" -> RelationChip(t("profileRequestSent"))
                            relation == "received" -> RelationChip(t("profileRequestReceived"))
                            Session.userId != null -> CompactButton(t("profileAddFriend"), onAddFriend, primary = true)
                        }
                        trailing()
                    }
                }
                Box(Modifier.align(Alignment.BottomStart).offset(x = 16.dp, y = 42.dp).size(84.dp).clip(CircleShape).background(palette.panel).padding(4.dp)) {
                    Avatar(p.username, size = 76.dp, url = avatarUrl, avatarId = p.avatarId)
                }
            }
        }
        item {
            Column(Modifier.fillMaxWidth().padding(start = 124.dp, end = 16.dp, top = 6.dp).heightIn(min = 36.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                if (!full) Panel { Text(t("profileLimited", "name" to p.username), color = palette.text) }
                else {
                    if (p.bio.isNotBlank()) Text(p.bio, color = palette.text, maxLines = if (bioOpen) Int.MAX_VALUE else 3,
                        overflow = TextOverflow.Ellipsis, modifier = Modifier.clickable { bioOpen = !bioOpen })
                    else if (own) Text(t("profileNoBio"), color = palette.roomMuted, fontSize = 13.sp)
                    memberSince(p.memberSince)?.let { Text(t("profileReaderSince", "date" to it), color = palette.roomMuted, fontSize = 13.sp) }
                }
            }
        }
        if (full) {
            p.stats?.let { s ->
                item {
                    Column(Modifier.fillMaxWidth().padding(top = 16.dp)) {
                        Hairline()
                        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
                            Stat(s.books, t("profileBooks")); VDivider(); Stat(s.thisYear, t("profileThisYear")); VDivider()
                            Stat(s.read, t("profileRead")); VDivider(); Stat(s.friends, t("profileFriends"))
                        }
                        Hairline()
                    }
                }
            }
            if (p.favorites.isNotEmpty() || own) item { Heading(t("profileFavoriteBooks")) }
            if (p.favorites.isEmpty() && own) item {
                Text(t("profileFavoritesNudge"), color = palette.roomMuted, modifier = Modifier.padding(horizontal = 16.dp).clickable(onClick = onEdit))
            }
            favoriteRows(p.userId, own, p.favorites)
            item { Heading(t("profileLibrary"), p.stats?.books) }
            if (p.libraryVisible) libraryItems(p.userId, p.username, own, lib, onChange, onMore)
            else item { EmptyState(t("profileLibraryPrivate", "name" to p.username)) }
        }
        item { Box(Modifier.height(24.dp + LocalBottomBarSpace.current)) }
    }
}

@Composable
private fun Hairline() = Box(Modifier.fillMaxWidth().height(1.dp).background(palette.hairline))

@Composable
private fun VDivider() = Box(Modifier.fillMaxHeight().width(1.dp).background(palette.hairline))

@Composable
private fun Heading(text: String, count: Int? = null) = Column(Modifier.padding(start = 16.dp, end = 16.dp, top = 22.dp, bottom = 8.dp)) {
    // .profile-rule: .78rem, 700, .1em, room-muted, count at the far right.
    Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), verticalAlignment = Alignment.Bottom) {
        Text(text.uppercase(), Modifier.weight(1f), color = palette.roomMuted, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.25.sp)
        if (count != null) Text("$count", color = palette.roomMuted, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.25.sp)
    }
    Hairline()
}

@Composable
private fun RowScope.Stat(value: Int, label: String) = Column(Modifier.weight(1f).padding(vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
    Text("$value", color = palette.text, fontSize = 24.sp, fontWeight = FontWeight.Bold)
    Text(label.uppercase(), color = palette.roomMuted, fontSize = 11.8.sp, fontWeight = FontWeight.Bold, letterSpacing = .95.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
}

/** Small button for the banner row: 36 dp tall, uppercase label. */
@Composable
private fun CompactButton(text: String, onClick: () -> Unit, primary: Boolean = false) {
    val colors = palette
    val shape = RoundedCornerShape(12.dp)
    Box(
        Modifier.height(36.dp).clip(shape).background(if (primary) colors.primary else colors.softBg.copy(alpha = .9f))
            .border(1.dp, if (primary) Color.Transparent else colors.softBorder.copy(alpha = .7f), shape)
            .clickable(onClick = onClick).padding(horizontal = 12.dp),
        contentAlignment = Alignment.Center,
    ) { Text(text.uppercase(), color = if (primary) colors.onPrimary else colors.softText, fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1) }
}

@Composable
private fun RelationChip(text: String) = Text(text.uppercase(), color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1)

/** Placeholder of the whole profile page while it first loads. */
@Composable
private fun ProfileSkeleton() = Column(Modifier.fillMaxSize()) {
    Box(Modifier.fillMaxWidth().padding(horizontal = 12.dp)) {
        SkeletonBox(Modifier.fillMaxWidth().height(150.dp), RoundedCornerShape(20.dp))
        Box(Modifier.align(Alignment.BottomStart).offset(x = 16.dp, y = 42.dp).size(84.dp).clip(CircleShape).background(palette.panel).padding(4.dp)) {
            SkeletonBox(Modifier.fillMaxSize(), CircleShape)
        }
    }
    Column(Modifier.padding(start = 124.dp, top = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SkeletonLine(180.dp); SkeletonLine(120.dp, 10.dp)
    }
    Column(Modifier.fillMaxWidth().padding(top = 16.dp)) {
        Hairline()
        Row(Modifier.fillMaxWidth().padding(vertical = 14.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
            repeat(4) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    SkeletonLine(36.dp, 22.dp); SkeletonLine(48.dp, 10.dp)
                }
            }
        }
        Hairline()
    }
    SkeletonLine(110.dp, 12.dp, Modifier.padding(start = 16.dp, top = 22.dp, bottom = 12.dp))
    repeat(2) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            repeat(4) { SkeletonBox(Modifier.weight(1f).aspectRatio(2f / 3f), RoundedCornerShape(6.dp)) }
        }
    }
    LibraryGridSkeleton(Modifier.padding(top = 12.dp))
}

private fun memberSince(iso: String?): String? = runCatching {
    OffsetDateTime.parse(iso).format(DateTimeFormatter.ofPattern("LLLL yyyy", Locale.forLanguageTag(Session.language.value)))
}.getOrNull()
