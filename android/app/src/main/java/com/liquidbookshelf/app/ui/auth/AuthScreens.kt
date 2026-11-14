package com.liquidbookshelf.app.ui.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoStories
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.ApiError
import com.liquidbookshelf.app.data.DEFAULT_AVATARS
import com.liquidbookshelf.app.data.LEGAL_VERSION
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.Display
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.ScreenScaffold
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.friendlyError
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.auth.providers.builtin.Email
import io.github.jan.supabase.exceptions.RestException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

private fun loginKey(e: Throwable): String = when (e) {
    is ApiError -> when (e.status) { 401 -> "loginWrong"; 429 -> "loginTooMany"; else -> "loginUnavailable" }
    is RestException -> when { e.statusCode == 429 -> "loginTooMany"; e.statusCode >= 500 -> "loginUnavailable"; else -> "loginWrong" }
    else -> "loginUnavailable"
}

/** Shown while signed out: Sign In (default), Create Account, Forgot password. */
@Composable
fun AuthScreen() {
    var mode by rememberSaveable { mutableStateOf("signin") }
    var carry by rememberSaveable { mutableStateOf("") }
    val language by Session.language.collectAsState()
    ScreenScaffold(t("profileHome"), onBack = null) {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
            Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally,
        ) {
            Icon(Icons.Filled.AutoStories, null, Modifier.size(48.dp), tint = palette.accent)
            Text(t("privateLibraryCopy"), color = palette.text, fontFamily = Display, fontSize = 22.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
            LanguageChips(language, { Session.applyLanguage(it, pickedBeforeSignIn = true) })
            fun go(next: String, value: String) { carry = value; mode = next }
            when (mode) {
                "signup" -> SignUpForm(carry, ::go)
                "forgot" -> ForgotForm(carry, ::go)
                else -> SignInForm(carry, ::go)
            }
        }
    }
}

@Composable
private fun SignInForm(initial: String, go: (String, String) -> Unit) {
    var identifier by rememberSaveable { mutableStateOf(initial) }
    var password by rememberSaveable { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var pending by remember { mutableStateOf(false) }
    val passwordFocus = remember { FocusRequester() }
    val scope = rememberCoroutineScope()

    fun submit() {
        if (pending) return
        val id = identifier.trim()
        if (id.isEmpty()) { error = tr("enterUsernameOrEmail"); return }
        if (password.isEmpty()) { error = tr("enterPassword"); passwordFocus.requestFocus(); return }
        pending = true; error = null
        scope.launch {
            try {
                if ("@" in id) Session.signInWithEmail(id, password) else Session.signInWithUsername(id, password)
                Toasts.show(tr("signedIn"), ToastKind.Success)
            } catch (e: CancellationException) { throw e } catch (e: Exception) {
                error = tr(loginKey(e))
            } finally { pending = false }
        }
    }

    Text(t("welcomeBack"), color = palette.text, fontFamily = Display, fontSize = 26.sp, fontWeight = FontWeight.Bold)
    Text(t("privateLibraryDescription"), color = palette.muted, textAlign = TextAlign.Center)
    LbTextField(
        identifier, { identifier = it }, t("usernameOrEmail"), Modifier.fillMaxWidth(),
        keyboardType = KeyboardType.Email, imeAction = ImeAction.Next,
        onImeAction = { if (password.isEmpty()) { error = null; passwordFocus.requestFocus() } else submit() },
    )
    LbTextField(
        password, { password = it }, t("password"), Modifier.fillMaxWidth().focusRequester(passwordFocus),
        password = true, imeAction = ImeAction.Done, onImeAction = ::submit,
    )
    error?.let { Text(it, color = palette.dangerAccent, modifier = Modifier.fillMaxWidth()) }
    PrimaryButton(t("signIn"), ::submit, Modifier.fillMaxWidth(), busy = pending)
    LinkButton(t("forgotPassword"), { go("forgot", identifier.trim()) })
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(t("dontHaveAccount"), color = palette.muted)
        LinkButton(t("createAccount"), { go("signup", identifier.trim()) })
    }
}

