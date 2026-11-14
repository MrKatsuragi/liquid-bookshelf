package com.liquidbookshelf.app.ui.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.StarBorder
import androidx.compose.material.icons.filled.StarHalf
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.Book
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.data.obj
import com.liquidbookshelf.app.ui.Avatar
import com.liquidbookshelf.app.ui.ConfirmDialog
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject
import java.net.URLEncoder
import java.text.Normalizer
import java.util.Locale

// ---------- Identity of a saved book for the community (contract 7.6, lib/community/model.js) ----------

private val markRange = Regex("[\\u0300-\\u036f]")

/** Server flavour of the search normaliser (lib/book-search/text.js). */
private fun normSearch(value: String?): String {
    var s = (value ?: "").replace(Regex("<[^>]*>"), " ").replace(Regex("\\s+"), " ").trim()
    s = s.replace("ß", "ss").replace("ẞ", "ss").replace("ı", "i").replace("İ", "i").replace("đ", "d").replace("Đ", "d")
        .replace("ł", "l").replace("Ł", "l").replace(Regex("['’`´]"), "")
    s = Normalizer.normalize(s.lowercase(Locale.ENGLISH), Normalizer.Form.NFKD).replace(markRange, "")
    return s.replace(Regex("[^a-z0-9]+"), " ").replace(Regex("\\s+"), " ").trim()
}

private fun encode(value: String) = URLEncoder.encode(value, "UTF-8").replace("+", "%20")

private fun communityEntity(book: Book): JsonObject? {
    val parts = isbnParts(book.isbn)
    val media = book.mediaType.orEmpty().ifEmpty { "book" }
    val meta = listOf(book.title.trim().take(300), book.author.trim().take(300), book.publisher, book.language, book.publicationYear, media, book.series, book.issueNumber).map(::normSearch)
    val fallback = if (meta.take(5).all { it.isNotEmpty() }) "metadata:" + meta.joinToString(":") { encode(it) } else ""
    val key = if (parts.valid) "isbn13:${parts.isbn13}" else fallback
    if (key.isEmpty()) return null
    return buildJsonObject {
        put("canonical_key", key)
        put("isbn13", parts.isbn13.ifEmpty { null }); put("isbn10", parts.isbn10.ifEmpty { null })
        put("title", book.title.trim().take(300)); put("author", book.author.trim().take(300))
        put("publisher", book.publisher.orEmpty().take(200)); put("language", book.language.orEmpty().take(30))
        putJsonObject("provider_identifiers") {}; putJsonObject("sourceIds") {}
        put("publication_year", book.publicationYear.orEmpty()); put("media_type", media)
        put("series", book.series.orEmpty()); put("issue_number", book.issueNumber.orEmpty())
        put("approximate", key.startsWith("metadata:"))
    }
}

private class Comment(val id: String, val body: String, val createdAt: String, val own: Boolean, val username: String, val avatarId: String, val avatarUrl: String)

