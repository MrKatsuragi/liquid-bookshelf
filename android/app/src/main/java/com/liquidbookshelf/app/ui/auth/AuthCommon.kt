// Pieces shared by the sign-in and account pages: username checks, Terms checkbox, language chips, links.
package com.liquidbookshelf.app.ui.auth

import com.liquidbookshelf.app.ui.Lucide
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import com.liquidbookshelf.app.R
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.tr
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.auth.providers.Google
import kotlinx.coroutines.launch
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.BuildConfig
import com.liquidbookshelf.app.data.Config
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.ui.LbChip
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

const val SITE_CONFIRM = Config.SITE + "/auth/confirm"
val APP_VERSION_LABEL = "Liquid Bookshelf v" + BuildConfig.VERSION_NAME
/** The app languages, each written in its own language. */
val APP_LANGUAGES = listOf("en" to "English", "tr" to "Türkçe", "de" to "Deutsch")
val EMAIL_RE = Regex("^\\S+@\\S+\\.\\S+$")
private val USERNAME_RE = Regex("^[\\p{L}\\p{N}_.-]+$")

fun validUsername(value: String): Boolean = value.trim().let { it.length in 3..32 && USERNAME_RE.matches(it) }
fun nowIso(): String = java.time.Instant.now().toString()

enum class NameStatus { Idle, Checking, Available, Taken, Invalid, Unavailable }

/** POST /api/auth/username-availability (contract 3.3). */
suspend fun checkUsername(name: String): NameStatus = try {
    val answer = SiteApi.post("/api/auth/username-availability", buildJsonObject { put("username", name.trim()) }).jsonObject
    fun flag(key: String) = answer[key]?.jsonPrimitive?.booleanOrNull == true
    when {
        flag("unavailable") -> NameStatus.Unavailable
        flag("invalid") -> NameStatus.Invalid
        flag("available") -> NameStatus.Available
        else -> NameStatus.Taken
    }
} catch (e: CancellationException) { throw e } catch (e: Exception) { NameStatus.Unavailable }

/**
 * Live status of a username box: 350 ms debounce, no request unless the format is valid. `unchangedFrom` = the saved name;
 * `knownTaken` = a name the server just refused on save, shown as taken without asking again.
 */
@Composable
fun usernameStatus(value: String, unchangedFrom: String? = null, knownTaken: String? = null): NameStatus {
    val name = value.trim()
    var status by remember { mutableStateOf(NameStatus.Idle) }
    LaunchedEffect(name, unchangedFrom) {
        if (name.isEmpty() || (unchangedFrom != null && name.equals(unchangedFrom.trim(), ignoreCase = true))) { status = NameStatus.Idle; return@LaunchedEffect }
        if (!validUsername(name)) { status = NameStatus.Invalid; return@LaunchedEffect }
        status = NameStatus.Checking
        delay(350)
        status = checkUsername(name)
    }
    return if (knownTaken != null && knownTaken.equals(name, ignoreCase = true)) NameStatus.Taken else status
}

@Composable
fun UsernameField(
    value: String, onChange: (String) -> Unit, status: NameStatus, modifier: Modifier = Modifier,
    label: String = t("username"), enabled: Boolean = true, imeAction: ImeAction = ImeAction.Default, onImeAction: (() -> Unit)? = null,
) {
    val error = when (status) {
        NameStatus.Invalid -> t("usernameRules")
        NameStatus.Taken -> t("usernameTaken")
        NameStatus.Unavailable -> t("usernameAvailabilityUnavailable")
        else -> null
    }
    Column(modifier) {
        LbTextField(
            value, onChange, label, error = error, enabled = enabled, imeAction = imeAction, onImeAction = onImeAction, autoCorrect = false,
            trailing = when (status) {
                NameStatus.Checking -> { { CircularProgressIndicator(Modifier.size(18.dp), color = palette.accent, strokeWidth = 2.dp) } }
                NameStatus.Available -> { { Icon(Lucide.Check, t("usernameAvailable"), tint = palette.success) } }
                NameStatus.Taken, NameStatus.Invalid -> { { Icon(Lucide.X, null, tint = palette.dangerAccent) } }
                else -> null
            },
        )
        if (status == NameStatus.Available) Text(t("usernameAvailable"), color = palette.success, fontSize = 13.sp, modifier = Modifier.padding(start = 4.dp, top = 4.dp))
    }
}

/** "I agree to the Terms of Service and the Privacy Policy." with both links opening the text inside the app. */
@Composable
fun LegalAgreeRow(checked: Boolean, onChange: (Boolean) -> Unit, error: String? = null) {
    var reading by remember { mutableStateOf<String?>(null) }
    val link = SpanStyle(color = palette.accent, textDecoration = TextDecoration.Underline, fontWeight = FontWeight.SemiBold)
    val text = buildAnnotatedString {
        append(t("legalAgreePrefix") + " ")
        withLink(LinkAnnotation.Clickable("terms", TextLinkStyles(link)) { reading = "terms" }) { append(t("termsOfService")) }
        append(" " + t("legalAnd") + " ")
        withLink(LinkAnnotation.Clickable("privacy", TextLinkStyles(link)) { reading = "privacy" }) { append(t("privacyPolicy")) }
        append(t("legalAgreeSuffix"))
    }
    Column {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Checkbox(checked, onChange, colors = CheckboxDefaults.colors(checkedColor = palette.primary, checkmarkColor = palette.onPrimary, uncheckedColor = palette.muted))
            Text(text, color = palette.text, fontSize = 14.sp)
        }
        if (error != null) Text(error, color = palette.dangerAccent, fontSize = 13.sp, modifier = Modifier.padding(start = 12.dp))
    }
    reading?.let { LegalDialog(it) { reading = null } }
}

/** "Continue with Google" and an "or" line, above the username and password fields (website: OAuthButtons). */
@Composable
fun GoogleSignIn() {
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    val shape = RoundedCornerShape(10.dp)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 46.dp).clip(shape).background(palette.softBg).border(1.dp, palette.softBorder, shape)
            .clickable(enabled = !busy) {
                busy = true
                scope.launch {
                    // Opens Google in the browser; the app signs in when it comes back (MainActivity.onNewIntent).
                    try { supabase.auth.signInWith(Google) }
                    catch (e: CancellationException) { throw e }
                    catch (e: Exception) { Toasts.show(tr("oauthCouldNotStart"), ToastKind.Error) }
                    finally { busy = false }
                }
            },
        horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
    ) {
        Image(painterResource(R.drawable.google_icon), null, Modifier.size(18.dp).clip(CircleShape))
        Text(t("continueWithGoogle"), color = palette.softText, fontWeight = FontWeight.Bold)
    }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(Modifier.weight(1f).height(1.dp).background(palette.hairline))
        Text(t("or"), color = palette.muted, fontSize = 13.sp)
        Box(Modifier.weight(1f).height(1.dp).background(palette.hairline))
    }
}

@Composable
fun LinkButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    TextButton(onClick, modifier.heightIn(min = 44.dp)) { Text(text, color = palette.accent, fontWeight = FontWeight.Bold) }
}

/** English / Türkçe / Deutsch chips (labels are written in their own language). */
@Composable
fun LanguageChips(selected: String, onPick: (String) -> Unit, modifier: Modifier = Modifier) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        APP_LANGUAGES.forEach { (code, label) -> LbChip(label, selected == code, { onPick(code) }) }
    }
}
