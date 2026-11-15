// Bug report and idea form, sent to the website's /api/feedback.
package com.liquidbookshelf.app.ui.feed

import androidx.compose.ui.text.font.FontWeight
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.ApiError
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.ui.ConfirmDialog
import com.liquidbookshelf.app.ui.GhostButton
import com.liquidbookshelf.app.ui.LbTextField
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.ScreenScaffold
import com.liquidbookshelf.app.ui.SoftButton
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.friendlyError
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr
import io.ktor.http.Headers
import io.ktor.http.HttpHeaders
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.util.UUID

private val CATEGORIES = listOf("Library", "Search", "Social", "Design", "Account", "Other")
private const val MAX_SHOT = 3 * 1024 * 1024

@Composable
fun FeedbackScreen(kind: String) {
    val bug = kind == "bugs"
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val requestId = rememberSaveable { UUID.randomUUID().toString() }
    var title by rememberSaveable { mutableStateOf("") }
    var description by rememberSaveable { mutableStateOf("") }
    var expected by rememberSaveable { mutableStateOf("") }
    var steps by rememberSaveable { mutableStateOf("") }
    var benefit by rememberSaveable { mutableStateOf("") }
    var category by rememberSaveable { mutableStateOf("") }
    var shotUri by rememberSaveable { mutableStateOf<String?>(null) }
    var shotError by remember { mutableStateOf<String?>(null) }
    var submitted by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var discard by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }

    val dirty = listOf(title, description, expected, steps, benefit, category).any { it.isNotBlank() } || shotUri != null
    // Back returns to Settings; X (all = true) closes the whole Settings window. Unsent text is confirmed first.
    var leaveAll by remember { mutableStateOf(false) }
    fun exit(all: Boolean) { if (all) Nav.closeSettings() else Nav.back() }
    fun leave(all: Boolean = false) { if (dirty && !busy) { leaveAll = all; discard = true } else exit(all) }
    BackHandler(enabled = dirty) { leave() }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        val mime = context.contentResolver.getType(uri)
        val size = runCatching { context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } }.getOrNull() ?: 0L
        when {
            mime !in listOf("image/jpeg", "image/png", "image/webp") -> shotError = tr("chooseImageFile")
            size > MAX_SHOT -> shotError = tr("feedbackErrorScreenshot")
            else -> { shotError = null; shotUri = uri.toString() }
        }
    }

    val titleError = when {
        !submitted -> null
        title.trim().length < 3 -> t(if (bug) "feedbackErrorBugTitle" else "feedbackErrorIdeaTitle")
        title.trim().length > 160 -> t("feedbackErrorTitleLong")
        else -> null
    }
    val descError = when {
        !submitted -> null
        description.trim().length < 10 -> t("feedbackErrorDescriptionShort")
        description.trim().length > 6000 -> t("feedbackErrorDescriptionLong")
        else -> null
    }
    val detailLong = t("feedbackErrorDetailLong")
    fun longError(v: String) = if (submitted && v.trim().length > 3000) detailLong else null

    fun send() {
        submitted = true
        val ok = title.trim().length in 3..160 && description.trim().length in 10..6000 &&
            listOf(expected, steps, benefit).all { it.trim().length <= 3000 }
        if (!ok || busy) return
        busy = true
        scope.launch {
            try {
                val data = buildJsonObject {
                    put("request_id", requestId); put("title", title.trim()); put("description", description.trim())
                    if (bug) {
                        put("expected_behavior", expected.trim()); put("reproduction_steps", steps.trim()); put("page_path", "/")
                    } else { put("benefit", benefit.trim()); put("category", category) }
                }.toString()
                val shot = shotUri?.takeIf { bug }?.let { s ->
                    val uri = Uri.parse(s)
                    val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
                    val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                    if (bytes == null || bytes.size > MAX_SHOT) null else mime to bytes
                }
                SiteApi.postMultipart("/api/feedback/$kind") {
                    append("data", data)
                    if (shot != null) {
                        val ext = when (shot.first) { "image/png" -> "png"; "image/webp" -> "webp"; else -> "jpg" }
                        append("screenshot", shot.second, Headers.build {
                            append(HttpHeaders.ContentType, shot.first)
                            append(HttpHeaders.ContentDisposition, "filename=\"screenshot.$ext\"")
                        })
                    }
                }
                Toasts.show(tr(if (bug) "feedbackSentBug" else "feedbackSentIdea"), ToastKind.Success)
                Nav.back()
            } catch (e: Exception) {
                val known = e is java.io.IOException || (e as? ApiError)?.status in listOf(401, 429)
                Toasts.show(if (known) friendlyError(e) else tr("feedbackSendFailed"), ToastKind.Error)
            } finally { busy = false }
        }
    }

    ScreenScaffold(t(if (bug) "feedbackBugTitle" else "feedbackIdeaTitle"), onBack = { leave() }, panel = true, showBack = Nav.settingsBack, onClose = { leave(all = true) }) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(t(if (bug) "feedbackBugIntro" else "feedbackIdeaIntro"), color = palette.muted)
            LbTextField(title, { title = it }, t(if (bug) "feedbackTitleLabel" else "feedbackIdeaTitleLabel"),
                placeholder = t(if (bug) "feedbackBugTitlePlaceholder" else "feedbackIdeaTitlePlaceholder"), error = titleError)
            LbTextField(description, { description = it }, t(if (bug) "feedbackWhatHappened" else "feedbackTellUs"),
                singleLine = false, minLines = 4, error = descError)
            if (bug) {
                LbTextField(expected, { expected = it }, t("feedbackExpected") + " (" + t("feedbackOptional") + ")",
                    singleLine = false, minLines = 2, error = longError(expected))
                LbTextField(steps, { steps = it }, t("feedbackSteps") + " (" + t("feedbackOptional") + ")",
                    placeholder = t("feedbackStepsPlaceholder"), singleLine = false, minLines = 2, error = longError(steps))
                Text(t("feedbackScreenshot") + " (" + t("feedbackOptional") + ")", color = palette.text, fontWeight = FontWeight.Bold)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    SoftButton(t("feedbackAttach"), {
                        picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                    }, enabled = !busy)
                    if (shotUri != null) GhostButton(t("feedbackRemoveFile"), { shotUri = null }, enabled = !busy)
                }
                Text(t("feedbackScreenshotHint"), color = palette.muted, fontSize = 12.sp)
                shotError?.let { Text(it, color = palette.dangerAccent, fontSize = 13.sp) }
                if (shotUri != null && shotError == null) Text("1 ✓", color = palette.success, fontSize = 13.sp)
            } else {
                Text(t("feedbackCategory") + " (" + t("feedbackOptional") + ")", color = palette.text, fontWeight = FontWeight.Bold)
                Column {
                    SoftButton(if (category.isBlank()) t("feedbackChooseCategory") else t("feedbackCategory$category"), { menu = true },
                        modifier = Modifier.fillMaxWidth())
                    DropdownMenu(menu, { menu = false }) {
                        DropdownMenuItem(text = { Text(t("feedbackChooseCategory")) }, onClick = { category = ""; menu = false })
                        CATEGORIES.forEach { c ->
                            DropdownMenuItem(text = { Text(t("feedbackCategory$c")) }, onClick = { category = c; menu = false })
                        }
                    }
                }
                LbTextField(benefit, { benefit = it }, t("feedbackBenefit") + " (" + t("feedbackOptional") + ")",
                    singleLine = false, minLines = 2, error = longError(benefit))
            }
            if (bug) Text(t("feedbackPrivacy"), color = palette.muted, fontSize = 12.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                GhostButton(t("cancel"), { leave() })
                PrimaryButton(
                    t(if (busy) "feedbackSending" else if (bug) "feedbackSendBug" else "feedbackSendIdea"), { send() },
                    modifier = Modifier.weight(1f), busy = busy,
                )
            }
        }
    }
    if (discard) ConfirmDialog(
        t(if (bug) "feedbackDiscardBug" else "feedbackDiscardIdea"), t("feedbackDiscardMessage"), t("feedbackDiscard"),
        onConfirm = { exit(leaveAll) }, onDismiss = { discard = false }, danger = true, cancelLabel = t("feedbackKeepWriting"),
    )
}
