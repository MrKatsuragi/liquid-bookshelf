// ISBN and barcode detection, reading book-search results, and the search requests to the website.
package com.liquidbookshelf.app.ui.library

import com.liquidbookshelf.app.data.BookDraft
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.data.obj
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

// ---------- ISBN and barcode detection (contract 6.2) ----------

data class IsbnParts(val valid: Boolean, val isbn10: String, val isbn13: String)

private fun check13(first12: String): Char {
    val sum = first12.mapIndexed { i, c -> (c - '0') * (if (i % 2 == 0) 1 else 3) }.sum()
    return '0' + (10 - sum % 10) % 10
}

private fun check10(first9: String): Char {
    val sum = first9.mapIndexed { i, c -> (c - '0') * (10 - i) }.sum()
    val r = (11 - sum % 11) % 11
    return if (r == 10) 'X' else '0' + r
}

private fun isbn10Ok(s: String): Boolean {
    if (s.length != 10) return false
    var sum = 0
    for (i in 0 until 10) {
        val c = s[i]
        val v = when {
            c.isDigit() -> c - '0'
            c == 'X' && i == 9 -> 10
            else -> return false
        }
        sum += v * (10 - i)
    }
    return sum % 11 == 0
}

private fun isbn13Ok(s: String): Boolean =
    s.length == 13 && s.all { it.isDigit() } && (s.startsWith("978") || s.startsWith("979")) &&
        s.mapIndexed { i, c -> (c - '0') * (if (i % 2 == 0) 1 else 3) }.sum() % 10 == 0

/** ISBN-10 or -13 checked and converted both ways (ISBN-10 exists only for 978 prefixes). */
fun isbnParts(raw: String?): IsbnParts {
    val s = (raw ?: "").uppercase().filter { it.isDigit() || it == 'X' }
    return when {
        isbn10Ok(s) -> IsbnParts(true, s, "978" + s.take(9) + check13("978" + s.take(9)))
        isbn13Ok(s) -> IsbnParts(true, if (s.startsWith("978")) s.substring(3, 12) + check10(s.substring(3, 12)) else "", s)
        else -> IsbnParts(false, "", "")
    }
}

private fun gtinOk(d: String): Boolean {
    if (d.length < 8 || !d.all { it.isDigit() }) return false
    var sum = 0
    d.dropLast(1).reversed().forEachIndexed { i, c -> sum += (c - '0') * (if (i % 2 == 0) 3 else 1) }
    return (10 - sum % 10) % 10 == d.last() - '0'
}

/** `lookup` is "isbn", "comic", "identifier" or "text". */
data class Ident(val type: String, val value: String, val lookup: String)

fun detectIdentifier(input: String, format: String? = null): Ident {
    val raw = input.trim()
    if (raw.isEmpty()) return Ident("text", "", "text")
    if (!Regex("^[0-9Xx\\s+.\\-]+$").matches(raw)) return Ident("text", raw, "text")
    val parts = isbnParts(raw)
    val clean = raw.uppercase().filter { it.isDigit() || it == 'X' }
    if (parts.valid) return if (clean.length == 10) Ident("isbn10", clean, "isbn") else Ident("isbn13", clean, "isbn")
    val digits = raw.filter { it.isDigit() }
    if ((digits.length == 17 || digits.length == 18) && gtinOk(digits.dropLast(5))) return Ident("comic_barcode", digits, "comic")
    return when {
        format == "upc_e" && (digits.length == 6 || digits.length == 8) -> Ident("upc", digits, "comic")
        digits.length == 12 && gtinOk(digits) -> Ident("upc", digits, "comic")
        (digits.length == 8 || digits.length == 13 || digits.length == 14) && gtinOk(digits) -> Ident("ean", digits, "identifier")
        digits.isNotEmpty() && digits.length == raw.filter { !it.isWhitespace() && it !in "+.-" }.length -> Ident("unknown_numeric", digits, "identifier")
        else -> Ident("text", raw, "text")
    }
}

// ---------- Candidates (contract 6.4, 6.5) ----------

fun normalizeLang(value: String?): String = when ((value ?: "").trim().lowercase()) {
    "tr", "tur", "turkish", "turkce", "türkçe" -> "tr"
    "en", "eng", "english" -> "en"
    "de", "deu", "ger", "german", "deutsch" -> "de"
    "other" -> "other"
    else -> ""
}

fun normalizeMedia(value: String?): String {
    val v = (value ?: "").trim().lowercase().replace('-', '_').replace(' ', '_')
    return if (v in setOf("book", "comic", "graphic_novel", "manga")) v else ""
}

