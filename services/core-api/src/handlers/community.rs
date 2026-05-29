use std::sync::Arc;

use axum::{
    extract::{Path, Query, State},
    Extension, Json,
};
use chrono::{Datelike, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

use crate::{api::ApiResponse, errors::AppError, models::AuthUser, AppState};

// ── Banned keywords for moderation ───────────────────────────────────────────

const BANNED_KEYWORDS: &[&str] = &[
    "scam", "fraud", "ponzi", "guaranteed returns", "double your money",
    "get rich quick", "mlm", "pyramid", "chit fund fraud",
];

fn contains_banned_keyword(text: &str) -> bool {
    let lower = text.to_lowercase();
    BANNED_KEYWORDS.iter().any(|kw| lower.contains(kw))
}

// ── Request / Response types ──────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct CreatePostReq {
    #[validate(length(min = 1, max = 30))]
    pub post_type: String,
    #[validate(length(min = 10, max = 500))]
    pub content: String,
    #[validate(length(min = 2, max = 80))]
    pub display_name: String,
}

fn validate_post_type(v: &str) -> Result<(), AppError> {
    match v {
        "milestone" | "question" | "tip" | "win" => Ok(()),
        _ => Err(AppError::Validation(
            "post_type must be one of: milestone, question, tip, win".to_string(),
        )),
    }
}

#[derive(Debug, Deserialize, Validate)]
pub struct ReportReq {
    #[validate(length(min = 5, max = 100))]
    pub reason: String,
}

