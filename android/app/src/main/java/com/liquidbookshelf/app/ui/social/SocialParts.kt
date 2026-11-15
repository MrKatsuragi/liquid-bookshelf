// Small pieces shared by the social pages: avatar, person card, headings, search field, skeleton.
package com.liquidbookshelf.app.ui.social

import com.liquidbookshelf.app.ui.Lucide
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.draw.clip
import androidx.compose.material3.Icon
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.background
import com.liquidbookshelf.app.ui.roomCard
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Alignment
import com.liquidbookshelf.app.ui.SkeletonBox
import com.liquidbookshelf.app.ui.SkeletonLine
import com.liquidbookshelf.app.ui.glass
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

/** The card around one person (friend, request, recommendation) on the Friends and Inbox pages. */
@Composable
fun PersonCard(content: @Composable () -> Unit) =
    Column(Modifier.fillMaxWidth().roomCard(RoundedCornerShape(16.dp)).padding(12.dp)) { content() }

/** Section heading; the count sits at the far right, as on the website. */
@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier, count: Int? = null) =
    Row(modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(text, Modifier.weight(1f), color = palette.text, fontSize = 15.sp, fontWeight = FontWeight.Bold)
        if (count != null) Text(count.toString(), color = palette.roomMuted, fontSize = 12.sp, fontWeight = FontWeight.Bold)
    }

/** The panels' search field: magnifier first, pale fill, no outline. */
@Composable
fun SocialSearchBox(value: String, onChange: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier) {
    val colors = palette
    BasicTextField(
        value, onChange, modifier.fillMaxWidth().height(44.dp), singleLine = true,
        textStyle = TextStyle(color = colors.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold), cursorBrush = SolidColor(colors.accent),
        decorationBox = { field ->
            Row(
                Modifier.fillMaxSize().clip(RoundedCornerShape(8.dp)).background(colors.text.copy(alpha = .08f)).padding(horizontal = 10.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(Lucide.Search, null, Modifier.size(18.dp), tint = colors.roomMuted)
                Box(Modifier.weight(1f)) {
                    if (value.isEmpty()) Text(placeholder, color = colors.roomMuted.copy(alpha = .75f), fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    field()
                }
            }
        },
    )
}

fun openProfile(person: Identity) { if (person.username.isNotBlank() && person.username != "Reader") Nav.go(Screen.Profile(person.username)) }

/** Shown when the server has the social feature switched off. */
@Composable
fun SocialOff() = EmptyState("Friends and sharing are not available right now.", "Please check back later.")

@Composable
fun SocialFailed(onRetry: () -> Unit) =
    EmptyState(t("errorGeneric"), action = { PrimaryButton(t("profileTryAgain"), onRetry) })

/** Skeleton for list pages: four glass cards with a round avatar and two text lines. */
@Composable
fun SkeletonCards() = LazyColumn(contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp), userScrollEnabled = false) {
    items(4) {
        Row(Modifier.fillMaxWidth().roomCard(RoundedCornerShape(16.dp)).padding(12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            SkeletonBox(Modifier.size(36.dp), CircleShape)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { SkeletonLine(140.dp); SkeletonLine(90.dp, 10.dp) }
        }
    }
}
