// Small book updates used from several pages: mark as owned, lend.
package com.liquidbookshelf.app.ui.library

import com.liquidbookshelf.app.data.Book
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.ToastKind
import com.liquidbookshelf.app.ui.Toasts
import com.liquidbookshelf.app.ui.tr
import io.github.jan.supabase.postgrest.from
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** Updates the given rows on the server and writes the fresh rows (with their tags) into the on-screen list. */
suspend fun patchBooks(ids: List<String>, patch: JsonObject) {
    if (ids.isEmpty()) return
    val rows = supabase.from("books").update(patch) { filter { isIn("id", ids) }; select() }.decodeList<Book>()
    rows.forEach { row -> Library.putLocal(row.copy(tags = Library.byId(row.id)?.tags ?: emptyList())) }
}

suspend fun markOwned(id: String) = patchBooks(listOf(id), buildJsonObject { put("status", "owned"); put("lent_to", null as String?) })

/** Bulk Lend (contract 4.5): borrowed books are skipped and the reader is told. */
suspend fun lendBooks(ids: List<String>, name: String) {
    val lendable = ids.filter { Library.byId(it)?.status != "borrowed" }
    if (lendable.isEmpty()) { Toasts.show(tr("borrowedCannotLend")); return }
    patchBooks(lendable, buildJsonObject { put("status", "lent"); put("lent_to", name.trim()) })
    val skipped = ids.size - lendable.size
    Toasts.show(
        if (skipped > 0) tr("booksMarkedLentWithSkipped", "count" to skipped) else tr("selectedBooksMarkedLent"),
        ToastKind.Success,
    )
}
