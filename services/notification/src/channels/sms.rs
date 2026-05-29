use std::sync::Arc;

use crate::config::Config;

pub async fn send_sms(
    config: &Arc<Config>,
    http: &reqwest::Client,
    to_number: &str,
    message: &str,
) {
    let (sid, token) = match (&config.twilio_account_sid, &config.twilio_auth_token) {
        (Some(s), Some(t)) => (s.clone(), t.clone()),
        _ => {
            tracing::debug!("Twilio credentials not configured — skipping SMS");
            return;
        }
    };

    let url = format!(
        "https://api.twilio.com/2010-04-01/Accounts/{}/Messages.json",
        sid
    );

    let params = [
        ("To", to_number),
        ("From", &config.twilio_from_number),
        ("Body", message),
    ];

    match http
        .post(&url)
        .basic_auth(&sid, Some(&token))
        .form(&params)
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() || resp.status().as_u16() == 201 => {
            tracing::info!(event = "sms.sent", to = to_number, "SMS delivered");
        }
        Ok(resp) => {
            tracing::warn!(
                event = "sms.failed",
                status = resp.status().as_u16(),
                to = to_number,
                "Twilio returned non-success"
            );
        }
        Err(e) => {
            tracing::error!(error = %e, event = "sms.error", "Twilio request failed");
        }
    }
}
