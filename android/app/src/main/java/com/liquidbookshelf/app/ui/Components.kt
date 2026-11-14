package com.liquidbookshelf.app.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow

/** Space a screen must leave free at the bottom for the floating tab bar (0 when the bar is hidden). */
val LocalBottomBarSpace = compositionLocalOf { 0.dp }

// ---------- Buttons ----------

@Composable
private fun BaseButton(
    text: String, onClick: () -> Unit, modifier: Modifier, enabled: Boolean, busy: Boolean,
    container: Color, content: Color, border: Color? = null, radius: Dp = 10.dp,
) {
    Button(
        onClick = onClick, modifier = modifier.heightIn(min = 46.dp), enabled = enabled && !busy,
        shape = RoundedCornerShape(radius), border = border?.let { BorderStroke(1.dp, it) },
        colors = ButtonDefaults.buttonColors(
            containerColor = container, contentColor = content,
            disabledContainerColor = container.copy(alpha = container.alpha * .5f), disabledContentColor = content.copy(alpha = .55f),
        ),
    ) {
        if (busy) { CircularProgressIndicator(Modifier.size(16.dp), color = content, strokeWidth = 2.dp); Spacer(Modifier.width(8.dp)) }
        Text(text, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** The main action of a screen (dark slab on light, pale slab on dark). */
@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, busy: Boolean = false) =
    BaseButton(text, onClick, modifier, enabled, busy, palette.primary, palette.onPrimary, radius = 8.dp)

/** Secondary action with an outline. */
@Composable
fun SoftButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, busy: Boolean = false) =
    BaseButton(text, onClick, modifier, enabled, busy, palette.softBg, palette.softText, palette.softBorder)

/** Low-emphasis action (Cancel, Back). */
@Composable
fun GhostButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) =
    BaseButton(text, onClick, modifier, enabled, false, palette.ghost, palette.text)

/** Destructive action in brick red (Delete, Sign Out, Discard). */
@Composable
fun DangerButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, busy: Boolean = false) =
    BaseButton(text, onClick, modifier, enabled, busy, palette.dangerBg, palette.danger)

/** Filter chip: filled when selected. */
@Composable
fun LbChip(label: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colors = palette
    Box(
        modifier.heightIn(min = 38.dp).clip(RoundedCornerShape(12.dp))
            .background(if (selected) colors.primary else colors.control)
            .border(1.dp, if (selected) Color.Transparent else colors.controlBorder, RoundedCornerShape(12.dp))
            .clickable(onClick = onClick).padding(horizontal = 14.dp, vertical = 9.dp),
        contentAlignment = Alignment.Center,
    ) { Text(label, color = if (selected) colors.onPrimary else colors.controlText, fontSize = 14.sp, fontWeight = FontWeight.SemiBold) }
}

/** Small uppercase label such as READ, UNREAD, BORROWED. */
@Composable
fun Badge(text: String, background: Color, foreground: Color, modifier: Modifier = Modifier) {
    Text(
        text.uppercase(), modifier.clip(RoundedCornerShape(6.dp)).background(background).padding(horizontal = 7.dp, vertical = 4.dp),
        color = foreground, fontSize = 11.sp, fontWeight = FontWeight.Black, maxLines = 1, overflow = TextOverflow.Ellipsis,
    )
}

/** The Read (green) or Unread (magenta) badge. */
@Composable
fun ReadBadge(read: Boolean, modifier: Modifier = Modifier) =
    if (read) Badge(t("read"), palette.readBg, palette.readFg, modifier) else Badge(t("unread"), palette.unreadBg, palette.unreadFg, modifier)

// ---------- Text input ----------