private fun JsonObject.text(key: String): String = (this[key] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content.orEmpty()

private fun parseComment(o: JsonObject, forceOwn: Boolean = false): Comment {
    val profile = o["profile"] as? JsonObject
    return Comment(
        o.text("id"), o.text("body"), o.text("created_at"), forceOwn || (o["isOwn"] as? JsonPrimitive)?.booleanOrNull == true,
        profile?.text("username").orEmpty().ifEmpty { tr("readerFallback") }, profile?.text("avatarId").orEmpty(), profile?.text("avatarUrl").orEmpty(),
    )
}

private fun halfStars(value: Double) = String.format("%.1f", value)

private class CommunityModel(val entity: JsonObject) {
    val key = entity["canonical_key"]!!.let { (it as JsonPrimitive).content }
    var loading by mutableStateOf(true)
    var failed by mutableStateOf(false)
    var available by mutableStateOf(true)
    var myRating by mutableStateOf<Double?>(null)
    var count by mutableStateOf(0)
    var average by mutableStateOf<Double?>(null)
    val comments = mutableStateListOf<Comment>()

    suspend fun load() {
        try {
            val answer = SiteApi.get("/api/community", mapOf("key" to key)).obj
            available = (answer["available"] as? JsonPrimitive)?.booleanOrNull != false
            myRating = (answer["myRating"] as? JsonPrimitive)?.doubleOrNull
            val summary = answer["summary"] as? JsonObject
            count = (summary?.get("count") as? JsonPrimitive)?.intOrNull ?: 0
            average = (summary?.get("average") as? JsonPrimitive)?.doubleOrNull
            comments.clear()
            (answer["comments"] as? JsonArray)?.forEach { (it as? JsonObject)?.let { c -> comments.add(parseComment(c)) } }
            failed = false
        } catch (e: Exception) { failed = true }
        loading = false
    }

    /** Own rating changes the average at once; the server's answer replaces it. `rating` 0 clears. */
    suspend fun rate(rating: Double) {
        val previous = myRating; val oldCount = count; val oldAverage = average
        val total = (average ?: 0.0) * count
        val newCount = count - (if (previous != null) 1 else 0) + (if (rating > 0) 1 else 0)
        val newTotal = total - (previous ?: 0.0) + rating
        myRating = rating.takeIf { it > 0 }; count = newCount; average = if (newCount > 0) newTotal / newCount else null
        try {
            val answer = SiteApi.post("/api/community", buildJsonObject { put("action", "rating"); put("entity", entity); put("rating", rating) }).obj
            (answer["summary"] as? JsonObject)?.let { s ->
                count = (s["count"] as? JsonPrimitive)?.intOrNull ?: count; average = (s["average"] as? JsonPrimitive)?.doubleOrNull
            }
        } catch (e: Exception) {
            myRating = previous; count = oldCount; average = oldAverage
            Toasts.show(tr("communityRatingFailed"), ToastKind.Error)
        }
    }

    suspend fun send(body: String): Boolean = try {
        val answer = SiteApi.post("/api/community", buildJsonObject { put("action", "comment"); put("entity", entity); put("body", body) }).obj
        (answer["comment"] as? JsonObject)?.let { comments.add(parseComment(it, forceOwn = true)) }
        true
    } catch (e: Exception) { Toasts.show(tr("communityCommentFailed"), ToastKind.Error); false }

    suspend fun delete(comment: Comment) {
        val index = comments.indexOf(comment)
        if (index < 0) return
        comments.removeAt(index)
        try { SiteApi.delete("/api/community", buildJsonObject { put("commentId", comment.id) }) }
        catch (e: Exception) { comments.add(minOf(index, comments.size), comment); Toasts.show(tr("communityDeleteFailed"), ToastKind.Error) }
    }
}

@Composable
private fun Stars(value: Double, onPick: (Double) -> Unit) {
    Row {
        for (i in 1..5) {
            val icon = when { value >= i -> Icons.Filled.Star; value >= i - 0.5 -> Icons.Filled.StarHalf; else -> Icons.Filled.StarBorder }
            Box(
                Modifier.size(44.dp).pointerInput(i) { detectTapGestures { offset -> onPick(if (offset.x < size.width / 2f) i - 0.5 else i.toDouble()) } },
                contentAlignment = Alignment.Center,
            ) { Icon(icon, t("communityRateStars", "count" to i), Modifier.size(32.dp), tint = palette.accent) }
        }
    }
}

@Composable
fun CommunitySection(book: Book) {
    val entity = remember(book.id, book.isbn, book.title, book.author, book.publisher, book.language, book.publicationYear, book.mediaType, book.series, book.issueNumber) { communityEntity(book) }
    if (entity == null) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(t("communityUnavailableTitle"), color = palette.text, fontWeight = FontWeight.Bold)
            Text(t("communityUnavailableBody"), color = palette.muted, fontSize = 14.sp)
        }
        return
    }
    val model = remember(entity.toString()) { CommunityModel(entity) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(model) { model.load() }
    if (model.loading || !model.available) return
    if (model.failed) { Text(t("communityLoadFailed"), color = palette.muted); return }
    var draft by remember(model) { mutableStateOf("") }
    var sending by remember(model) { mutableStateOf(false) }
    var deleting by remember(model) { mutableStateOf<Comment?>(null) }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(t("communityRatingTitle"), color = palette.text, fontWeight = FontWeight.Bold)
        Text(
            if (model.count > 0 && model.average != null) halfStars(model.average!!) + " ★ · " + t("communityRatingCount", "count" to model.count) else t("communityNoRatings"),
            color = palette.muted, fontSize = 14.sp,
        )
        Stars(model.myRating ?: model.average ?: 0.0) { picked -> scope.launch { model.rate(picked) } }
        model.myRating?.let { mine ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(t("communityYourRating", "rating" to halfStars(mine).removeSuffix(".0")), Modifier.weight(1f), color = palette.text, fontSize = 14.sp)
                TextButton({ scope.launch { model.rate(0.0) } }) { Text(t("communityClearRating"), color = palette.accent) }
            }
        }
        Text(t("communityCommentsTitle"), Modifier.padding(top = 8.dp), color = palette.text, fontWeight = FontWeight.Bold)
        Text(t("communityCommentsPublic"), color = palette.muted, fontSize = 13.sp)
        if (model.comments.isEmpty()) Text(t("communityStartConversation"), color = palette.muted, fontSize = 14.sp)
        model.comments.forEach { c ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Avatar(c.username, size = 32.dp, url = c.avatarUrl.ifEmpty { null }, avatarId = c.avatarId)
                Column(Modifier.weight(1f)) {
                    Text(c.username + if (c.createdAt.length >= 10) " · " + c.createdAt.take(10) else "", color = palette.muted, fontSize = 12.sp)
                    Text(c.body, color = palette.text, fontSize = 14.sp)
                }
                if (c.own) IconButton({ deleting = c }) { Icon(Icons.Filled.Delete, t("communityDeleteComment"), tint = palette.muted) }
            }
        }
        LbTextField(draft, { if (it.length <= 1000) draft = it }, t("communityComposerAria"), Modifier.fillMaxWidth(), placeholder = t("communityComposerPlaceholder"), singleLine = false, minLines = 2)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("${draft.length}/1000", Modifier.weight(1f), color = palette.muted, fontSize = 12.sp)
            PrimaryButton(t("communitySendComment"), {
                scope.launch { sending = true; if (model.send(draft.trim())) draft = ""; sending = false }
            }, enabled = draft.isNotBlank(), busy = sending)
        }
    }
    deleting?.let { c ->
        ConfirmDialog(t("communityDeleteTitle"), t("communityDeleteBody"), t("communityDeleteConfirm"), danger = true,
            onDismiss = { deleting = null }, onConfirm = { scope.launch { model.delete(c) } })
    }
}
