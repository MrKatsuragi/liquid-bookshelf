// Colours, the glass and room surfaces, the Material theme, and the translation lookup (t / tr).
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
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.dp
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
    /** Page gradient (top-left to bottom-right) and the translucent glass surface, as on the website. */
    val bgMid: Color, val bgEnd: Color, val glass: Color, val glassBorder: Color, val glassShine: Color, val skeleton: Color,
    /** Measured on the live site: page glows, form field fill, Suggested badge, feed card edge. */
    val glowA: Color, val glowB: Color, val field: Color, val sugBg: Color, val sugFg: Color, val sugBorder: Color, val feedBorder: Color,
    /** Cards inside the teal panels (Friends, Inbox, book page), their edge, quiet text and the green 'Shared' word. */
    val room: Color, val roomEdge: Color, val roomMuted: Color, val shared: Color,
    /** The website's light blue link colour (.account-menu-profile links). */
    val link: Color,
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
    bgMid = Color(0xFFDAE4E1), bgEnd = Color(0xFFE2E4E6), glass = Color(0xB3F7FAF8), glassBorder = Color(0x1F132838),
    glassShine = Color(0x80FFFFFF), skeleton = Color(0x14132838),
    glowA = Color(0x73FFFFFF), glowB = Color(0x386FC4D2), field = Color(0x12132838), sugBg = Color(0xFFE9E2F0), sugFg = Color(0xFF674B7A),
    sugBorder = Color(0xFFD6C7E0), feedBorder = Color(0x1F132838),
    room = Color(0xFFF7FAF8), roomEdge = Color(0xFFD1DFD8), roomMuted = Color(0xFF657C77), shared = Color(0xFF2F7D5F),
    link = Color(0xFF1F6F8A),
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
    bgMid = Color(0xFF20262B), bgEnd = Color(0xFF181D22), glass = Color(0xA8252C32), glassBorder = Color(0x24EBF6F8),
    glassShine = Color(0x14FFFFFF), skeleton = Color(0x14FFFFFF),
    glowA = Color(0x38718289), glowB = Color(0x33527780), field = Color(0x6B101418), sugBg = Color(0xFF42374E), sugFg = Color(0xFFE2D2EF),
    sugBorder = Color(0xFF625071), feedBorder = Color(0x2E9DBDB0),
    room = Color(0xFF2B4146), roomEdge = Color(0xFF425758), roomMuted = Color(0xFFB7CBC5), shared = Color(0xFF9FE0C4),
    link = Color(0xFF8DD8EA),
)

val LocalPalette = staticCompositionLocalOf { DarkPalette }

/** Current colours: `palette.text`, `palette.panel`, ... */
val palette: Palette @Composable get() = LocalPalette.current

/** The website's page background: a soft diagonal gradient. */
val Palette.pageBrush: Brush get() = Brush.linearGradient(listOf(bg, bgMid, bgEnd))

/**
 * The website's glass surface: translucent fill with a faint top shine and a hairline edge.
 * Use for cards and bars; `tint` swaps the fill (e.g. `palette.panel` for the teal panels).
 */
@Composable
fun Modifier.glass(shape: Shape = RoundedCornerShape(14.dp), tint: Color? = null): Modifier {
    val colors = palette
    return clip(shape)
        .background(tint ?: colors.glass)
        // The 1 px light line along the top edge that the website draws as an inset shadow.
        .drawBehind { drawLine(colors.glassShine, Offset(size.height.coerceAtMost(14.dp.toPx()), 1f), Offset(size.width - size.height.coerceAtMost(14.dp.toPx()), 1f), 1.dp.toPx()) }
        .border(.8.dp, colors.glassBorder, shape)
}

/** Dips a control while it is pressed, like the website (buttons 0.96, cards 0.985). */
@Composable
fun Modifier.pressScale(source: InteractionSource, to: Float = .96f): Modifier {
    val pressed by source.collectIsPressedAsState()
    val scale by animateFloatAsState(if (pressed) to else 1f, tween(110), label = "press")
    return graphicsLayer { scaleX = scale; scaleY = scale }
}

/** A card inside a teal panel page: the website's lighter teal surface with its soft edge. */
@Composable
fun Modifier.roomCard(shape: Shape = RoundedCornerShape(16.dp)): Modifier {
    val colors = palette
    return clip(shape).background(colors.room).border(.8.dp, colors.roomEdge, shape)
}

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
