pub mod export;
pub mod logo;
pub mod qr;
pub mod scanner;
pub mod validation;

use wasm_bindgen::prelude::*;

/// Generate a QR code boolean matrix and metadata for the given content and error correction level ("L", "M", "Q", "H").
#[wasm_bindgen]
pub fn generate_qr_matrix(content: &str, ec_level: &str) -> Result<JsValue, JsValue> {
    let result = qr::generate_matrix(content, ec_level)
        .map_err(|e| JsValue::from_str(&e))?;
    serde_wasm_bindgen::to_value(&result)
        .map_err(|e| JsValue::from_str(&format!("Serialization error: {}", e)))
}

/// Validate QR content for a given content type ("url", "text", "phone", "email", "sms", "wifi", "vcard", "geo", "whatsapp", "social").
#[wasm_bindgen]
pub fn validate_qr_content(qr_type: &str, content: &str) -> JsValue {
    let result = validation::validate_content(qr_type, content);
    serde_wasm_bindgen::to_value(&result).unwrap_or(JsValue::NULL)
}

/// Check scanability metrics (contrast ratio, quiet zone, logo ratio, error correction).
#[wasm_bindgen]
pub fn check_scanability(
    fg_hex: &str,
    bg_hex: &str,
    margin: u32,
    has_logo: bool,
    logo_scale: f64,
    ec_level: &str,
) -> JsValue {
    let report = logo::evaluate_scanability(fg_hex, bg_hex, margin, has_logo, logo_scale, ec_level);
    serde_wasm_bindgen::to_value(&report).unwrap_or(JsValue::NULL)
}

/// Sanitize uploaded SVG markup by removing scripts, event handlers, foreignObject, and javascript: URIs.
#[wasm_bindgen]
pub fn sanitize_svg(svg_input: &str) -> Result<String, JsValue> {
    logo::sanitize_svg_markup(svg_input).map_err(|e| JsValue::from_str(&e))
}

/// Validate an imported JSON configuration string against v1.0 rules.
#[wasm_bindgen]
pub fn validate_config_json(json_str: &str) -> JsValue {
    let result = validation::validate_configuration_json(json_str);
    serde_wasm_bindgen::to_value(&result).unwrap_or(JsValue::NULL)
}

/// Render a standalone SVG string for a QR matrix with customizable colors and pattern ("square", "rounded", "dots").
#[wasm_bindgen]
pub fn render_qr_svg(
    content: &str,
    ec_level: &str,
    fg_color: &str,
    bg_color: &str,
    margin: u32,
    size_px: u32,
    pattern: &str,
) -> Result<String, JsValue> {
    let matrix = qr::generate_matrix(content, ec_level).map_err(|e| JsValue::from_str(&e))?;
    Ok(export::render_svg(&matrix, fg_color, bg_color, margin, size_px, pattern))
}

/// Detect 4 document corners [TL, TR, BR, BL] normalized to [0.0, 1.0] from an RGBA pixel buffer.
#[wasm_bindgen]
pub fn detect_document_corners(rgba: &[u8], width: u32, height: u32) -> JsValue {
    let result = scanner::detect_corners(rgba, width, height);
    serde_wasm_bindgen::to_value(&result).unwrap_or(JsValue::NULL)
}

/// Perspective-warp (deskew/flatten) a document quadrilateral into a clean rectangle.
#[wasm_bindgen]
pub fn perspective_warp_rgba(
    rgba: &[u8],
    src_w: u32,
    src_h: u32,
    corners: &[f64],
    dst_w: u32,
    dst_h: u32,
) -> Result<Vec<u8>, JsValue> {
    scanner::perspective_warp(rgba, src_w, src_h, corners, dst_w, dst_h)
        .map_err(|e| JsValue::from_str(&e))
}
