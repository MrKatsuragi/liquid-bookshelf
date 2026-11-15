// Top of the UI: which page shows (sign-in, setup or app), the navigation stack, swipeable tabs and the tab bar.
package com.liquidbookshelf.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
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
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import com.liquidbookshelf.app.ui.library.LibraryUi
import kotlinx.coroutines.flow.drop
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.remember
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
import com.liquidbookshelf.app.ui.auth.AccountEmailScreen
import com.liquidbookshelf.app.ui.auth.AccountPasswordScreen
import com.liquidbookshelf.app.ui.auth.AccountPictureScreen
import com.liquidbookshelf.app.ui.auth.AccountScreen
import com.liquidbookshelf.app.ui.auth.LegalScreen
import com.liquidbookshelf.app.ui.auth.AccountSetupScreen
import com.liquidbookshelf.app.ui.auth.AuthScreen
import com.liquidbookshelf.app.ui.auth.SettingsScreen
import com.liquidbookshelf.app.ui.feed.FeedbackScreen
import com.liquidbookshelf.app.ui.feed.ProfileEditor
import com.liquidbookshelf.app.ui.feed.ProfileScreen
import com.liquidbookshelf.app.ui.feed.ReaderProfile
import com.liquidbookshelf.app.ui.library.BookDetailScreen
import com.liquidbookshelf.app.ui.library.EditBookScreen
import com.liquidbookshelf.app.ui.library.ExternalBookScreen
import com.liquidbookshelf.app.ui.library.HomeSkeleton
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
    /** Account sub-pages, like the website's Account views: picture, email, password. */
    data object AccountPicture : Screen
    data object AccountEmail : Screen
    data object AccountPassword : Screen
    /** `kind` is "terms" or "privacy"; shown inside the app. */
    data class Legal(val kind: String) : Screen
    /** The own profile's editor: banner, bio, favourites, who can see it. */
    data class ProfileEdit(val profile: ReaderProfile) : Screen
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
    /** `stack[0]` is the tab shown in the swipe pager (Home, Friends, Inbox, own Profile); pushed pages follow it. */
    val stack = mutableStateListOf<Screen>(Screen.Home)
    val top: Screen get() = stack.last()

    fun isTab(screen: Screen) = screen is Screen.Home || screen is Screen.Friends || screen is Screen.Inbox ||
        (screen is Screen.Profile && Session.username.isNotBlank() && screen.username.equals(Session.username, ignoreCase = true))

    /** Tab pages replace the stack (closing pushed pages); everything else is pushed. */
    fun go(screen: Screen) {
        if (isTab(screen)) {
            stack.clear(); stack.add(if (screen is Screen.Profile) Screen.Profile(Session.username) else screen)
        } else if (top != screen) stack.add(screen)
    }

    /** Pops a pushed page, else returns from another tab to Home; false when already on Home (the system then leaves the app). */
    fun back(): Boolean {
        if (stack.size > 1) { stack.removeAt(stack.lastIndex); return true }
        if (stack[0] is Screen.Home) return false
        stack[0] = Screen.Home
        return true
    }

    fun reset() { stack.clear(); stack.add(Screen.Home) }

    /** Settings and the pages opened from it form one window: X closes all of them, back steps to the previous one. */
    fun inSettings(screen: Screen) = screen is Screen.Settings || screen is Screen.Account || screen is Screen.AccountPicture ||
        screen is Screen.AccountEmail || screen is Screen.AccountPassword || screen is Screen.Legal || screen is Screen.Feedback

    /** True when the page on top was opened from another Settings page, so it gets a back button. */
    val settingsBack: Boolean get() = stack.size >= 2 && inSettings(top) && inSettings(stack[stack.size - 2])

    fun closeSettings() {
        if (!inSettings(top)) { back(); return }
        while (stack.size > 1 && inSettings(top)) stack.removeAt(stack.lastIndex)
        if (inSettings(stack[0])) reset()
    }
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
        val colors = palette
        Box(Modifier.fillMaxSize().background(colors.pageBrush).drawBehind {
            // The two soft glows near the top corners of the website's page.
            val reach = 352.dp.toPx()
            drawRect(Brush.radialGradient(listOf(colors.glowA, Color.Transparent), Offset(size.width * .14f, size.height * .08f), reach))
            drawRect(Brush.radialGradient(listOf(colors.glowB, Color.Transparent), Offset(size.width * .88f, size.height * .10f), reach))
        }) {
            when (auth) {
                AuthState.Loading -> HomeSkeleton()
                AuthState.SignedOut -> AuthScreen()
                is AuthState.SignedIn -> when {
                    profileError != null && profile == null -> EmptyState(
                        t(profileError ?: "profileLoadFailed"), modifier = Modifier.align(Alignment.Center),
                        action = { PrimaryButton(t("profileTryAgain"), { Session.scope.launch { Session.loadProfile() } }) },
                    )
                    profile == null -> HomeSkeleton()
                    profile?.username.isNullOrBlank() || !Session.legalAccepted(metadata) -> AccountSetupScreen()
                    else -> MainShell()
                }
            }
            ToastHost(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 96.dp))
        }
    }
}

