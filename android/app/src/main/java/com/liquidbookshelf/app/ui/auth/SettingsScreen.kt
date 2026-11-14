package com.liquidbookshelf.app.ui.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.liquidbookshelf.app.data.Config
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.ui.ConfirmDialog
import com.liquidbookshelf.app.ui.DangerButton
import com.liquidbookshelf.app.ui.LbChip
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.OwnAvatar
import com.liquidbookshelf.app.ui.Panel
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.ScreenScaffold
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.library.exportLibrary
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.util.Locale

private var countryDetectionTried = false

private fun countryAppLanguage(code: String) = when (code) { "TR" -> "tr"; "DE", "AT", "CH", "LI", "LU", "NL" -> "de"; else -> "en" }

private fun countryName(code: String, language: String): String =
    Locale.Builder().setRegion(code).build().getDisplayCountry(Locale.forLanguageTag(language)).ifBlank { code }

@Composable
private fun SectionTitle(text: String) {
    Text(text.uppercase(), color = palette.muted, fontSize = 12.sp, fontWeight = FontWeight.Black, modifier = Modifier.padding(start = 4.dp, top = 8.dp))
}

@Composable
private fun SettingsRow(title: String, value: String? = null, danger: Boolean = false, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable(onClick = onClick).padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(title, Modifier.weight(1f), color = if (danger) palette.danger else palette.text, fontWeight = FontWeight.SemiBold)
        if (value != null) Text(value, color = palette.muted, fontSize = 14.sp)
        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = palette.muted)
    }
}

/** Tab page: identity, account, appearance, language, country, export, feedback, legal, sign out. */
@Composable
fun SettingsScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val profile by Session.profile.collectAsState()
    val theme by Session.theme.collectAsState()
    val language by Session.language.collectAsState()
    var picker by remember { mutableStateOf(false) }
    var confirmOut by remember { mutableStateOf(false) }
    val username = profile?.username.orEmpty()

    // Once per session: a user who never picked a country gets one from the website's IP lookup.
    LaunchedEffect(profile?.userId) {
        val p = profile ?: return@LaunchedEffect
        if (countryDetectionTried || !p.countryCode.isNullOrBlank() || p.countryInitializedAt != null) return@LaunchedEffect
        countryDetectionTried = true
        try {
            val code = SiteApi.get("/api/country").jsonObject["country"]?.jsonPrimitive?.content?.uppercase()
            if (code != null && Regex("^[A-Z]{2}$").matches(code)) saveCountry(code, initializeLanguage = p.languageInitializedAt == null)
        } catch (e: CancellationException) { throw e } catch (e: Exception) { /* detection is optional */ }
    }

    ScreenScaffold(t("settingsTitle"), onBack = null) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), Arrangement.spacedBy(10.dp)) {
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    OwnAvatar(size = 56.dp)
                    Column(Modifier.weight(1f)) {
                        Text(username.ifBlank { t("profile") }, color = palette.text, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        Text(Session.email, color = palette.muted, fontSize = 14.sp)
                    }
                }
                if (username.isNotBlank()) SoftButton(t("viewProfile"), { Nav.go(Screen.Profile(username)) }, Modifier.fillMaxWidth().padding(top = 12.dp))
            }
            SectionTitle(t("settingsTitle"))
            Panel {
                SettingsRow(t("accountSettings")) { Nav.go(Screen.Account) }
                Text(t("appearance"), color = palette.text, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 8.dp))
                Row(Modifier.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("light", "dark", "system").forEach { choice ->
                        LbChip(t(choice), theme == choice, {
                            scope.launch {
                                try { Session.saveTheme(choice) } catch (e: CancellationException) { throw e } catch (e: Exception) {
                                    Toasts.show(tr("themeSaveFailed"), ToastKind.Error)
                                }
                            }
                        })
                    }
                }
                Text(t("language"), color = palette.text, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 8.dp))
                LanguageChips(language, { code ->
                    scope.launch {
                        try {
                            Session.patchProfile(buildJsonObject {
                                put("app_language", code)
                                if (profile?.languageInitializedAt == null) put("language_initialized_at", nowIso())
                            })
                        } catch (e: CancellationException) { throw e } catch (e: Exception) { Toasts.error(e) }
                    }
                }, Modifier.padding(vertical = 8.dp))
                SettingsRow(t("countryRegion"), profile?.countryCode?.takeIf { it.isNotBlank() }?.let { countryName(it, language) } ?: t("countryUnset")) { picker = true }
                SettingsRow(t("exportLibrary")) { exportLibrary(context) }
            }
            SectionTitle(t("feedbackMenuLabel"))
            Panel {
                SettingsRow(t("feedbackMenuBug")) { Nav.go(Screen.Feedback("bugs")) }
                SettingsRow(t("feedbackMenuIdea")) { Nav.go(Screen.Feedback("ideas")) }
            }
            SectionTitle(t("legalMenuLabel"))
            Panel {
                SettingsRow(t("termsOfService")) { openUrl(context, Config.SITE + "/terms") }
                SettingsRow(t("privacyPolicy")) { openUrl(context, Config.SITE + "/privacy") }
            }
            DangerButton(t("signOut"), { confirmOut = true }, Modifier.fillMaxWidth().padding(top = 8.dp))
        }
    }

    if (picker) CountryPicker(profile?.countryCode, language, onDismiss = { picker = false }) { code ->
        picker = false
        scope.launch {
            try { saveCountry(code, initializeLanguage = false); Toasts.show(tr("countryUpdated"), ToastKind.Success) }
            catch (e: CancellationException) { throw e } catch (e: Exception) { Toasts.show(tr("countrySaveFailed"), ToastKind.Error) }
        }
    }
    if (confirmOut) ConfirmDialog(
        t("confirmSignOut"), confirmLabel = t("yesSignOut"), danger = true, onDismiss = { confirmOut = false },
        onConfirm = {
            scope.launch {
                try { Session.signOut(); Nav.reset() } catch (e: CancellationException) { throw e } catch (e: Exception) { Toasts.error(e) }
            }
        },
    )
}

