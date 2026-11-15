// Application start-up: loads translations, the library cache and the session, and sets up the image loader.
package com.liquidbookshelf.app

import android.app.Application
import coil3.ImageLoader
import coil3.SingletonImageLoader
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import coil3.request.crossfade
import com.liquidbookshelf.app.data.Config
import com.liquidbookshelf.app.data.Library
import com.liquidbookshelf.app.data.Session
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.ui.I18n
import okhttp3.OkHttpClient

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        I18n.load(this)
        Library.init(this)
        Session.init(this)
        // Images served by the website (friends' covers and pictures) need the same session cookie as its API.
        val siteHost = Config.SITE.removePrefix("https://")
        val client = OkHttpClient.Builder().addInterceptor { chain ->
            val request = chain.request()
            val cookie = if (request.url.isHttps && request.url.host == siteHost) SiteApi.authCookie() else null
            chain.proceed(if (cookie == null) request else request.newBuilder().header("Cookie", cookie).header("Origin", Config.SITE).build())
        }.build()
        SingletonImageLoader.setSafe { context ->
            ImageLoader.Builder(context).components { add(OkHttpNetworkFetcherFactory(callFactory = { client })) }.crossfade(true).build()
        }
    }
}
