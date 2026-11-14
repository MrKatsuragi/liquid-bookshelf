package com.liquidbookshelf.app.ui.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.Config
import com.liquidbookshelf.app.data.LEGAL_VERSION
import com.liquidbookshelf.app.data.Profile
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.Display
import com.liquidbookshelf.app.ui.GhostButton
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.ScreenScaffold
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import io.github.jan.supabase.postgrest.from
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** True for a duplicate-username failure of a profiles write (Postgres 23505 / unique index). */
fun isUsernameTaken(e: Throwable): Boolean =
    Regex("23505|profiles_username_ci_key|duplicate|unique", RegexOption.IGNORE_CASE).containsMatchIn(e.message.orEmpty())

/** After sign-in: choose a username (Google-style accounts) and/or accept the Terms, then the app opens. */
@Composable
fun AccountSetupScreen() {
    val profile by Session.profile.collectAsState()
    val metadata by Session.metadata.collectAsState()
    val legalPending = (metadata["legal_version"]?.toString()?.trim('"') ?: "") != LEGAL_VERSION
    val usernamePending = profile != null && profile?.username.isNullOrBlank()
    var username by rememberSaveable { mutableStateOf("") }
    var agreed by rememberSaveable { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var takenName by remember { mutableStateOf<String?>(null) }
    val checked = usernameStatus(username)
    val status = if (takenName != null && takenName.equals(username.trim(), ignoreCase = true)) NameStatus.Taken else checked
    val scope = rememberCoroutineScope()

    fun save() {
        if (busy) return
        val name = username.trim()
        error = when {
            usernamePending && !validUsername(name) -> tr("usernameRules")
            usernamePending && status == NameStatus.Taken -> tr("usernameTaken")
            legalPending && usernamePending && !agreed -> tr("legalAcceptFirst")
            else -> null
        }
        if (error != null) return
        busy = true
        scope.launch {
            try {
                if (usernamePending) {
                    supabase.from("profiles").upsert(buildJsonObject { put("user_id", Session.userId.orEmpty()); put("username", name) }) { select() }
                        .decodeSingle<Profile>()
                }
                if (legalPending) {
                    Session.updateMetadata(buildJsonObject {
                        if (usernamePending) put("username", name)
                        put("legal_version", LEGAL_VERSION); put("legal_accepted_at", nowIso())
                    })
                }
                Session.loadProfile()
            } catch (e: CancellationException) { throw e } catch (e: Exception) {
                if (isUsernameTaken(e)) { takenName = name; error = tr("usernameTaken") }
                else Toasts.error(e)
            } finally { busy = false }
        }
    }

    ScreenScaffold(t(if (usernamePending) "usernameSetupTitle" else "legalPromptTitle"), onBack = null) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), Arrangement.spacedBy(14.dp)) {
            if (usernamePending) {
                Text(t("usernameSetupTitle"), color = palette.text, fontFamily = Display, fontSize = 24.sp, fontWeight = FontWeight.Bold)
                Text(t("usernameSetupBody"), color = palette.muted)
                UsernameField(username, { username = it }, status, Modifier.fillMaxWidth(), imeAction = ImeAction.Done, onImeAction = ::save)
                if (legalPending) LegalAgreeRow(agreed, { agreed = it })
            } else {
                Text(t("legalPromptBody"), color = palette.text)
                val context = LocalContext.current
                LinkButton(t("termsOfService"), { openUrl(context, Config.SITE + "/terms") })
                LinkButton(t("privacyPolicy"), { openUrl(context, Config.SITE + "/privacy") })
            }
            error?.let { Text(it, color = palette.dangerAccent) }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                GhostButton(t("signOut"), { scope.launch { try { Session.signOut() } catch (e: Exception) { Toasts.error(e) } } }, Modifier.weight(1f))
                PrimaryButton(t(if (usernamePending) "continue" else "legalAccept"), ::save, Modifier.weight(1f), busy = busy)
            }
        }
    }
}
