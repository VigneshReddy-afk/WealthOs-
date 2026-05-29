use std::sync::Arc;

use axum::{extract::State, Extension, Json};
use chrono::Utc;
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

use crate::{
    api::ApiResponse,
    db::queries,
    errors::AppError,
    models::AuthUser,
    AppState,
};

// ── Request types ─────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct UpgradeRequest {
    #[validate(length(min = 1))]
    pub plan_name: String,
    pub billing_cycle: Option<String>, // "monthly" | "yearly"
}

#[derive(Debug, Deserialize)]
pub struct CancelRequest {
    pub reason: Option<String>,
}

// ── Response types ────────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct PlanResponse {
    pub id: Uuid,
    pub plan_name: String,
    pub price_monthly: Option<Decimal>,
    pub price_yearly: Option<Decimal>,
    pub features: serde_json::Value,
}

impl From<queries::DbPlan> for PlanResponse {
    fn from(p: queries::DbPlan) -> Self {
        Self {
            id: p.id,
            plan_name: p.plan_name,
            price_monthly: p.price_monthly,
            price_yearly: p.price_yearly,
            features: p.features,
        }
    }
}

#[derive(Serialize)]
pub struct SubscriptionResponse {
    pub id: Uuid,
    pub plan_name: String,
    pub status: String,
    pub started_at: String,
    pub expires_at: Option<String>,
    pub auto_renew: bool,
    pub features: serde_json::Value,
}

impl From<queries::DbSubscription> for SubscriptionResponse {
    fn from(s: queries::DbSubscription) -> Self {
        Self {
            id: s.id,
            plan_name: s.plan_name,
            status: s.status,
            started_at: s.started_at.to_rfc3339(),
            expires_at: s.expires_at.map(|t| t.to_rfc3339()),
            auto_renew: s.auto_renew,
            features: s.features,
        }
    }
}

#[derive(Serialize)]
pub struct UpgradeResponse {
    pub order_id: String,
    pub payment_session_id: String,
    pub amount: Decimal,
    pub currency: String,
}

#[derive(Serialize)]
pub struct InvoiceResponse {
    pub id: Uuid,
    pub amount: Decimal,
    pub currency: String,
    pub status: Option<String>,
    pub gateway_order_id: Option<String>,
    pub created_at: String,
}

impl From<queries::DbPaymentTransaction> for InvoiceResponse {
    fn from(t: queries::DbPaymentTransaction) -> Self {
        Self {
            id: t.id,
            amount: t.amount,
            currency: t.currency,
            status: t.status,
            gateway_order_id: t.gateway_order_id,
            created_at: t.created_at.to_rfc3339(),
        }
    }
}

// ── Handlers ──────────────────────────────────────────────────────────────────

/// GET /v1/subscriptions/plans
pub async fn list_plans(
    State(state): State<Arc<AppState>>,
) -> Result<Json<ApiResponse<Vec<PlanResponse>>>, AppError> {
    let plans = queries::list_plans(&state.db).await?;
    let resp: Vec<PlanResponse> = plans.into_iter().map(PlanResponse::from).collect();
    Ok(Json(ApiResponse::success(resp)))
}

/// GET /v1/subscriptions/current
pub async fn get_current(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
) -> Result<Json<ApiResponse<Option<SubscriptionResponse>>>, AppError> {
    let sub = queries::get_current_subscription(&state.db, user.user_id).await?;
    Ok(Json(ApiResponse::success(sub.map(SubscriptionResponse::from))))
}

/// POST /v1/subscriptions/upgrade
pub async fn upgrade(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
    Json(req): Json<UpgradeRequest>,
) -> Result<Json<ApiResponse<UpgradeResponse>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    let plan = queries::get_plan_by_name(&state.db, &req.plan_name)
        .await?
        .ok_or(AppError::NotFound)?;

    if plan.plan_name == "free" {
        return Err(AppError::BadRequest(
            "Cannot upgrade to free plan".to_string(),
        ));
    }

    let yearly = req.billing_cycle.as_deref() == Some("yearly");
    let amount = if yearly {
        plan.price_yearly.unwrap_or(Decimal::ZERO)
    } else {
        plan.price_monthly.unwrap_or(Decimal::ZERO)
    };

    // Create Cashfree order
    let order_id = format!("WOS-{}", Uuid::new_v4().to_string().replace('-', "")[..16].to_uppercase());
    let (cf_order_id, payment_session_id) =
        create_cashfree_order(&state, user.user_id, &order_id, amount).await?;

    // Record pending transaction
    queries::create_payment_transaction(
        &state.db,
        user.user_id,
        None,
        amount,
        &cf_order_id,
    )
    .await?;

    tracing::info!(
        user_id = %user.user_id,
        event = "subscription.upgrade.initiated",
        plan = %req.plan_name,
        amount = %amount,
        "Upgrade order created"
    );

    Ok(Json(ApiResponse::success(UpgradeResponse {
        order_id: cf_order_id,
        payment_session_id,
        amount,
        currency: "INR".to_string(),
    })))
}

