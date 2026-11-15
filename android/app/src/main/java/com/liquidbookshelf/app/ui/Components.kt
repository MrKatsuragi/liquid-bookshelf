// Shared building blocks: buttons, chips, badges, text field, page frame, menus, dialogs, toasts, covers, avatars.
package com.liquidbookshelf.app.ui

import androidx.compose.ui.graphics.vector.rememberVectorPainter
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.foundation.Image
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import com.liquidbookshelf.app.data.ApiError
import com.liquidbookshelf.app.data.Book
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.SiteApi
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow

/** Space a screen must leave free at the bottom for the floating tab bar (0 when the bar is hidden). */
val LocalBottomBarSpace = compositionLocalOf { 0.dp }

// ---------- Buttons ----------

@Composable
private fun BaseButton(
    text: String, onClick: () -> Unit, modifier: Modifier, enabled: Boolean, busy: Boolean,
    container: Color, content: Color, border: Color? = null, radius: Dp = 10.dp, icon: ImageVector? = null,
    weight: FontWeight = FontWeight.Bold,
) {
    val source = remember { MutableInteractionSource() }
    Button(
        onClick = onClick, modifier = modifier.pressScale(source).heightIn(min = 46.dp), enabled = enabled && !busy, interactionSource = source,
        shape = RoundedCornerShape(radius), border = border?.let { BorderStroke(1.dp, it) },
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = container, contentColor = content,
            disabledContainerColor = container.copy(alpha = container.alpha * .5f), disabledContentColor = content.copy(alpha = .55f),
        ),
    ) {
        if (busy) { CircularProgressIndicator(Modifier.size(16.dp), color = content, strokeWidth = 2.dp); Spacer(Modifier.width(8.dp)) }
        else if (icon != null) { Icon(icon, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)) }
        Text(text, fontWeight = weight, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** The main action of a screen (dark slab on light, pale slab on dark). */
@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, busy: Boolean = false, icon: ImageVector? = null) =
    BaseButton(text, onClick, modifier, enabled, busy, palette.primary, palette.onPrimary, radius = 8.dp, icon = icon, weight = FontWeight.Black)

/** Secondary action with an outline. */
@Composable
fun SoftButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, busy: Boolean = false, icon: ImageVector? = null) =
    BaseButton(text, onClick, modifier, enabled, busy, palette.softBg, palette.softText, palette.softBorder, icon = icon)

/** Low-emphasis action (Cancel, Back). */
@Composable
fun GhostButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, icon: ImageVector? = null) =
    BaseButton(text, onClick, modifier, enabled, false, palette.ghost, palette.text, icon = icon)

/** Destructive action in brick red (Delete, Sign Out, Discard). */
@Composable
fun DangerButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, busy: Boolean = false, icon: ImageVector? = null) =
    BaseButton(text, onClick, modifier, enabled, busy, palette.dangerBg, palette.danger, palette.dangerAccent.copy(alpha = .35f), icon = icon)

