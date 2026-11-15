// The shared Supabase client, the project's public settings and the JSON parser used everywhere.
package com.liquidbookshelf.app.data

import io.github.jan.supabase.auth.Auth
import io.github.jan.supabase.createSupabaseClient
import io.github.jan.supabase.postgrest.Postgrest
import io.github.jan.supabase.serializer.KotlinXSerializer
import io.github.jan.supabase.storage.Storage
import kotlinx.serialization.json.Json

/** Same public project URL and publishable key the website ships to browsers. Row-level security does the protecting. */
object Config {
    const val SUPABASE_URL = "https://ghkxiriqeztyqxsrufuy.supabase.co"
    const val SUPABASE_KEY = "sb_publishable_-f0W21q8PVC-3xj4yFHpag_mvStJ9VO"
    const val SITE = "https://www.liquidbookshelf.com"
    const val AUTH_COOKIE = "sb-ghkxiriqeztyqxsrufuy-auth-token"
}

val json = Json { ignoreUnknownKeys = true; explicitNulls = false; coerceInputValues = true; isLenient = true }

val supabase by lazy {
    createSupabaseClient(Config.SUPABASE_URL, Config.SUPABASE_KEY) {
        defaultSerializer = KotlinXSerializer(json)
        install(Auth) {
            // Google sign-in comes back to the app through liquidbookshelf://login (see AndroidManifest.xml).
            scheme = "liquidbookshelf"
            host = "login"
        }
        install(Postgrest)
        install(Storage)
    }
}
