use std::collections::HashMap;
use std::sync::Arc;

use axum::extract::ws::{Message, WebSocket};
use axum::extract::{State, WebSocketUpgrade};
use axum::response::IntoResponse;
use axum::routing::get;
use axum::Router;
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use tokio::sync::{broadcast, RwLock};

use crate::state::AppState;

// ── Message protocol ─────────────────────────────────────────────

/// Messages sent from client to server.
#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum ClientMsg {
    /// Subscribe to changes for a document.
    Subscribe { doc_id: String },
    /// Push a full-content update.
    Update { doc_id: String, content: String },
    /// Broadcast cursor position to other clients.
    Cursor { doc_id: String, line: usize, col: usize },
}

/// Messages sent from server to clients.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum ServerMsg {
    /// Acknowledgement with the client's assigned ID.
    Welcome { client_id: String },
    /// Document content was updated by another client.
    DocUpdated {
        doc_id: String,
        content: String,
        by: String,
    },
    /// Another client moved their cursor.
    CursorMoved {
        doc_id: String,
        line: usize,
        col: usize,
        by: String,
    },
    /// Error message.
    Error { message: String },
}

// ── Broadcast hub ────────────────────────────────────────────────

/// Per-document broadcast channel for fan-out to subscribers.
#[derive(Clone)]
pub struct BroadcastHub {
    channels: Arc<RwLock<HashMap<String, broadcast::Sender<ServerMsg>>>>,
}

impl BroadcastHub {
    pub fn new() -> Self {
        Self {
            channels: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Get or create a broadcast channel for a document.
    async fn get_or_create(&self, doc_id: &str) -> broadcast::Sender<ServerMsg> {
        // Fast path: read lock
        {
            let channels = self.channels.read().await;
            if let Some(tx) = channels.get(doc_id) {
                return tx.clone();
            }
        }
        // Slow path: write lock to create
        let mut channels = self.channels.write().await;
        channels
            .entry(doc_id.to_string())
            .or_insert_with(|| {
                let (tx, _) = broadcast::channel(64);
                tx
            })
            .clone()
    }

    /// Broadcast a message to all subscribers of a document.
    async fn broadcast(&self, doc_id: &str, msg: ServerMsg) {
        let channels = self.channels.read().await;
        if let Some(tx) = channels.get(doc_id) {
            // Ignore send errors (no active receivers)
            let _ = tx.send(msg);
        }
    }
}

// ── Routes ───────────────────────────────────────────────────────

pub fn router() -> Router<AppState> {
    Router::new().route("/ws", get(ws_upgrade))
}

async fn ws_upgrade(
    ws: WebSocketUpgrade,
    State(state): State<AppState>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_socket(socket, state))
}

// ── Connection handler ───────────────────────────────────────────

async fn handle_socket(socket: WebSocket, state: AppState) {
    let client_id = uuid::Uuid::new_v4().to_string();
    let (mut ws_tx, mut ws_rx) = socket.split();

    // Send welcome message with client ID
    let welcome = serde_json::to_string(&ServerMsg::Welcome {
        client_id: client_id.clone(),
    })
    .unwrap();
    if ws_tx.send(Message::Text(welcome.into())).await.is_err() {
        return;
    }

    tracing::info!(client_id = %client_id, "WebSocket client connected");

    // Track which document this client is subscribed to.
    // We use a separate task for receiving broadcasts and forwarding to the WS.
    let (internal_tx, mut internal_rx) = tokio::sync::mpsc::channel::<ServerMsg>(64);

    // Spawn a task that forwards internal_rx messages to the WebSocket sender
    let forward_client_id = client_id.clone();
    let forward_handle = tokio::spawn(async move {
        while let Some(msg) = internal_rx.recv().await {
            let json = match serde_json::to_string(&msg) {
                Ok(j) => j,
                Err(_) => continue,
            };
            if ws_tx.send(Message::Text(json.into())).await.is_err() {
                break;
            }
        }
        tracing::debug!(client_id = %forward_client_id, "forward task ended");
    });

    // Track active broadcast subscription task
    let mut subscription_handle: Option<tokio::task::JoinHandle<()>> = None;

    // Process incoming messages
    while let Some(Ok(msg)) = ws_rx.next().await {
        let text = match msg {
            Message::Text(t) => t.to_string(),
            Message::Close(_) => break,
            _ => continue,
        };

        let client_msg: ClientMsg = match serde_json::from_str(&text) {
            Ok(m) => m,
            Err(e) => {
                let err = ServerMsg::Error {
                    message: format!("invalid message: {}", e),
                };
                let _ = internal_tx.send(err).await;
                continue;
            }
        };

        match client_msg {
            ClientMsg::Subscribe { doc_id } => {
                // Cancel previous subscription if any
                if let Some(h) = subscription_handle.take() {
                    h.abort();
                }

                // Subscribe to the broadcast channel for this doc
                let tx = state.hub().get_or_create(&doc_id).await;
                let mut rx = tx.subscribe();
                let sub_internal_tx = internal_tx.clone();
                let sub_client_id = client_id.clone();

                subscription_handle = Some(tokio::spawn(async move {
                    loop {
                        match rx.recv().await {
                            Ok(msg) => {
                                // Don't echo messages back to the sender
                                let dominated = match &msg {
                                    ServerMsg::DocUpdated { by, .. } => *by == sub_client_id,
                                    ServerMsg::CursorMoved { by, .. } => *by == sub_client_id,
                                    _ => false,
                                };
                                if dominated {
                                    continue;
                                }
                                if sub_internal_tx.send(msg).await.is_err() {
                                    break;
                                }
                            }
                            Err(broadcast::error::RecvError::Lagged(n)) => {
                                tracing::warn!("client {} lagged by {} messages", sub_client_id, n);
                            }
                            Err(broadcast::error::RecvError::Closed) => break,
                        }
                    }
                }));

                tracing::info!(client_id = %client_id, doc_id = %doc_id, "subscribed");
            }

            ClientMsg::Update { doc_id, content } => {
                // Apply update via AppState
                let result = state.update_doc(&doc_id, &content).await;
                if result.is_none() {
                    // Try by name
                    if state.get_doc(&doc_id).await.is_some() {
                        let _ = state.update_doc_by_name(&doc_id, &content).await;
                    }
                }

                // Broadcast to other clients
                state
                    .hub()
                    .broadcast(
                        &doc_id,
                        ServerMsg::DocUpdated {
                            doc_id: doc_id.clone(),
                            content,
                            by: client_id.clone(),
                        },
                    )
                    .await;
            }

            ClientMsg::Cursor { doc_id, line, col } => {
                state
                    .hub()
                    .broadcast(
                        &doc_id,
                        ServerMsg::CursorMoved {
                            doc_id: doc_id.clone(),
                            line,
                            col,
                            by: client_id.clone(),
                        },
                    )
                    .await;
            }
        }
    }

    // Cleanup
    if let Some(h) = subscription_handle.take() {
        h.abort();
    }
    forward_handle.abort();
    tracing::info!(client_id = %client_id, "WebSocket client disconnected");
}
