mod api;
mod auth;
mod state;
mod ws;

use axum::middleware;
use jackwriter_core::Workspace;
use tower_http::cors::{Any, CorsLayer};

#[tokio::main]
async fn main() -> std::result::Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "wordd=info,tower_http=debug".into()),
        )
        .init();

    // Check for --no-auth flag
    let args: Vec<String> = std::env::args().collect();
    let auth_enabled = !args.contains(&"--no-auth".to_string());

    let cwd = std::env::current_dir()?;

    // Discover or create a workspace
    let workspace = match Workspace::discover(&cwd) {
        Ok(ws) => ws,
        Err(_) => {
            tracing::info!("No workspace found, initializing in {}", cwd.display());
            Workspace::init(&cwd)?
        }
    };

    let port = workspace.config.daemon.http_port;
    let bind = format!("{}:{}", workspace.config.daemon.bind_address, port);

    // Write PID file
    let pid_file = workspace.pid_file();
    std::fs::write(&pid_file, std::process::id().to_string())?;

    let app_state = state::AppState::new(workspace, auth_enabled);

    // Log pairing code if auth is enabled
    if auth_enabled {
        let code = app_state.auth().pairing_code().await;
        tracing::info!("Pairing code: {}", code);
        eprintln!("\n  Pairing code: {}\n", code);
    } else {
        tracing::info!("Auth disabled (--no-auth)");
    }

    let app = api::router()
        .merge(auth::router())
        .merge(ws::router())
        .layer(middleware::from_fn_with_state(
            app_state.clone(),
            auth::auth_middleware,
        ))
        .with_state(app_state)
        .layer(
            CorsLayer::new()
                .allow_origin(Any)
                .allow_methods(Any)
                .allow_headers(Any),
        );

    let listener = tokio::net::TcpListener::bind(&bind).await?;
    tracing::info!("wordd listening on http://{}", bind);

    // Graceful shutdown on SIGTERM
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal(pid_file.clone()))
        .await?;

    // Cleanup PID file
    let _ = std::fs::remove_file(&pid_file);
    tracing::info!("wordd shut down");

    Ok(())
}

async fn shutdown_signal(pid_file: std::path::PathBuf) {
    let ctrl_c = async {
        tokio::signal::ctrl_c()
            .await
            .expect("failed to install Ctrl+C handler");
    };

    #[cfg(unix)]
    let terminate = async {
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
            .expect("failed to install SIGTERM handler")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }

    let _ = std::fs::remove_file(&pid_file);
    tracing::info!("received shutdown signal");
}
