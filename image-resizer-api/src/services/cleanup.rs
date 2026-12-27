use std::time::{Duration, Instant};
use tracing::{info, warn};

use crate::state::AppState;

/// Spawns a periodic background task that removes expired temporary artifacts & batch directories.
pub fn spawn_cleanup_loop(state: AppState) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(60));
        loop {
            interval.tick().await;
            cleanup_expired(&state).await;
        }
    });
}

pub async fn cleanup_expired(state: &AppState) {
    let now = Instant::now();

    let expired_batches: Vec<(String, std::path::PathBuf, Vec<String>)> = {
        let mut batches = state.batches.write().await;
        let ids: Vec<String> = batches
            .iter()
            .filter(|(_, b)| b.expires_at <= now)
            .map(|(id, _)| id.clone())
            .collect();

        ids.into_iter()
            .filter_map(|id| {
                batches
                    .remove(&id)
                    .map(|b| (id, b.dir_path, b.artifact_ids))
            })
            .collect()
    };

    if expired_batches.is_empty() {
        return;
    }

    let mut artifacts = state.artifacts.write().await;
    for (batch_id, dir_path, artifact_ids) in expired_batches {
        for aid in artifact_ids {
            artifacts.remove(&aid);
        }
        if let Err(err) = tokio::fs::remove_dir_all(&dir_path).await {
            warn!("Failed to remove expired batch directory {}: {}", batch_id, err);
        } else {
            info!("Cleaned up expired batch {}", batch_id);
        }
    }
}

pub async fn cleanup_all_on_shutdown(state: &AppState) {
    let dirs: Vec<std::path::PathBuf> = {
        let mut batches = state.batches.write().await;
        let d = batches.values().map(|b| b.dir_path.clone()).collect();
        batches.clear();
        d
    };
    state.artifacts.write().await.clear();
    for dir in dirs {
        let _ = tokio::fs::remove_dir_all(dir).await;
    }
}
