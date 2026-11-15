// Account pages of Settings, laid out like the website's Account view: identity, username, picture, email, password.
package com.liquidbookshelf.app.ui.auth

import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.GhostButton
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.Lucide
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.OwnAvatar
import com.liquidbookshelf.app.ui.PanelDivider
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.ScreenScaffold
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import com.liquidbookshelf.app.ui.feed.ProfileDetails
import com.liquidbookshelf.app.ui.feed.ProfileDetailsFields
import com.liquidbookshelf.app.ui.feed.ReaderProfile
import com.liquidbookshelf.app.ui.feed.fetchReaderProfile
import com.liquidbookshelf.app.ui.feed.profileEdits
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.produceState
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.auth.providers.Google
import androidx.compose.foundation.Image
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.res.painterResource
import com.liquidbookshelf.app.R
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** A page of the Settings window: back to the previous Settings page when there is one, X closes the whole window. */
@Composable
fun SettingsPage(title: String, content: @Composable ColumnScope.() -> Unit) {
    val back = Nav.settingsBack
    ScreenScaffold(title, onBack = { Nav.back() }, panel = true, showBack = back, onClose = { Nav.closeSettings() }, content = content)
}

/** Scrolling body of a Settings page with the website's 16 dp side gutter. */
@Composable
fun SettingsBody(content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), Arrangement.spacedBy(12.dp), content = content)

/** .account-list: a rounded outline holding rows separated by faint lines. */
@Composable
private fun AccountList(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().border(.8.dp, palette.text.copy(alpha = .12f), RoundedCornerShape(14.dp)), content = content)
}

/** .account-row: 54 dp, optional icon, bold label, value at the right, chevron when it opens a page. */
@Composable
private fun AccountRow(
    label: String, icon: ImageVector? = null, divider: Boolean = false, onClick: (() -> Unit)? = null,
    leading: (@Composable () -> Unit)? = null, value: @Composable RowScope.() -> Unit = {},
) {
    if (divider) Box(Modifier.fillMaxWidth().height(.8.dp).background(palette.text.copy(alpha = .09f)))
    val source = remember { MutableInteractionSource() }
    Row(
        Modifier.fillMaxWidth().heightIn(min = 54.dp)
            .then(if (onClick != null) Modifier.clickable(source, LocalIndication.current, onClick = onClick) else Modifier)
            .padding(horizontal = 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (icon != null) Icon(icon, null, Modifier.size(18.dp), tint = palette.text)
        leading?.invoke()
        Text(label, color = palette.text, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 1)
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.End), verticalAlignment = Alignment.CenterVertically, content = value)
        if (onClick != null) Icon(Lucide.ChevronRight, null, Modifier.size(18.dp), tint = palette.text)
    }
}

@Composable
private fun RowValue(text: String) =
    Text(text, color = palette.text.copy(alpha = .72f), fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.End)