/** The swipeable tabs, in bar order. Own Profile only exists once the reader has a username. */
private fun tabList(): List<Screen> = buildList {
    add(Screen.Home); add(Screen.Friends); add(Screen.Inbox)
    if (Session.username.isNotBlank()) add(Screen.Profile(Session.username))
}

@Composable
private fun MainShell() {
    val holder = rememberSaveableStateHolder()
    val tabs = tabList()
    val tabIndex = tabs.indexOf(Nav.stack[0]).coerceAtLeast(0)
    // Lives here, not in the pager, so the selected tab survives while a pushed page covers the tabs.
    val pager = rememberPagerState(tabIndex) { tabs.size }
    val showBar = Nav.stack.size == 1
    BackHandler(enabled = Nav.stack.size > 1 || Nav.stack[0] !is Screen.Home) { Nav.back() }
    LaunchedEffect(Unit) { runCatching { Social.refreshBadge() } }
    Box(Modifier.fillMaxSize()) {
        CompositionLocalProvider(LocalBottomBarSpace provides if (showBar) 96.dp else 0.dp) {
          Box(Modifier.fillMaxSize()) {
            // Pushed pages fade and slide a little: forward when opening, back when leaving. Tabs move in the pager instead.
            val pushed = if (Nav.stack.size > 1) Nav.top else null
            AnimatedContent(
                Nav.stack.size to pushed, Modifier.fillMaxSize(), label = "page",
                transitionSpec = {
                    val direction = targetState.first.compareTo(initialState.first)
                    (fadeIn(tween(220)) + slideInHorizontally(tween(260)) { direction * it / 12 }) togetherWith
                        (fadeOut(tween(120)) + slideOutHorizontally(tween(200)) { -direction * it / 16 })
                },
            ) { (depth, shown) ->
                // Keeps scroll position and other saved state of the pages underneath while another page is open.
                holder.SaveableStateProvider(if (shown == null) "tabs" else "$depth:$shown") {
                    when (shown) {
                        null -> TabPager(pager, tabs, tabIndex)
                        Screen.Home, Screen.Friends, Screen.Inbox -> Unit // tabs are never pushed (Nav.go)
                        Screen.Settings -> SettingsScreen()
                        Screen.Account -> AccountScreen()
                        Screen.AccountPicture -> AccountPictureScreen()
                        Screen.AccountEmail -> AccountEmailScreen()
                        Screen.AccountPassword -> AccountPasswordScreen()
                        is Screen.Legal -> LegalScreen(shown.kind)
                        is Screen.ProfileEdit -> ProfileEditor(shown.profile)
                        is Screen.Profile -> ProfileScreen(shown.username)
                        is Screen.BookDetail -> BookDetailScreen(shown.bookId)
                        is Screen.ExternalBook -> ExternalBookScreen(shown.draft)
                        is Screen.EditBook -> EditBookScreen(shown.bookId, shown.prefill)
                        is Screen.Share -> ShareScreen(shown.bookIds, shown.friendId)
                        is Screen.FriendLibrary -> FriendLibraryScreen(shown.friendId, shown.name)
                        is Screen.Feedback -> FeedbackScreen(shown.kind)
                    }
                }
            }
          }
        }
        if (showBar) TabBar(tabs.getOrNull(pager.currentPage) ?: Nav.stack[0], Modifier.align(Alignment.BottomCenter))
    }
}

