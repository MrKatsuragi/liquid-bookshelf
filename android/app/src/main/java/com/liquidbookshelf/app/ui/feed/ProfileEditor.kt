// Edit profile page, laid out like the website's editor: banner, bio, favourite books and who can see the profile.
package com.liquidbookshelf.app.ui.feed

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.BookCover
import com.liquidbookshelf.app.ui.ConfirmDialog
import com.liquidbookshelf.app.ui.CoverImage
import com.liquidbookshelf.app.ui.GhostButton
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.Lucide
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.ScreenScaffold
import com.liquidbookshelf.app.ui.library.fold
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import io.github.jan.supabase.storage.storage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.ByteArrayOutputStream

/** Goes up after every saved edit, so the profile page shows the new bio, banner and favourites. */
val profileEdits = MutableStateFlow(0)

private const val FAVORITES_LIMIT = 8
private const val BIO_LIMIT = 280

/** Decodes the picked photo (sampled), centre-crops it to 3:1 and returns a JPEG of at most 1800 px width. */
private fun bannerJpeg(context: Context, uri: Uri): ByteArray? = runCatching {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
    var sample = 1
    while (bounds.outWidth / (sample * 2) >= 1800) sample *= 2
    val src = context.contentResolver.openInputStream(uri)?.use {
        BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
    } ?: return@runCatching null
    val targetH = (src.width / 3).coerceAtMost(src.height)
    val targetW = targetH * 3
    val cropped = Bitmap.createBitmap(src, (src.width - targetW) / 2, (src.height - targetH) / 2, targetW, targetH)
    val scaled = if (cropped.width > 1800) Bitmap.createScaledBitmap(cropped, 1800, 600, true) else cropped
    ByteArrayOutputStream().also { scaled.compress(Bitmap.CompressFormat.JPEG, 85, it) }.toByteArray()
}.getOrNull()

/** The website's dashed outline (empty banner and empty favourite slots). */
private fun Modifier.dashedOutline(color: Color, radius: Dp) = drawBehind {
    val stroke = .8.dp.toPx()
    drawRoundRect(
        color, topLeft = androidx.compose.ui.geometry.Offset(stroke / 2, stroke / 2),
        size = androidx.compose.ui.geometry.Size(size.width - stroke, size.height - stroke),
        cornerRadius = CornerRadius(radius.toPx()),
        style = Stroke(stroke, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))),
    )
}

@Composable
private fun FieldLabel(text: String) = Text(text, color = palette.text, fontSize = 16.sp, fontWeight = FontWeight.Bold)

