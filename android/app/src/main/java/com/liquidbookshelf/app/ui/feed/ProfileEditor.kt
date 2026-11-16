// The profile page part of Settings → Profile & Account: banner, bio, favourite books and who can see the profile.
package com.liquidbookshelf.app.ui.feed

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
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
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.window.Dialog
import com.liquidbookshelf.app.ui.GlassIconButton
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.liquidbookshelf.app.data.Book
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.BookCover
import com.liquidbookshelf.app.ui.CoverImage
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.Lucide
import com.liquidbookshelf.app.ui.library.fold
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import io.github.jan.supabase.storage.storage
import kotlinx.coroutines.CancellationException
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

/** Banner shape everywhere (website too): 2.5 wide for every 1 tall, so the photo is cropped the same on every screen. */
const val BANNER_ASPECT = 2.5f

/** Decodes the picked photo (sampled), centre-crops it to BANNER_ASPECT and returns a JPEG of at most 1800 px width. */
private fun bannerJpeg(context: Context, uri: Uri): ByteArray? = runCatching {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
    var sample = 1
    while (bounds.outWidth / (sample * 2) >= 1800) sample *= 2
    val src = context.contentResolver.openInputStream(uri)?.use {
        BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
    } ?: return@runCatching null
    val targetH = (src.width / BANNER_ASPECT).toInt().coerceAtMost(src.height)
    val targetW = (targetH * BANNER_ASPECT).toInt()
    val cropped = Bitmap.createBitmap(src, (src.width - targetW) / 2, (src.height - targetH) / 2, targetW, targetH)
    val scaled = if (cropped.width > 1800) Bitmap.createScaledBitmap(cropped, 1800, (1800 / BANNER_ASPECT).toInt(), true) else cropped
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

/**
 * Your own profile page details being edited in Settings → Profile & Account: banner, bio, favourites, who can see it.
 * The Account page shows [ProfileDetailsFields] and calls [save] together with the username.
 */
class ProfileDetails(val profile: ReaderProfile) {
    private val startFavs = profile.favorites.map { it.id }
    var bio by mutableStateOf(profile.bio)
    var isPublic by mutableStateOf(profile.public)
    val favs = mutableStateListOf<String>().also { it.addAll(startFavs) }
    var bannerBytes by mutableStateOf<ByteArray?>(null)
    var bannerRemoved by mutableStateOf(false)
    var error by mutableStateOf<String?>(null)

    val dirty: Boolean get() = bio != profile.bio || isPublic != profile.public || favs.toList() != startFavs || bannerBytes != null || bannerRemoved

    /** Uploads a new banner, saves the row, removes the old banner file. False (and [error] set) on failure. */
    suspend fun save(): Boolean {
        val uid = Session.userId ?: return false
        error = null
        var uploaded: String? = null
        return try {
            val oldPath = Session.profile.value?.bannerPath.orEmpty()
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
            if (newPath != null && oldPath.isNotEmpty() && oldPath != newPath)
                runCatching { supabase.storage.from("avatars").delete(oldPath) }
            profileEdits.value++
            true
        } catch (e: CancellationException) { throw e } catch (e: Exception) {
            uploaded?.let { runCatching { supabase.storage.from("avatars").delete(it) } }
            error = tr("profileSaveFailed")
            false
        }
    }
}

/** The banner: a 3:1 preview (dashed while empty) with Add/Change and Remove. Shown first in Profile & Account. */
@Composable
fun ProfileBannerField(details: ProfileDetails, busy: Boolean) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val mine by Session.profile.collectAsState()
    val savedBannerPath = mine?.bannerPath.orEmpty()
    val savedBannerUrl by produceState<String?>(null, savedBannerPath) {
        value = savedBannerPath.takeIf { it.isNotBlank() }?.let { Library.signedUrl("avatars", it) }
    }
    val newBanner = remember(details.bannerBytes) { details.bannerBytes?.let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() } }
    val hasBanner = details.bannerBytes != null || (!details.bannerRemoved && savedBannerPath.isNotBlank())
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val bytes = withContext(Dispatchers.IO) { bannerJpeg(context, uri) }
            if (bytes == null) details.error = tr("chooseImageFile") else { details.error = null; details.bannerBytes = bytes; details.bannerRemoved = false }
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        FieldLabel(t("profileBanner"))
        // Same look as the public profile banner: fixed 2.5:1 shape, 20 dp corners, dark fade at the bottom so the buttons read on any photo.
        val bannerShape = RoundedCornerShape(20.dp)
        Box(
            Modifier.fillMaxWidth().aspectRatio(BANNER_ASPECT).clip(bannerShape)
                .then(
                    if (hasBanner) Modifier.background(Brush.linearGradient(listOf(Color(0xFF2F5550), Color(0xFF1F3A40), Color(0xFF3B3530))))
                    else Modifier.dashedOutline(palette.text.copy(alpha = .22f), 20.dp)
                ),
            contentAlignment = Alignment.Center,
        ) {
            when {
                newBanner != null -> Image(newBanner, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                hasBanner && savedBannerUrl != null -> AsyncImage(savedBannerUrl, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                // Bottom padding keeps the empty text clear of the buttons.
                !hasBanner -> Text(t("profileBannerEmpty"), Modifier.padding(start = 12.dp, end = 12.dp, top = 12.dp, bottom = 52.dp), color = palette.muted, fontSize = 14.sp, textAlign = TextAlign.Center)
            }
            if (hasBanner) Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color.Transparent, Color(0xB3000000)))))
            Row(Modifier.align(Alignment.BottomStart).padding(10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                BannerIconButton(t(if (hasBanner) "profileBannerChange" else "profileBannerAdd"), Lucide.ImagePlus, Color(0xFF10161A).copy(alpha = .74f), !busy) {
                    picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                }
                // Brick red is the app's destructive colour.
                if (hasBanner) BannerIconButton(t("profileBannerRemove"), Lucide.Trash2, Color(0xFFA3392B), !busy) { details.bannerBytes = null; details.bannerRemoved = true }
            }
        }
    }
}

