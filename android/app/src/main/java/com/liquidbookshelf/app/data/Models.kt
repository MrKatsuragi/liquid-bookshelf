// Data rows shared by the whole app: Book, Tag, BookDraft and Profile.
package com.liquidbookshelf.app.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class Tag(
    val id: String,
    val name: String,
    @SerialName("user_id") val userId: String = "",
    @SerialName("created_at") val createdAt: String? = null,
)

/** One row of `books`, plus `tags` which the app fills in from `book_tags` (not a column). */
@Serializable
data class Book(
    val id: String,
    @SerialName("user_id") val userId: String = "",
    val title: String = "",
    val author: String = "",
    @SerialName("cover_url") val coverUrl: String? = null,
    @SerialName("cover_path") val coverPath: String? = null,
    val language: String? = null,
    val publisher: String? = null,
    @SerialName("publication_year") val publicationYear: String? = null,
    val isbn: String? = null,
    val barcode: String? = null,
    @SerialName("media_type") val mediaType: String? = null,
    val series: String? = null,
    @SerialName("issue_number") val issueNumber: String? = null,
    val status: String = "owned",
    @SerialName("is_read") val isRead: Boolean = false,
    @SerialName("lent_to") val lentTo: String? = null,
    @SerialName("recommendation_source") val recommendationSource: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
    val tags: List<Tag> = emptyList(),
)

/** What the Add/Edit form starts from: a search result, a Hot Topic, a scanned code, or nothing. */
@Serializable
data class BookDraft(
    val title: String = "",
    val author: String = "",
    val coverUrl: String? = null,
    val language: String? = null,
    val publisher: String? = null,
    val publicationYear: String? = null,
    val isbn: String? = null,
    val barcode: String? = null,
    val mediaType: String = "book",
    val series: String? = null,
    val issueNumber: String? = null,
    val status: String = "owned",
    val isRead: Boolean = false,
    val lentTo: String? = null,
    val tags: List<String> = emptyList(),
    val description: String? = null,
)

@Serializable
data class Profile(
    @SerialName("user_id") val userId: String,
    val username: String? = null,
    @SerialName("avatar_path") val avatarPath: String? = null,
    @SerialName("profile_avatar_id") val profileAvatarId: String? = null,
    @SerialName("app_language") val appLanguage: String = "en",
    @SerialName("onboarding_completed_at") val onboardingCompletedAt: String? = null,
    @SerialName("last_seen_release") val lastSeenRelease: String? = null,
    @SerialName("country_code") val countryCode: String? = null,
    @SerialName("country_initialized_at") val countryInitializedAt: String? = null,
    @SerialName("language_initialized_at") val languageInitializedAt: String? = null,
    val bio: String = "",
    @SerialName("favorite_book_ids") val favoriteBookIds: List<String> = emptyList(),
    @SerialName("profile_public") val profilePublic: Boolean = false,
    @SerialName("banner_path") val bannerPath: String = "",
)