@Composable
fun ProfileEditor(profile: ReaderProfile) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val books by Library.books.collectAsState()
    val mine by Session.profile.collectAsState()
    val startFavs = remember { profile.favorites.map { it.id } }
    var bio by remember { mutableStateOf(profile.bio) }
    var isPublic by remember { mutableStateOf(profile.public) }
    val favs = remember { mutableStateListOf<String>().also { it.addAll(startFavs) } }
    var bannerBytes by remember { mutableStateOf<ByteArray?>(null) }
    var bannerRemoved by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var discard by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    val savedBannerPath = mine?.bannerPath.orEmpty()
    val savedBannerUrl by produceState<String?>(null, savedBannerPath) {
        value = savedBannerPath.takeIf { it.isNotBlank() }?.let { Library.signedUrl("avatars", it) }
    }
    val newBanner = remember(bannerBytes) { bannerBytes?.let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() } }
    val hasBanner = bannerBytes != null || (!bannerRemoved && savedBannerPath.isNotBlank())
    val dirty = bio != profile.bio || isPublic != profile.public || favs.toList() != startFavs || bannerBytes != null || bannerRemoved
    fun close() { if (dirty && !busy) discard = true else Nav.back() }
    BackHandler { close() }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val bytes = withContext(Dispatchers.IO) { bannerJpeg(context, uri) }
            if (bytes == null) error = tr("chooseImageFile") else { error = null; bannerBytes = bytes; bannerRemoved = false }
        }
    }

    fun save() {
        val uid = Session.userId ?: return
        busy = true; error = null
        scope.launch {
            var uploaded: String? = null
            try {
                var newPath: String? = null
                bannerBytes?.let { bytes ->
                    val path = "$uid/banner-${System.currentTimeMillis()}.jpg"
                    supabase.storage.from("avatars").upload(path, bytes) { upsert = false }
                    uploaded = path; newPath = path
                }
                if (bannerRemoved && bannerBytes == null) newPath = ""
                Session.patchProfile(buildJsonObject {
                    put("bio", bio.trim().take(BIO_LIMIT))
                    put("favorite_book_ids", buildJsonArray { favs.forEach { add(it) } })
                    put("profile_public", isPublic)
                    newPath?.let { put("banner_path", it) }
                })
                if (newPath != null && savedBannerPath.isNotEmpty() && savedBannerPath != newPath)
                    runCatching { supabase.storage.from("avatars").delete(savedBannerPath) }
                profileEdits.value++
                Nav.back()
            } catch (e: Exception) {
                uploaded?.let { runCatching { supabase.storage.from("avatars").delete(it) } }
                error = tr("profileSaveFailed")
            } finally { busy = false }
        }
    }

    ScreenScaffold(t("profileEdit"), onBack = { close() }, panel = true) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            // Banner: a 3:1 preview (dashed while empty), then Add/Change and Remove.
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                FieldLabel(t("profileBanner"))
                val bannerShape = RoundedCornerShape(14.dp)
                Box(
                    Modifier.fillMaxWidth().aspectRatio(3f).clip(bannerShape)
                        .then(if (hasBanner) Modifier else Modifier.dashedOutline(palette.text.copy(alpha = .22f), 14.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    when {
                        newBanner != null -> Image(newBanner, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        hasBanner && savedBannerUrl != null -> AsyncImage(savedBannerUrl, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        hasBanner -> Box(Modifier.fillMaxSize().background(palette.text.copy(alpha = .05f)))
                        else -> Text(t("profileBannerEmpty"), Modifier.padding(12.dp), color = palette.muted, fontSize = 14.sp, textAlign = TextAlign.Center)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SoftButton(t(if (hasBanner) "profileBannerChange" else "profileBannerAdd"), {
                        picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                    }, enabled = !busy, icon = Lucide.ImagePlus)
                    if (hasBanner) GhostButton(t("profileBannerRemove"), { bannerBytes = null; bannerRemoved = true }, enabled = !busy, icon = Lucide.Trash2)
                }
            }

            LbTextField(bio, { if (it.length <= BIO_LIMIT) bio = it }, t("profileBio"), placeholder = t("profileBioPlaceholder"), singleLine = false, minLines = 3)

            // Favourites: eight numbered slots in rows of four; a filled slot shows the cover with a remove button.
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                FieldLabel(t("profileFavorites"))
                Text(t(if (favs.size >= FAVORITES_LIMIT) "profileFavoritesFull" else "profileFavoritesHint"), color = palette.muted, fontSize = 14.sp)
                val byId = books.associateBy { it.id }
                (0 until FAVORITES_LIMIT).chunked(4).forEach { row ->
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        row.forEach { slot ->
                            val id = favs.getOrNull(slot)
                            Box(Modifier.weight(1f).aspectRatio(2f / 3f)) {
                                if (id == null) Box(
                                    Modifier.fillMaxSize().dashedOutline(palette.text.copy(alpha = .13f), 8.dp),
                                    contentAlignment = Alignment.Center,
                                ) { Text("${slot + 1}", color = palette.text.copy(alpha = .45f), fontWeight = FontWeight.Bold) }
                                else {
                                    val own = byId[id]
                                    val fav = profile.favorites.firstOrNull { it.id == id }
                                    if (own != null) BookCover(own, Modifier.fillMaxSize())
                                    else CoverImage(fav?.coverUrl, fav?.title.orEmpty(), fav?.author.orEmpty(), Modifier.fillMaxSize())
                                    Box(
                                        Modifier.align(Alignment.TopEnd).padding(4.dp).size(28.dp).clip(CircleShape)
                                            .background(Color.Black.copy(alpha = .45f)).clickable(enabled = !busy) { favs.remove(id) },
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Icon(Lucide.X, t("profileRemoveFavorite", "title" to (own?.title ?: fav?.title.orEmpty())), Modifier.size(16.dp), tint = Color.White)
                                    }
                                }
                            }
                        }
                    }
                }
                if (favs.size < FAVORITES_LIMIT) {
                    LbTextField(query, { query = it }, "", placeholder = t("profileFavoritesSearch"),
                        trailing = { Icon(Lucide.Search, null, Modifier.padding(end = 12.dp).size(18.dp), tint = palette.muted) })
                    // fold(): case, accents and Turkish I/İ/ı/i match the same way as the library search.
                    val term = fold(query)
                    if (term.isNotEmpty()) books.asSequence()
                        .filter { it.status != "suggested" && it.id !in favs && term in fold(it.title + " " + it.author) }
                        .take(6).forEach { book ->
                            Row(
                                Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable { favs.add(book.id); query = "" }.padding(vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                BookCover(book, Modifier.size(32.dp, 48.dp), corner = 4.dp)
                                Column(Modifier.weight(1f)) {
                                    Text(book.title, color = palette.text, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    if (book.author.isNotBlank()) Text(book.author, color = palette.muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                            }
                        }
                }
            }

            // Who can see it: two choice cards, the chosen one tinted.
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                FieldLabel(t("profileVisibility"))
                VisibilityCard(Lucide.Users, t("socialFriends"), t("profileFriendsOnlyHint"), !isPublic) { isPublic = false }
                VisibilityCard(Lucide.Globe2, t("profilePublic"), t("profilePublicHint"), isPublic) { isPublic = true }
            }

            Text(
                t("profileAccountLink"), color = palette.text, fontSize = 13.6.sp, fontWeight = FontWeight.Bold, textDecoration = TextDecoration.Underline,
                modifier = Modifier.clickable { Nav.go(Screen.Account) }.padding(vertical = 4.dp),
            )
            error?.let { Text(it, color = palette.dangerAccent) }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                GhostButton(t("cancel"), { close() }, Modifier.weight(1f), enabled = !busy)
                PrimaryButton(t("saveChanges"), { save() }, Modifier.weight(1f), enabled = dirty, busy = busy, icon = Lucide.Check)
            }
            Spacer(Modifier.navigationBarsPadding())
        }
    }
    if (discard) ConfirmDialog(
        t("discardChanges"), t("discardChangesMessage"), t("discard"),
        onConfirm = { discard = false; Nav.back() }, onDismiss = { discard = false }, danger = true,
    )
}

@Composable
private fun VisibilityCard(icon: ImageVector, title: String, hint: String, selected: Boolean, onClick: () -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Row(
        Modifier.fillMaxWidth().clip(shape)
            .background(if (selected) palette.accent.copy(alpha = .12f) else Color.Transparent)
            .border(.8.dp, if (selected) palette.accent else palette.text.copy(alpha = .14f), shape)
            .clickable(onClick = onClick).padding(horizontal = 14.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Icon(icon, null, Modifier.padding(top = 1.dp).size(18.dp), tint = palette.text)
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, color = palette.text, fontSize = 13.sp, fontWeight = FontWeight.Black)
            Text(hint, color = palette.text.copy(alpha = .78f), fontSize = 13.sp, fontWeight = FontWeight.Bold)
        }
    }
}
