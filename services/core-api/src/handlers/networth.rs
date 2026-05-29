use std::sync::Arc;

use axum::{extract::State, Extension, Json};
use chrono::{DateTime, NaiveDate, Utc};
use rust_decimal::Decimal;
use serde::Serialize;
use uuid::Uuid;

use crate::{
    api::ApiResponse,
    db::queries::{get_networth_history, DbNetWorthSnapshot},
    errors::AppError,
    models::AuthUser,
    services::wealth_calculator::{refresh_net_worth, NetWorthSummary},
    AppState,
};

// ── Response ──────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct NetWorthResponse {
    pub net_worth: Decimal,
    pub total_assets: Decimal,
    pub total_liabilities: Decimal,
    pub savings: Decimal,
    pub investments: Decimal,
    pub property: Decimal,
    pub snapshot_date: NaiveDate,
}

impl From<NetWorthSummary> for NetWorthResponse {
    fn from(s: NetWorthSummary) -> Self {
        Self {
            net_worth: s.net_worth,
            total_assets: s.total_assets,
            total_liabilities: s.total_liabilities,
            savings: s.savings,
            investments: s.investments,
            property: s.property,
            snapshot_date: Utc::now().date_naive(),
        }
    }
}

#[derive(Debug, Serialize)]
pub struct SnapshotResponse {
    pub id: Uuid,
    pub snapshot_date: NaiveDate,
    pub total_assets: Decimal,
    pub total_liabilities: Decimal,
    pub net_worth: Decimal,
    pub breakdown: Option<serde_json::Value>,
    pub created_at: DateTime<Utc>,
}

impl From<DbNetWorthSnapshot> for SnapshotResponse {
    fn from(s: DbNetWorthSnapshot) -> Self {
        Self {
            id: s.id,
            snapshot_date: s.snapshot_date,
            total_assets: s.total_assets,
            total_liabilities: s.total_liabilities,
            net_worth: s.net_worth,
            breakdown: s.breakdown,
            created_at: s.created_at,
        }
    }
}

// ── Handlers ──────────────────────────────────────────────────────────────────

/// Returns a live-calculated net worth by summing all asset/liability tables.
/// Also refreshes today's snapshot in the background.
pub async fn get_networth(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<ApiResponse<NetWorthResponse>>, AppError> {
    let summary = refresh_net_worth(&state.db, auth.user_id).await?;

    tracing::info!(
        user_id = %auth.user_id,
        net_worth = %summary.net_worth,
        event = "networth.queried",
        "Net worth queried"
    );

    Ok(Json(ApiResponse::success(NetWorthResponse::from(summary))))
}

/// Returns up to 24 monthly snapshots, most recent first.
pub async fn get_history(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<ApiResponse<Vec<SnapshotResponse>>>, AppError> {
    let snapshots = get_networth_history(&state.db, auth.user_id).await?;
    let resp: Vec<_> = snapshots.into_iter().map(SnapshotResponse::from).collect();
    Ok(Json(ApiResponse::success(resp)))
}

