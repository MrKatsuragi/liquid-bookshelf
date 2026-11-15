// Sharing a profile link: copy, the system share sheet and a QR code.
package com.liquidbookshelf.app.ui.feed

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.liquidbookshelf.app.data.Config
import com.liquidbookshelf.app.ui.GhostButton
import com.liquidbookshelf.app.ui.Panel
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import com.liquidbookshelf.app.ui.tr

fun profileLink(username: String) = "${Config.SITE}/u/${Uri.encode(username)}"

fun copyProfileLink(context: Context, username: String) {
    val clip = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    clip.setPrimaryClip(ClipData.newPlainText("link", profileLink(username)))
    Toasts.show(tr("linkCopied"), ToastKind.Success)
}

fun shareProfileLink(context: Context, username: String) {
    val send = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"; putExtra(Intent.EXTRA_SUBJECT, username); putExtra(Intent.EXTRA_TEXT, profileLink(username))
    }
    runCatching { context.startActivity(Intent.createChooser(send, tr("profileShareLink")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}

private fun qrBitmap(text: String): Bitmap? = runCatching {
    val matrix = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, mapOf(EncodeHintType.MARGIN to 1))
    val w = matrix.width; val h = matrix.height
    val pixels = IntArray(w * h) { if (matrix[it % w, it / w]) 0xFF000000.toInt() else 0xFFFFFFFF.toInt() }
    Bitmap.createBitmap(pixels, w, h, Bitmap.Config.ARGB_8888)
}.getOrNull()

/** QR code of the profile link, always black on white so it scans in dark mode too. */
@Composable
fun QrDialog(username: String, onDismiss: () -> Unit) {
    val bitmap = remember(username) { qrBitmap(profileLink(username)) }
    Dialog(onDismiss) {
        Panel {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (bitmap != null) Image(
                    bitmap.asImageBitmap(), t("profileQrLabel"),
                    Modifier.size(240.dp).clip(RoundedCornerShape(12.dp)),
                    filterQuality = androidx.compose.ui.graphics.FilterQuality.None,
                )
                Text("/u/$username", color = palette.muted)
                GhostButton(t("feedbackClose"), onDismiss)
            }
        }
    }
}
