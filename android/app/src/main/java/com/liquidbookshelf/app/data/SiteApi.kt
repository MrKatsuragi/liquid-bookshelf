// Calls to the website's own /api routes with a browser-style session cookie, plus small JSON readers.
package com.liquidbookshelf.app.data

import android.util.Base64
import io.github.jan.supabase.auth.auth
import io.ktor.client.HttpClient
import io.ktor.client.engine.okhttp.OkHttp
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.timeout
import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.forms.FormBuilder
import io.ktor.client.request.forms.MultiPartFormDataContent
import io.ktor.client.request.forms.formData
import io.ktor.client.request.header
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpMethod
import io.ktor.http.contentType
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

/** A non-2xx answer from the website. `message` is the server's own `error` text when it sent one. */
class ApiError(val status: Int, message: String) : Exception(message)

/**
 * The website's own /api routes (book search, covers, ratings, social, community, feedback).
 * They only know the browser's cookie session, so each call carries the same cookie a browser would send.
 */
object SiteApi {
    private val http = HttpClient(OkHttp) {
        expectSuccess = false
        install(HttpTimeout) { requestTimeoutMillis = 20_000; connectTimeoutMillis = 10_000 }
    }

    /**
     * The `@supabase/ssr` cookie for the current session, or null when signed out. The refresh token is
     * left out on purpose: if the server refreshed, it would rotate the token and sign this app out.
     */
    fun authCookie(): String? {
        val session = supabase.auth.currentSessionOrNull() ?: return null
        val payload = buildJsonObject {
            put("access_token", session.accessToken)
            put("refresh_token", "")
            put("token_type", "bearer")
            put("expires_in", session.expiresIn)
            put("expires_at", session.expiresAt.epochSeconds)
            put("user", buildJsonObject { put("id", session.user?.id ?: "") })
        }
        val value = "base64-" + Base64.encodeToString(
            payload.toString().toByteArray(), Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP,
        )
        val chunks = value.chunked(3180)
        return if (chunks.size == 1) "${Config.AUTH_COOKIE}=$value"
        else chunks.mapIndexed { index, chunk -> "${Config.AUTH_COOKIE}.$index=$chunk" }.joinToString("; ")
    }

    /** The server treats a token with under 90 s left as expired, so renew a little before that. */
    suspend fun ensureFreshSession() {
        val session = supabase.auth.currentSessionOrNull() ?: return
        if (session.expiresAt.epochSeconds - System.currentTimeMillis() / 1000 < 180)
            runCatching { supabase.auth.refreshCurrentSession() }
    }

    private suspend fun call(method: HttpMethod, path: String, build: HttpRequestBuilder.() -> Unit): JsonElement {
        ensureFreshSession()
        val response = http.request(Config.SITE + path) {
            this.method = method
            header("Origin", Config.SITE)
            authCookie()?.let { header("Cookie", it) }
            build()
        }
        val text = response.bodyAsText()
        val body = runCatching { json.parseToJsonElement(text) }.getOrDefault(JsonNull)
        if (response.status.value !in 200..299) {
            val message = (body as? JsonObject)?.get("error")?.let { runCatching { it.jsonPrimitive.content }.getOrNull() }
            android.util.Log.w("SiteApi", "${method.value} ${path.substringBefore('?')} ->${response.status.value} $message")
            throw ApiError(response.status.value, message ?: "HTTP ${response.status.value}")
        }
        return body
    }

    // Written into the address itself: Ktor's parameter() calls were silently lost here (seen on the emulator).
    private fun query(params: Map<String, String?>): String {
        val pairs = params.filterValues { it != null }.map { (key, value) -> key + "=" + java.net.URLEncoder.encode(value, "UTF-8") }
        return if (pairs.isEmpty()) "" else "?" + pairs.joinToString("&")
    }

    suspend fun get(path: String, params: Map<String, String?> = emptyMap()): JsonElement =
        call(HttpMethod.Get, path + query(params)) {}

    suspend fun post(path: String, body: JsonElement): JsonElement =
        call(HttpMethod.Post, path) { contentType(ContentType.Application.Json); setBody(body.toString()) }

    suspend fun delete(path: String, body: JsonElement? = null, params: Map<String, String?> = emptyMap()): JsonElement =
        call(HttpMethod.Delete, path + query(params)) {
            if (body != null) { contentType(ContentType.Application.Json); setBody(body.toString()) }
        }

    suspend fun postMultipart(path: String, parts: FormBuilder.() -> Unit): JsonElement =
        // Photo uploads get longer than other calls: a slow phone network can need more than 20 s.
        call(HttpMethod.Post, path) { timeout { requestTimeoutMillis = 60_000 }; setBody(MultiPartFormDataContent(formData(parts))) }

    /** Absolute URL for an image served by the website (the image loader adds the cookie itself). */
    fun url(path: String): String = if (path.startsWith("http")) path else Config.SITE + path
}

val JsonElement.obj: JsonObject get() = jsonObject

// Single values out of a website answer: a missing key, JSON null or a wrong type gives "" (string) or null.
fun JsonObject.string(key: String): String = (this[key] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content.orEmpty()
fun JsonObject.double(key: String): Double? = (this[key] as? JsonPrimitive)?.doubleOrNull
fun JsonObject.int(key: String): Int? = (this[key] as? JsonPrimitive)?.intOrNull
fun JsonObject.bool(key: String): Boolean? = (this[key] as? JsonPrimitive)?.booleanOrNull
