// Terms of Service and Privacy Policy inside the app, with the website's text (assets/legal.json, from lib/legal.js).
package com.liquidbookshelf.app.ui.auth

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.liquidbookshelf.app.data.json
import com.liquidbookshelf.app.ui.Display
import com.liquidbookshelf.app.ui.GlassIconButton
import com.liquidbookshelf.app.ui.Lucide
import com.liquidbookshelf.app.ui.PanelDivider
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

private class LegalDoc(val updated: String, val intro: String, val sections: List<Pair<String, List<String>>>)

/** `kind` is "terms" or "privacy". */
private fun loadLegal(context: Context, kind: String): LegalDoc {
    val all = json.parseToJsonElement(context.assets.open("legal.json").bufferedReader().use { it.readText() }).jsonObject
    val doc = all.getValue(kind).jsonObject
    val sections = doc.getValue("sections").jsonArray.map { section ->
        val (heading, paragraphs) = section.jsonArray
        heading.jsonPrimitive.content to paragraphs.jsonArray.map { it.jsonPrimitive.content }
    }
    return LegalDoc(all.getValue("updated").jsonPrimitive.content, doc.getValue("intro").jsonPrimitive.content, sections)
}

private fun legalTitle(kind: String) = if (kind == "privacy") "privacyPolicy" else "termsOfService"

/** The document itself, like the website's legal page: updated date, intro, then each section. */
@Composable
private fun ColumnScope.LegalText(kind: String) {
    val context = LocalContext.current
    val doc = remember(kind) { loadLegal(context, kind) }
    Column(
        Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text("Last updated ${doc.updated}", color = palette.muted, fontSize = 13.sp)
        Text(doc.intro, color = palette.text, fontSize = 15.sp, lineHeight = 22.sp)
        doc.sections.forEach { (heading, paragraphs) ->
            Text(heading, color = palette.text, fontFamily = Display, fontSize = 19.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 10.dp))
            paragraphs.forEach { Text(it, color = palette.text.copy(alpha = .86f), fontSize = 15.sp, lineHeight = 22.sp) }
        }
        Spacer(Modifier.navigationBarsPadding())
    }
}

/** Settings page version: back to Settings, X closes Settings. */
@Composable
fun LegalScreen(kind: String) = SettingsPage(t(legalTitle(kind))) { LegalText(kind) }

/** Full-screen version for before sign-in (sign-up and the Terms prompt), where Settings doesn't exist. */
@Composable
fun LegalDialog(kind: String, onClose: () -> Unit) {
    Dialog(onClose, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Column(Modifier.fillMaxSize().background(palette.panel).statusBarsPadding().navigationBarsPadding()) {
            Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(t(legalTitle(kind)), Modifier.weight(1f), color = palette.text, fontSize = 18.4.sp, fontWeight = FontWeight.Bold)
                GlassIconButton(Lucide.X, t("close"), onClose)
            }
            PanelDivider()
            LegalText(kind)
        }
    }
}
