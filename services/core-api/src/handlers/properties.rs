use std::sync::Arc;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Extension, Json,
};
use chrono::{DateTime, NaiveDate, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;
use validator::Validate;

use crate::{
    api::ApiResponse,
    db::queries::{
        create_property, delete_property, get_properties, update_property, CreatePropertyParams,
        DbProperty, UpdatePropertyParams,
    },
    errors::AppError,
    models::AuthUser,
    services::wealth_calculator::refresh_net_worth,
    AppState,
};

// ── Enum validator ────────────────────────────────────────────────────────────

fn validate_property_type(v: &str) -> Result<(), AppError> {
    match v {
        "residential" | "commercial" | "plot" => Ok(()),
        _ => Err(AppError::Validation(format!(
            "property_type must be one of: residential, commercial, plot; got '{v}'"
        ))),
    }
}

// ── Response ──────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize)]
pub struct PropertyResponse {
    pub id: Uuid,
    pub property_type: Option<String>,
    pub address: Option<String>,
    pub city: Option<String>,
    pub purchase_price: Option<Decimal>,
    pub current_value: Option<Decimal>,
    pub purchase_date: Option<NaiveDate>,
    pub loan_outstanding: Decimal,
    pub is_rented: bool,
    pub monthly_rent: Option<Decimal>,
    pub created_at: DateTime<Utc>,
}

impl From<DbProperty> for PropertyResponse {
    fn from(p: DbProperty) -> Self {
        Self {
            id: p.id,
            property_type: p.property_type,
            address: p.address,
            city: p.city,
            purchase_price: p.purchase_price,
            current_value: p.current_value,
            purchase_date: p.purchase_date,
            loan_outstanding: p.loan_outstanding,
            is_rented: p.is_rented,
            monthly_rent: p.monthly_rent,
            created_at: p.created_at,
        }
    }
}

// ── Request types ─────────────────────────────────────────────────────────────

#[derive(Debug, Deserialize, Validate)]
pub struct CreatePropertyRequest {
    pub property_type: Option<String>,
    #[validate(length(max = 1000))]
    pub address: Option<String>,
    #[validate(length(max = 100))]
    pub city: Option<String>,
    pub purchase_price: Option<Decimal>,
    pub current_value: Option<Decimal>,
    pub purchase_date: Option<NaiveDate>,
    pub loan_outstanding: Option<Decimal>,
    pub is_rented: Option<bool>,
    pub monthly_rent: Option<Decimal>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdatePropertyRequest {
    pub property_type: Option<String>,
    #[validate(length(max = 1000))]
    pub address: Option<String>,
    #[validate(length(max = 100))]
    pub city: Option<String>,
    pub purchase_price: Option<Decimal>,
    pub current_value: Option<Decimal>,
    pub purchase_date: Option<NaiveDate>,
    pub loan_outstanding: Option<Decimal>,
    pub is_rented: Option<bool>,
    pub monthly_rent: Option<Decimal>,
}

// ── Handlers ──────────────────────────────────────────────────────────────────

pub async fn list_properties(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<ApiResponse<Vec<PropertyResponse>>>, AppError> {
    let props = get_properties(&state.db, auth.user_id).await?;
    let resp: Vec<_> = props.into_iter().map(PropertyResponse::from).collect();
    Ok(Json(ApiResponse::success(resp)))
}

pub async fn create_property_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Json(req): Json<CreatePropertyRequest>,
) -> Result<(StatusCode, Json<ApiResponse<PropertyResponse>>), AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    if let Some(ref t) = req.property_type {
        validate_property_type(t)?;
    }

    let params = CreatePropertyParams {
        property_type: req.property_type,
        address: req.address,
        city: req.city,
        purchase_price: req.purchase_price,
        current_value: req.current_value,
        purchase_date: req.purchase_date,
        loan_outstanding: req.loan_outstanding.unwrap_or(Decimal::ZERO),
        is_rented: req.is_rented.unwrap_or(false),
        monthly_rent: req.monthly_rent,
    };

    let property = create_property(&state.db, auth.user_id, params).await?;

    spawn_net_worth_refresh(&state.db, auth.user_id);

    tracing::info!(
        user_id = %auth.user_id,
        property_id = %property.id,
        event = "property.created",
        "Property created"
    );

    Ok((
        StatusCode::CREATED,
        Json(ApiResponse::success(PropertyResponse::from(property))),
    ))
}

pub async fn update_property_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdatePropertyRequest>,
) -> Result<Json<ApiResponse<PropertyResponse>>, AppError> {
    req.validate()
        .map_err(|e| AppError::Validation(e.to_string()))?;

    if let Some(ref t) = req.property_type {
        validate_property_type(t)?;
    }

    let params = UpdatePropertyParams {
        property_type: req.property_type,
        address: req.address,
        city: req.city,
        purchase_price: req.purchase_price,
        current_value: req.current_value,
        purchase_date: req.purchase_date,
        loan_outstanding: req.loan_outstanding,
        is_rented: req.is_rented,
        monthly_rent: req.monthly_rent,
    };

    let property = update_property(&state.db, id, auth.user_id, params).await?;

    spawn_net_worth_refresh(&state.db, auth.user_id);

    tracing::info!(
        user_id = %auth.user_id,
        property_id = %id,
        event = "property.updated",
        "Property updated"
    );

    Ok(Json(ApiResponse::success(PropertyResponse::from(property))))
}

pub async fn delete_property_handler(
    State(state): State<Arc<AppState>>,
    Extension(auth): Extension<AuthUser>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AppError> {
    delete_property(&state.db, id, auth.user_id).await?;
    spawn_net_worth_refresh(&state.db, auth.user_id);
    tracing::info!(
        user_id = %auth.user_id,
        property_id = %id,
        event = "property.deleted",
        "Property deleted"
    );
    Ok(StatusCode::NO_CONTENT)
}

fn spawn_net_worth_refresh(pool: &sqlx::PgPool, user_id: Uuid) {
    let pool = pool.clone();
    tokio::spawn(async move {
        if let Err(e) = refresh_net_worth(&pool, user_id).await {
            tracing::error!(
                user_id = %user_id,
                error = %e,
                "Failed to refresh net worth snapshot"
            );
        }
    });
}

// ── Tests ─────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_property_type_accepts_valid() {
        assert!(validate_property_type("residential").is_ok());
        assert!(validate_property_type("commercial").is_ok());
        assert!(validate_property_type("plot").is_ok());
    }

    #[test]
    fn validate_property_type_rejects_invalid() {
        assert!(validate_property_type("apartment").is_err());
        assert!(validate_property_type("").is_err());
    }
}
