package com.liquidbookshelf.app.ui.auth

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.GhostButton
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.OwnAvatar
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
import io.github.jan.supabase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Account page: username, picture, email, password. */
@Composable
fun AccountScreen() {
    val scope = rememberCoroutineScope()
    val profile by Session.profile.collectAsState()
    val saved = profile?.username.orEmpty()
    var username by remember(saved) { mutableStateOf(saved) }
    var takenName by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var panel by remember { mutableStateOf<String?>(null) }
    val checked = usernameStatus(username, saved)
    val status = if (takenName != null && takenName.equals(username.trim(), ignoreCase = true)) NameStatus.Taken else checked
    val dirty = username.trim() != saved

    ScreenScaffold(t("accountSettings")) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), Arrangement.spacedBy(12.dp)) {
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    OwnAvatar(size = 56.dp)
                    Column(Modifier.weight(1f)) {
                        Text(saved.ifBlank { t("readerFallback") }, color = palette.text, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Text(Session.email.ifBlank { t("notSignedIn") }, color = palette.muted, fontSize = 14.sp)
                    }
                }
                if (saved.isNotBlank()) SoftButton(t("viewProfile"), { Nav.go(Screen.Profile(saved)) }, Modifier.fillMaxWidth().padding(top = 12.dp))
            }
            Panel {
                Text(t("accountProfileSection"), color = palette.text, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                UsernameField(username, { username = it }, status, Modifier.fillMaxWidth().padding(top = 10.dp))
                if (dirty) Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    GhostButton(t("cancel"), { username = saved }, Modifier.weight(1f))
                    PrimaryButton(t("saveChanges"), {
                        val name = username.trim()
                        busy = true
                        scope.launch {
                            try {
                                Session.patchProfile(buildJsonObject { put("username", name) })
                                Toasts.show(tr("profileSaved"), ToastKind.Success)
                            } catch (e: CancellationException) { throw e } catch (e: Exception) {
                                if (isUsernameTaken(e)) { takenName = name; Toasts.show(tr("usernameTaken"), ToastKind.Error) } else Toasts.error(e)
                            } finally { busy = false }
                        }
                    }, Modifier.weight(1f), enabled = status == NameStatus.Available, busy = busy)
                }
            }
            PictureSection()
            Panel {
                Text(t("accountSignInSection"), color = palette.text, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                NavRow(t("email"), Session.email) { panel = if (panel == "email") null else "email" }
                if (panel == "email") EmailPanel { panel = null }
                NavRow(t("changePassword"), null) { panel = if (panel == "password") null else "password" }
                if (panel == "password") PasswordPanel { panel = null }
            }
            Text(APP_VERSION_LABEL, color = palette.muted, fontSize = 13.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp))
        }
    }
}

@Composable
private fun NavRow(title: String, value: String?, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable(onClick = onClick).padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(title, color = palette.text, fontWeight = FontWeight.SemiBold)
        if (value != null) Text(value, Modifier.weight(1f), color = palette.muted, fontSize = 14.sp, maxLines = 1, textAlign = TextAlign.End)
        else Row(Modifier.weight(1f)) {}
        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = palette.muted)
    }
}

@Composable
private fun EmailPanel(onClose: () -> Unit) {
    val scope = rememberCoroutineScope()
    var newEmail by remember { mutableStateOf("") }
    var confirming by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    Column(Modifier.padding(bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(t("emailChangeExplanation"), color = palette.muted, fontSize = 14.sp)
        LbTextField(Session.email, {}, t("currentEmail"), Modifier.fillMaxWidth(), readOnly = true)
        LbTextField(newEmail, { newEmail = it; confirming = false }, t("newEmail"), Modifier.fillMaxWidth(), placeholder = "name@example.com", keyboardType = KeyboardType.Email)
        if (confirming) Text(t("emailChangeConfirmation"), color = palette.text, fontWeight = FontWeight.SemiBold)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            GhostButton(t("back"), onClose, Modifier.weight(1f))
            PrimaryButton(t(if (confirming) "confirmEmailChange" else "continue"), {
                val address = newEmail.trim().lowercase()
                if (address.isEmpty() || address == Session.email.lowercase()) { Toasts.show(tr("enterDifferentEmail"), ToastKind.Error); return@PrimaryButton }
                if (!confirming) { confirming = true; return@PrimaryButton }
                busy = true
                scope.launch {
                    try {
                        supabase.auth.updateUser(redirectUrl = SITE_CONFIRM) { email = address }
                        Toasts.show(tr("emailChangeSubmitted"), ToastKind.Success)
                        onClose()
                    } catch (e: CancellationException) { throw e } catch (e: Exception) { Toasts.error(e) } finally { busy = false }
                }
            }, Modifier.weight(1f), enabled = newEmail.isNotBlank(), busy = busy)
        }
    }
}

@Composable
private fun PasswordPanel(onClose: () -> Unit) {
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
                onClose()
            } finally { busy = false }
        }
    }
    Column(Modifier.padding(bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(t("currentPasswordHint"), color = palette.muted, fontSize = 14.sp)
        LbTextField(current, { current = it }, t("currentPassword"), Modifier.fillMaxWidth(), password = true)
        LbTextField(new, { new = it }, t("newPassword"), Modifier.fillMaxWidth(), password = true)
        LbTextField(confirm, { confirm = it }, t("confirmPassword"), Modifier.fillMaxWidth(), password = true)
        error?.let { Text(it, color = palette.dangerAccent) }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            GhostButton(t("back"), onClose, Modifier.weight(1f))
            PrimaryButton(t("saveChanges"), ::submit, Modifier.weight(1f), enabled = current.isNotEmpty(), busy = busy)
        }
    }
}
