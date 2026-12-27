use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::{RwLock, Semaphore};

use crate::config::AppConfig;

#[derive(Debug, Clone)]
pub struct StoredArtifact {
    pub id: String,
    pub batch_id: String,
    pub output_filename: String,
    pub content_type: String,
    pub file_path: PathBuf,
    pub expires_at: Instant,
}

#[derive(Debug, Clone)]
pub struct BatchRecord {
    pub batch_id: String,
    pub dir_path: PathBuf,
    pub zip_path: Option<PathBuf>,
    pub artifact_ids: Vec<String>,
    pub expires_at: Instant,
}

#[derive(Clone)]
pub struct AppState {
    pub config: Arc<AppConfig>,
    pub artifacts: Arc<RwLock<HashMap<String, StoredArtifact>>>,
    pub batches: Arc<RwLock<HashMap<String, BatchRecord>>>,
    pub semaphore: Arc<Semaphore>,
}

impl AppState {
    pub fn new(config: AppConfig) -> Self {
        let concurrency = config.max_concurrent_jobs;
        Self {
            config: Arc::new(config),
            artifacts: Arc::new(RwLock::new(HashMap::new())),
            batches: Arc::new(RwLock::new(HashMap::new())),
            semaphore: Arc::new(Semaphore::new(concurrency)),
        }
    }

    pub fn expiry_instant(&self) -> Instant {
        Instant::now() + Duration::from_secs(self.config.artifact_ttl_seconds)
    }
}
