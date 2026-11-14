package com.liquidbookshelf.app.ui.social

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.liquidbookshelf.app.data.SiteApi
import com.liquidbookshelf.app.ui.Avatar
import com.liquidbookshelf.app.ui.EmptyState
import com.liquidbookshelf.app.ui.Nav
import com.liquidbookshelf.app.ui.PrimaryButton
import com.liquidbookshelf.app.ui.Screen
import com.liquidbookshelf.app.ui.palette
import com.liquidbookshelf.app.ui.t

@Composable
fun PersonAvatar(person: Identity, size: Dp = 40.dp, modifier: Modifier = Modifier) =
    Avatar(person.username, modifier, size, person.avatarUrl?.let { SiteApi.url(it) }, person.avatarId.ifBlank { null })

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) =
    Text(text, modifier.padding(top = 8.dp), color = palette.muted, fontSize = 13.sp, fontWeight = FontWeight.Bold)

fun openProfile(person: Identity) { if (person.username.isNotBlank() && person.username != "Reader") Nav.go(Screen.Profile(person.username)) }

/** Shown when the server has the social feature switched off. */
@Composable
fun SocialOff() = EmptyState("Friends and sharing are not available right now.", "Please check back later.")

@Composable
fun SocialFailed(onRetry: () -> Unit) =
    EmptyState(t("errorGeneric"), action = { PrimaryButton(t("profileTryAgain"), onRetry) })
