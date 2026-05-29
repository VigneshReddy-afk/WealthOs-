use std::sync::Arc;

use crate::config::Config;

pub async fn send_email(
    config: &Arc<Config>,
    http: &reqwest::Client,
    to_email: &str,
    subject: &str,
    body: &str,
) {
    let key = match &config.sendgrid_api_key {
        Some(k) => k.clone(),
        None => {
            tracing::debug!("SendGrid key not configured — skipping email");
            return;
        }
    };

    let payload = serde_json::json!({
        "personalizations": [{ "to": [{ "email": to_email }] }],
        "from": { "email": config.sendgrid_from_email },
        "subject": subject,
        "content": [{ "type": "text/plain", "value": body }]
    });

    match http
        .post("https://api.sendgrid.com/v3/mail/send")
        .bearer_auth(key)
        .json(&payload)
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() || resp.status().as_u16() == 202 => {
            tracing::info!(event = "email.sent", to = to_email, "Email delivered");
        }
        Ok(resp) => {
            tracing::warn!(
                event = "email.failed",
                status = resp.status().as_u16(),
                to = to_email,
                "SendGrid returned non-success"
            );
        }
        Err(e) => {
            tracing::error!(error = %e, event = "email.error", "SendGrid request failed");
        }
    }
}
