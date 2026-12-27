use qrcode::{Color, EcLevel, QrCode};
use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct QrMatrixResult {
    pub size: usize,
    pub version: usize,
    pub ec_level: String,
    pub modules: Vec<bool>,
}

pub fn parse_ec_level(level: &str) -> EcLevel {
    match level.to_uppercase().as_str() {
        "L" => EcLevel::L,
        "M" => EcLevel::M,
        "Q" => EcLevel::Q,
        "H" => EcLevel::H,
        _ => EcLevel::M,
    }
}

pub fn generate_matrix(content: &str, ec_level_str: &str) -> Result<QrMatrixResult, String> {
    if content.is_empty() {
        return Err("QR content cannot be empty.".to_string());
    }
    if content.len() > 2953 {
        return Err("QR content exceeds maximum byte capacity (2953 bytes).".to_string());
    }

    let ec = parse_ec_level(ec_level_str);
    let code = QrCode::with_error_correction_level(content.as_bytes(), ec)
        .map_err(|e| format!("Failed to encode QR code: {}", e))?;

    let size = code.width();
    let version = match code.version() {
        qrcode::Version::Normal(v) => v as usize,
        qrcode::Version::Micro(v) => v as usize,
    };

    let modules: Vec<bool> = code
        .to_colors()
        .into_iter()
        .map(|c| matches!(c, Color::Dark))
        .collect();

    Ok(QrMatrixResult {
        size,
        version,
        ec_level: ec_level_str.to_uppercase(),
        modules,
    })
}
