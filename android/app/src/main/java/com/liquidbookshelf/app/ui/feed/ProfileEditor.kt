// Edit form of the own profile: banner, bio, favourite books and visibility.
package com.liquidbookshelf.app.ui.feed

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.ConfirmDialog
import com.liquidbookshelf.app.ui.GhostButton
import com.liquidbookshelf.app.ui.LbChip
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import io.github.jan.supabase.storage.storage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.put
import java.io.ByteArrayOutputStream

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

@Composable
fun ProfileEditor(profile: ReaderProfile, onClose: () -> Unit, onSaved: () -> Unit) {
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

    val hasBanner = bannerBytes != null || (!bannerRemoved && !mine?.bannerPath.isNullOrBlank())
    val dirty = bio != profile.bio || isPublic != profile.public || favs.toList() != startFavs || bannerBytes != null || bannerRemoved
    fun close() { if (dirty && !busy) discard = true else onClose() }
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
                val oldPath = mine?.bannerPath.orEmpty()
                var newPath: String? = null
                bannerBytes?.let { bytes ->
                    val path = "$uid/banner-${System.currentTimeMillis()}.jpg"
                    supabase.storage.from("avatars").upload(path, bytes) { upsert = false }
                    uploaded = path; newPath = path
                }
                if (bannerRemoved && bannerBytes == null) newPath = ""
                val patch = buildJsonObject {
                    put("bio", bio.trim().take(280))
                    put("favorite_book_ids", buildJsonArray { favs.forEach { add(it) } })
                    put("profile_public", isPublic)
                    newPath?.let { put("banner_path", it) }
                }
                Session.patchProfile(patch)
                if (newPath != null && oldPath.isNotEmpty() && oldPath != newPath)
                    runCatching { supabase.storage.from("avatars").delete(oldPath) }
                onSaved()
            } catch (e: Exception) {
                uploaded?.let { runCatching { supabase.storage.from("avatars").delete(it) } }
                error = tr("profileSaveFailed")
            } finally { busy = false }
        }
    }

    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text(t("profileEdit"), color = palette.text, fontSize = 20.sp, fontWeight = FontWeight.Bold)
        Text(t("profileBanner"), color = palette.text, fontWeight = FontWeight.Bold)
        if (!hasBanner) Text(t("profileBannerEmpty"), color = palette.muted, fontSize = 13.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SoftButton(t(if (hasBanner) "profileBannerChange" else "profileBannerAdd"), {
                picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
            }, enabled = !busy)
            if (hasBanner) GhostButton(t("profileBannerRemove"), { bannerBytes = null; bannerRemoved = true }, enabled = !busy)
        }
        if (bannerBytes != null) Text("✓ " + t("imageUse"), color = palette.success, fontSize = 13.sp)

        LbTextField(bio, { if (it.length <= 280) bio = it }, t("profileBio"), placeholder = t("profileBioPlaceholder"),
            singleLine = false, minLines = 3)
        Text("${bio.length}/280", color = palette.muted, fontSize = 12.sp)

        Text(t("profileFavorites"), color = palette.text, fontWeight = FontWeight.Bold)
        Text(t(if (favs.size >= 8) "profileFavoritesFull" else "profileFavoritesHint"), color = palette.muted, fontSize = 13.sp)
        val byId = books.associateBy { it.id }
        favs.forEach { id ->
            val title = byId[id]?.title ?: profile.favorites.firstOrNull { it.id == id }?.title ?: return@forEach
            LbChip(t("profileRemoveFavorite", "title" to title), true, { favs.remove(id) })
        }
        if (favs.size < 8) {
            LbTextField(query, { query = it }, t("profileFavoritesSearch"))
            val term = query.trim().lowercase()
            if (term.isNotEmpty()) books.asSequence()
                .filter { it.status != "suggested" && it.id !in favs && (term in it.title.lowercase() || term in it.author.lowercase()) }
                .take(6).forEach { b ->
                    LbChip(b.title + if (b.author.isNotBlank()) " · ${b.author}" else "", false, { favs.add(b.id); query = "" })
                }
        }

        Text(t("profileVisibility"), color = palette.text, fontWeight = FontWeight.Bold)
        listOf(false to ("profileFriendsOnlyHint" to "socialFriends"), true to ("profilePublicHint" to "profilePublic")).forEach { (value, keys) ->
            Row(Modifier.fillMaxWidth().selectable(isPublic == value, onClick = { isPublic = value }, role = Role.RadioButton),
                verticalAlignment = Alignment.Top) {
                RadioButton(isPublic == value, null, Modifier.padding(top = 4.dp, end = 8.dp))
                Column {
                    Text(if (value) t("profilePublic") else t("socialFriends"), color = palette.text, fontWeight = FontWeight.Bold)
                    Text(t(keys.first), color = palette.muted, fontSize = 13.sp)
                }
            }
        }
        error?.let { Text(it, color = palette.dangerAccent) }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            GhostButton(t("cancel"), { close() }, enabled = !busy)
            PrimaryButton(t("saveChanges"), { save() }, Modifier.weight(1f), enabled = dirty, busy = busy)
        }
    }
    if (discard) ConfirmDialog(
        t("discardChanges"), t("discardChangesMessage"), t("discard"),
        onConfirm = onClose, onDismiss = { discard = false }, danger = true,
    )
}
