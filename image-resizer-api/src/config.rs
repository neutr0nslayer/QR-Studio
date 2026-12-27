use std::env;
use std::path::PathBuf;

#[derive(Debug, Clone)]
pub struct AppConfig {
    pub host: String,
    pub port: u16,
    pub max_upload_size: usize,
    pub max_batch_files: usize,
    pub max_image_dimension: u32,
    pub max_decoded_pixels: u64,
    pub temp_dir: PathBuf,
    pub max_concurrent_jobs: usize,
    pub artifact_ttl_seconds: u64,
}

impl AppConfig {
    pub fn from_env() -> Result<Self, String> {
        let host = env::var("HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
        let port = parse_env("PORT", 3000u16)?;
        let max_upload_size = parse_env("MAX_UPLOAD_SIZE", 20 * 1024 * 1024usize)?;
        let max_batch_files = parse_env("MAX_BATCH_FILES", 20usize)?;
        let max_image_dimension = parse_env("MAX_IMAGE_DIMENSION", 10_000u32)?;
        let max_decoded_pixels = parse_env("MAX_DECODED_PIXELS", 64_000_000u64)?;
        let temp_dir = PathBuf::from(
            env::var("TEMP_DIR").unwrap_or_else(|_| "/tmp/image-resizer".to_string()),
        );
        let max_concurrent_jobs = parse_env("MAX_CONCURRENT_JOBS", 2usize)?;
        let artifact_ttl_seconds = parse_env("ARTIFACT_TTL_SECONDS", 3600u64)?;

        if max_batch_files == 0 || max_batch_files > 100 {
            return Err("MAX_BATCH_FILES must be between 1 and 100.".to_string());
        }
        if max_image_dimension < 16 || max_image_dimension > 25_000 {
            return Err("MAX_IMAGE_DIMENSION must be between 16 and 25000.".to_string());
        }
        if max_concurrent_jobs == 0 {
            return Err("MAX_CONCURRENT_JOBS must be at least 1.".to_string());
        }

        Ok(Self {
            host,
            port,
            max_upload_size,
            max_batch_files,
            max_image_dimension,
            max_decoded_pixels,
            temp_dir,
            max_concurrent_jobs,
            artifact_ttl_seconds,
        })
    }

    pub fn max_total_request_bytes(&self) -> usize {
        self.max_upload_size
            .saturating_mul(self.max_batch_files)
            .min(256 * 1024 * 1024)
    }
}

fn parse_env<T: std::str::FromStr>(key: &str, default: T) -> Result<T, String> {
    match env::var(key) {
        Ok(val) => val
            .parse::<T>()
            .map_err(|_| format!("Invalid value for environment variable {}", key)),
        Err(_) => Ok(default),
    }
}