#[derive(Debug, Deserialize)]
pub struct FeedQuery {
    pub page: Option<i64>,
    pub per_page: Option<i64>,
    pub post_type: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct PostItem {
    pub id: Uuid,
    pub post_type: String,
    pub content: String,
    pub display_name: String,
    pub like_count: i32,
    pub liked_by_me: bool,
    pub created_at: chrono::DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct FeedResponse {
    pub posts: Vec<PostItem>,
    pub total: i64,
    pub page: i64,
    pub per_page: i64,
}

#[derive(Debug, Serialize)]
pub struct LeaderboardEntry {
    pub rank: i32,
    pub display_name: String,
    pub savings_rate: Decimal,
    pub net_worth_gain: Decimal,
}

#[derive(Debug, Serialize)]
pub struct CohortStats {
    pub age_range: String,
    pub income_range: String,
    pub city_tier: String,
    pub member_count: i32,
    pub avg_net_worth: Decimal,
    pub avg_savings_rate: Decimal,
    pub your_net_worth_percentile: i16,
    pub your_savings_rate_percentile: i16,
}

#[derive(Debug, Serialize)]
pub struct BenchmarkResponse {
    pub net_worth_percentile: i16,
    pub savings_rate_percentile: i16,
    pub cohort_avg_net_worth: Decimal,
    pub cohort_avg_savings_rate: Decimal,
    pub cohort_member_count: i32,
}

// ── Handlers ──────────────────────────────────────────────────────────────────

pub async fn get_feed(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
    Query(q): Query<FeedQuery>,
) -> Result<Json<ApiResponse<FeedResponse>>, AppError> {
    let page = q.page.unwrap_or(1).max(1);
    let per_page = q.per_page.unwrap_or(20).clamp(1, 50);
    let offset = (page - 1) * per_page;

    if let Some(ref pt) = q.post_type {
        validate_post_type(pt)?;
    }

    let (posts, total) = if let Some(ref pt) = q.post_type {
        let rows = sqlx::query_as::<_, (Uuid, String, String, String, i32, chrono::DateTime<Utc>)>(
            r#"
            SELECT id, post_type, content, display_name, like_count, created_at
            FROM community_posts
            WHERE is_flagged = false AND post_type = $1
            ORDER BY created_at DESC
            LIMIT $2 OFFSET $3
            "#,
        )
        .bind(pt)
        .bind(per_page)
        .bind(offset)
        .fetch_all(&state.db)
        .await
        .map_err(AppError::from)?;

        let count_row = sqlx::query_as::<_, (Option<i64>,)>(
            r#"SELECT COUNT(*) FROM community_posts WHERE is_flagged = false AND post_type = $1"#,
        )
        .bind(pt)
        .fetch_one(&state.db)
        .await
        .map_err(AppError::from)?;

        (rows, count_row.0.unwrap_or(0))
    } else {
        let rows = sqlx::query_as::<_, (Uuid, String, String, String, i32, chrono::DateTime<Utc>)>(
            r#"
            SELECT id, post_type, content, display_name, like_count, created_at
            FROM community_posts
            WHERE is_flagged = false
            ORDER BY created_at DESC
            LIMIT $1 OFFSET $2
            "#,
        )
        .bind(per_page)
        .bind(offset)
        .fetch_all(&state.db)
        .await
        .map_err(AppError::from)?;

        let count_row = sqlx::query_as::<_, (Option<i64>,)>(
            r#"SELECT COUNT(*) FROM community_posts WHERE is_flagged = false"#,
        )
        .fetch_one(&state.db)
        .await
        .map_err(AppError::from)?;

        (rows, count_row.0.unwrap_or(0))
    };

    let post_ids: Vec<Uuid> = posts.iter().map(|p| p.0).collect();

    let liked_post_ids: Vec<Uuid> = if post_ids.is_empty() {
        vec![]
    } else {
        sqlx::query_as::<_, (Uuid,)>(
            r#"SELECT post_id FROM post_likes WHERE user_id = $1 AND post_id = ANY($2)"#,
        )
        .bind(user.user_id)
        .bind(&post_ids)
        .fetch_all(&state.db)
        .await
        .map_err(AppError::from)?
        .into_iter()
        .map(|r| r.0)
        .collect()
    };

    let liked_set: std::collections::HashSet<Uuid> = liked_post_ids.into_iter().collect();

    let items = posts
        .into_iter()
        .map(|(id, post_type, content, display_name, like_count, created_at)| PostItem {
            id,
            post_type,
            content,
            display_name,
            like_count,
            liked_by_me: liked_set.contains(&id),
            created_at,
        })
        .collect();

    Ok(Json(ApiResponse::success(FeedResponse {
        posts: items,
        total,
        page,
        per_page,
    })))
}

pub async fn create_post(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
    Json(req): Json<CreatePostReq>,
) -> Result<Json<ApiResponse<PostItem>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;
    validate_post_type(&req.post_type)?;

    if contains_banned_keyword(&req.content) {
        return Err(AppError::BadRequest(
            "Content violates community guidelines".to_string(),
        ));
    }

    let row = sqlx::query_as::<_, (Uuid, String, String, String, i32, chrono::DateTime<Utc>)>(
        r#"
        INSERT INTO community_posts (user_id, post_type, content, display_name)
        VALUES ($1, $2, $3, $4)
        RETURNING id, post_type, content, display_name, like_count, created_at
        "#,
    )
    .bind(user.user_id)
    .bind(&req.post_type)
    .bind(&req.content)
    .bind(&req.display_name)
    .fetch_one(&state.db)
    .await
    .map_err(AppError::from)?;

    tracing::info!(
        user_id = %user.user_id,
        post_type = %req.post_type,
        event = "community.post.created",
        "Community post created"
    );

    Ok(Json(ApiResponse::success(PostItem {
        id: row.0,
        post_type: row.1,
        content: row.2,
        display_name: row.3,
        like_count: row.4,
        liked_by_me: false,
        created_at: row.5,
    })))
}

pub async fn like_post(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
    Path(post_id): Path<Uuid>,
) -> Result<Json<ApiResponse<serde_json::Value>>, AppError> {
    let exists = sqlx::query_as::<_, (bool,)>(
        r#"SELECT EXISTS(SELECT 1 FROM community_posts WHERE id = $1 AND is_flagged = false)"#,
    )
    .bind(post_id)
    .fetch_one(&state.db)
    .await
    .map_err(AppError::from)?
    .0;

    if !exists {
        return Err(AppError::NotFound);
    }

    let already_liked = sqlx::query_as::<_, (bool,)>(
        r#"SELECT EXISTS(SELECT 1 FROM post_likes WHERE user_id = $1 AND post_id = $2)"#,
    )
    .bind(user.user_id)
    .bind(post_id)
    .fetch_one(&state.db)
    .await
    .map_err(AppError::from)?
    .0;

    if already_liked {
        // Toggle off
        sqlx::query(r#"DELETE FROM post_likes WHERE user_id = $1 AND post_id = $2"#)
            .bind(user.user_id)
            .bind(post_id)
            .execute(&state.db)
            .await
            .map_err(AppError::from)?;

        sqlx::query(
            r#"UPDATE community_posts SET like_count = GREATEST(0, like_count - 1) WHERE id = $1"#,
        )
        .bind(post_id)
        .execute(&state.db)
        .await
        .map_err(AppError::from)?;

        Ok(Json(ApiResponse::success(
            serde_json::json!({ "liked": false }),
        )))
    } else {
        sqlx::query(
            r#"INSERT INTO post_likes (user_id, post_id) VALUES ($1, $2) ON CONFLICT DO NOTHING"#,
        )
        .bind(user.user_id)
        .bind(post_id)
        .execute(&state.db)
        .await
        .map_err(AppError::from)?;

        sqlx::query(
            r#"UPDATE community_posts SET like_count = like_count + 1 WHERE id = $1"#,
        )
        .bind(post_id)
        .execute(&state.db)
        .await
        .map_err(AppError::from)?;

        Ok(Json(ApiResponse::success(
            serde_json::json!({ "liked": true }),
        )))
    }
}

pub async fn report_post(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
    Path(post_id): Path<Uuid>,
    Json(req): Json<ReportReq>,
) -> Result<Json<ApiResponse<serde_json::Value>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    let exists = sqlx::query_as::<_, (bool,)>(
        r#"SELECT EXISTS(SELECT 1 FROM community_posts WHERE id = $1)"#,
    )
    .bind(post_id)
    .fetch_one(&state.db)
    .await
    .map_err(AppError::from)?
    .0;

    if !exists {
        return Err(AppError::NotFound);
    }

    sqlx::query(
        r#"
        INSERT INTO post_reports (user_id, post_id, reason)
        VALUES ($1, $2, $3)
        ON CONFLICT (user_id, post_id) DO NOTHING
        "#,
    )
    .bind(user.user_id)
    .bind(post_id)
    .bind(&req.reason)
    .execute(&state.db)
    .await
    .map_err(AppError::from)?;

    let report_count = sqlx::query_as::<_, (Option<i64>,)>(
        r#"SELECT COUNT(*) FROM post_reports WHERE post_id = $1"#,
    )
    .bind(post_id)
    .fetch_one(&state.db)
    .await
    .map_err(AppError::from)?
    .0
    .unwrap_or(0);

    if report_count >= 5 {
        sqlx::query(
            r#"UPDATE community_posts SET is_flagged = true WHERE id = $1"#,
        )
        .bind(post_id)
        .execute(&state.db)
        .await
        .map_err(AppError::from)?;
    }

    tracing::info!(
        user_id = %user.user_id,
        post_id = %post_id,
        event = "community.post.reported",
        "Post reported"
    );

    Ok(Json(ApiResponse::success(
        serde_json::json!({ "reported": true }),
    )))
}

pub async fn get_leaderboard(
    State(state): State<Arc<AppState>>,
    Extension(_user): Extension<AuthUser>,
) -> Result<Json<ApiResponse<Vec<LeaderboardEntry>>>, AppError> {
    let now = Utc::now();
    let month_start = chrono::NaiveDate::from_ymd_opt(now.year(), now.month(), 1)
        .ok_or_else(|| AppError::Internal(anyhow::anyhow!("invalid date")))?;

    let rows = sqlx::query_as::<_, (Option<i32>, String, Decimal, Decimal)>(
        r#"
        SELECT rank, display_name, savings_rate, net_worth_gain
        FROM community_leaderboard
        WHERE month = $1
        ORDER BY rank ASC NULLS LAST
        LIMIT 50
        "#,
    )
    .bind(month_start)
    .fetch_all(&state.db)
    .await
    .map_err(AppError::from)?;

    let entries = rows
        .into_iter()
        .enumerate()
        .map(|(i, (rank, display_name, savings_rate, net_worth_gain))| LeaderboardEntry {
            rank: rank.unwrap_or((i + 1) as i32),
            display_name,
            savings_rate,
            net_worth_gain,
        })
        .collect();

    Ok(Json(ApiResponse::success(entries)))
}

pub async fn get_cohort(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
) -> Result<Json<ApiResponse<CohortStats>>, AppError> {
    let row = sqlx::query_as::<_, (String, String, String, i32, Decimal, Decimal, i16, i16)>(
        r#"
        SELECT
            wc.age_range,
            wc.income_range,
            wc.city_tier,
            wc.member_count,
            wc.avg_net_worth,
            wc.avg_savings_rate,
            ucm.net_worth_percentile,
            ucm.savings_rate_percentile
        FROM user_cohort_memberships ucm
        JOIN wealth_cohorts wc ON wc.id = ucm.cohort_id
        WHERE ucm.user_id = $1
        LIMIT 1
        "#,
    )
    .bind(user.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(AppError::from)?;

    match row {
        None => Err(AppError::NotFound),
        Some((
            age_range,
            income_range,
            city_tier,
            member_count,
            avg_net_worth,
            avg_savings_rate,
            net_worth_percentile,
            savings_rate_percentile,
        )) => Ok(Json(ApiResponse::success(CohortStats {
            age_range,
            income_range,
            city_tier,
            member_count,
            avg_net_worth,
            avg_savings_rate,
            your_net_worth_percentile: net_worth_percentile,
            your_savings_rate_percentile: savings_rate_percentile,
        }))),
    }
}

pub async fn get_benchmarks(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
) -> Result<Json<ApiResponse<BenchmarkResponse>>, AppError> {
    let row = sqlx::query_as::<_, (i16, i16, Decimal, Decimal, i32)>(
        r#"
        SELECT
            ucm.net_worth_percentile,
            ucm.savings_rate_percentile,
            wc.avg_net_worth,
            wc.avg_savings_rate,
            wc.member_count
        FROM user_cohort_memberships ucm
        JOIN wealth_cohorts wc ON wc.id = ucm.cohort_id
        WHERE ucm.user_id = $1
        LIMIT 1
        "#,
    )
    .bind(user.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(AppError::from)?;

    match row {
        None => Err(AppError::NotFound),
        Some((
            net_worth_percentile,
            savings_rate_percentile,
            cohort_avg_net_worth,
            cohort_avg_savings_rate,
            cohort_member_count,
        )) => Ok(Json(ApiResponse::success(BenchmarkResponse {
            net_worth_percentile,
            savings_rate_percentile,
            cohort_avg_net_worth,
            cohort_avg_savings_rate,
            cohort_member_count,
        }))),
    }
}
