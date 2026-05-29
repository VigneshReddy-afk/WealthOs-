use axum::{
    extract::Request,
    http::StatusCode,
    middleware::Next,
    response::{IntoResponse, Response},
    Json,
};
use serde_json::json;
use uuid::Uuid;

use crate::models::AuthUser;

/// Extracts the authenticated user's ID from the X-User-ID header injected by
/// the API gateway after JWT verification.  Returns 401 if the header is absent
/// or not a valid UUID.
pub async fn require_auth(mut req: Request, next: Next) -> Response {
    let user_id = req
        .headers()
        .get("x-user-id")
        .and_then(|v| v.to_str().ok())
        .and_then(|s| Uuid::parse_str(s).ok());

    match user_id {
        Some(uid) => {
            req.extensions_mut().insert(AuthUser { user_id: uid });
            next.run(req).await
        }
        None => (
            StatusCode::UNAUTHORIZED,
            Json(json!({
                "success": false,
                "error": { "code": "UNAUTHORIZED", "message": "Unauthorized" }
            })),
        )
            .into_response(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::{body::Body, http::Request};

    fn make_request(user_id_header: Option<&str>) -> Request<Body> {
        let mut builder = Request::builder().uri("/test").method("GET");
        if let Some(id) = user_id_header {
            builder = builder.header("x-user-id", id);
        }
        builder.body(Body::empty()).unwrap()
    }

    #[test]
    fn missing_header_has_no_user_id() {
        let req = make_request(None);
        let user_id = req
            .headers()
            .get("x-user-id")
            .and_then(|v| v.to_str().ok())
            .and_then(|s| Uuid::parse_str(s).ok());
        assert!(user_id.is_none());
    }

    #[test]
    fn invalid_uuid_has_no_user_id() {
        let req = make_request(Some("not-a-uuid"));
        let user_id = req
            .headers()
            .get("x-user-id")
            .and_then(|v| v.to_str().ok())
            .and_then(|s| Uuid::parse_str(s).ok());
        assert!(user_id.is_none());
    }

    #[test]
    fn valid_uuid_is_extracted() {
        let id = Uuid::new_v4();
        let req = make_request(Some(&id.to_string()));
        let user_id = req
            .headers()
            .get("x-user-id")
            .and_then(|v| v.to_str().ok())
            .and_then(|s| Uuid::parse_str(s).ok());
        assert_eq!(user_id, Some(id));
    }
}
