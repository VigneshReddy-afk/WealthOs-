use std::sync::Arc;

use crate::AppState;

const TOPICS: &[&str] = &[
    "user.events",
    "goal.milestone",
    "recommendation.new",
    "payment.success",
    "payment.failed",
];

// ── Real Kafka consumer (feature-gated) ───────────────────────────────────────

#[cfg(feature = "kafka")]
pub async fn start(state: Arc<AppState>) {
    use rdkafka::{
        consumer::{Consumer, StreamConsumer},
        ClientConfig, Message,
    };

    let consumer: StreamConsumer = match ClientConfig::new()
        .set("group.id", "notification-service")
        .set("bootstrap.servers", &state.config.kafka_brokers)
        .set("auto.offset.reset", "earliest")
        .set("enable.auto.commit", "true")
        .create()
    {
        Ok(c) => c,
        Err(e) => {
            tracing::error!(error = %e, "Failed to create Kafka consumer — notifications disabled");
            return;
        }
    };

    if let Err(e) = consumer.subscribe(TOPICS) {
        tracing::error!(error = %e, "Failed to subscribe to Kafka topics");
        return;
    }

    tracing::info!(topics = ?TOPICS, "Kafka consumer started");

    loop {
        match consumer.recv().await {
            Err(e) => tracing::warn!(error = %e, "Kafka receive error"),
            Ok(msg) => {
                let payload = match msg.payload_view::<str>() {
                    Some(Ok(s)) => s.to_string(),
                    _ => continue,
                };
                let topic = msg.topic().to_string();
                let state = state.clone();
                tokio::spawn(async move {
                    handle_event(&state, &topic, &payload).await;
                });
            }
        }
    }
}

// ── Stub (no kafka feature) ───────────────────────────────────────────────────

#[cfg(not(feature = "kafka"))]
pub async fn start(_state: Arc<AppState>) {
    tracing::info!(
        topics = ?TOPICS,
        "Kafka feature disabled — consumer not started"
    );
    std::future::pending::<()>().await;
}

// ── Everything below is only compiled when kafka is enabled ───────────────────

#[cfg(feature = "kafka")]
async fn handle_event(state: &Arc<AppState>, topic: &str, payload: &str) {
    let value: serde_json::Value = match serde_json::from_str(payload) {
        Ok(v) => v,
        Err(e) => {
            tracing::warn!(error = %e, topic, "Invalid JSON payload — skipping");
            return;
        }
    };

    tracing::info!(event = "kafka.received", topic, "Processing event");

    match topic {
        "user.events" => handle_user_event(state, &value).await,
        "goal.milestone" => handle_goal_milestone(state, &value).await,
        "recommendation.new" => handle_recommendation(state, &value).await,
        "payment.success" => handle_payment(state, &value, true).await,
        "payment.failed" => handle_payment(state, &value, false).await,
        _ => tracing::warn!(topic, "Unknown topic"),
    }
}

#[cfg(feature = "kafka")]
async fn handle_user_event(state: &Arc<AppState>, value: &serde_json::Value) {
    let user_id = match parse_uuid(value, "user_id") {
        Some(id) => id,
        None => return,
    };
    let event_type = value["event_type"].as_str().unwrap_or("");
    if event_type != "login" {
        return;
    }

    let prefs = match crate::db::get_preferences(&state.db, user_id).await {
        Ok(Some(p)) if p.logins => p,
        _ => return,
    };
    let _ = prefs;

    let device = value["device"].as_str();
    let content = crate::templates::NotificationContent::login(device);
    dispatch(state, user_id, &content).await;
}

#[cfg(feature = "kafka")]
async fn handle_goal_milestone(state: &Arc<AppState>, value: &serde_json::Value) {
    let user_id = match parse_uuid(value, "user_id") {
        Some(id) => id,
        None => return,
    };

    let prefs = match crate::db::get_preferences(&state.db, user_id).await {
        Ok(Some(p)) if p.goal_milestones => p,
        _ => return,
    };
    let _ = prefs;

    let goal_name = value["goal_name"].as_str().unwrap_or("your goal");
    let percent = value["percent"].as_u64().unwrap_or(0) as u32;

    let content = if percent >= 100 {
        crate::templates::NotificationContent::goal_achieved(goal_name)
    } else {
        crate::templates::NotificationContent::goal_milestone(goal_name, percent)
    };
    dispatch(state, user_id, &content).await;
}

#[cfg(feature = "kafka")]
async fn handle_recommendation(state: &Arc<AppState>, value: &serde_json::Value) {
    let user_id = match parse_uuid(value, "user_id") {
        Some(id) => id,
        None => return,
    };

    let prefs = match crate::db::get_preferences(&state.db, user_id).await {
        Ok(Some(p)) if p.recommendations => p,
        _ => return,
    };
    let _ = prefs;

    let title = value["title"].as_str().unwrap_or("Review your portfolio");
    let content = crate::templates::NotificationContent::new_recommendation(title);
    dispatch(state, user_id, &content).await;
}

#[cfg(feature = "kafka")]
async fn handle_payment(state: &Arc<AppState>, value: &serde_json::Value, success: bool) {
    let user_id = match parse_uuid(value, "user_id") {
        Some(id) => id,
        None => return,
    };

    let prefs = match crate::db::get_preferences(&state.db, user_id).await {
        Ok(Some(p)) if p.payments => p,
        _ => return,
    };
    let _ = prefs;

    let amount = value["amount"].as_str().unwrap_or("0");
    let description = value["description"].as_str().unwrap_or("transaction");

    let content = if success {
        crate::templates::NotificationContent::payment_success(amount, description)
    } else {
        crate::templates::NotificationContent::payment_failed(amount, description)
    };
    dispatch(state, user_id, &content).await;
}

#[cfg(feature = "kafka")]
async fn dispatch(
    state: &Arc<AppState>,
    user_id: uuid::Uuid,
    content: &crate::templates::NotificationContent,
) {
    if let Err(e) = crate::db::create_notification(
        &state.db,
        user_id,
        &content.title,
        &content.body,
        &content.notification_type,
        None,
    )
    .await
    {
        tracing::error!(error = %e, user_id = %user_id, "Failed to persist notification");
    }

    let tokens = match crate::db::get_active_push_tokens(&state.db, user_id).await {
        Ok(t) => t,
        Err(e) => {
            tracing::error!(error = %e, "Failed to fetch push tokens");
            vec![]
        }
    };
    if !tokens.is_empty() {
        crate::channels::push::send_push(
            &state.config,
            &state.http,
            &tokens,
            &content.title,
            &content.body,
        )
        .await;
    }

    match crate::db::get_user_contact(&state.db, user_id).await {
        Ok(Some(contact)) => {
            if let Some(ref email) = contact.email {
                crate::channels::email::send_email(
                    &state.config,
                    &state.http,
                    email,
                    &content.title,
                    &content.body,
                )
                .await;
            }

            if let Some(phone) = &contact.phone {
                crate::channels::sms::send_sms(
                    &state.config,
                    &state.http,
                    phone,
                    &content.body,
                )
                .await;
            }
        }
        Ok(None) => {}
        Err(e) => tracing::error!(error = %e, "Failed to fetch user contact"),
    }
}

#[cfg(feature = "kafka")]
fn parse_uuid(value: &serde_json::Value, key: &str) -> Option<uuid::Uuid> {
    let s = value[key].as_str()?;
    match s.parse::<uuid::Uuid>() {
        Ok(id) => Some(id),
        Err(_) => {
            tracing::warn!(key, value = s, "Invalid UUID in Kafka payload");
            None
        }
    }
}
