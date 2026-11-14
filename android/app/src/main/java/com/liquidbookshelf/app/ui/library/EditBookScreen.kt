package com.liquidbookshelf.app.ui.library

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import com.liquidbookshelf.app.data.BookDraft
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.ui.ConfirmDialog
import com.liquidbookshelf.app.ui.CoverImage
import com.liquidbookshelf.app.ui.EmptyState
import com.liquidbookshelf.app.ui.GhostButton
import com.liquidbookshelf.app.ui.LbChip
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.ScreenScaffold
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun EditBookScreen(bookId: String?, prefill: BookDraft?) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val original = remember(bookId) { bookId?.let { Library.byId(it) } }
    if (bookId != null && original == null) {
        ScreenScaffold(t("editBook")) { EmptyState(t("noBooksMatch")) }
        return
    }
    val state = remember(bookId) { EditorState(original, prefill) }
    val adding = original == null
    var showDiscard by remember { mutableStateOf(false) }
    var lang by remember { mutableStateOf(runCatching { Session.prefs.getString("bookSearchLanguage", "all") }.getOrNull() ?: "all") }
    var query by remember { mutableStateOf<Pair<String, String>?>(null) }
    var results by remember { mutableStateOf<List<Candidate>>(emptyList()) }
    var searchState by remember { mutableStateOf("") }
    var otherCovers by remember { mutableStateOf<List<String>>(emptyList()) }
    var findingCover by remember { mutableStateOf(false) }

    fun back() { if (state.dirty) showDiscard = true else Nav.back() }
    BackHandler(enabled = state.dirty) { showDiscard = true }

    LaunchedEffect(query, lang) {
        val q = query
        if (q == null || q.second.trim().length < 3) { results = emptyList(); searchState = ""; return@LaunchedEffect }
        delay(350)
        searchState = "searching"
        try {
            results = parseCandidates(bookSearch(fieldParams(q.second, q.first, lang))).take(8)
            searchState = if (results.isEmpty()) "none" else ""
        } catch (e: Exception) { results = emptyList(); searchState = "error" }
    }

    fun choose(c: Candidate) {
        state.apply(c); query = null; results = emptyList(); searchState = ""; otherCovers = emptyList()
        if (c.draft.coverUrl.isNullOrBlank()) scope.launch {
            lookupCover(state.title, state.author, state.isbn)?.let { if (!state.hasCover) state.coverUrl = it }
        }
    }

    fun onScanned(raw: String, format: Int) {
        val name = when (format) {
            Barcode.FORMAT_EAN_13 -> "ean_13"; Barcode.FORMAT_EAN_8 -> "ean_8"; Barcode.FORMAT_UPC_A -> "upc_a"; Barcode.FORMAT_UPC_E -> "upc_e"; else -> null
        }
        val ident = detectIdentifier(raw, name)
        if (ident.lookup == "text" || (ident.type == "unknown_numeric" && ident.value.length < 6)) return
        if (ident.lookup == "isbn") state.isbn = ident.value else { state.barcode = ident.value; if (ident.lookup == "comic") state.mediaType = "comic" }
        scope.launch {
            Toasts.show(tr(if (ident.lookup == "isbn") "lookingUpEdition" else "lookingUpIdentifier"))
            try {
                val found = parseCandidates(bookSearch(searchParams(ident.value, "deep", "all", ident))).firstOrNull()
                if (found != null) {
                    choose(found)
                    if (ident.lookup == "isbn" && state.isbn.isBlank()) state.isbn = ident.value
                    if (ident.lookup != "isbn" && state.barcode.isBlank()) state.barcode = ident.value
                } else Toasts.show(tr(if (ident.lookup == "isbn") "isbnMetadataNotFound" else "barcodeMetadataNotFound"))
            } catch (e: Exception) { Toasts.error(e) }
        }
    }

    fun scan() {
        val options = GmsBarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A, Barcode.FORMAT_UPC_E).build()
        GmsBarcodeScanning.getClient(context, options).startScan()
            .addOnSuccessListener { code -> onScanned(code.rawValue.orEmpty(), code.format) }
            .addOnFailureListener { Toasts.show(tr("cameraUnavailable"), ToastKind.Error) }
    }

    fun findCover() {
        val text = state.isbn.ifBlank { state.title }.trim()
        if (text.length < 3) { Toasts.show(tr("coverNeedsTitle")); return }
        scope.launch {
            findingCover = true
            try {
                val urls = coverUrls(bookSearch(searchParams(text, "fast", lang)))
                otherCovers = urls
                when {
                    urls.isEmpty() -> Toasts.show(tr("coverNotFound"))
                    !state.hasCover -> { state.clearCover(); state.coverUrl = urls[0]; Toasts.show(tr("coverFoundApplied"), ToastKind.Success) }
                    else -> Toasts.show(tr("coverFoundPick"), ToastKind.Success)
                }
            } catch (e: Exception) { Toasts.show(tr("coverSearchFailed"), ToastKind.Error) }
            findingCover = false
        }
    }

    fun picked(uri: Uri?) {
        if (uri == null) return
        val type = context.contentResolver.getType(uri).orEmpty()
        val size = runCatching { context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } }.getOrNull() ?: 0L
        when {
            !type.startsWith("image/") -> Toasts.show(tr("chooseImageFile"), ToastKind.Error)
            type !in listOf("image/jpeg", "image/png", "image/webp") -> Toasts.show(tr("coverUploadType"), ToastKind.Error)
            size > 12L * 1024 * 1024 -> Toasts.show(tr("coverUploadTooLarge"), ToastKind.Error)
            else -> { state.clearCover(); state.coverUrl = ""; state.coverUri = uri; Toasts.show(tr("customImageSelected")) }
        }
    }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { picked(it) }

    val signed by produceState<String?>(null, state.coverPath) { value = state.coverPath?.takeIf { it.isNotBlank() }?.let { Library.signedUrl("book-covers", it) } }
    val shownCover = when {
        state.removeCover -> null
        state.coverUri != null -> state.coverUri.toString()
        !state.coverPath.isNullOrBlank() -> signed
        state.coverUrl.isNotBlank() -> SiteApi.url(state.coverUrl.trim())
        else -> null
    }

    ScreenScaffold(t(if (adding) "addBook" else "editBook"), onBack = { back() }) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (adding) {
                Text(t("bookSearchLanguage"), color = palette.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("all" to t("allEditions"), "tr" to t("languageTurkish"), "en" to t("languageEnglish"), "de" to t("languageGerman")).forEach { (id, label) ->
                        LbChip(label, lang == id, { lang = id; Session.prefs.edit().putString("bookSearchLanguage", id).apply() })
                    }
                }
            }
            LbTextField(
                state.title, { state.title = it; if (adding) query = "title" to it }, t("title") + " · " + t("fieldRequired"),
                placeholder = t("titleSearchPlaceholder"), error = if (state.showErrors && state.title.isBlank()) t("titleRequiredError") else null,
            )
            if (adding && query?.first == "title") SuggestionList(results, searchState, ::choose)
            LbTextField(
                state.author, { state.author = it; if (adding) query = "author" to it }, t("author") + " · " + t("fieldRequired"),
                placeholder = t("authorSearchPlaceholder"), error = if (state.showErrors && state.author.isBlank()) t("authorRequiredError") else null,
            )
            if (adding && query?.first == "author") SuggestionList(results, searchState, ::choose)
            LbTextField(state.publisher, { state.publisher = it }, t("publisher"), placeholder = t("publisherPlaceholder"))
            LbTextField(
                state.isbn, { state.isbn = it }, t("isbn"), placeholder = t("isbnPlaceholder"),
                trailing = { IconButton({ scan() }) { Icon(Icons.Filled.QrCodeScanner, t("scanBarcode"), tint = palette.accent) } },
            )
            Text(t("language"), color = palette.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("" to t("languageUnknown"), "tr" to t("languageTurkish"), "en" to t("languageEnglish"), "de" to t("languageGerman"), "other" to t("languageOther"))
                    .forEach { (id, label) -> LbChip(label, state.language == id, { state.language = id }) }
            }
            Text(t("mediaType"), color = palette.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("book" to "mediaBook", "comic" to "mediaComic", "graphic_novel" to "mediaGraphicNovel", "manga" to "mediaManga")
                    .forEach { (id, key) -> LbChip(t(key), state.mediaType == id, { state.mediaType = id }) }
            }
            LbTextField(state.year, { if (it.length <= 4 && it.all(Char::isDigit)) state.year = it }, t("year"), placeholder = t("yearPlaceholder"), keyboardType = KeyboardType.Number)
            if (state.mediaType != "book") {
                LbTextField(state.series, { state.series = it.take(500) }, t("series"), placeholder = t("seriesPlaceholder"))
                LbTextField(state.issue, { state.issue = it.take(64) }, t("issueNumber"), placeholder = t("issuePlaceholder"))
            }

            Text(t("tags"), color = palette.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            if (state.tags.isNotEmpty()) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                state.tags.toList().forEach { tag -> LbChip("$tag  ×", false, { state.tags.remove(tag) }) }
            }
            LbTextField(
                state.tagInput, { state.tagInput = it; if (it.contains(',')) state.commitTags() }, t("tags"), placeholder = t("tagPlaceholder"),
                imeAction = ImeAction.Done, onImeAction = { state.commitTags() },
                trailing = if (state.tagInput.isNotBlank()) ({ TextButton({ state.commitTags() }) { Text(t("addTag"), color = palette.accent) } }) else null,
            )

            Text(t("statusSectionTitle"), color = palette.text, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 8.dp))
            Text(t("statusWhereLabel"), color = palette.muted, fontSize = 13.sp)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("owned" to "owned", "borrowed" to "borrowed", "lent" to "lent", "suggested" to "socialSuggested").forEach { (id, key) ->
                    LbChip(t(key), state.status == id, { state.status = id; if (id != "lent") state.lentTo = "" })
                }
            }
            Text(t("statusHint" + state.status.replaceFirstChar { it.uppercase() }), color = palette.muted, fontSize = 13.sp)
            if (state.status == "lent") LbTextField(state.lentTo, { state.lentTo = it }, t("lentTo"), placeholder = t("lentToQuestionOne"))
            Text(t("statusReadingLabel"), color = palette.muted, fontSize = 13.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                LbChip(t("unread"), !state.isRead, { state.isRead = false })
                LbChip(t("read"), state.isRead, { state.isRead = true })
            }

            CoverImage(shownCover, state.title.ifBlank { t("title") }, state.author, Modifier.width(120.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SoftButton(t(if (findingCover) "coverSearching" else "findCover"), { findCover() }, busy = findingCover)
                SoftButton(t("uploadCover"), { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) })
                if (state.hasCover) SoftButton(t("removeCover"), { state.clearCover(); state.coverUrl = ""; state.removeCover = true })
            }
            if (otherCovers.isNotEmpty()) {
                Text(t("otherCovers"), color = palette.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    otherCovers.forEach { url ->
                        CoverImage(url, "", "", Modifier.width(72.dp).clickable { state.clearCover(); state.coverUrl = url })
                    }
                }
            }

            Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                GhostButton(t("cancel"), { if (adding) back() else Nav.back() })
                PrimaryButton(
                    t(if (adding) "saveBook" else "saveChanges"), {
                        scope.launch {
                            state.saving = true
                            try { if (state.save(context)) Nav.back() } catch (e: Exception) { Toasts.error(e) } finally { state.saving = false }
                        }
                    }, Modifier.weight(1f), busy = state.saving,
                )
            }
        }
    }
    if (showDiscard) ConfirmDialog(
        t("discardChanges"), t("discardChangesMessage"), t("discard"), danger = true,
        onDismiss = { showDiscard = false }, onConfirm = { Nav.back() },
    )
}

@Composable
private fun SuggestionList(results: List<Candidate>, searchState: String, onPick: (Candidate) -> Unit) {
    val note = when (searchState) {
        "searching" -> t("fieldSearching"); "none" -> t("fieldNoMatches"); "error" -> t("fieldSearchUnavailable"); else -> null
    }
    Column(Modifier.fillMaxWidth()) {
        if (note != null) Text(note, color = palette.muted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 4.dp))
        results.forEach { c ->
            Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable { onPick(c) }.padding(vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                CoverImage(c.draft.coverUrl, c.draft.title, "", Modifier.width(36.dp))
                Column(Modifier.weight(1f)) {
                    Text(c.draft.title, color = palette.text, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(c.subtitle, color = palette.muted, fontSize = 12.sp, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}
