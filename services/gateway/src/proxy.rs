use axum::{body::Body, extract::State, response::Response};
use axum::http::{HeaderName, Request, StatusCode};
use std::sync::Arc;
use uuid::Uuid;

use crate::{config::Config, errors::AppError, middleware::auth::AuthUser, AppState};

/// Hop-by-hop headers must not be forwarded to upstream services.
fn is_hop_by_hop(name: &HeaderName) -> bool {
    matches!(
        name.as_str(),
        "connection"
            | "keep-alive"
            | "transfer-encoding"
            | "te"
            | "trailer"
            | "upgrade"
            | "proxy-authorization"
            | "proxy-authenticate"
    )
}

/// Maps the request path to the upstream service base URL.
/// Returns `None` for paths not handled by any downstream service.
pub fn determine_target<'a>(config: &'a Config, path: &str) -> Option<&'a str> {
    if path.starts_with("/v1/auth/") || path == "/v1/auth" {
        return Some(&config.auth_service_url);
    }
    if path.starts_with("/v1/roadmap")
        || path.starts_with("/v1/chat")
        || path.starts_with("/v1/recommendations")
        || path.starts_with("/v1/insights")
    {
        return Some(&config.ai_engine_url);
    }
    if path.starts_with("/v1/market/") || path == "/v1/market" {
        return Some(&config.market_data_url);
    }
    if path.starts_with("/v1/") {
        return Some(&config.core_api_url);
    }
    None
}

/// Generic reverse-proxy handler. Forwards the request to the appropriate
/// upstream service, injecting X-Request-ID and (if authenticated) X-User-ID.
pub async fn proxy(
    State(state): State<Arc<AppState>>,
    req: Request<Body>,
) -> Result<Response, AppError> {
    let request_id = Uuid::new_v4();
    let path = req.uri().path();
    let path_and_query = req
        .uri()
        .path_and_query()
        .map(|pq| pq.as_str())
        .unwrap_or(path);

    let target_base = determine_target(&state.config, path).ok_or(AppError::NotFound)?;
    let target_url = format!("{}{}", target_base, path_and_query);

    let method = req.method().clone();
    let headers = req.headers().clone();
    let user_id: Option<Uuid> = req.extensions().get::<AuthUser>().map(|u| u.user_id);

    tracing::info!(
        request_id = %request_id,
        method = %method,
        path = %path,
        target = %target_url,
        "Proxying request"
    );

    // Buffer body (max 10 MiB)
    let body_bytes = axum::body::to_bytes(req.into_body(), 10 * 1024 * 1024)
        .await
        .map_err(|e| AppError::Internal(anyhow::anyhow!("Body read error: {}", e)))?;

    // Build upstream request
    let mut upstream_req = state.http_client.request(method, &target_url);

    for (name, value) in &headers {
        if name == axum::http::header::HOST || is_hop_by_hop(name) {
            continue;
        }
        upstream_req = upstream_req.header(name, value);
    }
    upstream_req = upstream_req.header("X-Request-ID", request_id.to_string());
    if let Some(uid) = user_id {
        upstream_req = upstream_req.header("X-User-ID", uid.to_string());
    }

    let upstream_response = upstream_req
        .body(body_bytes)
        .send()
        .await
        .map_err(|e| {
            tracing::error!(
                request_id = %request_id,
                target = %target_url,
                error = %e,
                "Upstream request failed"
            );
            AppError::BadGateway(anyhow::anyhow!("{}", e))
        })?;

    let status = StatusCode::from_u16(upstream_response.status().as_u16())
        .unwrap_or(StatusCode::BAD_GATEWAY);

    let upstream_headers = upstream_response.headers().clone();

    let response_bytes = upstream_response
        .bytes()
        .await
        .map_err(|e| AppError::Internal(anyhow::anyhow!("Upstream body read error: {}", e)))?;

    let mut resp_builder = Response::builder().status(status);
    for (name, value) in &upstream_headers {
        if is_hop_by_hop(name) {
            continue;
        }
        resp_builder = resp_builder.header(name, value);
    }
    resp_builder = resp_builder.header("X-Request-ID", request_id.to_string());

    resp_builder
        .body(Body::from(response_bytes))
        .map_err(|e| AppError::Internal(anyhow::anyhow!("Response build error: {}", e)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_config() -> Config {
        Config {
            bind_addr: "0.0.0.0:8000".to_string(),
            log_level: "info".to_string(),
            jwt_secret: "secret".to_string(),
            redis_url: "redis://localhost:6379".to_string(),
            auth_service_url: "http://localhost:8001".to_string(),
            core_api_url: "http://localhost:8002".to_string(),
            ai_engine_url: "http://localhost:8003".to_string(),
            market_data_url: "http://localhost:8004".to_string(),
            allowed_origins: vec![],
        }
    }

    #[test]
    fn auth_paths_route_to_auth_service() {
        let cfg = test_config();
        assert_eq!(determine_target(&cfg, "/v1/auth/send-otp"), Some("http://localhost:8001"));
        assert_eq!(determine_target(&cfg, "/v1/auth"), Some("http://localhost:8001"));
        assert_eq!(determine_target(&cfg, "/v1/auth/sessions"), Some("http://localhost:8001"));
    }

    #[test]
    fn ai_paths_route_to_ai_engine() {
        let cfg = test_config();
        assert_eq!(determine_target(&cfg, "/v1/roadmap/generate"), Some("http://localhost:8003"));
        assert_eq!(determine_target(&cfg, "/v1/chat/sessions"), Some("http://localhost:8003"));
        assert_eq!(determine_target(&cfg, "/v1/recommendations"), Some("http://localhost:8003"));
    }

    #[test]
    fn market_paths_route_to_market_data() {
        let cfg = test_config();
        assert_eq!(determine_target(&cfg, "/v1/market/indices"), Some("http://localhost:8004"));
        assert_eq!(determine_target(&cfg, "/v1/market"), Some("http://localhost:8004"));
    }

    #[test]
    fn core_api_paths_route_to_core_api() {
        let cfg = test_config();
        assert_eq!(determine_target(&cfg, "/v1/users/me"), Some("http://localhost:8002"));
        assert_eq!(determine_target(&cfg, "/v1/networth"), Some("http://localhost:8002"));
        assert_eq!(determine_target(&cfg, "/v1/goals/"), Some("http://localhost:8002"));
        assert_eq!(determine_target(&cfg, "/v1/loans/analysis"), Some("http://localhost:8002"));
    }

    #[test]
    fn unknown_paths_return_none() {
        let cfg = test_config();
        assert!(determine_target(&cfg, "/").is_none());
        assert!(determine_target(&cfg, "/health").is_none());
        assert!(determine_target(&cfg, "/unknown").is_none());
    }
}