private fun JsonObject.s(vararg keys: String): String {
    for (key in keys) {
        val v = this[key]
        if (v is JsonPrimitive && v !is JsonNull && v.content.trim().isNotEmpty()) return v.content.trim()
    }
    return ""
}

private fun JsonObject.strings(key: String): List<String> =
    (this[key] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p !is JsonNull }?.content?.trim()?.ifEmpty { null } } ?: emptyList()

/** One search result: the form values it fills in plus its hidden `meta:` tags and a list subtitle. */
data class Candidate(val draft: BookDraft, val meta: List<String>, val subtitle: String)

fun parseCandidate(o: JsonObject): Candidate? {
    val title = o.s("editionTitle", "displayTitle", "title")
    if (title.isEmpty()) return null
    val author = o.s("editionAuthor", "displayAuthor", "author").ifEmpty { o.strings("authors").joinToString(", ") }
    val language = normalizeLang(o.s("editionLanguage", "displayLanguage", "language"))
    val draft = BookDraft(
        title = title, author = author, coverUrl = o.s("editionCover", "displayCover", "cover_url", "coverUrl").ifEmpty { null },
        language = language.ifEmpty { null }, publisher = o.s("editionPublisher", "publisher", "displayPublisher").ifEmpty { null },
        publicationYear = o.s("editionYear", "year", "publication_year").ifEmpty { null },
        isbn = o.s("editionISBN", "isbn").ifEmpty { null }, barcode = o.s("editionBarcode", "barcode").ifEmpty { null },
        mediaType = normalizeMedia(o.s("editionMediaType", "media_type", "mediaType")).ifEmpty { "book" },
        series = o.s("editionSeries", "series").ifEmpty { null }, issueNumber = o.s("editionIssueNumber", "issue_number", "issueNumber").ifEmpty { null },
    )
    val subtitle = listOf(author, draft.publisher.orEmpty(), o.s("languageLabel", "displayLanguage"), draft.publicationYear.orEmpty(), draft.isbn.orEmpty())
        .filter { it.isNotEmpty() }.joinToString(" · ")
    return Candidate(draft, o.strings("metadataTags"), subtitle)
}

fun parseCandidates(answer: JsonObject, key: String = "results"): List<Candidate> =
    (answer[key] as? JsonArray)?.mapNotNull { (it as? JsonObject)?.let(::parseCandidate) } ?: emptyList()

// ---------- Requests (contract 6.1, 6.3) ----------

private fun baseParams(mode: String, language: String): LinkedHashMap<String, String?> = linkedMapOf(
    "mode" to mode, "language" to language, "locale" to Session.language.value,
    "country" to (Session.profile.value?.countryCode?.uppercase() ?: ""),
)

/** Free text or any identifier (ISBN, barcode) as the website builds it. */
fun searchParams(text: String, mode: String, language: String, ident: Ident = detectIdentifier(text)): Map<String, String?> {
    val m = baseParams(mode, language)
    when (ident.lookup) {
        "isbn" -> m["isbn"] = ident.value
        "comic", "identifier" -> { m["identifier"] = ident.value; m["identifierType"] = ident.type }
        else -> m["q"] = text.trim()
    }
    return m
}

/** Cover links of the `coverCandidates` list, or of the results when that list is empty. shortcut: de-duplicated by URL only. */
fun coverUrls(answer: JsonObject): List<String> {
    fun from(key: String) = (answer[key] as? JsonArray)?.mapNotNull { (it as? JsonObject)?.s("editionCover", "displayCover", "cover_url", "coverUrl", "url") } ?: emptyList()
    return from("coverCandidates").ifEmpty { from("results") }.distinct()
}

/** As-you-type suggestions for the Title or Author box. */
fun fieldParams(text: String, field: String, language: String): Map<String, String?> =
    baseParams("fast", language).also { it["q"] = text.trim(); it["field"] = field }

suspend fun bookSearch(params: Map<String, String?>): JsonObject = SiteApi.get("/api/book-search", params).obj

/** Cover found by title/author/ISBN for results that had none (contract 5.5), or null. */
suspend fun lookupCover(title: String, author: String, isbn: String): String? = runCatching {
    val parts = isbnParts(isbn)
    val answer = SiteApi.get("/api/book-cover", mapOf(
        "title" to title.take(200), "author" to author.take(200),
        "isbn13" to parts.isbn13.ifEmpty { null }, "isbn10" to parts.isbn10.ifEmpty { null },
    )).obj
    (answer["cover"] as? JsonObject)?.s("url")?.ifEmpty { null }
}.getOrNull()