@Composable
fun LbTextField(
    value: String, onValueChange: (String) -> Unit, label: String, modifier: Modifier = Modifier,
    error: String? = null, placeholder: String? = null, singleLine: Boolean = true, minLines: Int = 1,
    password: Boolean = false, keyboardType: KeyboardType = KeyboardType.Text, imeAction: ImeAction = ImeAction.Default,
    onImeAction: (() -> Unit)? = null, enabled: Boolean = true, readOnly: Boolean = false,
    trailing: (@Composable () -> Unit)? = null,
) {
    var visible by remember { mutableStateOf(false) }
    Column(modifier) {
        OutlinedTextField(
            value = value, onValueChange = onValueChange, modifier = Modifier.fillMaxWidth(),
            label = { Text(label) }, placeholder = placeholder?.let { { Text(it) } },
            singleLine = singleLine, minLines = minLines, enabled = enabled, readOnly = readOnly, isError = error != null,
            visualTransformation = if (password && !visible) PasswordVisualTransformation() else VisualTransformation.None,
            keyboardOptions = KeyboardOptions(keyboardType = if (password) KeyboardType.Password else keyboardType, imeAction = imeAction),
            keyboardActions = KeyboardActions(onAny = { onImeAction?.invoke() }),
            trailingIcon = when {
                password -> { { IconButton(onClick = { visible = !visible }) {
                    Icon(if (visible) Icons.Filled.VisibilityOff else Icons.Filled.Visibility, t(if (visible) "hidePassword" else "showPassword"))
                } } }
                else -> trailing
            },
            shape = RoundedCornerShape(12.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = palette.accent, unfocusedBorderColor = palette.softBorder, cursorColor = palette.accent,
                focusedLabelColor = palette.accent, unfocusedLabelColor = palette.muted,
                focusedContainerColor = palette.control, unfocusedContainerColor = palette.control,
            ),
        )
        if (error != null) Text(error, color = palette.dangerAccent, fontSize = 13.sp, modifier = Modifier.padding(start = 4.dp, top = 4.dp))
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
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(Modifier.fillMaxSize().background(palette.bg).statusBarsPadding().imePadding()) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (onBack != null) IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, t("back"), tint = palette.text) }
            else Spacer(Modifier.width(12.dp))
            Text(
                title, Modifier.weight(1f).padding(horizontal = 4.dp), color = palette.text,
                fontSize = 20.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
            actions()
        }
        Box(Modifier.fillMaxWidth().height(1.dp).background(palette.hairline))
        Column(Modifier.fillMaxSize().padding(bottom = LocalBottomBarSpace.current), content = content)
    }
}

/** Rounded surface for grouping content on a page. */
@Composable
fun Panel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(palette.panel)
            .border(1.dp, palette.hairline, RoundedCornerShape(20.dp)).padding(16.dp),
        content = content,
    )
}

@Composable
fun LoadingBox(modifier: Modifier = Modifier, text: String? = null) {
    Column(modifier.fillMaxWidth().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        CircularProgressIndicator(color = palette.accent)
        if (text != null) Text(text, color = palette.muted, modifier = Modifier.padding(top = 12.dp))
    }
}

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
fun CoverImage(url: String?, title: String, author: String, modifier: Modifier = Modifier, cacheKey: String? = null) {
    var failed by remember(url) { mutableStateOf(false) }
    Box(modifier.aspectRatio(2f / 3f).clip(RoundedCornerShape(8.dp)).background(clothColor(title))) {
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
fun BookCover(book: Book, modifier: Modifier = Modifier) {
    val source by produceState<Pair<String?, String?>>(null to null, book.id, book.coverPath, book.coverUrl) {
        val path = book.coverPath
        value = when {
            !path.isNullOrBlank() -> Library.signedUrl("book-covers", path) to "cover:$path"
            !book.coverUrl.isNullOrBlank() -> SiteApi.url(book.coverUrl) to null
            book.recommendationSource == "friend" -> SiteApi.url("/api/social/image?kind=accepted&target=${book.id}") to null
            else -> null to null
        }
    }
    CoverImage(source.first, book.title, book.author, modifier, source.second)
}

private val avatarColors = mapOf(
    "male-1" to 0xFF527B74, "male-2" to 0xFF2F4560, "male-3" to 0xFF6E5228, "male-4" to 0xFF4D3D63,
    "female-1" to 0xFF8F1F78, "female-2" to 0xFF6B3434, "female-3" to 0xFF2F5550, "female-4" to 0xFF4A5A32,
)

/**
 * Round profile picture. Shows `url` when given; otherwise the reader's initial on the colour of their
 * built-in avatar (`avatarId`, e.g. "female-2").
 * shortcut: built-in avatars are an initial on a colour, not the website's drawn faces; port the SVG art if wanted.
 */
@Composable
fun Avatar(name: String, modifier: Modifier = Modifier, size: Dp = 40.dp, url: String? = null, avatarId: String? = null) {
    var failed by remember(url) { mutableStateOf(false) }
    val background = Color(avatarColors[avatarId] ?: 0xFF244C82)
    Box(modifier.size(size).clip(CircleShape).background(background), contentAlignment = Alignment.Center) {
        if (!url.isNullOrBlank() && !failed) {
            AsyncImage(url, name, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, onError = { failed = true })
        } else {
            Text((name.trim().firstOrNull() ?: 'B').uppercase(), color = Color.White, fontWeight = FontWeight.Black, fontSize = (size.value * .42f).sp)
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
