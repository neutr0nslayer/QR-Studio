mod config;
mod errors;
mod models;
mod routes;
mod services;
mod state;

use std::net::SocketAddr;

use axum::extract::DefaultBodyLimit;
use axum::routing::{get, post};
use axum::Router;
use tokio::net::TcpListener;
use tracing::{error, info};

use crate::config::AppConfig;
use crate::services::cleanup::{cleanup_all_on_shutdown, spawn_cleanup_loop};
use crate::state::AppState;

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "rust_image_resizer=info,tower_http=info".into()),
        )
        .init();

    let config = match AppConfig::from_env() {
        Ok(c) => c,
        Err(err) => {
            error!("Configuration error: {}", err);
            std::process::exit(1);
        }
    };

    if let Err(err) = std::fs::create_dir_all(&config.temp_dir) {
        error!("Failed to initialize TEMP_DIR {:?}: {}", config.temp_dir, err);
        std::process::exit(1);
    }

    let max_body = config.max_total_request_bytes();
    let bind_addr: SocketAddr = format!("{}:{}", config.host, config.port)
        .parse()
        .expect("Invalid HOST:PORT bind address");

    let state = AppState::new(config);
    spawn_cleanup_loop(state.clone());

    let app = Router::new()
        .route("/health", get(routes::health::health_check))
        .route("/api/health", get(routes::health::health_check))
        .route("/api/resize", post(routes::resize::resize_batch))
        .route("/api/download/:id", get(routes::download::download_image))
        .route("/api/download/:id/zip", get(routes::download::download_zip))
        .layer(DefaultBodyLimit::max(max_body))
        .with_state(state.clone());

    info!("Rust Image Resizer API listening on http://{}", bind_addr);
    let listener = TcpListener::bind(bind_addr)
        .await
        .expect("Failed to bind TCP listener");

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("Axum server exited with error");

    info!("Shutting down — cleaning up temporary artifacts...");
    cleanup_all_on_shutdown(&state).await;
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };

    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut sig) =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        {
            sig.recv().await;
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
}
