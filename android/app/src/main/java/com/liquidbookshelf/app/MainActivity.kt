// The app's only Activity: draws the Compose UI edge to edge and finishes Google sign-in when the browser returns.
package com.liquidbookshelf.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.liquidbookshelf.app.data.supabase
import com.liquidbookshelf.app.ui.AppRoot
import io.github.jan.supabase.auth.handleDeeplinks

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { AppRoot() }
        supabase.handleDeeplinks(intent)
    }

    // singleTask: the browser hands the Google sign-in result to the running app here.
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        supabase.handleDeeplinks(intent)
    }
}
