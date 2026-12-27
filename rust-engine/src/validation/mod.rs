use serde::Serialize;
use serde_json::Value;

#[derive(Debug, Serialize)]
pub struct ValidationResult {
    pub valid: bool,
    pub errors: Vec<String>,
    pub warnings: Vec<String>,
}

pub fn validate_content(qr_type: &str, content: &str) -> ValidationResult {
    let mut errors = Vec::new();
    let mut warnings = Vec::new();
    let trimmed = content.trim();

    if trimmed.is_empty() {
        errors.push("Content cannot be empty.".to_string());
        return ValidationResult {
            valid: false,
            errors,
            warnings,
        };
    }

    if trimmed.len() > 2953 {
        errors.push("Content exceeds maximum QR code capacity (2953 bytes).".to_string());
    } else if trimmed.len() > 800 {
        warnings.push("Long content produces a dense QR code that may be harder to scan.".to_string());
    }

    match qr_type {
        "url" | "custom_url" | "social" => {
            if !(trimmed.starts_with("http://") || trimmed.starts_with("https://")) {
                errors.push("URL must start with http:// or https://".to_string());
            }
            if trimmed.contains(' ') {
                errors.push("URL must not contain spaces.".to_string());
            }
        }
        "email" => {
            if !trimmed.starts_with("mailto:") && !trimmed.contains('@') {
                errors.push("Please enter a valid email address.".to_string());
            }
        }
        "phone" => {
            let digits: String = trimmed.chars().filter(|c| c.is_ascii_digit()).collect();
            if digits.len() < 4 {
                errors.push("Phone number must contain at least 4 digits.".to_string());
            }
        }
        "whatsapp" => {
            if !trimmed.starts_with("https://wa.me/") {
                errors.push("WhatsApp link must be a valid https://wa.me/ URL.".to_string());
            }
        }
        "wifi" => {
            if !trimmed.starts_with("WIFI:") {
                errors.push("Wi-Fi QR payload must start with WIFI:.".to_string());
            }
        }
        "geo" => {
            if !trimmed.starts_with("geo:") {
                errors.push("Geographic location payload must start with geo:.".to_string());
            }
        }
        _ => {}
    }

    ValidationResult {
        valid: errors.is_empty(),
        errors,
        warnings,
    }
}

pub fn validate_configuration_json(json_str: &str) -> ValidationResult {
    let mut errors = Vec::new();
    let mut warnings = Vec::new();

    if json_str.len() > 5 * 1024 * 1024 {
        errors.push("JSON file exceeds maximum supported size (5 MB).".to_string());
        return ValidationResult {
            valid: false,
            errors,
            warnings,
        };
    }

    let parsed: Value = match serde_json::from_str(json_str) {
        Ok(v) => v,
        Err(e) => {
            errors.push(format!("Invalid JSON syntax: {}", e));
            return ValidationResult {
                valid: false,
                errors,
                warnings,
            };
        }
    };

    let obj = match parsed.as_object() {
        Some(o) => o,
        None => {
            errors.push("Configuration root must be a JSON object.".to_string());
            return ValidationResult {
                valid: false,
                errors,
                warnings,
            };
        }
    };

    match obj.get("version").and_then(|v| v.as_str()) {
        Some("1.0") => {}
        Some(other) => errors.push(format!("Unsupported configuration version: '{}'. Supported: '1.0'.", other)),
        None => errors.push("Missing required field: 'version'.".to_string()),
    }

    match obj.get("type").and_then(|v| v.as_str()) {
        Some("qr_config") | Some("social_profile") | Some("bundle") => {}
        Some(other) => errors.push(format!("Unsupported configuration type: '{}'.", other)),
        None => errors.push("Missing required field: 'type'.".to_string()),
    }

    let lower = json_str.to_lowercase();
    if lower.contains("<script") || lower.contains("javascript:") {
        errors.push("Potentially unsafe script content detected in configuration.".to_string());
    }

    if json_str.len() > 1_000_000 {
        warnings.push("Large configuration file detected; consider optimizing embedded logo images.".to_string());
    }

    ValidationResult {
        valid: errors.is_empty(),
        errors,
        warnings,
    }
}