/** Instagram-style tabs: the page follows the finger and snaps to a neighbour; no wrap-around, no overscroll at the ends. */
@Composable
private fun TabPager(pager: PagerState, tabs: List<Screen>, tabIndex: Int) {
    var first by remember { mutableStateOf(true) }
    // Nav -> pager (tab tap, Nav.go from anywhere): jump when coming back from a pushed page, animate otherwise.
    LaunchedEffect(tabIndex) {
        if (pager.currentPage != tabIndex || pager.currentPageOffsetFraction != 0f) {
            if (first) pager.scrollToPage(tabIndex) else pager.animateScrollToPage(tabIndex)
        }
        first = false
    }
    // Pager -> Nav once a swipe has settled; the first value is the restored page, not a swipe.
    LaunchedEffect(pager, tabs) {
        snapshotFlow { pager.settledPage }.drop(1).collect { page ->
            val tab = tabs.getOrNull(page)
            if (tab != null && Nav.stack.size == 1 && Nav.stack[0] != tab) Nav.stack[0] = tab
        }
    }
    HorizontalPager(
        pager, Modifier.fillMaxSize(),
        beyondViewportPageCount = 1,
        // Bulk selection on Home owns horizontal gestures until it ends.
        userScrollEnabled = !(LibraryUi.selecting && pager.currentPage == 0),
        key = { tabs[it].toString() },
        overscrollEffect = null,
    ) { page ->
        when (val tab = tabs[page]) {
            Screen.Home -> LibraryScreen()
            Screen.Friends -> FriendsScreen()
            Screen.Inbox -> InboxScreen()
            is Screen.Profile -> ProfileScreen(tab.username)
            else -> Unit
        }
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
            Modifier.fillMaxWidth().height(64.dp).clip(CircleShape).background(colors.bar).border(.8.dp, colors.barBorder, CircleShape).padding(horizontal = 6.dp),
            horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically,
        ) {
            Tab(Lucide.House, t("navHome"), current is Screen.Home) { open(Screen.Home) }
            Tab(Lucide.Users, t("socialFriends"), current is Screen.Friends) { open(Screen.Friends) }
            Box(Modifier.size(60.dp))
            Tab(Lucide.Bell, t("socialInbox"), current is Screen.Inbox, badge) { open(Screen.Inbox) }
            Column(
                Modifier.size(60.dp, 54.dp).clip(CircleShape).clickable {
                    open(if (Session.username.isBlank()) Screen.Account else Screen.Profile(Session.username))
                },
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp, Alignment.CenterVertically),
            ) {
                val mine = current is Screen.Profile
                OwnAvatar(if (mine) Modifier.border(2.dp, colors.accent, CircleShape) else Modifier, 24.dp)
                Text(t("navYou"), color = if (mine) colors.text else colors.muted, fontSize = 11.sp, lineHeight = 12.sp, fontWeight = FontWeight.Bold)
            }
        }
        Box(
            Modifier.align(Alignment.TopCenter).offset(y = (-27).dp).size(68.dp).clip(CircleShape).background(colors.bar)
                .padding(5.dp).clip(CircleShape).background(colors.primary).clickable { open(Screen.EditBook()) },
            contentAlignment = Alignment.Center,
        ) { Icon(Lucide.Plus, t("addBook"), tint = colors.onPrimary) }
    }
}

@Composable
private fun Tab(icon: ImageVector, label: String, selected: Boolean, badge: Int = 0, onClick: () -> Unit) {
    val colors = palette
    val tint = if (selected) colors.text else colors.muted
    Column(
        // Grows with the label: "Arkadaşlar" is wider than 60 dp.
        Modifier.widthIn(min = 60.dp).height(54.dp).clip(CircleShape).clickable(onClick = onClick).padding(horizontal = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp, Alignment.CenterVertically),
    ) {
        Box {
            Icon(icon, null, tint = tint, modifier = Modifier.size(22.dp))
            if (badge > 0) Text(
                if (badge > 9) "9+" else badge.toString(),
                Modifier.align(Alignment.TopEnd).offset(x = 9.dp, y = (-5).dp).clip(CircleShape).background(Color(0xFFC4554A)).padding(horizontal = 5.dp),
                color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold,
            )
        }
        Text(label, color = tint, fontSize = 11.sp, lineHeight = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1)
    }
}