/** Round icon-only button that stays readable on any banner photo; the description keeps it readable for screen readers. */
@Composable
private fun BannerIconButton(description: String, icon: ImageVector, background: Color, enabled: Boolean, onClick: () -> Unit) {
    Box(
        Modifier.size(38.dp).clip(CircleShape).background(background).border(1.dp, Color.White.copy(alpha = .2f), CircleShape)
            .clickable(enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icon, description, Modifier.size(18.dp), tint = Color.White)
    }
}

/** The rest, under picture and username: bio, eight favourite slots with a search, who can see it. */
@Composable
fun ProfileDetailsFields(details: ProfileDetails, busy: Boolean) {
    val books by Library.books.collectAsState()
    var picking by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        LbTextField(details.bio, { if (it.length <= BIO_LIMIT) details.bio = it }, t("profileBio"), placeholder = t("profileBioPlaceholder"), singleLine = false, minLines = 3)

        // Favourites: eight numbered slots in rows of four; a filled slot shows the cover with a remove button.
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            FieldLabel(t("profileFavorites"))
            Text(t(if (details.favs.size >= FAVORITES_LIMIT) "profileFavoritesFull" else "profileFavoritesHint"), color = palette.muted, fontSize = 14.sp)
            val byId = books.associateBy { it.id }
            (0 until FAVORITES_LIMIT).chunked(4).forEach { row ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    row.forEach { slot ->
                        val id = details.favs.getOrNull(slot)
                        Box(Modifier.weight(1f).aspectRatio(2f / 3f)) {
                            // An empty slot is a button: tap it to pick a favourite.
                            if (id == null) Box(
                                Modifier.fillMaxSize().clip(RoundedCornerShape(8.dp)).clickable(enabled = !busy) { picking = true }
                                    .dashedOutline(palette.text.copy(alpha = .13f), 8.dp),
                                contentAlignment = Alignment.Center,
                            ) { Icon(Lucide.Plus, t("profileAddFavorite"), Modifier.size(22.dp), tint = palette.text.copy(alpha = .55f)) }
                            else {
                                val own = byId[id]
                                val fav = details.profile.favorites.firstOrNull { it.id == id }
                                if (own != null) BookCover(own, Modifier.fillMaxSize())
                                else CoverImage(fav?.coverUrl, fav?.title.orEmpty(), fav?.author.orEmpty(), Modifier.fillMaxSize())
                                Box(
                                    Modifier.align(Alignment.TopEnd).padding(4.dp).size(28.dp).clip(CircleShape)
                                        .background(Color(0xDB10161A)).clickable(enabled = !busy) { details.favs.remove(id) },
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Icon(Lucide.X, t("profileRemoveFavorite", "title" to (own?.title ?: fav?.title.orEmpty())), Modifier.size(16.dp), tint = Color.White)
                                }
                            }
                        }
                    }
                }
            }
        }
        if (picking) FavoritePickerDialog(books, details.favs, { picking = false }) { details.favs.add(it) }

        // Who can see it: two choice cards, the chosen one tinted.
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            FieldLabel(t("profileVisibility"))
            VisibilityCard(Lucide.Users, t("socialFriends"), t("profileFriendsOnlyHint"), !details.isPublic) { details.isPublic = false }
            VisibilityCard(Lucide.Globe2, t("profilePublic"), t("profilePublicHint"), details.isPublic) { details.isPublic = true }
        }
        details.error?.let { Text(it, color = palette.dangerAccent) }
    }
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

/** Pop-up to search your own library and add one favourite. Reopening starts with an empty search. */
@Composable
private fun FavoritePickerDialog(books: List<Book>, favs: List<String>, onClose: () -> Unit, onPick: (String) -> Unit) {
    var query by remember { mutableStateOf("") }
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    Dialog(onDismissRequest = onClose) {
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(palette.panel).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(t("profileFavorites"), Modifier.weight(1f), color = palette.text, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                GlassIconButton(Lucide.X, t("close"), onClose)
            }
            LbTextField(query, { query = it }, "", Modifier.focusRequester(focus), placeholder = t("profileFavoritesSearch"),
                trailing = { Icon(Lucide.Search, null, Modifier.padding(end = 12.dp).size(18.dp), tint = palette.muted) })
            // fold(): case, accents and Turkish I/İ/ı/i match the same way as the library search.
            val term = fold(query)
            val matches = if (term.isEmpty()) emptyList() else books
                .filter { it.status != "suggested" && it.id !in favs && term in fold(it.title + " " + it.author) }.take(20)
            if (term.isNotEmpty() && matches.isEmpty()) Text(t("profileNoMatches"), color = palette.muted, fontSize = 14.sp)
            Column(Modifier.heightIn(max = 360.dp).verticalScroll(rememberScrollState())) {
                matches.forEach { book ->
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable { onPick(book.id); onClose() }.padding(vertical = 4.dp),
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
    }
}
