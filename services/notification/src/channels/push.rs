use std::sync::Arc;

use crate::{config::Config, db::DbPushToken};

/// FCM HTTP v1 API endpoint — the legacy /fcm/send was removed June 2024.
const FCM_V1_URL_TEMPLATE: &str =
    "https://fcm.googleapis.com/v1/projects/{project_id}/messages:send";

pub async fn send_push(
    config: &Arc<Config>,
    http: &reqwest::Client,
    tokens: &[DbPushToken],
    title: &str,
    body: &str,
) {
    let (project_id, access_token) = match get_fcm_credentials(config) {
        Some(c) => c,
        None => {
            tracing::debug!("FCM not configured — skipping push notifications");
            return;
        }
    };

    let url = FCM_V1_URL_TEMPLATE.replace("{project_id}", &project_id);

    for token in tokens {
        let payload = serde_json::json!({
            "message": {
                "token": token.token,
                "notification": {
                    "title": title,
                    "body": body
                }
            }
        });

        match http
            .post(&url)
            .bearer_auth(&access_token)
            .json(&payload)
            .send()
            .await
        {
            Ok(resp) if resp.status().is_success() => {
                tracing::info!(event = "push.sent", platform = %token.platform, "Push delivered");
            }
            Ok(resp) => {
                let status = resp.status().as_u16();
                let err_body = resp.text().await.unwrap_or_default();
                tracing::warn!(
                    event = "push.failed",
                    status,
                    error = %err_body,
                    "FCM v1 returned non-success"
                );
            }
            Err(e) => {
                tracing::error!(error = %e, event = "push.error", "FCM v1 request failed");
            }
        }
    }
}

/// Returns (project_id, access_token) from config, or None if not configured.
/// Access token is read from FCM_ACCESS_TOKEN env var (set by a sidecar or init container
/// that handles service account token refresh). Project ID from FCM_PROJECT_ID.
fn get_fcm_credentials(config: &Arc<Config>) -> Option<(String, String)> {
    let project_id = config.fcm_project_id.as_ref()?.clone();
    let access_token = config.fcm_access_token.as_ref()?.clone();
    Some((project_id, access_token))
}
