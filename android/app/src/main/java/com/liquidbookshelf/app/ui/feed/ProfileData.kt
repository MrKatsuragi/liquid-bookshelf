// Reader profile data and the Supabase calls that load a profile and pages of its library.
package com.liquidbookshelf.app.ui.feed

import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.data.json
import com.liquidbookshelf.app.data.supabase
import io.github.jan.supabase.postgrest.postgrest
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

@Serializable
data class ProfileBook(
    val id: String,
    val title: String = "",
    val author: String = "",
    @SerialName("is_read") val isRead: Boolean = false,
    @SerialName("media_type") val mediaType: String? = null,
    @SerialName("created_at") val createdAt: String? = null,
    @SerialName("cover_url") val coverUrl: String? = null,
    @SerialName("cover_revision") val coverRevision: String? = null,
)

@Serializable
data class ProfileStats(val books: Int = 0, val read: Int = 0, val thisYear: Int = 0, val friends: Int = 0)

@Serializable
data class ReaderProfile(
    val userId: String,
    val username: String = "",
    val avatarId: String? = null,
    val avatarRevision: String? = null,
    val bannerRevision: String? = null,
    val access: String = "limited",   // self | full | limited
    val relation: String = "none",    // self | friend | sent | received | none
    val public: Boolean = false,
    val bio: String = "",
    val memberSince: String? = null,
    val libraryVisible: Boolean = false,
    val stats: ProfileStats? = null,
    val favorites: List<ProfileBook> = emptyList(),
)

data class LibraryQuery(val read: String = "all", val search: String = "", val sort: String = "recent")

/** Null when the profile is missing or not visible. Throws on network failure. */
suspend fun fetchReaderProfile(handle: String): ReaderProfile? {
    val raw = supabase.postgrest.rpc("reader_profile", buildJsonObject { put("handle", handle) }).data
    val element = json.parseToJsonElement(raw)
    if (element is JsonNull || element !is JsonObject) return null
    return json.decodeFromJsonElement(ReaderProfile.serializer(), element)
}

/** One page (max 48) of a reader's library. Throws when the library is unavailable. */
suspend fun fetchProfileBooks(handle: String, query: LibraryQuery, offset: Int): List<ProfileBook> {
    val raw = supabase.postgrest.rpc("reader_profile_books", buildJsonObject {
        put("handle", handle)
        put("read_filter", query.read)
        put("search", query.search.trim().take(80))
        put("sort_by", query.sort)
        put("page_offset", offset)
    }).data
    val element: JsonElement = json.parseToJsonElement(raw)
    return json.decodeFromJsonElement(ListSerializer(ProfileBook.serializer()), element)
}

private val hex32 = Regex("^[a-f0-9]{32}$")

/** Website image of another reader (the image loader adds the session cookie). Null when there is no revision. */
fun profileImageUrl(owner: String, kind: String, revision: String?, book: String? = null): String? {
    if (revision == null || !hex32.matches(revision)) return null
    val extra = if (book != null) "&book=$book" else ""
    return SiteApi.url("/api/profile/image?owner=$owner&kind=$kind$extra&v=$revision")
}
