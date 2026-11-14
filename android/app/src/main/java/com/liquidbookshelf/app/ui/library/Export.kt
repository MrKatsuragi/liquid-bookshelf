package com.liquidbookshelf.app.ui.library

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.Tag
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.tr
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.postgrest.query.Columns
import io.github.jan.supabase.postgrest.query.Order
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import java.io.File
import java.io.OutputStream
import java.text.Normalizer
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

@Serializable private data class TagJoin(val tags: Tag? = null)

@Serializable
private data class ExportRow(
    val title: String = "", val author: String = "", val status: String = "owned",
    @SerialName("is_read") val isRead: Boolean = false, @SerialName("lent_to") val lentTo: String? = null,
    val language: String? = null, val publisher: String? = null, @SerialName("publication_year") val publicationYear: String? = null,
    val isbn: String? = null, @SerialName("book_tags") val bookTags: List<TagJoin> = emptyList(),
)

private val headers = listOf("Title", "Author", "Status", "Lent To", "Reading Status", "Tags", "Language", "Publisher", "Publication Year", "ISBN")

private fun xml(text: String) = text.filter { it.code >= 0x20 || it == '\n' || it == '\t' || it == '\r' }
    .replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

private fun column(index: Int) = ('A' + index).toString()

private fun cell(ref: String, value: String, style: Int = 0) =
    """<c r="$ref" t="inlineStr"${if (style > 0) " s=\"$style\"" else ""}><is><t xml:space="preserve">${xml(value)}</t></is></c>"""

private fun rowToCells(row: ExportRow): List<String> {
    val names = row.bookTags.mapNotNull { it.tags?.name }
    val meta = names.filter(::isMeta).map { it.replace(metaPrefix, "") }
    val status = when (row.status) { "lent" -> "Lent"; "borrowed" -> "Borrowed"; else -> "Owned" }
    // shortcut: a missing language/year/ISBN is only recovered from hidden tags; the publisher guess from tags is not ported.
    val language = languageLabel(row.language).ifEmpty { meta.firstOrNull { it == "Turkish" || it == "English" }.orEmpty() }
    return listOf(
        row.title, row.author, status, if (row.status == "lent") row.lentTo.orEmpty() else "", if (row.isRead) "Read" else "Unread",
        names.filterNot(::isMeta).joinToString(", "), language, row.publisher.orEmpty(),
        row.publicationYear.orEmpty().ifEmpty { meta.firstOrNull { Regex("^\\d{4}$").matches(it) }.orEmpty() },
        row.isbn.orEmpty().ifEmpty { meta.firstOrNull { Regex("^[0-9Xx-]{10,17}$").matches(it) }.orEmpty() },
    )
}

