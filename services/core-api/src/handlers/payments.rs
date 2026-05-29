use std::sync::Arc;

use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    Json,
};
use base64::Engine;
use hmac::{Hmac, Mac};
use sha2::Sha256;

use crate::{
    db::queries,
    AppState,
};

type HmacSha256 = Hmac<Sha256>;

// ── Webhook payload ───────────────────────────────────────────────────────────

// ── Handlers ──────────────────────────────────────────────────────────────────

/// POST /v1/payments/webhook — Cashfree webhook (HMAC-SHA256 verified)
/// Verifies Cashfree HMAC-SHA256 signature then processes payment events.
pub async fn cashfree_webhook(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    body: axum::body::Bytes,
) -> impl IntoResponse {
    // 1. Verify signature
    let timestamp = headers
        .get("x-webhook-timestamp")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");

    let signature = headers
        .get("x-webhook-signature")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");

    if !verify_signature(timestamp, &body, signature, &state.config.cashfree_secret_key) {
        tracing::warn!(event = "webhook.signature.invalid", "Cashfree webhook signature mismatch");
        return (
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "success": false, "error": "Invalid signature" })),
        )
            .into_response();
    }

    // 2. Parse event
    let event: serde_json::Value = match serde_json::from_slice(&body) {
        Ok(v) => v,
        Err(e) => {
            tracing::warn!(error = %e, "Invalid webhook JSON");
            return (
                StatusCode::BAD_REQUEST,
                Json(serde_json::json!({ "success": false, "error": "Invalid JSON" })),
            )
                .into_response();
        }
    };

    let event_type = event["type"].as_str().unwrap_or("");
    let order_id = event["data"]["order"]["order_id"]
        .as_str()
        .or_else(|| event["data"]["order"]["cf_order_id"].as_str())
        .unwrap_or("");

    tracing::info!(
        event = "webhook.received",
        event_type,
        order_id,
        "Cashfree webhook"
    );

    match event_type {
        "PAYMENT_SUCCESS_WEBHOOK" => {
            handle_payment_success(&state, &event, order_id).await
        }
        "PAYMENT_FAILED_WEBHOOK" => {
            handle_payment_failed(&state, order_id).await
        }
        _ => {
            tracing::debug!(event_type, "Unhandled webhook event type");
        }
    }

    (
        StatusCode::OK,
        Json(serde_json::json!({ "success": true })),
    )
        .into_response()
}

async fn handle_payment_success(
    state: &Arc<AppState>,
    event: &serde_json::Value,
    order_id: &str,
) {
    let gateway_payment_id = event["data"]["payment"]["cf_payment_id"]
        .as_str()
        .unwrap_or("");

    // Update transaction record
    let tx = match queries::update_payment_transaction(
        &state.db,
        order_id,
        "success",
        Some(gateway_payment_id),
    )
    .await
    {
        Ok(Some(t)) => t,
        Ok(None) => {
            tracing::warn!(order_id, "No transaction found for webhook order");
            return;
        }
        Err(e) => {
            tracing::error!(error = %e, "Failed to update payment transaction");
            return;
        }
    };

    // Determine which plan was purchased from the order amount
    let plan_name = match determine_plan_from_amount(tx.amount) {
        Some(p) => p,
        None => {
            tracing::error!(amount = %tx.amount, "Cannot determine plan from payment amount");
            return;
        }
    };

    let plan = match queries::get_plan_by_name(&state.db, plan_name).await {
        Ok(Some(p)) => p,
        Ok(None) => {
            tracing::error!(plan_name, "Plan not found after payment success");
            return;
        }
        Err(e) => {
            tracing::error!(error = %e, "DB error fetching plan");
            return;
        }
    };

    // Deactivate existing subscriptions then create new one
    if let Err(e) = queries::deactivate_old_subscriptions(&state.db, tx.user_id).await {
        tracing::error!(error = %e, "Failed to deactivate old subscriptions");
        return;
    }

    // Determine billing cycle from amount
    let yearly = plan.price_yearly
        .map(|y| tx.amount >= y)
        .unwrap_or(false);
    let expires_at = Some(crate::handlers::subscriptions::expires_at_for_cycle(yearly));

    if let Err(e) = queries::create_subscription(
        &state.db,
        tx.user_id,
        plan.id,
        expires_at,
        Some("cashfree"),
        Some(gateway_payment_id),
    )
    .await
    {
        tracing::error!(error = %e, "Failed to create subscription after payment");
        return;
    }

    if let Err(e) =
        queries::update_user_subscription_tier(&state.db, tx.user_id, plan_name).await
    {
        tracing::error!(error = %e, "Failed to update user subscription tier");
        return;
    }

    tracing::info!(
        user_id = %tx.user_id,
        event = "subscription.activated",
        plan = plan_name,
        "Subscription activated after payment"
    );
}

async fn handle_payment_failed(state: &Arc<AppState>, order_id: &str) {
    if let Err(e) =
        queries::update_payment_transaction(&state.db, order_id, "failed", None).await
    {
        tracing::error!(error = %e, "Failed to update payment transaction to failed");
    }
}

fn determine_plan_from_amount(amount: rust_decimal::Decimal) -> Option<&'static str> {
    // Pro monthly: 299, Pro yearly: 2499, Enterprise monthly: 499, Enterprise yearly: 4999
    use rust_decimal::prelude::ToPrimitive;
    match amount.to_u64()? {
        200..=350 => Some("pro"),
        2000..=3000 => Some("pro"),
        400..=600 => Some("enterprise"),
        4000..=6000 => Some("enterprise"),
        _ => None,
    }
}

fn verify_signature(timestamp: &str, body: &[u8], signature: &str, secret: &str) -> bool {
    if secret.is_empty() {
        // Dev mode: skip verification
        return true;
    }

    let mut mac = match HmacSha256::new_from_slice(secret.as_bytes()) {
        Ok(m) => m,
        Err(_) => return false,
    };

    mac.update(timestamp.as_bytes());
    mac.update(b".");
    mac.update(body);

    let computed = base64::engine::general_purpose::STANDARD.encode(mac.finalize().into_bytes());
    computed == signature
}

