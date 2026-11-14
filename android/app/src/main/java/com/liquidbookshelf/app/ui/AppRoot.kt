package com.liquidbookshelf.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.People
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.AuthState
import com.liquidbookshelf.app.data.BookDraft
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.ui.auth.AccountScreen
import com.liquidbookshelf.app.ui.auth.AccountSetupScreen
import com.liquidbookshelf.app.ui.auth.AuthScreen
import com.liquidbookshelf.app.ui.auth.SettingsScreen
import com.liquidbookshelf.app.ui.feed.FeedbackScreen
import com.liquidbookshelf.app.ui.feed.ProfileScreen
import com.liquidbookshelf.app.ui.library.BookDetailScreen
import com.liquidbookshelf.app.ui.library.EditBookScreen
import com.liquidbookshelf.app.ui.library.ExternalBookScreen
import com.liquidbookshelf.app.ui.library.LibraryScreen
import com.liquidbookshelf.app.ui.social.FriendLibraryScreen
import com.liquidbookshelf.app.ui.social.FriendsScreen
import com.liquidbookshelf.app.ui.social.InboxScreen
import com.liquidbookshelf.app.ui.social.ShareScreen
import com.liquidbookshelf.app.ui.social.Social
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

/** Every page of the app. Open one with `Nav.go(Screen.BookDetail(id))`, leave with `Nav.back()`. */
sealed interface Screen {
    data object Home : Screen
    data object Friends : Screen
    data object Inbox : Screen
    data object Settings : Screen
    data object Account : Screen
    data class Profile(val username: String) : Screen
    data class BookDetail(val bookId: String) : Screen
    /** Read-only page for a book that is not in the library yet (Hot Topic, friend's book) with "Add to library". */
    data class ExternalBook(val draft: BookDraft) : Screen
    /** `bookId` null = add a new book, optionally pre-filled. */
    data class EditBook(val bookId: String? = null, val prefill: BookDraft? = null) : Screen
    data class Share(val bookIds: List<String>, val friendId: String? = null) : Screen
    data class FriendLibrary(val friendId: String, val name: String) : Screen
    /** `kind` is "bugs" or "ideas". */
    data class Feedback(val kind: String) : Screen
}

object Nav {
    val stack = mutableStateListOf<Screen>(Screen.Home)
    val top: Screen get() = stack.last()

    /** Tab pages (Home, Friends, Inbox, Settings, own Profile) replace the stack; everything else is pushed. */
    fun go(screen: Screen) {
        val tab = screen is Screen.Home || screen is Screen.Friends || screen is Screen.Inbox || screen is Screen.Settings ||
            (screen is Screen.Profile && screen.username.equals(Session.username, ignoreCase = true))
        if (tab) {
            stack.clear(); stack.add(Screen.Home)
            if (screen !is Screen.Home) stack.add(screen)
        } else if (top != screen) stack.add(screen)
    }

    /** Returns false when already on Home (the system then leaves the app). */
    fun back(): Boolean {
        if (stack.size <= 1) return false
        stack.removeAt(stack.lastIndex)
        return true
    }

    fun reset() { stack.clear(); stack.add(Screen.Home) }
}

/** Number shown on the Inbox tab. The social screens keep it up to date. */
object SocialBadge { val count = MutableStateFlow(0) }

@Composable
fun AppRoot() {
    LiquidTheme {
        val auth by Session.auth.collectAsState()
        val profile by Session.profile.collectAsState()
        val profileError by Session.profileError.collectAsState()
        val metadata by Session.metadata.collectAsState()
        Box(Modifier.fillMaxSize().background(palette.bg)) {
            when (auth) {
                AuthState.Loading -> LoadingBox(Modifier.align(Alignment.Center))
                AuthState.SignedOut -> AuthScreen()
                is AuthState.SignedIn -> when {
                    profileError != null && profile == null -> EmptyState(
                        t(profileError ?: "profileLoadFailed"), modifier = Modifier.align(Alignment.Center),
                        action = { PrimaryButton(t("profileTryAgain"), { Session.scope.launch { Session.loadProfile() } }) },
                    )
                    profile == null -> LoadingBox(Modifier.align(Alignment.Center))
                    profile?.username.isNullOrBlank() || metadata["legal_version"]?.toString()?.trim('"') != com.liquidbookshelf.app.data.LEGAL_VERSION -> AccountSetupScreen()
                    else -> MainShell()
                }
            }
            ToastHost(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 96.dp))
        }
    }
}