private fun writeXlsx(out: OutputStream, rows: List<ExportRow>) {
    val library = StringBuilder()
    library.append("""<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">""")
    library.append("""<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>""")
    library.append("<cols>").append((1..headers.size).joinToString("") { """<col min="$it" max="$it" width="${if (it <= 2) 32 else 18}" customWidth="1"/>""" }).append("</cols><sheetData>")
    library.append("""<row r="1">""").append(headers.mapIndexed { i, h -> cell("${column(i)}1", h, 1) }.joinToString("")).append("</row>")
    rows.forEachIndexed { r, row ->
        library.append("""<row r="${r + 2}">""").append(rowToCells(row).mapIndexed { i, v -> cell("${column(i)}${r + 2}", v) }.joinToString("")).append("</row>")
    }
    library.append("""</sheetData><autoFilter ref="A1:${column(headers.size - 1)}${rows.size + 1}"/></worksheet>""")

    val cells = rows.map { rowToCells(it) }
    fun count(predicate: (List<String>) -> Boolean) = cells.count(predicate)
    val total = rows.size
    val read = count { it[4] == "Read" }
    val summary = listOf("Total Books" to total, "Owned" to count { it[2] == "Owned" }, "Borrowed" to count { it[2] == "Borrowed" },
        "Lent" to count { it[2] == "Lent" }, "Read" to read, "Unread" to total - read)
    val sheet2 = StringBuilder("""<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="2" width="20" customWidth="1"/></cols><sheetData>""")
    sheet2.append("""<row r="1">${cell("A1", "Summary", 1)}${cell("B1", "Value", 1)}</row>""")
    summary.forEachIndexed { i, (label, value) -> sheet2.append("""<row r="${i + 2}">${cell("A${i + 2}", label)}<c r="B${i + 2}"><v>$value</v></c></row>""") }
    val percent = if (total == 0) 0.0 else read.toDouble() / total
    sheet2.append("""<row r="8">${cell("A8", "Percentage Read")}<c r="B8" s="2"><v>$percent</v></c></row></sheetData></worksheet>""")

    val ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    val rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    val pkg = "http://schemas.openxmlformats.org/package/2006/relationships"
    val head = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>"""
    val files = linkedMapOf(
        "[Content_Types].xml" to """$head<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>""",
        "_rels/.rels" to """$head<Relationships xmlns="$pkg"><Relationship Id="rId1" Type="$rel/officeDocument" Target="xl/workbook.xml"/></Relationships>""",
        "xl/workbook.xml" to """$head<workbook xmlns="$ns" xmlns:r="$rel"><sheets><sheet name="Library" sheetId="1" r:id="rId1"/><sheet name="Summary" sheetId="2" r:id="rId2"/></sheets></workbook>""",
        "xl/_rels/workbook.xml.rels" to """$head<Relationships xmlns="$pkg"><Relationship Id="rId1" Type="$rel/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="$rel/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="$rel/styles" Target="styles.xml"/></Relationships>""",
        "xl/styles.xml" to """$head<styleSheet xmlns="$ns"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>""",
        "xl/worksheets/sheet1.xml" to library.toString(),
        "xl/worksheets/sheet2.xml" to sheet2.toString(),
    )
    ZipOutputStream(out).use { zip ->
        for ((name, content) in files) { zip.putNextEntry(ZipEntry(name)); zip.write(content.toByteArray(Charsets.UTF_8)); zip.closeEntry() }
    }
}

private fun fileName(): String {
    val name = Normalizer.normalize(Session.username, Normalizer.Form.NFKD)
        .filter { it.code >= 0x20 && it !in "<>:\"/\\|?*" }.replace(' ', '-').trim('.').take(80)
    return "${name.ifEmpty { "LiquidBookshelf" }}-liquidBookshelf-${SimpleDateFormat("yyyy-MM-dd-HH-mm", Locale.US).format(Date())}.xlsx"
}

private suspend fun fetchAll(): List<ExportRow> {
    val all = ArrayList<ExportRow>()
    var offset = 0L
    while (true) {
        val page = supabase.from("books").select(Columns.raw("*, book_tags(tags(*))")) {
            order("created_at", Order.DESCENDING); order("id", Order.ASCENDING); range(offset, offset + 499)
        }.decodeList<ExportRow>()
        all += page
        if (page.size < 500) return all
        offset += 500
    }
}

/** Settings -> "Export Library": writes the library to a spreadsheet in Downloads and tells the reader. */
fun exportLibrary(context: Context) {
    val app = context.applicationContext
    Session.scope.launch {
        Toasts.show(tr("preparingExcelExport"))
        try {
            val rows = fetchAll()
            val name = fileName()
            withContext(Dispatchers.IO) {
                val mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                if (Build.VERSION.SDK_INT >= 29) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, name); put(MediaStore.Downloads.MIME_TYPE, mime)
                        put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                    }
                    val uri = app.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: error("no Downloads access")
                    app.contentResolver.openOutputStream(uri)?.use { writeXlsx(it, rows) } ?: error("cannot write")
                } else {
                    val dir = app.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: app.filesDir
                    File(dir, name).outputStream().use { writeXlsx(it, rows) }
                }
            }
            Toasts.show(tr("excelExportReady"), ToastKind.Success)
        } catch (e: Exception) {
            Toasts.show(tr("excelExportFailed"), ToastKind.Error)
        }
    }
}