private suspend fun saveCountry(code: String, initializeLanguage: Boolean) {
    Session.patchProfile(buildJsonObject {
        put("country_code", code)
        put("country_initialized_at", nowIso())
        if (initializeLanguage) { put("app_language", countryAppLanguage(code)); put("language_initialized_at", nowIso()) }
    })
}

@Composable
private fun CountryPicker(current: String?, language: String, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    var query by remember { mutableStateOf("") }
    val all = remember(language) {
        Locale.getISOCountries().filter { it.length == 2 }.map { it to countryName(it, language) }.sortedBy { it.second }
    }
    val shown = remember(query, all) {
        val q = query.trim().lowercase()
        if (q.isEmpty()) all else all.filter { it.first.lowercase() == q || it.second.lowercase().contains(q) }
    }
    Dialog(onDismissRequest = onDismiss) {
        Column(Modifier.fillMaxWidth().heightIn(max = 560.dp).background(palette.panel, androidx.compose.foundation.shape.RoundedCornerShape(20.dp)).padding(16.dp)) {
            Text(t("countryRegion"), color = palette.text, fontWeight = FontWeight.Bold, fontSize = 18.sp)
            LbTextField(query, { query = it }, t("countrySearchPlaceholder"), Modifier.padding(vertical = 10.dp))
            LazyColumn(Modifier.weight(1f, fill = false)) {
                items(shown, key = { it.first }) { (code, name) ->
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable { onPick(code) },
                        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Text(name, Modifier.weight(1f), color = palette.text)
                        Text(code, color = palette.muted, fontSize = 12.sp)
                        if (code == current) Icon(Icons.Filled.Check, null, tint = palette.success)
                    }
                }
            }
        }
    }
}
