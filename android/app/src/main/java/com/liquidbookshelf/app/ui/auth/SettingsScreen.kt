package com.liquidbookshelf.app.ui.auth

import com.liquidbookshelf.app.ui.Lucide
import androidx.compose.foundation.background
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import com.liquidbookshelf.app.ui.LocalBottomBarSpace
import com.liquidbookshelf.app.ui.pressScale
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
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.OwnAvatar
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.ScreenScaffold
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
private fun Hairline() = Box(Modifier.fillMaxWidth().height(.8.dp).background(palette.text.copy(alpha = .12f)))

@Composable
private fun SectionTitle(text: String) {
    Text(text.uppercase(), color = palette.muted, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.4.sp, modifier = Modifier.padding(top = 14.dp, bottom = 2.dp))
}

/** Flat 56 dp row: icon, bold label, optional control at the right end. Tappable when [onClick] is set. */
@Composable
private fun SettingsRow(title: String, icon: ImageVector?, danger: Boolean = false, onClick: (() -> Unit)? = null, trailing: @Composable RowScope.() -> Unit = {}) {
    val source = remember { MutableInteractionSource() }
    val color = if (danger) palette.danger else palette.text
    Row(
        Modifier.fillMaxWidth().heightIn(min = 56.dp)
            .then(if (onClick != null) Modifier.pressScale(source, .985f).clickable(source, LocalIndication.current, onClick = onClick) else Modifier),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (icon != null) Icon(icon, null, Modifier.size(20.dp), tint = color)
        Text(title, Modifier.weight(1f), color = color, fontSize = 17.sp, fontWeight = FontWeight.Bold)
        trailing()
    }
}

@Composable
private fun Chevron() = Icon(Lucide.ChevronRight, null, Modifier.size(20.dp), tint = palette.muted)

/** Three icon buttons in one pill: light, dark, system. */
@Composable
private fun ThemeSegment(theme: String, onPick: (String) -> Unit) {
    Row(Modifier.clip(RoundedCornerShape(999.dp)).border(.8.dp, palette.text.copy(alpha = .12f), RoundedCornerShape(999.dp)).padding(2.dp)) {
        listOf("light" to Lucide.Sun, "dark" to Lucide.Moon, "system" to Lucide.Monitor).forEach { (choice, icon) ->
            val on = theme == choice
            Box(
                Modifier.size(44.dp, 36.dp).clip(RoundedCornerShape(999.dp)).background(if (on) palette.primary else Color.Transparent).clickable { onPick(choice) },
                contentAlignment = Alignment.Center,
            ) { Icon(icon, t(choice), Modifier.size(18.dp), tint = if (on) palette.onPrimary else palette.muted) }
        }
    }
}

@Composable
private fun LanguageDropdown(selected: String, onPick: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    val options = listOf("en" to "English", "tr" to "Türkçe", "de" to "Deutsch")
    Box {
        Row(
            Modifier.height(40.dp).clip(RoundedCornerShape(10.dp)).background(palette.text.copy(alpha = .08f)).clickable { open = true }.padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Text(options.firstOrNull { it.first == selected }?.second ?: "English", color = palette.text, fontSize = 16.sp, fontWeight = FontWeight.Bold)
            Icon(Lucide.ChevronDown, null, Modifier.size(16.dp), tint = palette.text)
        }
        DropdownMenu(
            open, { open = false }, shape = RoundedCornerShape(14.dp), containerColor = palette.bar, border = BorderStroke(1.dp, palette.barBorder),
        ) {
            options.forEach { (code, label) ->
                DropdownMenuItem(
                    text = { Text(label, color = palette.text, fontSize = 15.sp, fontWeight = FontWeight.Bold) },
                    onClick = { open = false; onPick(code) },
                    modifier = Modifier.heightIn(min = 48.dp),
                )
            }
        }
    }
}

/** Page: identity, account, appearance, language, country, export, feedback, legal, sign out. */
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

    ScreenScaffold(t("settingsTitle"), onBack = { Nav.back() }, panel = true) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp + LocalBottomBarSpace.current)) {
            Row(Modifier.padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                OwnAvatar(size = 72.dp)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(username.ifBlank { t("profile") }, color = palette.text, fontWeight = FontWeight.Bold, fontSize = 18.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(Session.email, color = palette.muted, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (username.isNotBlank()) Text(
                        t("viewProfile"), color = palette.link, fontWeight = FontWeight.Bold, fontSize = 14.sp,
                        modifier = Modifier.clickable { Nav.go(Screen.Profile(username)) }.padding(vertical = 4.dp),
                    )
                }
            }
            Hairline()
            SectionTitle(t("settingsTitle"))
            SettingsRow(t("accountSettings"), Lucide.UserRound, onClick = { Nav.go(Screen.Account) }) { Chevron() }
            SettingsRow(t("appearance"), Lucide.Palette) {
                ThemeSegment(theme) { choice ->
                    scope.launch {
                        try { Session.saveTheme(choice) } catch (e: CancellationException) { throw e } catch (e: Exception) {
                            Toasts.show(tr("themeSaveFailed"), ToastKind.Error)
                        }
                    }
                }
            }
            SettingsRow(t("language"), Lucide.Globe2) {
                LanguageDropdown(language) { code ->
                    scope.launch {
                        try {
                            Session.patchProfile(buildJsonObject {
                                put("app_language", code)
                                if (profile?.languageInitializedAt == null) put("language_initialized_at", nowIso())
                            })
                        } catch (e: CancellationException) { throw e } catch (e: Exception) { Toasts.error(e) }
                    }
                }
            }
            SettingsRow(t("countryRegion"), Lucide.Globe2, onClick = { picker = true }) {
                Text(
                    profile?.countryCode?.takeIf { it.isNotBlank() }?.let { countryName(it, language) } ?: t("countryUnset"),
                    color = palette.muted, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 160.dp),
                )
                Chevron()
            }
            SettingsRow(t("exportLibrary"), Lucide.Download, onClick = { exportLibrary(context) })
            Hairline()
            SectionTitle(t("feedbackMenuLabel"))
            SettingsRow(t("feedbackMenuBug"), Lucide.Bug, onClick = { Nav.go(Screen.Feedback("bugs")) }) { Chevron() }
            SettingsRow(t("feedbackMenuIdea"), Lucide.Lightbulb, onClick = { Nav.go(Screen.Feedback("ideas")) }) { Chevron() }
            Hairline()
            SectionTitle(t("legalMenuLabel"))
            SettingsRow(t("termsOfService"), Lucide.FileText, onClick = { openUrl(context, Config.SITE + "/terms") }) { Chevron() }
            SettingsRow(t("privacyPolicy"), Lucide.Shield, onClick = { openUrl(context, Config.SITE + "/privacy") }) { Chevron() }
            Hairline()
            SettingsRow(t("signOut"), Lucide.LogOut, danger = true, onClick = { confirmOut = true })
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
                        if (code == current) Icon(Lucide.Check, null, tint = palette.success)
                    }
                }
            }
        }
    }
}
