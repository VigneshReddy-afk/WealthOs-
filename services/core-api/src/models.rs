use uuid::Uuid;

/// Injected by the auth middleware; carries the authenticated user's ID.
/// The gateway verifies the JWT and sets the X-User-ID header before proxying.
#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: Uuid,
}
