// Sign-in state, the reader's profile row, user metadata, and the language and theme of the app.
package com.liquidbookshelf.app.data

import kotlinx.coroutines.CancellationException
import android.content.Context
import android.content.SharedPreferences
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.auth.providers.builtin.Email
import io.github.jan.supabase.auth.status.SessionStatus
import io.github.jan.supabase.auth.user.UserSession
import io.github.jan.supabase.postgrest.from
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import java.util.Locale

sealed interface AuthState {
    data object Loading : AuthState
    data object SignedOut : AuthState
    data class SignedIn(val userId: String, val email: String) : AuthState
}

const val LEGAL_VERSION = "2026-11-05"
val DEFAULT_AVATARS = listOf("male-1", "male-2", "male-3", "male-4", "female-1", "female-2", "female-3", "female-4")

/** Who is signed in, their `profiles` row, and the language and theme the whole app renders with. */
object Session {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    val auth = MutableStateFlow<AuthState>(AuthState.Loading)
    val profile = MutableStateFlow<Profile?>(null)
    /** Translation key of the profile load error, or null. */
    val profileError = MutableStateFlow<String?>(null)
    /** Supabase Auth `user_metadata` of the signed-in user. */
    val metadata = MutableStateFlow(JsonObject(emptyMap()))
    val language = MutableStateFlow("en")
    val theme = MutableStateFlow("system")
    lateinit var prefs: SharedPreferences
        private set

    val userId: String? get() = (auth.value as? AuthState.SignedIn)?.userId
    val email: String get() = (auth.value as? AuthState.SignedIn)?.email.orEmpty()
    val username: String get() = profile.value?.username.orEmpty()
    fun meta(key: String): String? = metadata.value[key]?.let { runCatching { it.jsonPrimitive.content }.getOrNull() }
    /** True when this user metadata records the current Terms version (pass the collected state so screens recompose). */
    fun legalAccepted(metadata: JsonObject): Boolean =
        metadata["legal_version"]?.let { runCatching { it.jsonPrimitive.content }.getOrNull() } == LEGAL_VERSION

    fun init(context: Context) {
        prefs = context.getSharedPreferences("liquid-bookshelf", Context.MODE_PRIVATE)
        val device = Locale.getDefault().language.takeIf { it == "tr" || it == "de" } ?: "en"
        language.value = prefs.getString("language", null) ?: device
        theme.value = prefs.getString("theme", null) ?: "system"
        scope.launch {
            supabase.auth.sessionStatus.collect { status ->
                when (status) {
                    is SessionStatus.Authenticated -> {
                        val user = status.session.user
                        metadata.value = user?.userMetadata ?: JsonObject(emptyMap())
                        val previous = userId
                        if (user != null && user.id != previous) {
                            auth.value = AuthState.SignedIn(user.id, user.email.orEmpty())
                            (meta("themePreference") ?: meta("theme_preference"))?.let { applyTheme(it) }
                            launch { loadProfile() }
                            launch { Library.refresh() }
                        } else if (user != null) {
                            auth.value = AuthState.SignedIn(user.id, user.email.orEmpty())
                        }
                    }
                    is SessionStatus.NotAuthenticated -> {
                        auth.value = AuthState.SignedOut
                        profile.value = null
                        profileError.value = null
                        metadata.value = JsonObject(emptyMap())
                        Library.clear()
                    }
                    else -> Unit
                }
            }
        }
    }

    suspend fun signInWithEmail(email: String, password: String) {
        supabase.auth.signInWith(Email) { this.email = email; this.password = password }
    }

    /** The website accepted the password, but its session could not be used here (an app problem, not a wrong password). */
    class UsernameSessionError(cause: Throwable) : Exception("Username sign-in session could not be used", cause)

    /**
     * Usernames are resolved by the website (it needs the server key); it answers with a normal session.
     * A wrong password is an ApiError 401 from the website; anything that fails after that is UsernameSessionError.
     */
    suspend fun signInWithUsername(username: String, password: String) {
        val answer = SiteApi.post("/api/auth/username-login", buildJsonObject {
            put("username", username); put("password", password)
        })
        try {
            val raw = answer.jsonObject.getValue("session").jsonObject
            // The whole session, user included; if the user object doesn't fit the Kotlin model, fetch it separately.
            val session = runCatching { json.decodeFromJsonElement(UserSession.serializer(), raw) }
                .getOrElse { json.decodeFromJsonElement(UserSession.serializer(), JsonObject(raw - "user")) }
            supabase.auth.importSession(session)
            if (session.user == null) supabase.auth.retrieveUserForCurrentSession(updateSession = true)
        } catch (e: CancellationException) { throw e } catch (e: Exception) {
            // Class name only: the message of a parsing error can contain the tokens.
            android.util.Log.w("Session", "username session import failed: ${e::class.java.simpleName}")
            throw UsernameSessionError(e)
        }
    }

    suspend fun signOut() {
        supabase.auth.signOut()
    }

    suspend fun updateMetadata(values: JsonObject) {
        supabase.auth.updateUser { data = values }
        metadata.value = JsonObject(metadata.value + values)
    }

    suspend fun loadProfile() {
        val uid = userId ?: return
        try {
            var row = supabase.from("profiles").select { filter { eq("user_id", uid) } }.decodeSingleOrNull<Profile>()
            if (row == null) {
                row = supabase.from("profiles").upsert(buildJsonObject {
                    put("user_id", uid)
                    put("username", meta("username").orEmpty())
                    put("profile_avatar_id", meta("profileAvatarId") ?: meta("profile_avatar_id") ?: DEFAULT_AVATARS.random())
                    put("app_language", language.value)
                }) { select() }.decodeSingle<Profile>()
            }
            if (prefs.getBoolean("languagePicked", false) && row.appLanguage != language.value) {
                // The language picked on the sign-in screen wins once, like on the website.
                row = patchProfileRow(uid, buildJsonObject { put("app_language", language.value) })
            } else applyLanguage(row.appLanguage)
            prefs.edit().remove("languagePicked").apply()
            profile.value = row
            profileError.value = null
        } catch (error: Exception) {
            if (profile.value == null) profileError.value = "profileLoadFailed"
        }
    }

    private suspend fun patchProfileRow(uid: String, patch: JsonObject): Profile =
        supabase.from("profiles").update(patch) { filter { eq("user_id", uid) }; select() }.decodeSingle<Profile>()

    /** Updates the given `profiles` columns and publishes the fresh row. Throws on failure. */
    suspend fun patchProfile(patch: JsonObject): Profile {
        val row = patchProfileRow(userId ?: error("Not signed in"), patch)
        profile.value = row
        applyLanguage(row.appLanguage)
        return row
    }

    /** `pickedBeforeSignIn` marks a choice made on the sign-in screen so it is written to the profile later. */
    fun applyLanguage(code: String, pickedBeforeSignIn: Boolean = false) {
        val normal = if (code in listOf("en", "tr", "de")) code else "en"
        language.value = normal
        val edit = prefs.edit().putString("language", normal)
        if (pickedBeforeSignIn) edit.putBoolean("languagePicked", true)
        edit.apply()
    }

    fun applyTheme(preference: String) {
        val normal = if (preference in listOf("light", "dark", "system")) preference else "system"
        theme.value = normal
        prefs.edit().putString("theme", normal).apply()
    }

    /** Theme is shared with the website through the same user-metadata key. */
    suspend fun saveTheme(preference: String) {
        applyTheme(preference)
        updateMetadata(buildJsonObject { put("themePreference", theme.value) })
    }
}
