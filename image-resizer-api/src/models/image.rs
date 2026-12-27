use serde::{Deserialize, Serialize};
use crate::errors::ErrorDetail;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OutputFormat {
    Png,
    Jpeg,
    Webp,
    Bmp,
    Tiff,
}

impl OutputFormat {
    pub fn from_str_checked(s: &str) -> Option<Self> {
        match s.trim().to_lowercase().as_str() {
            "png" => Some(Self::Png),
            "jpg" | "jpeg" => Some(Self::Jpeg),
            "webp" => Some(Self::Webp),
            "bmp" => Some(Self::Bmp),
            "tif" | "tiff" => Some(Self::Tiff),
            _ => None,
        }
    }

    pub fn extension(self) -> &'static str {
        match self {
            Self::Png => "png",
            Self::Jpeg => "jpg",
            Self::Webp => "webp",
            Self::Bmp => "bmp",
            Self::Tiff => "tiff",
        }
    }

    pub fn content_type(self) -> &'static str {
        match self {
            Self::Png => "image/png",
            Self::Jpeg => "image/jpeg",
            Self::Webp => "image/webp",
            Self::Bmp => "image/bmp",
            Self::Tiff => "image/tiff",
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Png => "png",
            Self::Jpeg => "jpeg",
            Self::Webp => "webp",
            Self::Bmp => "bmp",
            Self::Tiff => "tiff",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ResizeFilter {
    Nearest,
    Triangle,
    CatmullRom,
    Gaussian,
    Lanczos3,
}

impl ResizeFilter {
    pub fn from_str_checked(s: &str) -> Option<Self> {
        match s.trim().to_lowercase().as_str() {
            "nearest" => Some(Self::Nearest),
            "triangle" => Some(Self::Triangle),
            "catmull_rom" | "catmull-rom" => Some(Self::CatmullRom),
            "gaussian" => Some(Self::Gaussian),
            "lanczos3" | "" => Some(Self::Lanczos3),
            _ => None,
        }
    }

    pub fn to_image_filter(self) -> image::imageops::FilterType {
        match self {
            Self::Nearest => image::imageops::FilterType::Nearest,
            Self::Triangle => image::imageops::FilterType::Triangle,
            Self::CatmullRom => image::imageops::FilterType::CatmullRom,
            Self::Gaussian => image::imageops::FilterType::Gaussian,
            Self::Lanczos3 => image::imageops::FilterType::Lanczos3,
        }
    }
}

#[derive(Debug, Clone)]
pub struct ResizeOptions {
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub percentage: Option<f64>,
    pub maintain_aspect_ratio: bool,
    pub filter: ResizeFilter,
    pub output_format: OutputFormat,
    pub quality: u8,
    pub max_size_kb: Option<u64>,
}

impl ResizeOptions {
    pub fn validate(&self, max_dimension: u32) -> Result<(), String> {
        let has_dims = self.width.is_some() || self.height.is_some();
        let has_pct = self.percentage.is_some();

        if has_dims && has_pct {
            return Err("Percentage mode cannot be combined with custom width/height.".to_string());
        }
        if !has_dims && !has_pct {
            return Err("Provide either width/height or percentage.".to_string());
        }
        if let Some(w) = self.width {
            if w == 0 || w > max_dimension {
                return Err(format!("Width must be between 1 and {} px.", max_dimension));
            }
        }
        if let Some(h) = self.height {
            if h == 0 || h > max_dimension {
                return Err(format!("Height must be between 1 and {} px.", max_dimension));
            }
        }
        if let Some(pct) = self.percentage {
            if !pct.is_finite() || pct < 1.0 || pct > 500.0 {
                return Err("Percentage must be between 1 and 500.".to_string());
            }
        }
        if self.quality < 1 || self.quality > 100 {
            return Err("Quality must be between 1 and 100.".to_string());
        }
        if let Some(kb) = self.max_size_kb {
            if kb == 0 || kb > 51_200 {
                return Err("Max file size must be between 1 KB and 51200 KB.".to_string());
            }
        }
        Ok(())
    }
}

#[derive(Debug, Serialize, Clone)]
pub struct ImageResultItem {
    pub id: String,
    pub original_filename: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_filename: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub original_width: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub original_height: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_width: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_height: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_size_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_format: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub download_url: Option<String>,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<ErrorDetail>,
}

#[derive(Debug, Serialize)]
pub struct BatchResizeResponse {
    pub batch_id: String,
    pub total_images: usize,
    pub successful_images: usize,
    pub failed_images: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub zip_download_url: Option<String>,
    pub expires_in_seconds: u64,
    pub results: Vec<ImageResultItem>,
}

/// Sanitize an uploaded filename stem into a safe output filename.
pub fn safe_output_filename(original: &str, ext: &str) -> String {
    let base = std::path::Path::new(original)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("image");

    let cleaned: String = base
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .take(64)
        .collect();

    let stem = cleaned.trim_matches('-');
    let final_stem = if stem.is_empty() { "image" } else { stem };
    format!("{}-resized.{}", final_stem, ext)
}
