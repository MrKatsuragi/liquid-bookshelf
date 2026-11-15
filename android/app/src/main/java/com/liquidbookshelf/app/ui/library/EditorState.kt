// What the Add / Edit Book form holds and how it saves, plus shrinking a cover photo before upload.
package com.liquidbookshelf.app.ui.library

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.os.Build
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.liquidbookshelf.app.data.Book
import com.liquidbookshelf.app.data.BookDraft
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.data.Tag
import com.liquidbookshelf.app.data.obj
import com.liquidbookshelf.app.data.string
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.tr
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.storage.storage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.ByteArrayOutputStream

class CoverError(message: String) : Exception(message)

/** Fits the photo into 900 x 1400 (never enlarges) and encodes WebP at quality 88 (contract 5.2). */
fun prepareCover(context: Context, uri: Uri): ByteArray {
    val resolver = context.contentResolver
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw CoverError(tr("imageOpenFailed"))
    val scale = minOf(900f / bounds.outWidth, 1400f / bounds.outHeight, 1f)
    val targetW = maxOf(1, (bounds.outWidth * scale).toInt()); val targetH = maxOf(1, (bounds.outHeight * scale).toInt())
    var sample = 1
    while (bounds.outWidth / (sample * 2) >= targetW && bounds.outHeight / (sample * 2) >= targetH) sample *= 2
    var bitmap = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
        ?: throw CoverError(tr("imageOpenFailed"))
    val degrees = runCatching {
        resolver.openInputStream(uri)?.use {
            when (android.media.ExifInterface(it).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION, 1)) {
                android.media.ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                android.media.ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                android.media.ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
        }
    }.getOrNull() ?: 0f
    if (degrees != 0f) bitmap = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, Matrix().apply { postRotate(degrees) }, true)
    val fit = minOf(900f / bitmap.width, 1400f / bitmap.height, 1f)
    if (fit < 1f) bitmap = Bitmap.createScaledBitmap(bitmap, maxOf(1, (bitmap.width * fit).toInt()), maxOf(1, (bitmap.height * fit).toInt()), true)
    val out = ByteArrayOutputStream()
    @Suppress("DEPRECATION")
    val format = if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP
    if (!bitmap.compress(format, 88, out)) throw CoverError(tr("imageCompressFailed"))
    return out.toByteArray()
}

/** Everything the Add/Edit form holds, plus the save sequence of contract 4.3 / 4.6 / 5. */
class EditorState(val original: Book?, prefill: BookDraft?) {
    private val src: BookDraft = original?.let {
        BookDraft(
            title = it.title, author = it.author, coverUrl = it.coverUrl, language = it.language, publisher = it.publisher,
            publicationYear = it.publicationYear, isbn = it.isbn, barcode = it.barcode, mediaType = it.mediaType.orEmpty(), series = it.series,
            issueNumber = it.issueNumber, status = it.status, isRead = it.isRead, lentTo = it.lentTo,
            tags = it.tags.map { tag -> tag.name }.filterNot(::isMeta),
        )
    } ?: prefill ?: BookDraft()

    var title by mutableStateOf(src.title)
    var author by mutableStateOf(src.author)
    var publisher by mutableStateOf(src.publisher.orEmpty())
    var isbn by mutableStateOf(src.isbn.orEmpty())
    var language by mutableStateOf(normalizeLang(src.language))
    var mediaType by mutableStateOf(normalizeMedia(src.mediaType).ifEmpty { "book" })
    var year by mutableStateOf(src.publicationYear.orEmpty())
    var series by mutableStateOf(src.series.orEmpty())
    var issue by mutableStateOf(src.issueNumber.orEmpty())
    var barcode by mutableStateOf(src.barcode.orEmpty())
    var status by mutableStateOf(src.status)
    var isRead by mutableStateOf(src.isRead)
    var lentTo by mutableStateOf(src.lentTo.orEmpty())
    var tagInput by mutableStateOf("")
    var coverUrl by mutableStateOf(src.coverUrl.orEmpty())
    var coverPath by mutableStateOf(original?.coverPath)
    var coverUri by mutableStateOf<Uri?>(null)
    var removeCover by mutableStateOf(false)
    var metadata by mutableStateOf(original?.tags?.map { it.name }?.filter(::isMeta)?.map { it.replace(metaPrefix, "") } ?: emptyList())
    val tags = mutableStateListOf<String>().apply { addAll(src.tags) }
    var showErrors by mutableStateOf(false)
    var saving by mutableStateOf(false)

    private fun snapshot() = listOf(
        title, author, publisher, isbn, language, mediaType, year, series, issue, barcode, status, isRead.toString(), lentTo, tagInput,
        coverUrl, coverPath.orEmpty(), (coverUri != null).toString(), removeCover.toString(), tags.sorted().toString(), metadata.sorted().toString(),
    ).joinToString("\u0001")
    private val baseline = snapshot()
    val dirty: Boolean get() = snapshot() != baseline

    val hasCover: Boolean get() = !removeCover && (coverUri != null || coverUrl.isNotBlank() || !coverPath.isNullOrBlank())

    /** Turns the typed text into chips: commas split, duplicates (accent-insensitive) are dropped. */
    fun commitTags() {
        tagInput.split(',').map { it.trim() }.filter { it.isNotEmpty() }.forEach { name ->
            if (tags.none { fold(it) == fold(name) }) tags.add(name)
        }
        tagInput = ""
    }

    fun clearCover() { coverPath = null; coverUri = null; removeCover = false }

