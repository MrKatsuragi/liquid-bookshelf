// Profile picture block of the Account page: built-in avatars or an uploaded photo.
package com.liquidbookshelf.app.ui.auth

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.DEFAULT_AVATARS
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.Avatar
import com.liquidbookshelf.app.ui.Panel
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import io.github.jan.supabase.storage.storage
import io.ktor.http.ContentType
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.ByteArrayOutputStream
import kotlin.math.min

private class BadImageType(val key: String) : Exception()

/** Centre-crop to a square, scale to 512x512 and encode as WebP (contract 7.3). */
private suspend fun preparePhoto(context: Context, uri: Uri): ByteArray = withContext(Dispatchers.IO) {
    val type = context.contentResolver.getType(uri).orEmpty()
    if (!type.startsWith("image/")) throw BadImageType("chooseImageFile")
    if (type !in listOf("image/jpeg", "image/png", "image/webp")) throw BadImageType("profileImageType")
    val source: Bitmap = if (Build.VERSION.SDK_INT >= 28) {
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) { decoder, info, _ ->
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            val shortSide = min(info.size.width, info.size.height)
            if (shortSide > 1024) decoder.setTargetSampleSize(shortSide / 1024)
        }
    } else {
        // shortcut: below Android 9 the picture's EXIF rotation is not applied; upgrade with androidx.exifinterface if needed.
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        val sample = (min(bounds.outWidth, bounds.outHeight) / 1024).coerceAtLeast(1)
        context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
            ?: throw BadImageType("chooseImageFile")
    }
    val side = min(source.width, source.height)
    val square = Bitmap.createBitmap(source, (source.width - side) / 2, (source.height - side) / 2, side, side)
    val scaled = Bitmap.createScaledBitmap(square, 512, 512, true)
    val out = ByteArrayOutputStream()
    @Suppress("DEPRECATION")
    val format = if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP
    if (!scaled.compress(format, 86, out)) throw BadImageType("chooseImageFile")
    out.toByteArray()
}

/** 7.3 steps 3-5: upload, save the row, undo the upload when the row fails, then drop the previous file. */
private suspend fun saveAvatar(builtinId: String?, photo: ByteArray?) {
    val uid = Session.userId ?: error("Not signed in")
    val previous = Session.profile.value?.avatarPath?.takeIf { it.isNotBlank() }
    val bucket = supabase.storage.from("avatars")
    var newPath: String? = null
    if (photo != null) {
        val path = "$uid/avatar-${System.currentTimeMillis()}.webp"
        bucket.upload(path, photo) { upsert = true; contentType = ContentType.parse("image/webp") }
        newPath = path
    }
    try {
        Session.patchProfile(buildJsonObject {
            put("avatar_path", newPath)
            put("profile_avatar_id", if (newPath != null) null else builtinId)
        })
    } catch (e: Exception) {
        if (newPath != null) runCatching { bucket.delete(newPath) }
        throw e
    }
    if (previous != null && previous != newPath) runCatching { bucket.delete(previous) }
}

/** Account page block: 8 built-in avatars or a photo from the system picker. */
@Composable
fun PictureSection() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val profile by Session.profile.collectAsState()
    var pendingId by remember { mutableStateOf<String?>(null) }
    var photo by remember { mutableStateOf<ByteArray?>(null) }
    var busy by remember { mutableStateOf(false) }
    val preview = remember(photo) { photo?.let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() } }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) scope.launch {
            try { photo = preparePhoto(context, uri); pendingId = null }
            catch (e: CancellationException) { throw e }
            catch (e: BadImageType) { Toasts.show(tr(e.key), ToastKind.Error) }
            catch (e: Exception) { Toasts.show(tr("chooseImageFile"), ToastKind.Error) }
        }
    }
    val selected = pendingId ?: if (photo == null && profile?.avatarPath.isNullOrBlank()) profile?.profileAvatarId else null
    val name = profile?.username?.ifBlank { null } ?: Session.email

    Panel {
        Text(t("accountPicture"), color = palette.text, fontWeight = FontWeight.Bold, fontSize = 16.sp)
        if (preview != null) {
            Image(preview, null, Modifier.padding(top = 12.dp).size(88.dp).clip(CircleShape), contentScale = ContentScale.Crop)
            Text(t("avatarsSyncNote"), color = palette.muted, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp))
        }
        Text(t("defaultProfilePictures"), color = palette.muted, fontSize = 13.sp, modifier = Modifier.padding(top = 12.dp, bottom = 8.dp))
        DEFAULT_AVATARS.chunked(4).forEach { row ->
            Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                row.forEach { id ->
                    Avatar(
                        name, Modifier.clickable { pendingId = id; photo = null }
                            .then(if (id == selected) Modifier.border(3.dp, palette.accent, CircleShape) else Modifier),
                        size = 56.dp, avatarId = id,
                    )
                }
            }
        }
        SoftButton(t("changeProfilePicture"), { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }, Modifier.fillMaxWidth())
        if (pendingId != null || photo != null) PrimaryButton(t("saveChanges"), {
            if (busy) return@PrimaryButton
            busy = true
            scope.launch {
                try {
                    saveAvatar(pendingId, photo)
                    pendingId = null; photo = null
                    Toasts.show(tr("profileSaved"), ToastKind.Success)
                } catch (e: CancellationException) { throw e } catch (e: Exception) {
                    Toasts.show(tr("profilePictureUploadFailed"), ToastKind.Error)
                } finally { busy = false }
            }
        }, Modifier.fillMaxWidth().padding(top = 8.dp), busy = busy)
    }
}