/** Square glass icon button (top-bar actions, close, previous/next), like the quiet slate controls on the website. */
@Composable
fun GlassIconButton(icon: ImageVector, label: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, size: Dp = 44.dp) {
    val colors = palette
    val source = remember { MutableInteractionSource() }
    Box(
        modifier.pressScale(source).size(size).clip(RoundedCornerShape(12.dp)).background(colors.text.copy(alpha = .1f))
            .clickable(source, LocalIndication.current, enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { Icon(icon, label, Modifier.size(20.dp), tint = if (enabled) colors.text else colors.muted.copy(alpha = .5f)) }
}

/** Filter chip: filled when selected. */
@Composable
fun LbChip(label: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier, icon: ImageVector? = null) {
    val colors = palette
    val content = if (selected) colors.onPrimary else colors.controlText
    val source = remember { MutableInteractionSource() }
    Row(
        modifier.pressScale(source).heightIn(min = 38.dp).clip(RoundedCornerShape(12.dp))
            .background(if (selected) colors.primary else colors.control)
            .border(1.dp, if (selected) Color.Transparent else colors.controlBorder, RoundedCornerShape(12.dp))
            .clickable(source, LocalIndication.current, onClick = onClick).padding(horizontal = 14.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(7.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) Icon(icon, null, Modifier.size(17.dp), tint = content)
        Text(label, color = content, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
    }
}

/** Small uppercase label such as READ, UNREAD, BORROWED. */
@Composable
fun Badge(text: String, background: Color, foreground: Color, modifier: Modifier = Modifier, icon: ImageVector? = null, caps: Boolean = true, border: Color? = null) {
    val shape = RoundedCornerShape(7.dp)
    Row(
        modifier.clip(shape).background(background).then(if (border != null) Modifier.border(.8.dp, border, shape) else Modifier)
            .padding(horizontal = 6.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) Icon(icon, null, Modifier.size(10.dp), tint = foreground)
        Text(if (caps) text.uppercase() else text, color = foreground, fontSize = 10.sp, lineHeight = 13.5.sp, fontWeight = FontWeight.Black, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** The Read (green) or Unread (magenta) badge. */
@Composable
fun ReadBadge(read: Boolean, modifier: Modifier = Modifier) =
    if (read) Badge(t("read"), palette.readBg, palette.readFg, modifier, Lucide.CheckCircle2)
    else Badge(t("unread"), palette.unreadBg, palette.unreadFg, modifier, Lucide.Circle)

// ---------- Text input ----------

@Composable
fun LbTextField(
    value: String, onValueChange: (String) -> Unit, label: String, modifier: Modifier = Modifier,
    error: String? = null, placeholder: String? = null, singleLine: Boolean = true, minLines: Int = 1,
    password: Boolean = false, keyboardType: KeyboardType = KeyboardType.Text, imeAction: ImeAction = ImeAction.Default,
    onImeAction: (() -> Unit)? = null, enabled: Boolean = true, readOnly: Boolean = false,
    trailing: (@Composable () -> Unit)? = null,
    // Off for usernames, emails and passwords: the keyboard must never "fix" them (0xiYGeN became Oxygen).
    autoCorrect: Boolean = !password && keyboardType != KeyboardType.Email && keyboardType != KeyboardType.Password,
) {
    val colors = palette
    var visible by remember { mutableStateOf(false) }
    var focused by remember { mutableStateOf(false) }
    val shape = RoundedCornerShape(8.dp)
    // "Title · Required" shows as a bold label with a quiet tag, like the website.
    val name = label.substringBefore(" · ")
    val tag = label.substringAfter(" · ", "")
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (name.isNotBlank()) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(name, color = colors.text, fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (tag.isNotBlank()) Text(tag, color = colors.muted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        BasicTextField(
            value, onValueChange, Modifier.fillMaxWidth().onFocusChanged { focused = it.isFocused },
            enabled = enabled, readOnly = readOnly, singleLine = singleLine, minLines = minLines,
            textStyle = TextStyle(color = colors.text, fontSize = 16.sp, fontWeight = FontWeight.SemiBold), cursorBrush = SolidColor(colors.accent),
            visualTransformation = if (password && !visible) PasswordVisualTransformation() else VisualTransformation.None,
            keyboardOptions = KeyboardOptions(
                keyboardType = if (password) KeyboardType.Password else keyboardType, imeAction = imeAction, autoCorrectEnabled = autoCorrect,
                capitalization = if (autoCorrect) KeyboardOptions.Default.capitalization else KeyboardCapitalization.None,
            ),
            keyboardActions = KeyboardActions(onAny = { onImeAction?.invoke() }),
            decorationBox = { field ->
                val edge = when { error != null -> colors.dangerAccent; focused -> colors.accent; else -> Color.Transparent }
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 46.dp).clip(shape).background(colors.field).border(1.5.dp, edge, shape)
                        .padding(start = 14.dp, end = if (password || trailing != null) 2.dp else 14.dp),
                    verticalAlignment = if (singleLine) Alignment.CenterVertically else Alignment.Top,
                ) {
                    Box(Modifier.weight(1f).padding(vertical = 12.dp)) {
                        if (value.isEmpty() && placeholder != null) Text(placeholder, color = colors.text.copy(alpha = .4f), fontSize = 16.sp, fontWeight = FontWeight.Medium, maxLines = if (singleLine) 1 else 3, overflow = TextOverflow.Ellipsis)
                        field()
                    }
                    if (password) IconButton(onClick = { visible = !visible }) {
                        Icon(if (visible) Lucide.EyeOff else Lucide.Eye, t(if (visible) "hidePassword" else "showPassword"), Modifier.size(20.dp), tint = colors.muted)
                    } else trailing?.invoke()
                }
            },
        )
        if (error != null) Text(error, color = palette.dangerAccent, fontSize = 13.sp, modifier = Modifier.padding(start = 2.dp))
    }
}

// ---------- Page frame ----------

/**
 * A full page: header with back arrow, title and optional actions, then the content.
 * Handles status bar, keyboard and the tab-bar gap. The content column does not scroll by itself.
 */
@Composable
fun ScreenScaffold(
    title: String,
    onBack: (() -> Unit)? = { Nav.back() },
    actions: @Composable RowScope.() -> Unit = {},
    panel: Boolean = false,
    showBack: Boolean = false,
    onClose: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    // `panel`: the website's teal window (Friends, Inbox, book page, forms) with the title left and a close X right.
    Column(Modifier.fillMaxSize().then(if (panel) Modifier.background(palette.panel) else Modifier).statusBarsPadding().imePadding()) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = if (panel) 64.dp else 56.dp).padding(horizontal = if (panel) 13.dp else 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (!panel && onBack != null) IconButton(onClick = onBack) { Icon(Lucide.ArrowLeft, t("back"), tint = palette.text) }
            else if (panel && showBack && onBack != null) { Spacer(Modifier.width(3.dp)); GlassIconButton(Lucide.ChevronLeft, t("back"), onBack); Spacer(Modifier.width(6.dp)) }
            else Spacer(Modifier.width(if (panel) 3.dp else 12.dp))
            Text(
                title, Modifier.weight(1f).padding(horizontal = 4.dp), color = palette.text,
                fontSize = if (panel) 18.4.sp else 20.sp, fontWeight = if (panel) FontWeight.Bold else FontWeight.ExtraBold, maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            actions()
            if (panel) GlassIconButton(Lucide.X, t("close"), onClose ?: onBack ?: { Nav.go(Screen.Home) })
        }
        PanelDivider()
        Column(Modifier.fillMaxSize().padding(bottom = LocalBottomBarSpace.current), content = content)
    }
}

/** Rounded surface for grouping content on a page. */
@Composable
fun Panel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier.fillMaxWidth().roomCard(RoundedCornerShape(18.dp)).padding(16.dp),
        content = content,
    )
}

/** The faint full-width line under panel headers and between sections. */
@Composable
fun PanelDivider(modifier: Modifier = Modifier) = Box(modifier.fillMaxWidth().height(.8.dp).background(palette.text.copy(alpha = .12f)))

// ---------- Skeleton loading ----------

/** A pulsing placeholder block; build skeleton screens out of these instead of showing a spinner. */
@Composable
fun SkeletonBox(modifier: Modifier = Modifier, shape: Shape = RoundedCornerShape(8.dp)) {
    val pulse by rememberInfiniteTransition(label = "skeleton").animateFloat(
        .55f, 1f, infiniteRepeatable(tween(800), RepeatMode.Reverse), label = "skeletonAlpha",
    )
    Box(modifier.graphicsLayer { alpha = pulse }.clip(shape).background(palette.skeleton))
}

/** Skeleton of one text line. */
@Composable
fun SkeletonLine(width: Dp, height: Dp = 12.dp, modifier: Modifier = Modifier) = SkeletonBox(modifier.size(width, height), RoundedCornerShape(6.dp))

@Composable
fun EmptyState(title: String, body: String? = null, modifier: Modifier = Modifier, action: (@Composable () -> Unit)? = null) {
    Column(
        modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(title, color = palette.text, fontSize = 18.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
        if (body != null) Text(body, color = palette.muted, textAlign = TextAlign.Center)
        action?.invoke()
    }
}

/** Confirmation dialog. `danger` paints the confirm button brick red. */
@Composable
fun ConfirmDialog(
    title: String, message: String? = null, confirmLabel: String, onConfirm: () -> Unit, onDismiss: () -> Unit,
    danger: Boolean = false, cancelLabel: String = t("cancel"),
) {
    AlertDialog(
        onDismissRequest = onDismiss, containerColor = palette.panel, titleContentColor = palette.text, textContentColor = palette.muted,
        title = { Text(title, fontWeight = FontWeight.Bold) }, text = message?.let { { Text(it) } },
        confirmButton = {
            TextButton(onClick = { onDismiss(); onConfirm() }) {
                Text(confirmLabel, color = if (danger) palette.dangerAccent else palette.accent, fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(cancelLabel, color = palette.muted) } },
    )
}

// ---------- Menus ----------

/** The website's dark popup menu (.social-friend-menu): bar fill, 1 dp edge, radius 14. */
@Composable
fun LbMenu(expanded: Boolean, onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) =
    DropdownMenu(
        expanded, onDismiss, shape = RoundedCornerShape(14.dp), containerColor = palette.bar, tonalElevation = 0.dp, shadowElevation = 6.dp,
        border = BorderStroke(1.dp, palette.barBorder), content = content,
    )

/** One menu row as in .social-friend-menu: 44 dp tall, 12 dp side padding, 16 dp icon, bold 14 sp label. */
@Composable
fun LbMenuItem(label: String, icon: ImageVector, tone: Color, onClick: () -> Unit) =
    DropdownMenuItem(
        { Text(label, color = tone, fontSize = 14.sp, fontWeight = FontWeight.Bold) }, onClick, Modifier.height(44.dp),
        leadingIcon = { Icon(icon, null, Modifier.size(16.dp), tint = tone) }, contentPadding = PaddingValues(horizontal = 12.dp),
    )

// ---------- Toasts ----------

enum class ToastKind { Info, Success, Error }
data class Toast(val message: String, val kind: ToastKind, val id: Long = System.nanoTime())

/** Short messages at the bottom of the screen: `Toasts.show(tr("bookSaved"), ToastKind.Success)`. */
object Toasts {
    val current = MutableStateFlow<Toast?>(null)
    fun show(message: String, kind: ToastKind = ToastKind.Info) { current.value = Toast(message, kind) }
    fun error(error: Throwable) = show(friendlyError(error), ToastKind.Error)
}

@Composable
fun ToastHost(modifier: Modifier = Modifier) {
    val toast by Toasts.current.collectAsState()
    LaunchedEffect(toast?.id) { if (toast != null) { delay(3800); Toasts.current.value = null } }
    AnimatedVisibility(toast != null, modifier) {
        val shown = toast ?: return@AnimatedVisibility
        val colors = palette
        val edge = when (shown.kind) { ToastKind.Error -> colors.dangerAccent; ToastKind.Success -> colors.success; else -> colors.softBorder }
        Text(
            shown.message,
            Modifier.padding(horizontal = 16.dp).clip(RoundedCornerShape(14.dp)).background(colors.panel)
                .border(1.5.dp, edge, RoundedCornerShape(14.dp)).clickable { Toasts.current.value = null }.padding(horizontal = 16.dp, vertical = 12.dp),
            color = colors.text, fontWeight = FontWeight.SemiBold,
        )
    }
}

/** Runs `block`; on failure shows the error toast and returns false. Cancellation (leaving the screen) passes through silently. */
suspend fun guarded(block: suspend () -> Unit): Boolean = try { block(); true } catch (e: CancellationException) { throw e } catch (e: Exception) { Toasts.error(e); false }

/** Plain-language message for any failure; raw backend text is never shown (same rules as the website). */
fun friendlyError(error: Throwable): String {
    val text = (error.message ?: "").lowercase()
    val status = (error as? ApiError)?.status
    val key = when {
        error is java.io.IOException || "unable to resolve host" in text || "failed to connect" in text || "timeout" in text -> "errorOffline"
        status == 429 || "rate limit" in text || "too many" in text -> "errorBusy"
        status == 401 || "jwt" in text || "session" in text || "not authenticated" in text || "refresh token" in text -> "errorSignedOut"
        status == 403 || "row-level security" in text || "permission denied" in text || "42501" in text -> "errorNotAllowed"
        status == 413 || "payload too large" in text || "quota" in text -> "errorTooBig"
        else -> "errorGeneric"
    }
    return tr(key)
}

// ---------- Covers and avatars ----------

private val clothColors = listOf(0xFF6B3434, 0xFF2F5550, 0xFF4A5A32, 0xFF4D3D63, 0xFF6E5228, 0xFF2F4560, 0xFF5A3A4F, 0xFF3F5A5F)

/** Same colour the website picks for a book without a cover image. */
fun clothColor(title: String): Color {
    var hash = 0L
    var index = 0
    while (index < title.length) {
        val point = title.codePointAt(index)
        hash = (hash * 31 + point) and 0xFFFFFFFFL
        index += Character.charCount(point)
    }
    return Color(clothColors[(hash % 8).toInt()])
}

/**
 * A 2:3 book cover from any image URL; falls back to a coloured cloth cover with the title when there is
 * no image or it fails to load. `cacheKey` keeps a stable cache entry for links that change (signed URLs).
 */
@Composable
fun CoverImage(url: String?, title: String, author: String, modifier: Modifier = Modifier, cacheKey: String? = null, corner: Dp = 6.dp) {
    var failed by remember(url) { mutableStateOf(false) }
    Box(modifier.aspectRatio(2f / 3f).clip(RoundedCornerShape(corner)).background(clothColor(title))) {
        if (url.isNullOrBlank() || failed) {
            Column(Modifier.fillMaxSize().padding(10.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                Text(title, color = Color(0xFFF3EBDD), fontFamily = Display, fontWeight = FontWeight.Bold, fontSize = 14.sp,
                    textAlign = TextAlign.Center, maxLines = 4, overflow = TextOverflow.Ellipsis)
                if (author.isNotBlank()) Text(author, color = Color(0xCCF3EBDD), fontSize = 11.sp, textAlign = TextAlign.Center,
                    maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 6.dp))
            }
        } else {
            val request = ImageRequest.Builder(LocalContext.current).data(url)
                .apply { if (cacheKey != null) { memoryCacheKey(cacheKey); diskCacheKey(cacheKey) } }.build()
            AsyncImage(request, title, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, onError = { failed = true })
        }
    }
}

/** Cover of a book from the reader's own library: private upload first, then the external link. */
@Composable
fun BookCover(book: Book, modifier: Modifier = Modifier, corner: Dp = 6.dp) {
    val source by produceState<Pair<String?, String?>>(null to null, book.id, book.coverPath, book.coverUrl) {
        val path = book.coverPath
        value = when {
            !path.isNullOrBlank() -> Library.signedUrl("book-covers", path) to "cover:$path"
            !book.coverUrl.isNullOrBlank() -> SiteApi.url(book.coverUrl) to null
            book.recommendationSource == "friend" -> SiteApi.url("/api/social/image?kind=accepted&target=${book.id}") to null
            else -> null to null
        }
    }
    CoverImage(source.first, book.title, book.author, modifier, source.second, corner)
}

private class AvatarLook(val bg: Long, val hair: Long, val shirt: Long, val skin: Long, val variant: String)

// The website's built-in profile pictures (lib/ui/default-avatars.js), same shapes and colours.
private val defaultAvatars = mapOf(
    "male-1" to AvatarLook(0xFFDCEEFF, 0xFFD6A63A, 0xFF315A7C, 0xFFF1C9A7, "short"),
    "male-2" to AvatarLook(0xFFEDF2F7, 0xFF1F2933, 0xFF52606D, 0xFFC88F65, "beard"),
    "male-3" to AvatarLook(0xFFE8F4EC, 0xFF15191D, 0xFF2F6F5F, 0xFF5F3927, "curly"),
    "male-4" to AvatarLook(0xFFF3EAFF, 0xFF513626, 0xFF634F8F, 0xFFD8A77D, "bald"),
    "female-1" to AvatarLook(0xFFFFE8F0, 0xFFD8A53A, 0xFFB24770, 0xFFF0BF9A, "long"),
    "female-2" to AvatarLook(0xFFFFF3D8, 0xFF5B351F, 0xFFB26B3F, 0xFFEDC4A5, "glasses"),
    "female-3" to AvatarLook(0xFFE7F7FF, 0xFF18151D, 0xFF357A96, 0xFF6A402C, "afro"),
    "female-4" to AvatarLook(0xFFEDF7EE, 0xFF2B3A2F, 0xFF668F5B, 0xFFB98261, "bob"),
)

private fun dot(cx: Int, cy: Int, r: Int) = "M${cx - r} ${cy}a$r $r 0 1 0 ${2 * r} 0a$r $r 0 1 0 ${-2 * r} 0"

private fun avatarVector(look: AvatarLook): ImageVector = ImageVector.Builder(defaultWidth = 88.dp, defaultHeight = 88.dp, viewportWidth = 88f, viewportHeight = 88f).apply {
    fun fill(d: String, color: Long) { addPath(addPathNodes(d), fill = SolidColor(Color(color))) }
    fun line(d: String, color: Long, alpha: Float = 1f) {
        addPath(addPathNodes(d), stroke = SolidColor(Color(color)), strokeAlpha = alpha, strokeLineWidth = 2f, strokeLineCap = StrokeCap.Round)
    }
    val hair = look.hair
    fill(dot(44, 44, 44), look.bg)
    when (look.variant) {
        "curly" -> listOf(dot(29, 31, 8), dot(39, 23, 9), dot(51, 24, 9), dot(60, 34, 8), dot(27, 41, 6), dot(62, 43, 6)).forEach { fill(it, hair) }
        "bald" -> line("M30 28c5-9 23-9 28 0", 0xFFB9835D, .55f)
        "beard" -> { fill("M25 35c2-15 13-22 28-18 8 2 13 9 12 20-10-8-25-9-40-2z", hair); fill("M29 44c5 17 26 17 31 0 0 15-6 25-16 25S28 59 29 44z", hair) }
        "long" -> { fill("M22 45c0-22 9-32 22-32s22 10 22 32c0 13-7 23-22 23S22 58 22 45z", hair); fill("M28 35c5-17 27-17 33 0-11-8-22-8-33 0z", hair) }
        "afro" -> listOf(dot(25, 36, 9), dot(31, 25, 10), dot(44, 20, 11), dot(57, 25, 10), dot(63, 36, 9), dot(44, 35, 18)).forEach { fill(it, hair) }
        "bob" -> { fill("M24 40c0-17 8-27 20-27s20 10 20 27c0 9-3 17-8 22-6-5-18-5-24 0-5-5-8-13-8-22z", hair); fill("M29 35c5-13 25-13 30 0-10-5-20-5-30 0z", hair) }
        "glasses" -> { fill("M22 46c0-20 9-31 22-31s22 11 22 31c0 10-4 18-8 22-8-7-20-7-28 0-4-4-8-12-8-22z", hair); fill("M28 35c5-16 27-16 32 0-10-7-22-7-32 0z", hair) }
        else -> fill("M25 36c1-15 12-23 27-20 9 2 15 9 14 22-11-9-27-9-41-2z", hair)
    }
    fill(dot(44, 37, 16), look.skin)
    fill("M19 82c3-19 14-29 25-29s22 10 25 29H19z", look.shirt)
    fill(dot(38, 39, 2), 0xFF1D2730); fill(dot(50, 39, 2), 0xFF1D2730)
    if (look.variant == "glasses") { line(dot(37, 39, 6), 0xFF1D2730); line(dot(51, 39, 6), 0xFF1D2730); line("M43 39h2", 0xFF1D2730) }
    line("M38 46c4 4 9 4 13 0", 0xFF7A4A32)
}.build()

/**
 * Round profile picture: the uploaded photo (`url`), else the reader's built-in drawn avatar (`avatarId`,
 * e.g. "female-2"), else their initial.
 */
@Composable
fun Avatar(name: String, modifier: Modifier = Modifier, size: Dp = 40.dp, url: String? = null, avatarId: String? = null) {
    var failed by remember(url) { mutableStateOf(false) }
    val look = defaultAvatars[avatarId]
    Box(modifier.size(size).clip(CircleShape).background(Color(0x2E93B4BE)), contentAlignment = Alignment.Center) {
        when {
            !url.isNullOrBlank() && !failed -> AsyncImage(url, name, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, onError = { failed = true })
            look != null -> Image(rememberVectorPainter(remember(avatarId) { avatarVector(look) }), name, Modifier.fillMaxSize())
            else -> Text((name.trim().firstOrNull() ?: 'B').uppercase(), color = palette.text, fontWeight = FontWeight.Black, fontSize = (size.value * .42f).sp)
        }
    }
}

/** The signed-in reader's own picture. */
@Composable
fun OwnAvatar(modifier: Modifier = Modifier, size: Dp = 40.dp) {
    val profile by Session.profile.collectAsState()
    val path = profile?.avatarPath
    val url by produceState<String?>(null, path) { value = if (path.isNullOrBlank()) null else Library.signedUrl("avatars", path) }
    Avatar(profile?.username?.ifBlank { null } ?: Session.email, modifier, size, url, profile?.profileAvatarId)
}
