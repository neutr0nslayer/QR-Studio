use std::io::Cursor;
use std::path::Path;

use image::codecs::jpeg::JpegEncoder;
use image::codecs::png::{CompressionType, FilterType as PngFilter, PngEncoder};
use image::{DynamicImage, GenericImageView, ImageEncoder, ImageFormat, ImageReader, Rgba, RgbaImage};

use crate::models::image::{OutputFormat, ResizeOptions};

#[derive(Debug)]
pub struct ProcessedImage {
    pub original_width: u32,
    pub original_height: u32,
    pub output_width: u32,
    pub output_height: u32,
    pub output_size_bytes: u64,
}

/// Computes target (width, height) honoring percentage, aspect ratio preservation, and max dimension limits.
pub fn calculate_target_dimensions(
    orig_w: u32,
    orig_h: u32,
    opts: &ResizeOptions,
    max_dimension: u32,
) -> Result<(u32, u32), String> {
    if orig_w == 0 || orig_h == 0 {
        return Err("Source image has invalid zero dimensions.".to_string());
    }

    let (target_w, target_h) = if let Some(pct) = opts.percentage {
        let factor = pct / 100.0;
        let w = ((orig_w as f64) * factor).round().max(1.0) as u32;
        let h = ((orig_h as f64) * factor).round().max(1.0) as u32;
        (w, h)
    } else if opts.maintain_aspect_ratio {
        match (opts.width, opts.height) {
            (Some(req_w), Some(req_h)) => {
                // Fit within bounding box without stretching
                let scale_w = req_w as f64 / orig_w as f64;
                let scale_h = req_h as f64 / orig_h as f64;
                let scale = scale_w.min(scale_h);
                let w = ((orig_w as f64) * scale).round().max(1.0) as u32;
                let h = ((orig_h as f64) * scale).round().max(1.0) as u32;
                (w, h)
            }
            (Some(req_w), None) => {
                let scale = req_w as f64 / orig_w as f64;
                let h = ((orig_h as f64) * scale).round().max(1.0) as u32;
                (req_w, h)
            }
            (None, Some(req_h)) => {
                let scale = req_h as f64 / orig_h as f64;
                let w = ((orig_w as f64) * scale).round().max(1.0) as u32;
                (w, req_h)
            }
            (None, None) => (orig_w, orig_h),
        }
    } else {
        (opts.width.unwrap_or(orig_w), opts.height.unwrap_or(orig_h))
    };

    if target_w == 0 || target_h == 0 || target_w > max_dimension || target_h > max_dimension {
        return Err(format!(
            "Calculated output dimensions ({}x{}) exceed allowed limit ({}px).",
            target_w, target_h, max_dimension
        ));
    }

    Ok((target_w, target_h))
}

/// Composites an RGBA image onto an opaque white background (for JPEG conversion).
fn flatten_alpha_on_white(img: &DynamicImage) -> DynamicImage {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let mut out = RgbaImage::new(w, h);
    for (x, y, pixel) in rgba.enumerate_pixels() {
        let a = pixel[3] as f32 / 255.0;
        let inv = 1.0 - a;
        let r = (pixel[0] as f32 * a + 255.0 * inv).round().clamp(0.0, 255.0) as u8;
        let g = (pixel[1] as f32 * a + 255.0 * inv).round().clamp(0.0, 255.0) as u8;
        let b = (pixel[2] as f32 * a + 255.0 * inv).round().clamp(0.0, 255.0) as u8;
        out.put_pixel(x, y, Rgba([r, g, b, 255]));
    }
    DynamicImage::ImageRgba8(out)
}

fn encode_image_bytes(
    img: &DynamicImage,
    output_format: OutputFormat,
    quality: u8,
) -> Result<Vec<u8>, String> {
    let mut out_bytes: Vec<u8> = Vec::new();
    match output_format {
        OutputFormat::Jpeg => {
            let flat = flatten_alpha_on_white(img).to_rgb8();
            let mut encoder = JpegEncoder::new_with_quality(&mut out_bytes, quality);
            encoder
                .encode_image(&flat)
                .map_err(|_| "Failed to encode JPEG output.".to_string())?;
        }
        OutputFormat::Png => {
            let rgba = img.to_rgba8();
            let (w, h) = rgba.dimensions();
            let encoder = PngEncoder::new_with_quality(
                &mut out_bytes,
                CompressionType::Best,
                PngFilter::Adaptive,
            );
            encoder
                .write_image(rgba.as_raw(), w, h, image::ExtendedColorType::Rgba8)
                .map_err(|_| "Failed to encode PNG output.".to_string())?;
        }
        OutputFormat::Webp => {
            img.write_to(&mut Cursor::new(&mut out_bytes), ImageFormat::WebP)
                .map_err(|_| "Failed to encode WebP output.".to_string())?;
        }
        OutputFormat::Bmp => {
            img.write_to(&mut Cursor::new(&mut out_bytes), ImageFormat::Bmp)
                .map_err(|_| "Failed to encode BMP output.".to_string())?;
        }
        OutputFormat::Tiff => {
            img.write_to(&mut Cursor::new(&mut out_bytes), ImageFormat::Tiff)
                .map_err(|_| "Failed to encode TIFF output.".to_string())?;
        }
    }
    Ok(out_bytes)
}

