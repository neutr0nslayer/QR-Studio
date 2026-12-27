use std::time::Instant;

use axum::body::Body;
use axum::extract::{Path, State};
use axum::http::{header, HeaderMap, HeaderValue};
use axum::response::IntoResponse;

use crate::errors::ApiError;
use crate::state::AppState;

pub async fn download_image(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<impl IntoResponse, ApiError> {
    let artifact = {
        let map = state.artifacts.read().await;
        map.get(&id).cloned()
    }
    .ok_or_else(|| ApiError::not_found("NOT_FOUND", "Image not found or has expired."))?;

    if artifact.expires_at <= Instant::now() {
        return Err(ApiError::not_found("EXPIRED", "This processed image has expired."));
    }

    let bytes = tokio::fs::read(&artifact.file_path)
        .await
        .map_err(|_| ApiError::not_found("NOT_FOUND", "Processed file is no longer available."))?;

    let mut headers = HeaderMap::new();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_str(&artifact.content_type)
            .unwrap_or_else(|_| HeaderValue::from_static("application/octet-stream")),
    );
    let disposition = format!("attachment; filename=\"{}\"", artifact.output_filename);
    if let Ok(val) = HeaderValue::from_str(&disposition) {
        headers.insert(header::CONTENT_DISPOSITION, val);
    }
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));

    Ok((headers, Body::from(bytes)))
}

pub async fn download_zip(
    State(state): State<AppState>,
    Path(batch_id): Path<String>,
) -> Result<impl IntoResponse, ApiError> {
    let batch = {
        let map = state.batches.read().await;
        map.get(&batch_id).cloned()
    }
    .ok_or_else(|| ApiError::not_found("NOT_FOUND", "Batch archive not found or has expired."))?;

    if batch.expires_at <= Instant::now() {
        return Err(ApiError::not_found("EXPIRED", "This batch archive has expired."));
    }

    let zip_path = batch
        .zip_path
        .ok_or_else(|| ApiError::not_found("NOT_FOUND", "No ZIP archive available for this batch."))?;

    let bytes = tokio::fs::read(&zip_path)
        .await
        .map_err(|_| ApiError::not_found("NOT_FOUND", "ZIP archive is no longer available."))?;

    let mut headers = HeaderMap::new();
    headers.insert(header::CONTENT_TYPE, HeaderValue::from_static("application/zip"));
    headers.insert(
        header::CONTENT_DISPOSITION,
        HeaderValue::from_static("attachment; filename=\"resized-images.zip\""),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));

    Ok((headers, Body::from(bytes)))
}