@Composable
private fun SignUpForm(initial: String, go: (String, String) -> Unit) {
    var username by rememberSaveable { mutableStateOf(if ("@" in initial) "" else initial) }
    var email by rememberSaveable { mutableStateOf(if ("@" in initial) initial else "") }
    var password by rememberSaveable { mutableStateOf("") }
    var confirm by rememberSaveable { mutableStateOf("") }
    var agreed by rememberSaveable { mutableStateOf(false) }
    var tried by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var sent by rememberSaveable { mutableStateOf(false) }
    var takenName by remember { mutableStateOf<String?>(null) }
    val checked = usernameStatus(username)
    val status = if (takenName != null && takenName.equals(username.trim(), ignoreCase = true)) NameStatus.Taken else checked
    val scope = rememberCoroutineScope()

    fun submit() {
        if (busy) return
        tried = true
        val name = username.trim(); val mail = email.trim()
        val problem = when {
            name.isEmpty() -> "chooseUsername"
            !validUsername(name) -> "usernameRules"
            !EMAIL_RE.matches(mail) -> "validEmail"
            else -> null
        }
        if (problem != null) { Toasts.show(tr(problem), ToastKind.Error); return }
        busy = true
        scope.launch {
            try {
                fun fail(key: String) = Toasts.show(tr(key), ToastKind.Error)
                if (status != NameStatus.Available) {
                    when (checkUsername(name)) {
                        NameStatus.Available -> Unit
                        NameStatus.Taken -> { takenName = name; fail("usernameTaken"); return@launch }
                        NameStatus.Invalid -> { fail("usernameRules"); return@launch }
                        else -> { fail("usernameAvailabilityUnavailable"); return@launch }
                    }
                }
                if (password.isEmpty()) { fail("enterSignupFields"); return@launch }
                if (!agreed) { fail("legalAcceptFirst"); return@launch }
                if (password != confirm) { fail("passwordsMustMatch"); return@launch }
                val user = supabase.auth.signUpWith(Email, redirectUrl = SITE_CONFIRM) {
                    this.email = mail
                    this.password = password
                    data = buildJsonObject {
                        put("username", name)
                        put("profileAvatarId", DEFAULT_AVATARS.random())
                        put("themePreference", Session.theme.value)
                        put("appLanguage", Session.language.value)
                        put("legal_version", LEGAL_VERSION)
                        put("legal_accepted_at", nowIso())
                    }
                }
                if (user != null && user.identities.isNullOrEmpty()) {
                    Toasts.show(tr("emailAlreadyRegistered"), ToastKind.Error)
                } else sent = true
            } catch (e: CancellationException) { throw e } catch (e: Exception) {
                val taken = Regex("duplicate|unique|profiles_username_ci_key|already exists", RegexOption.IGNORE_CASE).containsMatchIn(e.message.orEmpty())
                if (taken) takenName = name
                Toasts.show(tr(if (taken) "usernameTaken" else "signupFailed"), ToastKind.Error)
            } finally { busy = false }
        }
    }

    if (sent) {
        Text(t("accountCreated"), color = palette.text, textAlign = TextAlign.Center)
        SoftButton(t("backToSignIn"), { go("signin", email.trim()) }, Modifier.fillMaxWidth())
        return
    }
    Text(t("createLibrary"), color = palette.text, fontFamily = Display, fontSize = 26.sp, fontWeight = FontWeight.Bold)
    UsernameField(username, { username = it }, status, Modifier.fillMaxWidth(), imeAction = ImeAction.Next)
    LbTextField(
        email, { email = it }, t("email"), Modifier.fillMaxWidth(), keyboardType = KeyboardType.Email, imeAction = ImeAction.Next,
        error = if (tried && !EMAIL_RE.matches(email.trim())) t("validEmail") else null,
    )
    LbTextField(password, { password = it }, t("password"), Modifier.fillMaxWidth(), password = true, imeAction = ImeAction.Next,
        error = if (tried && password.isEmpty()) t("enterSignupFields") else null)
    LbTextField(confirm, { confirm = it }, t("confirmPassword"), Modifier.fillMaxWidth(), password = true, imeAction = ImeAction.Done, onImeAction = ::submit,
        error = if (tried && confirm != password) t("passwordsMustMatch") else null)
    LegalAgreeRow(agreed, { agreed = it }, if (tried && !agreed) t("legalAcceptFirst") else null)
    PrimaryButton(t("createAccount"), ::submit, Modifier.fillMaxWidth(), busy = busy)
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(t("alreadyHaveAccount"), color = palette.muted)
        LinkButton(t("signIn"), { go("signin", email.trim().ifBlank { username.trim() }) })
    }
}

@Composable
private fun ForgotForm(initial: String, go: (String, String) -> Unit) {
    var email by rememberSaveable { mutableStateOf(if ("@" in initial) initial else "") }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var sent by rememberSaveable { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    fun submit() {
        if (busy) return
        val address = email.trim().lowercase()
        if (!Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$").matches(address)) { error = tr("resetNeedsEmail"); return }
        busy = true; error = null
        scope.launch {
            try {
                supabase.auth.resetPasswordForEmail(address, SITE_CONFIRM)
                sent = true
            } catch (e: CancellationException) { throw e } catch (e: Exception) {
                val status = (e as? RestException)?.statusCode
                when {
                    status == 400 || status == 404 -> sent = true // same answer for unknown accounts
                    status == 429 -> error = tr("resetTooMany")
                    else -> error = friendlyError(e)
                }
            } finally { busy = false }
        }
    }

    Text(t("resetPasswordTitle"), color = palette.text, fontFamily = Display, fontSize = 26.sp, fontWeight = FontWeight.Bold)
    if (sent) {
        Text(t("resetLinkSent"), color = palette.text, textAlign = TextAlign.Center)
    } else {
        Text(t("resetPasswordHint"), color = palette.muted, textAlign = TextAlign.Center)
        LbTextField(email, { email = it }, t("email"), Modifier.fillMaxWidth(), keyboardType = KeyboardType.Email, imeAction = ImeAction.Done, onImeAction = ::submit)
        error?.let { Text(it, color = palette.dangerAccent, modifier = Modifier.fillMaxWidth()) }
        PrimaryButton(t("sendResetLink"), ::submit, Modifier.fillMaxWidth(), busy = busy)
    }
    SoftButton(t("backToSignIn"), { go("signin", email.trim()) }, Modifier.fillMaxWidth())
}