/** Account: picture with a camera badge, username edited in place, picture, email and password pages. */
@Composable
fun AccountScreen() {
    val scope = rememberCoroutineScope()
    val profile by Session.profile.collectAsState()
    val saved = profile?.username.orEmpty()
    var username by remember(saved) { mutableStateOf(saved) }
    var takenName by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    val status = usernameStatus(username, saved, takenName)
    val dirty = username.trim() != saved
    // Your own profile page as the profile page shows it; reloaded after each save and on Cancel.
    val edits by profileEdits.collectAsState()
    var detailsReset by remember { mutableIntStateOf(0) }
    val ownProfile by produceState<ReaderProfile?>(null, saved, edits) {
        value = if (saved.isBlank()) null else runCatching { fetchReaderProfile(saved) }.getOrNull()?.takeIf { it.access == "self" }
    }
    val details = remember(ownProfile, detailsReset) { ownProfile?.let { ProfileDetails(it) } }

    SettingsPage(t("profileAndAccount")) {
        SettingsBody {
            // .account-identity: 64 dp picture (tap to change it), name and email.
            Row(Modifier.padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Box(Modifier.clickable { Nav.go(Screen.AccountPicture) }) {
                    OwnAvatar(size = 64.dp)
                    Box(
                        Modifier.align(Alignment.BottomEnd).offset(x = 2.dp, y = 2.dp).size(24.dp).clip(CircleShape)
                            .background(Color(0xFF527B74)).border(1.6.dp, palette.panel, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) { Icon(Lucide.Camera, t("changeProfilePicture"), Modifier.size(13.dp), tint = Color.White) }
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(saved.ifBlank { t("readerFallback") }, color = palette.text, fontWeight = FontWeight.Bold, fontSize = 19.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(Session.email, color = palette.text.copy(alpha = .72f), fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            if (saved.isNotBlank()) SoftButton(t("viewProfile"), { Nav.go(Screen.Profile(saved)) }, Modifier.fillMaxWidth(), icon = Lucide.UserRound)
            PanelDivider(Modifier.padding(top = 4.dp))

            SectionTitle(t("accountProfileSection"))
            AccountList {
                AccountRow(t("username")) {
                    BasicTextField(
                        username, { username = it }, Modifier.fillMaxWidth(), singleLine = true,
                        keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, capitalization = KeyboardCapitalization.None),
                        textStyle = TextStyle(color = palette.text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.End),
                        cursorBrush = SolidColor(palette.accent),
                    )
                }
                AccountRow(t("accountPicture"), divider = true, onClick = { Nav.go(Screen.AccountPicture) }) { OwnAvatar(size = 32.dp) }
            }
            if (dirty) {
                val note = when (status) {
                    NameStatus.Available -> t("usernameAvailable") to palette.success
                    NameStatus.Taken -> t("usernameTaken") to palette.dangerAccent
                    NameStatus.Invalid -> t("usernameRules") to palette.dangerAccent
                    NameStatus.Unavailable -> t("usernameAvailabilityUnavailable") to palette.dangerAccent
                    NameStatus.Idle, NameStatus.Checking -> null
                }
                note?.let { (text, color) -> Text(text, color = color, fontSize = 13.sp) }
            }

            // The profile page fields (banner, bio, favourites, who can see it), saved with the username below.
            details?.let { ProfileDetailsFields(it, busy) }

            if (dirty || details?.dirty == true) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                GhostButton(t("cancel"), { username = saved; detailsReset++ }, Modifier.weight(1f))
                PrimaryButton(t("saveChanges"), {
                    val name = username.trim()
                    busy = true
                    scope.launch {
                        try {
                            // Username first: the profile details are looked up by it.
                            if (dirty) Session.patchProfile(buildJsonObject { put("username", name) })
                            if (details?.dirty == true && !details.save()) return@launch
                            Toasts.show(tr("profileSaved"), ToastKind.Success)
                        } catch (e: CancellationException) { throw e } catch (e: Exception) {
                            if (isUsernameTaken(e)) { takenName = name; Toasts.show(tr("usernameTaken"), ToastKind.Error) } else Toasts.error(e)
                        } finally { busy = false }
                    }
                }, Modifier.weight(1f), enabled = !dirty || status == NameStatus.Available, busy = busy, icon = Lucide.Check)
            }

            SectionTitle(t("accountSignInSection"))
            AccountList {
                AccountRow(t("email"), Lucide.Mail, onClick = { Nav.go(Screen.AccountEmail) }) { RowValue(Session.email) }
                AccountRow(t("password"), Lucide.LockKeyhole, divider = true, onClick = { Nav.go(Screen.AccountPassword) }) { RowValue(t("changePassword")) }
                GoogleRow()
            }
            PanelDivider(Modifier.padding(top = 8.dp))
            Text(APP_VERSION_LABEL, color = palette.muted, fontSize = 12.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
        }
    }
}

/**
 * Google in the Sign-in list, like the website: Connected / Not connected and a Connect or Disconnect button.
 * Connecting opens Google in the browser and comes back through liquidbookshelf://login (MainActivity).
 * Disconnect only works while another sign-in method remains, so nobody locks themselves out.
 */
@Composable
private fun GoogleRow() {
    val scope = rememberCoroutineScope()
    var identities by remember { mutableStateOf(supabase.auth.currentUserOrNull()?.identities.orEmpty()) }
    var busy by remember { mutableStateOf(false) }
    // Every session update (including the return from Google) refreshes the list; one server read on open.
    LaunchedEffect(Unit) { supabase.auth.sessionStatus.collect { identities = supabase.auth.currentUserOrNull()?.identities.orEmpty() } }
    LaunchedEffect(Unit) { runCatching { supabase.auth.retrieveUserForCurrentSession(updateSession = true) } }
    val google = identities.firstOrNull { it.provider == "google" }
    AccountRow(
        "Google", divider = true,
        leading = { Image(painterResource(R.drawable.google_icon), null, Modifier.size(18.dp).clip(CircleShape)) },
    ) {
        Text(t(if (google != null) "connected" else "notConnected"), color = palette.text.copy(alpha = .72f), fontSize = 14.sp, maxLines = 1)
        val shape = RoundedCornerShape(9.dp)
        Text(
            t(if (google != null) "disconnect" else "connect"), color = palette.softText, fontSize = 13.sp, fontWeight = FontWeight.Bold,
            modifier = Modifier.clip(shape).background(if (google != null) palette.ghost else palette.softBg).border(.8.dp, palette.softBorder, shape)
                .clickable(enabled = !busy) {
                    busy = true
                    scope.launch {
                        try {
                            if (google == null) supabase.auth.linkIdentity(Google)
                            else if (identities.size <= 1) Toasts.show(tr("cannotDisconnectOnlyMethod"), ToastKind.Error)
                            else {
                                supabase.auth.unlinkIdentity(google.identityId ?: error("Google identity has no id"))
                                identities = supabase.auth.currentUserOrNull()?.identities.orEmpty()
                            }
                        } catch (e: CancellationException) { throw e } catch (e: Exception) {
                            Toasts.show(tr(if (google == null) "oauthCouldNotConnect" else "oauthCouldNotDisconnect"), ToastKind.Error)
                        } finally { busy = false }
                    }
                }
                .padding(horizontal = 12.dp, vertical = 8.dp),
        )
    }
}

/** Back and the page's main action side by side, like .profile-child-actions. */
@Composable
internal fun ChildActions(primary: String, enabled: Boolean, busy: Boolean, icon: ImageVector? = null, onPrimary: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        GhostButton(t("back"), { Nav.back() }, Modifier.weight(1f), icon = Lucide.ChevronLeft)
        PrimaryButton(primary, onPrimary, Modifier.weight(1f), enabled = enabled, busy = busy, icon = icon)
    }
}

@Composable
fun AccountEmailScreen() {
    val scope = rememberCoroutineScope()
    var newEmail by remember { mutableStateOf("") }
    var confirming by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    SettingsPage(t("changeEmailAddress")) {
        SettingsBody {
            Text(t("emailChangeExplanation"), color = palette.muted, fontSize = 14.sp)
            LbTextField(Session.email, {}, t("currentEmail"), Modifier.fillMaxWidth(), readOnly = true)
            LbTextField(newEmail, { newEmail = it; confirming = false }, t("newEmail"), Modifier.fillMaxWidth(), placeholder = "name@example.com", keyboardType = KeyboardType.Email)
            if (confirming) Text(t("emailChangeConfirmation"), color = palette.text, fontWeight = FontWeight.SemiBold)
            ChildActions(t(if (confirming) "confirmEmailChange" else "continue"), newEmail.isNotBlank(), busy) {
                val address = newEmail.trim().lowercase()
                if (address.isEmpty() || address == Session.email.lowercase()) { Toasts.show(tr("enterDifferentEmail"), ToastKind.Error); return@ChildActions }
                if (!confirming) { confirming = true; return@ChildActions }
                busy = true
                scope.launch {
                    try {
                        supabase.auth.updateUser(redirectUrl = SITE_CONFIRM) { email = address }
                        Toasts.show(tr("emailChangeSubmitted"), ToastKind.Success)
                        Nav.back()
                    } catch (e: CancellationException) { throw e } catch (e: Exception) { Toasts.error(e) } finally { busy = false }
                }
            }
        }
    }
}

@Composable
fun AccountPasswordScreen() {
    val scope = rememberCoroutineScope()
    var current by remember { mutableStateOf("") }
    var new by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    fun submit() {
        if (busy) return
        error = when {
            new.length < 8 -> tr("passwordRules")
            new != confirm -> tr("passwordsMustMatch")
            else -> null
        }
        if (error != null) return
        busy = true
        scope.launch {
            try {
                try { Session.signInWithEmail(Session.email, current) } catch (e: CancellationException) { throw e } catch (e: Exception) {
                    error = tr("currentPasswordIncorrect"); return@launch
                }
                try { supabase.auth.updateUser { password = new } } catch (e: CancellationException) { throw e } catch (e: Exception) {
                    error = tr("passwordChangeFailed"); Toasts.error(e); return@launch
                }
                Toasts.show(tr("passwordChanged"), ToastKind.Success)
                Nav.back()
            } finally { busy = false }
        }
    }
    SettingsPage(t("changePassword")) {
        SettingsBody {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                LbTextField(current, { current = it }, t("currentPassword"), Modifier.fillMaxWidth(), password = true)
                Text(t("currentPasswordHint"), color = palette.muted, fontSize = 13.sp)
            }
            LbTextField(new, { new = it }, t("newPassword"), Modifier.fillMaxWidth(), password = true)
            LbTextField(confirm, { confirm = it }, t("confirmPassword"), Modifier.fillMaxWidth(), password = true)
            error?.let { Text(it, color = palette.dangerAccent) }
            ChildActions(t("changePassword"), current.isNotEmpty(), busy, onPrimary = ::submit)
        }
    }
}