@Composable
private fun MainShell() {
    val holder = rememberSaveableStateHolder()
    val screen = Nav.top
    val showBar = screen is Screen.Home || screen is Screen.Friends || screen is Screen.Inbox || screen is Screen.Settings ||
        (screen is Screen.Profile && screen.username.equals(Session.username, ignoreCase = true))
    BackHandler(enabled = Nav.stack.size > 1) { Nav.back() }
    LaunchedEffect(Unit) { runCatching { Social.refreshBadge() } }
    Box(Modifier.fillMaxSize()) {
        CompositionLocalProvider(LocalBottomBarSpace provides if (showBar) 96.dp else 0.dp) {
            // Keeps scroll position and other saved state of the pages underneath while another page is open.
            holder.SaveableStateProvider("${Nav.stack.size}:$screen") {
                when (screen) {
                    Screen.Home -> LibraryScreen()
                    Screen.Friends -> FriendsScreen()
                    Screen.Inbox -> InboxScreen()
                    Screen.Settings -> SettingsScreen()
                    Screen.Account -> AccountScreen()
                    is Screen.Profile -> ProfileScreen(screen.username)
                    is Screen.BookDetail -> BookDetailScreen(screen.bookId)
                    is Screen.ExternalBook -> ExternalBookScreen(screen.draft)
                    is Screen.EditBook -> EditBookScreen(screen.bookId, screen.prefill)
                    is Screen.Share -> ShareScreen(screen.bookIds, screen.friendId)
                    is Screen.FriendLibrary -> FriendLibraryScreen(screen.friendId, screen.name)
                    is Screen.Feedback -> FeedbackScreen(screen.kind)
                }
            }
        }
        if (showBar) TabBar(screen, Modifier.align(Alignment.BottomCenter))
    }
}

@Composable
private fun TabBar(current: Screen, modifier: Modifier) {
    val colors = palette
    val haptic = LocalHapticFeedback.current
    val badge by SocialBadge.count.collectAsState()
    fun open(screen: Screen) { haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove); Nav.go(screen) }
    Box(modifier.navigationBarsPadding().padding(start = 12.dp, end = 12.dp, bottom = 10.dp).widthIn(max = 520.dp)) {
        Row(
            Modifier.fillMaxWidth().height(64.dp).clip(CircleShape).background(colors.bar).border(1.dp, colors.barBorder, CircleShape),
            horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically,
        ) {
            Tab(Icons.Filled.Home, t("navHome"), current is Screen.Home) { open(Screen.Home) }
            Tab(Icons.Filled.People, t("socialFriends"), current is Screen.Friends) { open(Screen.Friends) }
            Box(Modifier.size(60.dp))
            Tab(Icons.Filled.Notifications, t("socialInbox"), current is Screen.Inbox, badge) { open(Screen.Inbox) }
            Column(
                Modifier.size(60.dp, 54.dp).clip(CircleShape).clickable {
                    open(if (Session.username.isBlank()) Screen.Account else Screen.Profile(Session.username))
                },
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
            ) {
                val mine = current is Screen.Profile || current is Screen.Settings
                OwnAvatar(if (mine) Modifier.border(2.dp, colors.accent, CircleShape) else Modifier, 24.dp)
                Text(t("navYou"), color = if (mine) colors.text else colors.muted, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
        }
        Box(
            Modifier.align(Alignment.TopCenter).offset(y = (-18).dp).size(58.dp).clip(CircleShape).background(colors.bar)
                .padding(5.dp).clip(CircleShape).background(colors.primary).clickable { open(Screen.EditBook()) },
            contentAlignment = Alignment.Center,
        ) { Icon(Icons.Filled.Add, t("addBook"), tint = colors.onPrimary) }
    }
}

@Composable
private fun Tab(icon: ImageVector, label: String, selected: Boolean, badge: Int = 0, onClick: () -> Unit) {
    val colors = palette
    val tint = if (selected) colors.text else colors.muted
    Column(
        // Grows with the label: "Arkadaşlar" is wider than 60 dp.
        Modifier.widthIn(min = 60.dp).height(54.dp).clip(CircleShape).clickable(onClick = onClick).padding(horizontal = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Box {
            Icon(icon, null, tint = tint, modifier = Modifier.size(24.dp))
            if (badge > 0) Text(
                if (badge > 9) "9+" else badge.toString(),
                Modifier.align(Alignment.TopEnd).offset(x = 9.dp, y = (-5).dp).clip(CircleShape).background(Color(0xFFC4554A)).padding(horizontal = 5.dp),
                color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold,
            )
        }
        Text(label, color = tint, fontSize = 11.sp, fontWeight = FontWeight.Bold, maxLines = 1)
    }
}