/// Decodes, validates, resizes, converts, and writes one image to `dest_path`.
pub fn process_single_image(
    bytes: &[u8],
    opts: &ResizeOptions,
    dest_path: &Path,
    max_dimension: u32,
    max_decoded_pixels: u64,
) -> Result<ProcessedImage, String> {
    let reader = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|_| "Could not read image data.".to_string())?;

    let format = reader
        .format()
        .ok_or_else(|| "Unsupported or unrecognized image format.".to_string())?;

    match format {
        ImageFormat::Png
        | ImageFormat::Jpeg
        | ImageFormat::WebP
        | ImageFormat::Gif
        | ImageFormat::Bmp
        | ImageFormat::Tiff => {}
        _ => return Err("Unsupported input image format.".to_string()),
    }

    let (orig_w, orig_h) = reader
        .into_dimensions()
        .map_err(|_| "Failed to read image header dimensions.".to_string())?;

    let total_pixels = (orig_w as u64).saturating_mul(orig_h as u64);
    if total_pixels == 0 || total_pixels > max_decoded_pixels {
        return Err(format!(
            "Image pixel count ({}x{}) exceeds safe decoding limit.",
            orig_w, orig_h
        ));
    }

    let decoded = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|_| "Could not read image data.".to_string())?
        .decode()
        .map_err(|_| "The uploaded image could not be decoded.".to_string())?;

    let (mut cur_w, mut cur_h) = calculate_target_dimensions(orig_w, orig_h, opts, max_dimension)?;
    let filter = opts.filter.to_image_filter();
    let mut resized = decoded.resize_exact(cur_w, cur_h, filter);
    let mut out_bytes = encode_image_bytes(&resized, opts.output_format, opts.quality)?;

    if let Some(max_kb) = opts.max_size_kb {
        let max_bytes = (max_kb as usize).saturating_mul(1024);

        // Step A: Binary-search JPEG quality first to preserve dimensions
        if out_bytes.len() > max_bytes && opts.output_format == OutputFormat::Jpeg {
            let mut low: u8 = 10;
            let mut high: u8 = opts.quality.max(10);
            let mut best: Option<Vec<u8>> = None;
            while low <= high {
                let mid = low + (high - low) / 2;
                let candidate = encode_image_bytes(&resized, opts.output_format, mid)?;
                if candidate.len() <= max_bytes {
                    best = Some(candidate);
                    low = mid.saturating_add(1);
                } else {
                    if mid == 0 {
                        break;
                    }
                    high = mid.saturating_sub(1);
                }
            }
            if let Some(b) = best {
                out_bytes = b;
            } else {
                out_bytes = encode_image_bytes(&resized, opts.output_format, 10)?;
            }
        }

        // Step B: If still above max_bytes, progressively scale dimensions down
        let min_quality = if opts.output_format == OutputFormat::Jpeg { 15 } else { opts.quality };
        for _ in 0..10 {
            if out_bytes.len() <= max_bytes || (cur_w <= 16 && cur_h <= 16) {
                break;
            }
            let ratio = (max_bytes as f64 / out_bytes.len() as f64).sqrt().clamp(0.45, 0.88);
            cur_w = ((cur_w as f64 * ratio).floor() as u32).max(16);
            cur_h = ((cur_h as f64 * ratio).floor() as u32).max(16);
            resized = decoded.resize_exact(cur_w, cur_h, filter);
            out_bytes = encode_image_bytes(&resized, opts.output_format, min_quality)?;
        }
    }

    std::fs::write(dest_path, &out_bytes)
        .map_err(|_| "Failed to write temporary output image.".to_string())?;

    let (final_w, final_h) = resized.dimensions();
    Ok(ProcessedImage {
        original_width: orig_w,
        original_height: orig_h,
        output_width: final_w,
        output_height: final_h,
        output_size_bytes: out_bytes.len() as u64,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::image::{safe_output_filename, ResizeFilter};

    fn base_opts() -> ResizeOptions {
        ResizeOptions {
            width: Some(1280),
            height: Some(720),
            percentage: None,
            maintain_aspect_ratio: true,
            filter: ResizeFilter::Lanczos3,
            output_format: OutputFormat::Webp,
            quality: 85,
            max_size_kb: None,
        }
    }

    #[test]
    fn test_aspect_ratio_fit_within_box() {
        let opts = base_opts();
        let (w, h) = calculate_target_dimensions(2000, 1000, &opts, 10000).unwrap();
        assert_eq!((w, h), (1280, 640));
    }

    #[test]
    fn test_percentage_scaling() {
        let mut opts = base_opts();
        opts.width = None;
        opts.height = None;
        opts.percentage = Some(50.0);
        let (w, h) = calculate_target_dimensions(1600, 900, &opts, 10000).unwrap();
        assert_eq!((w, h), (800, 450));
    }

    #[test]
    fn test_stretch_when_aspect_unlocked() {
        let mut opts = base_opts();
        opts.maintain_aspect_ratio = false;
        let (w, h) = calculate_target_dimensions(2000, 1000, &opts, 10000).unwrap();
        assert_eq!((w, h), (1280, 720));
    }

    #[test]
    fn test_safe_filename_sanitization() {
        assert_eq!(safe_output_filename("../../secret photo!.png", "webp"), "secret-photo-resized.webp");
    }
}