    /** Contract 6.5: a chosen result fills the book details; status, read flag and tags stay as they are. */
    fun apply(c: Candidate) {
        val d = c.draft
        title = d.title; author = d.author; language = normalizeLang(d.language); publisher = d.publisher.orEmpty()
        year = d.publicationYear.orEmpty(); isbn = d.isbn.orEmpty(); coverUrl = d.coverUrl.orEmpty()
        series = d.series.orEmpty(); issue = d.issueNumber.orEmpty(); mediaType = normalizeMedia(d.mediaType).ifEmpty { "book" }
        barcode = d.barcode.orEmpty(); metadata = c.meta
        clearCover()
    }

    private fun warn(key: String): Boolean { Toasts.show(tr(key), ToastKind.Info); return false }

    /** True when the book was saved and the screen can close. Failures show their own message. */
    suspend fun save(context: Context): Boolean {
        val uid = Session.userId ?: return warn("signInFirst")
        commitTags()
        showErrors = true
        if (title.isBlank()) return warn("addBookTitleFirst")
        if (author.isBlank()) return warn("addBookAuthorFirst")
        if (status == "lent" && lentTo.isBlank()) return warn("lentNeedsName")
        if (year.isNotBlank() && !Regex("^\\d{4}$").matches(year.trim())) {
            Toasts.show("Enter the year with four digits, for example 2024.", ToastKind.Info); return false
        }
        val bucket = supabase.storage.from("book-covers")
        var uploaded: String? = null
        val row: Book
        try {
            coverUri?.let { uri ->
                val bytes = try { withContext(Dispatchers.IO) { prepareCover(context, uri) } }
                catch (e: CoverError) { Toasts.show(e.message.orEmpty(), ToastKind.Error); return false }
                val path = "$uid/cover-${System.currentTimeMillis()}.webp"
                try { bucket.upload(path, bytes) { upsert = true; contentType = io.ktor.http.ContentType.parse("image/webp") } }
                catch (e: Exception) { Toasts.show(tr("coverUploadFailed"), ToastKind.Error); return false }
                uploaded = path
            }
            val typedUrl = coverUrl.trim()
            val nextPath: String? = when {
                uploaded != null -> uploaded
                removeCover -> null
                original != null && typedUrl != original.coverUrl.orEmpty() -> null
                else -> coverPath
            }
            val payload = buildJsonObject {
                put("user_id", uid); put("title", title.trim()); put("author", author.trim().ifEmpty { "Unknown author" })
                put("cover_url", if (removeCover) null else typedUrl.ifEmpty { null }); put("cover_path", nextPath)
                put("language", language.ifEmpty { null }); put("publisher", publisher.trim().ifEmpty { null })
                put("publication_year", year.trim().ifEmpty { null }); put("isbn", isbn.trim().ifEmpty { null })
                put("status", status); put("is_read", isRead); put("lent_to", if (status == "lent") lentTo.trim() else null)
                put("barcode", barcode.trim().ifEmpty { null }); put("media_type", mediaType.ifEmpty { null })
                put("series", series.trim().ifEmpty { null }); put("issue_number", issue.trim().ifEmpty { null })
            }
            row = if (original == null) supabase.from("books").insert(payload) { select() }.decodeSingle<Book>()
            else supabase.from("books").update(payload) { filter { eq("id", original.id) }; select() }.decodeSingle<Book>()
        } catch (e: Exception) {
            uploaded?.let { runCatching { bucket.delete(it) } }
            Toasts.error(e); return false
        }

        var saved = row
        var warning: String? = null
        val importUrl = coverUrl.trim()
        if (coverUri == null && !removeCover && importUrl.isNotEmpty() && (original == null || importUrl != original.coverUrl.orEmpty())) {
            try {
                val answer = SiteApi.post("/api/book-cover/import", buildJsonObject { put("bookId", saved.id); put("externalCoverUrl", importUrl) }).obj
                val path = answer.string("coverPath")
                if (path.isNullOrBlank()) warning = tr("coverBackupSkipped") else saved = saved.copy(coverPath = path)
            } catch (e: Exception) { warning = tr("coverBackupSkipped") }
        }
        val savedTags = try { syncTags(uid, saved.id) } catch (e: Exception) {
            Library.putLocal(saved.copy(tags = original?.tags ?: emptyList()))
            Toasts.error(e); return false
        }
        original?.coverPath?.let { if (it != saved.coverPath) Library.removeCoverIfUnreferenced(it, saved.id) }
        Library.putLocal(saved.copy(tags = savedTags))
        if (warning != null) Toasts.show(warning, ToastKind.Info) else Toasts.show(tr(if (original == null) "bookAdded" else "bookUpdated"), ToastKind.Success)
        return true
    }

    /** Contract 4.6: drop the old links, reuse tags by folded name, create the missing ones, link them all. */
    private suspend fun syncTags(uid: String, bookId: String): List<Tag> {
        val names = (tags.map { it.trim() }.filter { it.isNotEmpty() && !isMeta(it) } + metadata.map { "meta:$it" }).distinct()
        supabase.from("book_tags").delete { filter { eq("book_id", bookId) } }
        if (names.isEmpty()) return emptyList()
        val dictionary = Library.tags.value.toMutableList()
        val used = ArrayList<Tag>()
        for (name in names) {
            val tag = dictionary.firstOrNull { fold(it.name) == fold(name) }
                ?: supabase.from("tags").insert(buildJsonObject { put("user_id", uid); put("name", name) }) { select() }.decodeSingle<Tag>().also { dictionary.add(it) }
            if (used.none { it.id == tag.id }) used.add(tag)
        }
        supabase.from("book_tags").insert(used.map { buildJsonObject { put("book_id", bookId); put("tag_id", it.id) } })
        Library.tags.value = dictionary.sortedBy { it.name.lowercase() }
        return used
    }
}
