package com.liquidbookshelf.app.ui.social

import com.liquidbookshelf.app.data.ApiError
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.data.json
import com.liquidbookshelf.app.ui.SocialBadge
import com.liquidbookshelf.app.ui.Toasts
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.add
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.put
import java.time.Instant

// ---- JSON shapes of /api/social (see docs/contract-social.md) ----

@Serializable data class Identity(
    val id: String = "", val username: String = "Reader", val avatarId: String = "", val avatarUrl: String? = null,
)
@Serializable data class Friendship(
    val id: String,
    @SerialName("requester_user_id") val requesterId: String = "",
    @SerialName("recipient_user_id") val recipientId: String = "",
    val status: String = "pending",
)
@Serializable data class Cursor(val before: String, val beforeId: String)
@Serializable data class DashboardResponse(
    val friendships: List<Friendship> = emptyList(), val users: List<Identity> = emptyList(),
    val libraryShares: Map<String, Boolean> = emptyMap(), val lastActivity: Map<String, String> = emptyMap(), val next: Cursor? = null,
)
@Serializable data class SearchResponse(val users: List<Identity> = emptyList(), val friendships: List<Friendship> = emptyList())
@Serializable data class ShareBook(
    val title: String = "", val author: String = "", val isbn: String? = null,
    @SerialName("cover_url") val coverUrl: String? = null, @SerialName("cover_version") val coverVersion: String? = null,
)
@Serializable data class ShareItem(val position: Int = 1, val book: ShareBook = ShareBook())
@Serializable data class Recommendation(
    val id: String,
    @SerialName("sender_user_id") val senderId: String = "",
    val message: String = "",
    @SerialName("book_share_items") val items: List<ShareItem> = emptyList(),
)
@Serializable data class InboxResponse(
    val recommendations: List<Recommendation> = emptyList(), val users: List<Identity> = emptyList(),
    val total: Int? = null, val next: Cursor? = null,
)
@Serializable data class LibraryBook(
    val id: String, val title: String = "", val author: String = "",
    @SerialName("is_read") val isRead: Boolean = false,
    @SerialName("cover_url") val coverUrl: String? = null, @SerialName("cover_version") val coverVersion: String? = null,
)
@Serializable data class LibraryPage(val books: List<LibraryBook> = emptyList(), val next: Cursor? = null)

data class AcceptResult(val added: Int, val alreadyProcessed: Boolean)

/** Runs `block`; on failure raises a toast and returns false (cancellation passes through). */
suspend fun guarded(block: suspend () -> Unit): Boolean = try { block(); true } catch (e: CancellationException) { throw e } catch (e: Exception) { Toasts.error(e); false }

/** Friends and Inbox state shared by every social screen, plus the repository over SiteApi. */
object Social {
    data class Dash(
        val friendships: List<Friendship> = emptyList(), val users: Map<String, Identity> = emptyMap(),
        val libraryShares: Map<String, Boolean> = emptyMap(), val lastActivity: Map<String, String> = emptyMap(),
        val next: Cursor? = null, val loaded: Boolean = false, val unavailable: Boolean = false, val failed: Boolean = false,
    )
    data class Inbox(
        val items: List<Recommendation> = emptyList(), val users: Map<String, Identity> = emptyMap(),
        val total: Int = 0, val next: Cursor? = null, val loaded: Boolean = false, val unavailable: Boolean = false, val failed: Boolean = false,
    )

    val dash = MutableStateFlow(Dash())
    val inbox = MutableStateFlow(Inbox())

    private fun off(e: Exception) = e is ApiError && e.status == 503
    private inline fun <reified T> decode(element: JsonElement): T = json.decodeFromJsonElement<T>(element)
    private fun cursor(c: Cursor?) = mapOf("before" to c?.before, "beforeId" to c?.beforeId)
    private fun JsonElement.objectOrEmpty(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())

    private fun updateBadge() {
        val me = Session.userId.orEmpty()
        val requests = dash.value.friendships.count { it.status == "pending" && it.recipientId == me }
        SocialBadge.count.value = inbox.value.total + requests
    }

    /** Loads the Inbox tab count (recommendations waiting + incoming requests). Never throws. */
    suspend fun refreshBadge() {
        try { coroutineScope { val a = async { loadDashboard() }; val b = async { loadInbox() }; a.await(); b.await() } }
        catch (e: CancellationException) { throw e } catch (e: Exception) { /* badge stays as it was */ }
    }

