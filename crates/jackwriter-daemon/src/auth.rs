use std::sync::Arc;

use axum::extract::{Request, State};
use axum::http::StatusCode;
use axum::middleware::Next;
use axum::response::Response;
use axum::routing::post;
use axum::{Json, Router};
use jsonwebtoken::{decode, encode, DecodingKey, EncodingKey, Header, Validation};
use serde::{Deserialize, Serialize};
use tokio::sync::RwLock;

use crate::state::AppState;

// ── JWT claims ───────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
struct Claims {
    sub: String,
    exp: usize,
}

// ── Auth state ───────────────────────────────────────────────────

#[derive(Clone)]
pub struct AuthState {
    inner: Arc<RwLock<AuthInner>>,
}

struct AuthInner {
    secret: String,
    pairing_code: String,
    auth_enabled: bool,
}

impl AuthState {
    pub fn new(auth_enabled: bool) -> Self {
        let secret: String = uuid::Uuid::new_v4().to_string();
        let pairing_code = generate_pairing_code();

        Self {
            inner: Arc::new(RwLock::new(AuthInner {
                secret,
                pairing_code,
                auth_enabled,
            })),
        }
    }

    pub async fn pairing_code(&self) -> String {
        self.inner.read().await.pairing_code.clone()
    }

    pub async fn is_enabled(&self) -> bool {
        self.inner.read().await.auth_enabled
    }

    /// Validate a pairing code and return a JWT if correct.
    pub async fn pair(&self, code: &str) -> Option<String> {
        let inner = self.inner.read().await;
        if !inner.auth_enabled || code == inner.pairing_code {
            let claims = Claims {
                sub: "jackwriter-client".to_string(),
                // Token valid for 30 days
                exp: (chrono::Utc::now() + chrono::Duration::days(30)).timestamp() as usize,
            };
            let token = encode(
                &Header::default(),
                &claims,
                &EncodingKey::from_secret(inner.secret.as_bytes()),
            )
            .ok()?;
            Some(token)
        } else {
            None
        }
    }

    /// Validate a JWT token.
    pub async fn validate_token(&self, token: &str) -> bool {
        let inner = self.inner.read().await;
        if !inner.auth_enabled {
            return true;
        }
        decode::<Claims>(
            token,
            &DecodingKey::from_secret(inner.secret.as_bytes()),
            &Validation::default(),
        )
        .is_ok()
    }
}

/// Generate a 6-digit numeric pairing code.
fn generate_pairing_code() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let seed = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .subsec_nanos();
    format!("{:06}", seed % 1_000_000)
}

// ── Routes ───────────────────────────────────────────────────────

pub fn router() -> Router<AppState> {
    Router::new().route("/api/v1/pair", post(pair))
}

#[derive(Deserialize)]
struct PairRequest {
    code: String,
}

#[derive(Serialize)]
struct PairResponse {
    token: String,
}

async fn pair(
    State(state): State<AppState>,
    Json(req): Json<PairRequest>,
) -> Result<Json<PairResponse>, StatusCode> {
    match state.auth().pair(&req.code).await {
        Some(token) => Ok(Json(PairResponse { token })),
        None => Err(StatusCode::UNAUTHORIZED),
    }
}

// ── Middleware ────────────────────────────────────────────────────

/// Axum middleware that checks for a valid JWT in the Authorization header.
/// Skips auth for /api/v1/health and /api/v1/pair endpoints.
pub async fn auth_middleware(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    let path = request.uri().path();

    // Skip auth for health check, pairing, and when auth is disabled
    if path == "/api/v1/health" || path == "/api/v1/pair" || !state.auth().is_enabled().await {
        return Ok(next.run(request).await);
    }

    // Also skip auth for WebSocket upgrade (WS auth happens in-band)
    if path == "/ws" {
        return Ok(next.run(request).await);
    }

    // Extract Bearer token
    let auth_header = request
        .headers()
        .get("authorization")
        .and_then(|v| v.to_str().ok());

    let token = match auth_header {
        Some(header) if header.starts_with("Bearer ") => &header[7..],
        _ => return Err(StatusCode::UNAUTHORIZED),
    };

    if state.auth().validate_token(token).await {
        Ok(next.run(request).await)
    } else {
        Err(StatusCode::UNAUTHORIZED)
    }
}
