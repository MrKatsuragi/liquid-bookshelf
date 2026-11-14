package com.liquidbookshelf.app.ui

import android.content.Context
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import android.app.Activity
import androidx.compose.ui.text.font.FontFamily
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.json
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer

/** Colours copied from the website's light and dark themes (see docs/contract-feed-profile-design.md section 5). */
data class Palette(
    val dark: Boolean,
    val bg: Color, val text: Color, val muted: Color,
    val panel: Color, val header: Color, val hairline: Color,
    val bar: Color, val barBorder: Color,
    val control: Color, val controlBorder: Color, val controlText: Color,
    val accent: Color,
    val primary: Color, val onPrimary: Color,
    val softBg: Color, val softBorder: Color, val softText: Color,
    val ghost: Color,
    val danger: Color, val dangerBg: Color, val dangerAccent: Color,
    val readBg: Color, val readFg: Color, val unreadBg: Color, val unreadFg: Color,
    val borrowedBg: Color, val borrowedFg: Color, val lentBg: Color, val lentFg: Color,
    val mediaBg: Color, val mediaFg: Color, val tagBg: Color, val tagFg: Color,
    val success: Color,
)

val LightPalette = Palette(
    dark = false,
    bg = Color(0xFFE3EAE7), text = Color(0xFF182433), muted = Color(0xFF60737B),
    panel = Color(0xFFEEF2ED), header = Color(0xFFE8E3D4), hairline = Color(0x1F182433),
    bar = Color(0xFFF2F5F3), barBorder = Color(0x24132838),
    control = Color(0xFFE9EFEC), controlBorder = Color(0x1F132838), controlText = Color(0xFF152838),
    accent = Color(0xFF527B74),
    primary = Color(0xFF132838), onPrimary = Color.White,
    softBg = Color(0xFFEEF3F0), softBorder = Color(0xFFB7C9C8), softText = Color(0xFF244452),
    ghost = Color(0x1A132838),
    danger = Color(0xFF9A3324), dangerBg = Color(0x1F9A3324), dangerAccent = Color(0xFFC4554A),
    readBg = Color(0xFFD3F5DC), readFg = Color(0xFF08642C), unreadBg = Color(0xFFFBE0F5), unreadFg = Color(0xFF8F1F78),
    borrowedBg = Color(0xFFFFF1C8), borrowedFg = Color(0xFF6B4D00), lentBg = Color(0xFFE2F8F1), lentFg = Color(0xFF0B6150),
    mediaBg = Color(0xFFEFE6D6), mediaFg = Color(0xFF6A4E2A), tagBg = Color(0xFFE8F0FF), tagFg = Color(0xFF244C82),
    success = Color(0xFF2F8A5C),
)

val DarkPalette = Palette(
    dark = true,
    bg = Color(0xFF171B1F), text = Color(0xFFEDF3F4), muted = Color(0xFFA9BCBF),
    panel = Color(0xFF22343B), header = Color(0xFF354E59), hairline = Color(0x1FEDF3F4),
    bar = Color(0xFF1E242A), barBorder = Color(0x1FEBF6F8),
    control = Color(0xFF2B353B), controlBorder = Color(0x1AEBF6F8), controlText = Color(0xFFEEF4F5),
    accent = Color(0xFF9DBDB0),
    primary = Color(0xFFCDDCE0), onPrimary = Color(0xFF142027),
    softBg = Color(0xFF30434C), softBorder = Color(0xFF52686E), softText = Color(0xFFE3EEEE),
    ghost = Color(0x14FFFFFF),
    danger = Color(0xFFF4A690), dangerBg = Color(0x42AA3E28), dangerAccent = Color(0xFFE07A6E),
    readBg = Color(0x383EBA60), readFg = Color(0xFF8EE6A3), unreadBg = Color(0x3DD640BE), unreadFg = Color(0xFFF59AE3),
    borrowedBg = Color(0x33DBB256), borrowedFg = Color(0xFFF4D389), lentBg = Color(0x3350B99E), lentFg = Color(0xFF91EAD4),
    mediaBg = Color(0xFF4A4234), mediaFg = Color(0xFFECDCC0), tagBg = Color(0x337FA0CF), tagFg = Color(0xFFC1D7FF),
    success = Color(0xFF5FC08A),
)

val LocalPalette = staticCompositionLocalOf { DarkPalette }

/** Current colours: `palette.text`, `palette.panel`, ... */
val palette: Palette @Composable get() = LocalPalette.current

/** Serif used for book titles and big headings, like Georgia on the website. */
val Display = FontFamily.Serif

@Composable
fun LiquidTheme(content: @Composable () -> Unit) {
    val preference by Session.theme.collectAsState()
    val dark = when (preference) { "light" -> false; "dark" -> true; else -> isSystemInDarkTheme() }
    val colors = if (dark) DarkPalette else LightPalette
    // Status and navigation bar icons follow the app's own theme, not the phone's.
    val view = LocalView.current
    SideEffect {
        val window = (view.context as? Activity)?.window ?: return@SideEffect
        WindowCompat.getInsetsController(window, view).apply { isAppearanceLightStatusBars = !dark; isAppearanceLightNavigationBars = !dark }
    }
    val scheme = (if (dark) darkColorScheme() else lightColorScheme()).copy(
        primary = colors.primary, onPrimary = colors.onPrimary,
        secondary = colors.accent, tertiary = colors.accent,
        background = colors.bg, onBackground = colors.text,
        surface = colors.panel, onSurface = colors.text,
        surfaceVariant = colors.control, onSurfaceVariant = colors.muted,
        surfaceContainer = colors.panel, surfaceContainerHigh = colors.panel, surfaceContainerHighest = colors.control,
        surfaceContainerLow = colors.panel, surfaceContainerLowest = colors.bg,
        outline = colors.softBorder, outlineVariant = colors.hairline,
        error = colors.dangerAccent, onError = Color.White,
    )
    CompositionLocalProvider(LocalPalette provides colors) { MaterialTheme(colorScheme = scheme, content = content) }
}

/** The website's translations (assets/i18n.json, generated by android/tools/gen-strings.mjs). */
object I18n {
    private var all: Map<String, Map<String, String>> = emptyMap()

    fun load(context: Context) {
        val text = context.assets.open("i18n.json").bufferedReader().use { it.readText() }
        val strings = MapSerializer(String.serializer(), String.serializer())
        all = json.decodeFromString(MapSerializer(String.serializer(), strings), text)
    }

    /** Same lookup as the website: chosen language, then English, then the key itself. */
    fun text(language: String, key: String, vararg args: Pair<String, Any?>): String {
        var value = all[language]?.get(key) ?: all["en"]?.get(key) ?: key
        for ((name, replacement) in args) value = value.replace("{$name}", replacement.toString())
        return value
    }
}

/** Translated text for use inside composables; recomposes when the language changes. */
@Composable
fun t(key: String, vararg args: Pair<String, Any?>): String {
    val language by Session.language.collectAsState()
    return I18n.text(language, key, *args)
}

/** Translated text outside composables (toasts raised from coroutines, for example). */
fun tr(key: String, vararg args: Pair<String, Any?>): String = I18n.text(Session.language.value, key, *args)