/// POST /v1/subscriptions/cancel
pub async fn cancel(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
    Json(req): Json<CancelRequest>,
) -> Result<Json<ApiResponse<SubscriptionResponse>>, AppError> {
    let sub = queries::get_current_subscription(&state.db, user.user_id)
        .await?
        .ok_or(AppError::NotFound)?;

    if sub.plan_name == "free" {
        return Err(AppError::BadRequest(
            "Free plan cannot be cancelled".to_string(),
        ));
    }

    let cancelled = queries::cancel_subscription(&state.db, user.user_id, sub.id).await?;
    if !cancelled {
        return Err(AppError::NotFound);
    }

    tracing::info!(
        user_id = %user.user_id,
        event = "subscription.cancelled",
        reason = req.reason.as_deref().unwrap_or("not specified"),
        "Subscription cancelled"
    );

    // Re-fetch updated subscription
    let updated = queries::get_current_subscription(&state.db, user.user_id)
        .await?
        .ok_or(AppError::NotFound)?;

    Ok(Json(ApiResponse::success(SubscriptionResponse::from(updated))))
}

/// GET /v1/subscriptions/invoices
pub async fn list_invoices(
    State(state): State<Arc<AppState>>,
    Extension(user): Extension<AuthUser>,
) -> Result<Json<ApiResponse<Vec<InvoiceResponse>>>, AppError> {
    let invoices = queries::get_invoices(&state.db, user.user_id, 50).await?;
    let resp: Vec<InvoiceResponse> = invoices.into_iter().map(InvoiceResponse::from).collect();
    Ok(Json(ApiResponse::success(resp)))
}

// ── Cashfree API ──────────────────────────────────────────────────────────────

async fn create_cashfree_order(
    state: &Arc<AppState>,
    user_id: Uuid,
    order_id: &str,
    amount: Decimal,
) -> Result<(String, String), AppError> {
    if state.config.cashfree_app_id.is_empty() {
        // Dev/test stub: return synthetic values so the rest of the flow works
        return Ok((
            format!("CF_{}", order_id),
            format!("session_{}", Uuid::new_v4()),
        ));
    }

    let payload = serde_json::json!({
        "order_id": order_id,
        "order_amount": amount,
        "order_currency": "INR",
        "customer_details": {
            "customer_id": user_id.to_string(),
            "customer_email": format!("{}@wealthos.in", user_id),
            "customer_phone": "9999999999"
        }
    });

    let resp = state
        .http
        .post(format!("{}/orders", state.config.cashfree_base_url))
        .header("x-api-version", "2022-09-01")
        .header("x-client-id", &state.config.cashfree_app_id)
        .header("x-client-secret", &state.config.cashfree_secret_key)
        .json(&payload)
        .send()
        .await
        .map_err(AppError::Http)?;

    if !resp.status().is_success() {
        let status = resp.status();
        tracing::error!(
            event = "cashfree.order.failed",
            status = status.as_u16(),
            "Cashfree order creation failed"
        );
        return Err(AppError::BadRequest("Payment gateway error".to_string()));
    }

    let body: serde_json::Value = resp.json().await.map_err(AppError::Http)?;

    let cf_order_id = body["cf_order_id"]
        .as_str()
        .or_else(|| body["order_id"].as_str())
        .unwrap_or(order_id)
        .to_string();

    let payment_session_id = body["payment_session_id"]
        .as_str()
        .unwrap_or("")
        .to_string();

    Ok((cf_order_id, payment_session_id))
}

// ── Feature check helpers ─────────────────────────────────────────────────────

#[allow(dead_code)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Feature {
    UnlimitedAi,
    MarketData,
    AutoSync,
    AdvancedAnalytics,
    TeamDashboard,
}

#[allow(dead_code)]
pub fn tier_has_feature(tier: &str, feature: Feature) -> bool {
    let pro_or_above = tier == "pro" || tier == "enterprise";
    match feature {
        Feature::UnlimitedAi
        | Feature::MarketData
        | Feature::AutoSync
        | Feature::AdvancedAnalytics => pro_or_above,
        Feature::TeamDashboard => tier == "enterprise",
    }
}

#[allow(dead_code)]
pub async fn get_subscription_tier(
    pool: &sqlx::PgPool,
    user_id: Uuid,
) -> Result<String, AppError> {
    let sub = queries::get_current_subscription(pool, user_id).await?;
    Ok(sub.map(|s| s.plan_name).unwrap_or_else(|| "free".to_string()))
}

pub fn expires_at_for_cycle(yearly: bool) -> DateTime<Utc> {
    if yearly {
        Utc::now() + chrono::Duration::days(365)
    } else {
        Utc::now() + chrono::Duration::days(30)
    }
}

use chrono::DateTime;