    /** First page replaces the list; `more` appends the next page and throws on failure. */
    suspend fun loadDashboard(more: Boolean = false) {
        val from = if (more) dash.value.next ?: return else null
        try {
            val r = decode<DashboardResponse>(SiteApi.get("/api/social", cursor(from)))
            val old = dash.value
            dash.value = if (more) Dash(
                (old.friendships + r.friendships).distinctBy { it.id }, old.users + r.users.associateBy { it.id },
                old.libraryShares + r.libraryShares, old.lastActivity + r.lastActivity, r.next, loaded = true,
            ) else Dash(r.friendships, r.users.associateBy { it.id }, r.libraryShares, r.lastActivity, r.next, loaded = true)
        } catch (e: CancellationException) { throw e } catch (e: Exception) {
            if (off(e)) dash.value = Dash(loaded = true, unavailable = true)
            else if (more) throw e else dash.value = dash.value.copy(loaded = true, failed = true)
        }
        updateBadge()
    }

    suspend fun loadInbox(more: Boolean = false) {
        val from = if (more) inbox.value.next ?: return else null
        try {
            val r = decode<InboxResponse>(SiteApi.get("/api/social", mapOf("view" to "inbox") + cursor(from)))
            val old = inbox.value
            inbox.value = if (more) Inbox(
                (old.items + r.recommendations).distinctBy { it.id }, old.users + r.users.associateBy { it.id },
                old.total, r.next, loaded = true,
            ) else Inbox(r.recommendations, r.users.associateBy { it.id }, r.total ?: r.recommendations.size, r.next, loaded = true)
        } catch (e: CancellationException) { throw e } catch (e: Exception) {
            if (off(e)) inbox.value = Inbox(loaded = true, unavailable = true)
            else if (more) throw e else inbox.value = inbox.value.copy(loaded = true, failed = true)
        }
        updateBadge()
    }

    suspend fun search(query: String): SearchResponse = decode(SiteApi.get("/api/social", mapOf("q" to query)))

    suspend fun friendLibrary(friendId: String, from: Cursor?): LibraryPage =
        decode(SiteApi.get("/api/social", mapOf("library" to friendId) + cursor(from)))

    private suspend fun act(action: String, build: JsonObjectBuilder.() -> Unit = {}): JsonElement {
        val answer = SiteApi.post("/api/social", buildJsonObject { put("action", action); build() })
        return answer.objectOrEmpty()["result"] ?: JsonNull
    }

    /** request: `id` = the other reader's user id. accept / ignore / cancel / remove: `id` = the friendship id. */
    suspend fun friendshipAction(action: String, id: String) {
        act(action) { put("targetId", id) }
        loadDashboard()
    }

    suspend fun setLibraryShare(friendId: String, visible: Boolean) {
        act("privacy") { put("targetId", friendId); put("visible", visible) }
        dash.value = dash.value.copy(libraryShares = dash.value.libraryShares + (friendId to visible))
    }

    suspend fun sendShare(friendId: String, bookIds: List<String>, message: String, key: String) {
        act("send-share") {
            put("recipientId", friendId)
            put("bookIds", buildJsonArray { bookIds.forEach { add(it) } })
            put("message", message)
            put("idempotencyKey", key)
        }
        dash.value = dash.value.copy(lastActivity = dash.value.lastActivity + (friendId to Instant.now().toString()))
    }

    suspend fun ignoreShare(id: String) {
        act("ignore-share") { put("targetId", id) }
        removeRecommendation(id)
    }

    suspend fun acceptShare(id: String, positions: List<Int>?): AcceptResult {
        val result = act("accept-share") {
            put("targetId", id)
            if (positions != null) put("positions", buildJsonArray { positions.forEach { add(it) } })
        }.objectOrEmpty()
        removeRecommendation(id)
        val added = ((result["added"] as? JsonArray)?.size ?: 0) + ((result["recovered"] as? JsonArray)?.size ?: 0)
        return AcceptResult(added, (result["alreadyProcessed"] as? JsonPrimitive)?.booleanOrNull == true)
    }

    private fun removeRecommendation(id: String) {
        val old = inbox.value
        inbox.value = old.copy(items = old.items.filterNot { it.id == id }, total = maxOf(0, old.total - 1))
        updateBadge()
    }
}

// ---- small helpers over the shared state ----

fun Social.Dash.identity(id: String): Identity = users[id] ?: Identity(id)

/** Accepted friends with their identity, newest activity first or A-Z. */
fun Social.Dash.friends(me: String, recent: Boolean): List<Pair<Friendship, Identity>> {
    val list = friendships.filter { it.status == "accepted" }.map { it to identity(if (it.requesterId == me) it.recipientId else it.requesterId) }
    val byName = compareBy<Pair<Friendship, Identity>, String>(String.CASE_INSENSITIVE_ORDER) { it.second.username }
    return if (recent) list.sortedWith(compareByDescending<Pair<Friendship, Identity>> { lastActivity[it.second.id].orEmpty() }.then(byName))
    else list.sortedWith(byName)
}
