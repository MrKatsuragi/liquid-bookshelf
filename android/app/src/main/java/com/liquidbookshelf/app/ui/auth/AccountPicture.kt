// Edit Profile Picture page of Settings: built-in avatars or an uploaded photo.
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
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.ui.text.style.TextAlign
import com.liquidbookshelf.app.ui.Lucide
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.OwnAvatar
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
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

/** Edit Profile Picture page: preview, the 8 built-in pictures, a photo from the system picker, then Back / Save. */
@Composable
fun AccountPictureScreen() {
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
    val tileShape = RoundedCornerShape(10.dp)

    SettingsPage(t("editProfilePicture")) {
        SettingsBody {
            Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                when {
                    preview != null -> Image(preview, null, Modifier.size(88.dp).clip(CircleShape), contentScale = ContentScale.Crop)
                    pendingId != null -> Avatar(name, size = 88.dp, avatarId = pendingId)
                    else -> OwnAvatar(size = 88.dp)
                }
            }
            if (preview != null) Text(t("avatarsSyncNote"), color = palette.muted, fontSize = 13.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
            DEFAULT_AVATARS.chunked(4).forEach { row ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { id ->
                        val on = id == selected
                        Box(
                            Modifier.weight(1f).height(52.dp).clip(tileShape)
                                .background(palette.text.copy(alpha = if (on) .12f else .05f))
                                .border(.8.dp, if (on) palette.accent else palette.text.copy(alpha = .1f), tileShape)
                                .clickable { pendingId = id; photo = null },
                            contentAlignment = Alignment.Center,
                        ) { Avatar(name, size = 36.dp, avatarId = id) }
                    }
                }
            }
            Column(
                Modifier.fillMaxWidth().height(68.dp).clip(tileShape).background(palette.text.copy(alpha = .05f))
                    .border(.8.dp, palette.text.copy(alpha = .1f), tileShape)
                    .clickable { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterVertically),
            ) {
                Icon(Lucide.Camera, null, Modifier.size(16.dp), tint = palette.text)
                Text(t("changeProfilePicture"), color = palette.text, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            }
            ChildActions(t("saveChanges"), pendingId != null || photo != null, busy, Lucide.Check) {
                busy = true
                scope.launch {
                    try {
                        saveAvatar(pendingId, photo)
                        Toasts.show(tr("profileSaved"), ToastKind.Success)
                        Nav.back()
                    } catch (e: CancellationException) { throw e } catch (e: Exception) {
                        Toasts.show(tr("profilePictureUploadFailed"), ToastKind.Error)
                    } finally { busy = false }
                }
            }
        }
    }
}
