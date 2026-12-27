use axum::extract::{Multipart, State};
use axum::Json;
use uuid::Uuid;

use crate::errors::{ApiError, ErrorDetail};
use crate::models::image::{
    safe_output_filename, BatchResizeResponse, ImageResultItem, OutputFormat, ResizeFilter,
    ResizeOptions,
};
use crate::services::archive::create_batch_zip;
use crate::services::image_processor::process_single_image;
use crate::state::{AppState, BatchRecord, StoredArtifact};

struct UploadedFile {
    filename: String,
    bytes: Vec<u8>,
}

pub async fn resize_batch(
    State(state): State<AppState>,
    mut multipart: Multipart,
) -> Result<Json<BatchResizeResponse>, ApiError> {
    let mut files: Vec<UploadedFile> = Vec::new();
    let mut width: Option<u32> = None;
    let mut height: Option<u32> = None;
    let mut percentage: Option<f64> = None;
    let mut maintain_aspect_ratio = true;
    let mut filter = ResizeFilter::Lanczos3;
    let mut output_format = OutputFormat::Webp;
    let mut quality: u8 = 85;
    let mut max_size_kb: Option<u64> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| ApiError::bad_request("INVALID_MULTIPART", "Malformed multipart upload."))?
    {
        let name = field.name().unwrap_or("").to_string();
        match name.as_str() {
            "files" | "file" => {
                if files.len() >= state.config.max_batch_files {
                    return Err(ApiError::bad_request(
                        "BATCH_LIMIT_EXCEEDED",
                        format!("Maximum {} images per batch.", state.config.max_batch_files),
                    ));
                }
                let filename = field
                    .file_name()
                    .unwrap_or("upload.png")
                    .to_string();
                let data = field.bytes().await.map_err(|_| {
                    ApiError::payload_too_large("Uploaded file exceeds maximum allowed size.")
                })?;
                if data.len() > state.config.max_upload_size {
                    return Err(ApiError::payload_too_large(format!(
                        "File '{}' exceeds per-file size limit ({} MiB).",
                        filename,
                        state.config.max_upload_size / (1024 * 1024)
                    )));
                }
                files.push(UploadedFile {
                    filename,
                    bytes: data.to_vec(),
                });
            }
            "width" => {
                let text = field.text().await.unwrap_or_default();
                let t = text.trim();
                if !t.is_empty() {
                    width = Some(t.parse::<u32>().map_err(|_| {
                        ApiError::bad_request("INVALID_WIDTH", "Width must be a positive integer.")
                    })?);
                }
            }
            "height" => {
                let text = field.text().await.unwrap_or_default();
                let t = text.trim();
                if !t.is_empty() {
                    height = Some(t.parse::<u32>().map_err(|_| {
                        ApiError::bad_request("INVALID_HEIGHT", "Height must be a positive integer.")
                    })?);
                }
            }
            "percentage" => {
                let text = field.text().await.unwrap_or_default();
                let t = text.trim();
                if !t.is_empty() {
                    percentage = Some(t.parse::<f64>().map_err(|_| {
                        ApiError::bad_request("INVALID_PERCENTAGE", "Percentage must be a valid number.")
                    })?);
                }
            }
            "maintain_aspect_ratio" => {
                let text = field.text().await.unwrap_or_default();
                maintain_aspect_ratio = matches!(text.trim().to_lowercase().as_str(), "true" | "1" | "yes" | "on");
            }
            "resize_mode" => {
                let text = field.text().await.unwrap_or_default();
                filter = ResizeFilter::from_str_checked(&text).ok_or_else(|| {
                    ApiError::bad_request("INVALID_FILTER", "Unsupported resize filter.")
                })?;
            }
            "output_format" => {
                let text = field.text().await.unwrap_or_default();
                output_format = OutputFormat::from_str_checked(&text).ok_or_else(|| {
                    ApiError::bad_request("INVALID_FORMAT", "Unsupported output format.")
                })?;
            }
            "quality" => {
                let text = field.text().await.unwrap_or_default();
                let t = text.trim();
                if !t.is_empty() {
                    quality = t.parse::<u8>().map_err(|_| {
                        ApiError::bad_request("INVALID_QUALITY", "Quality must be an integer (1-100).")
                    })?;
                }
            }
            "max_size_kb" => {
                let text = field.text().await.unwrap_or_default();
                let t = text.trim();
                if !t.is_empty() {
                    max_size_kb = Some(t.parse::<u64>().map_err(|_| {
                        ApiError::bad_request(
                            "INVALID_MAX_SIZE",
                            "Max file size must be a positive integer in KB.",
                        )
                    })?);
                }
            }
            _ => {}
        }
    }

    if files.is_empty() {
        return Err(ApiError::bad_request("NO_FILES", "Please upload at least one image."));
    }

    let opts = ResizeOptions {
        width,
        height,
        percentage,
        maintain_aspect_ratio,
        filter,
        output_format,
        quality,
        max_size_kb,
    };
    opts.validate(state.config.max_image_dimension)
        .map_err(|msg| ApiError::bad_request("INVALID_OPTIONS", msg))?;

    let _permit = state
        .semaphore
        .acquire()
        .await
        .map_err(|_| ApiError::internal("Worker pool unavailable."))?;

    let batch_id = Uuid::new_v4().to_string();
    let batch_dir = state.config.temp_dir.join(&batch_id);
    tokio::fs::create_dir_all(&batch_dir)
        .await
        .map_err(|_| ApiError::internal("Failed to allocate temporary workspace."))?;

    let expires_at = state.expiry_instant();
    let mut results: Vec<ImageResultItem> = Vec::with_capacity(files.len());
    let mut stored_artifacts: Vec<StoredArtifact> = Vec::new();
    let mut zip_entries: Vec<(String, std::path::PathBuf)> = Vec::new();

    for uploaded in files {
        let item_id = Uuid::new_v4().to_string();
        let output_filename = safe_output_filename(&uploaded.filename, opts.output_format.extension());
        let dest_path = batch_dir.join(format!("{}.{}", item_id, opts.output_format.extension()));
        let opts_clone = opts.clone();
        let max_dim = state.config.max_image_dimension;
        let max_px = state.config.max_decoded_pixels;
        let dest_clone = dest_path.clone();

        let outcome = tokio::task::spawn_blocking(move || {
            process_single_image(&uploaded.bytes, &opts_clone, &dest_clone, max_dim, max_px)
        })
        .await
        .map_err(|_| ApiError::internal("Image worker task failed."))?;

        match outcome {
            Ok(processed) => {
                zip_entries.push((output_filename.clone(), dest_path.clone()));
                stored_artifacts.push(StoredArtifact {
                    id: item_id.clone(),
                    batch_id: batch_id.clone(),
                    output_filename: output_filename.clone(),
                    content_type: opts.output_format.content_type().to_string(),
                    file_path: dest_path,
                    expires_at,
                });
                results.push(ImageResultItem {
                    id: item_id.clone(),
                    original_filename: uploaded.filename,
                    output_filename: Some(output_filename),
                    original_width: Some(processed.original_width),
                    original_height: Some(processed.original_height),
                    output_width: Some(processed.output_width),
                    output_height: Some(processed.output_height),
                    output_size_bytes: Some(processed.output_size_bytes),
                    output_format: Some(opts.output_format.as_str().to_string()),
                    download_url: Some(format!("/api/download/{}", item_id)),
                    status: "success".to_string(),
                    error: None,
                });
            }
            Err(msg) => {
                let _ = tokio::fs::remove_file(&dest_path).await;
                results.push(ImageResultItem {
                    id: item_id,
                    original_filename: uploaded.filename,
                    output_filename: None,
                    original_width: None,
                    original_height: None,
                    output_width: None,
                    output_height: None,
                    output_size_bytes: None,
                    output_format: None,
                    download_url: None,
                    status: "failed".to_string(),
                    error: Some(ErrorDetail {
                        code: "INVALID_IMAGE".to_string(),
                        message: msg,
                    }),
                });
            }
        }
    }

    let successful_images = stored_artifacts.len();
    let failed_images = results.len() - successful_images;

    let mut zip_path: Option<std::path::PathBuf> = None;
    let mut zip_download_url: Option<String> = None;

    if successful_images > 0 {
        let zp = batch_dir.join(format!("batch-{}.zip", batch_id));
        let zp_clone = zp.clone();
        let zip_res = tokio::task::spawn_blocking(move || create_batch_zip(&zip_entries, &zp_clone))
            .await
            .map_err(|_| ApiError::internal("ZIP archive worker failed."))?;

        if zip_res.is_ok() {
            zip_path = Some(zp);
            zip_download_url = Some(format!("/api/download/{}/zip", batch_id));
        }

        let artifact_ids: Vec<String> = stored_artifacts.iter().map(|a| a.id.clone()).collect();
        {
            let mut map = state.artifacts.write().await;
            for art in stored_artifacts {
                map.insert(art.id.clone(), art);
            }
        }
        {
            let mut batches = state.batches.write().await;
            batches.insert(
                batch_id.clone(),
                BatchRecord {
                    batch_id: batch_id.clone(),
                    dir_path: batch_dir,
                    zip_path,
                    artifact_ids,
                    expires_at,
                },
            );
        }
    } else {
        let _ = tokio::fs::remove_dir_all(&batch_dir).await;
    }

    Ok(Json(BatchResizeResponse {
        batch_id,
        total_images: results.len(),
        successful_images,
        failed_images,
        zip_download_url,
        expires_in_seconds: state.config.artifact_ttl_seconds,
        results,
    }))
}
