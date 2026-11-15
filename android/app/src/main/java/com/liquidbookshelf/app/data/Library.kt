// The reader's own books: sync with Supabase, the on-device copy, mark read, delete, and signed file links.
package com.liquidbookshelf.app.data

import android.content.Context
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.postgrest.query.Columns
import io.github.jan.supabase.postgrest.query.Order
import io.github.jan.supabase.storage.storage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.File
import kotlin.time.Duration.Companion.hours

enum class LoadState { Idle, Loading, Ready, Error }

/** Reads a whole table in pages of 500 rows (PostgREST caps one answer); `page(from, to)` fetches one inclusive range. */
suspend fun <T> fetchAllPages(page: suspend (from: Long, to: Long) -> List<T>): List<T> {
    val all = ArrayList<T>()
    var offset = 0L
    while (true) {
        val rows = page(offset, offset + 499)
        all += rows
        if (rows.size < 500) return all
        offset += 500
    }
}

/**
 * The signed-in reader's books, kept in memory and mirrored to a file so the shelf opens instantly
 * and a sync only downloads rows that changed (same manifest + delta approach as the website).
 */
object Library {
    val books = MutableStateFlow<List<Book>>(emptyList())
    val tags = MutableStateFlow<List<Tag>>(emptyList())
    val state = MutableStateFlow(LoadState.Idle)
    /** True when the list on screen is the saved copy because the last sync failed. */
    val showingCache = MutableStateFlow(false)

    private lateinit var appContext: Context
    private val refreshLock = Mutex()
    private val signedUrls = HashMap<String, Pair<String, Long>>()

    fun init(context: Context) { appContext = context.applicationContext }

    @Serializable private data class TagLink(@SerialName("tag_id") val tagId: String)
    @Serializable private data class ManifestRow(
        val id: String,
        @SerialName("updated_at") val updatedAt: String? = null,
        @SerialName("cover_path") val coverPath: String? = null,
        @SerialName("cover_url") val coverUrl: String? = null,
        @SerialName("book_tags") val bookTags: List<TagLink> = emptyList(),
    )

    private fun cacheFile(uid: String) = File(appContext.filesDir, "library-$uid.json")

    fun byId(id: String): Book? = books.value.firstOrNull { it.id == id }

    fun clear() {
        books.value = emptyList(); tags.value = emptyList()
        state.value = LoadState.Idle; showingCache.value = false
        signedUrls.clear()
    }

    suspend fun refresh(): Unit = refreshLock.withLock {
        val uid = Session.userId ?: return
        if (books.value.isEmpty()) {
            state.value = LoadState.Loading
            val cached = withContext(Dispatchers.IO) {
                runCatching { json.decodeFromString(ListSerializer(Book.serializer()), cacheFile(uid).readText()) }.getOrNull()
            }
            if (!cached.isNullOrEmpty() && Session.userId == uid) books.value = cached
        }
        try {
            val manifest = fetchAllPages { from, to ->
                supabase.from("books").select(Columns.raw("id,updated_at,cover_path,cover_url,book_tags(tag_id)")) {
                    filter { eq("user_id", uid) }; order("id", Order.ASCENDING); range(from, to)
                }.decodeList<ManifestRow>()
            }.distinctBy { it.id }
            val allTags = fetchAllPages { from, to ->
                supabase.from("tags").select {
                    filter { eq("user_id", uid) }; order("name", Order.ASCENDING); order("id", Order.ASCENDING); range(from, to)
                }.decodeList<Tag>()
            }
            val known = books.value.associateBy { it.id }
            val changed = manifest.filter { row ->
                val have = known[row.id]
                have == null || have.updatedAt != row.updatedAt ||
                    have.coverPath.orEmpty() != row.coverPath.orEmpty() || have.coverUrl.orEmpty() != row.coverUrl.orEmpty()
            }.map { it.id }
            val fresh = coroutineScope {
                changed.chunked(100).chunked(3).flatMap { group ->
                    group.map { ids ->
                        async { supabase.from("books").select { filter { eq("user_id", uid); isIn("id", ids) } }.decodeList<Book>() }
                    }.awaitAll().flatten()
                }
            }.associateBy { it.id }
            if (Session.userId != uid) return
            val tagById = allTags.associateBy { it.id }
            val merged = manifest.mapNotNull { row ->
                (fresh[row.id] ?: known[row.id])?.copy(tags = row.bookTags.mapNotNull { tagById[it.tagId] })
            }.sortedByDescending { it.createdAt }
            tags.value = allTags
            publish(merged)
            showingCache.value = false
            state.value = LoadState.Ready
        } catch (error: Exception) {
            if (Session.userId != uid) return
            showingCache.value = books.value.isNotEmpty()
            state.value = if (books.value.isNotEmpty()) LoadState.Ready else LoadState.Error
        }
    }

    private suspend fun publish(list: List<Book>) {
        books.value = list
        val uid = Session.userId ?: return
        withContext(Dispatchers.IO) {
            runCatching { cacheFile(uid).writeText(json.encodeToString(ListSerializer(Book.serializer()), list)) }
        }
    }

    /** Adds or replaces a book in the on-screen list after a save (newest first, like the website). */
    suspend fun putLocal(book: Book) =
        publish((books.value.filterNot { it.id == book.id } + book).sortedByDescending { it.createdAt })

    suspend fun removeLocal(ids: Collection<String>) = publish(books.value.filterNot { it.id in ids })

    suspend fun setRead(ids: List<String>, read: Boolean) {
        if (ids.isEmpty()) return
        supabase.from("books").update(buildJsonObject { put("is_read", read) }) { filter { isIn("id", ids) } }
        publish(books.value.map { if (it.id in ids) it.copy(isRead = read) else it })
    }

    suspend fun delete(ids: List<String>) {
        if (ids.isEmpty()) return
        val paths = books.value.filter { it.id in ids }.mapNotNull { it.coverPath }.distinct()
        supabase.from("books").delete { filter { isIn("id", ids) } }
        removeLocal(ids)
        paths.forEach { removeCoverIfUnreferenced(it, null) }
    }

    /** Deletes a private cover file once no other book of this reader points at it. Failures are ignored. */
    suspend fun removeCoverIfUnreferenced(path: String, exceptBookId: String?) {
        runCatching {
            val users = supabase.from("books").select(Columns.list("id")) { filter { eq("cover_path", path) }; limit(2) }
                .decodeList<ManifestRow>()
            if (users.none { it.id != exceptBookId }) supabase.storage.from("book-covers").delete(path)
        }
    }

    /** A one-hour link to a private file, reused until a minute before it runs out. Null when it can't be made. */
    suspend fun signedUrl(bucket: String, path: String): String? {
        val key = "$bucket/$path"
        signedUrls[key]?.let { (url, expires) -> if (expires - System.currentTimeMillis() > 60_000) return url }
        return runCatching {
            val url = supabase.storage.from(bucket).createSignedUrl(path, 1.hours)
            val full = if (url.startsWith("http")) url else "${Config.SUPABASE_URL}/storage/v1/${url.trimStart('/')}"
            signedUrls[key] = full to System.currentTimeMillis() + 3_600_000
            full
        }.getOrNull()
    }
}
