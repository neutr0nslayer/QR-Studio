use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct ScanabilityReport {
    pub score: u8,
    pub contrast_ratio: f64,
    pub recommended_max_logo_scale: f64,
    pub warnings: Vec<String>,
    pub status: String,
}

fn parse_hex_rgb(hex: &str) -> Option<(f64, f64, f64)> {
    let clean = hex.trim().trim_start_matches('#');
    let expanded = if clean.len() == 3 {
        clean
            .chars()
            .flat_map(|c| [c, c])
            .collect::<String>()
    } else if clean.len() >= 6 {
        clean[..6].to_string()
    } else {
        return None;
    };

    let r = u8::from_str_radix(&expanded[0..2], 16).ok()? as f64 / 255.0;
    let g = u8::from_str_radix(&expanded[2..4], 16).ok()? as f64 / 255.0;
    let b = u8::from_str_radix(&expanded[4..6], 16).ok()? as f64 / 255.0;
    Some((r, g, b))
}

fn relative_luminance(rgb: (f64, f64, f64)) -> f64 {
    let channel = |c: f64| {
        if c <= 0.03928 {
            c / 12.92
        } else {
            ((c + 0.055) / 1.055).powf(2.4)
        }
    };
    0.2126 * channel(rgb.0) + 0.7152 * channel(rgb.1) + 0.0722 * channel(rgb.2)
}

pub fn evaluate_scanability(
    fg_hex: &str,
    bg_hex: &str,
    margin: u32,
    has_logo: bool,
    logo_scale: f64,
    ec_level: &str,
) -> ScanabilityReport {
    let mut warnings = Vec::new();
    let mut score: i32 = 100;

    let fg_rgb = parse_hex_rgb(fg_hex).unwrap_or((0.0, 0.0, 0.0));
    let bg_rgb = parse_hex_rgb(bg_hex).unwrap_or((1.0, 1.0, 1.0));
    let l1 = relative_luminance(fg_rgb);
    let l2 = relative_luminance(bg_rgb);
    let contrast_ratio = (l1.max(l2) + 0.05) / (l1.min(l2) + 0.05);

    if contrast_ratio < 3.0 {
        score -= 45;
        warnings.push(format!(
            "Very low contrast ({:.1}:1). Scanners require high contrast between foreground and background.",
            contrast_ratio
        ));
    } else if contrast_ratio < 4.5 {
        score -= 20;
        warnings.push(format!(
            "Moderate contrast ({:.1}:1). Darker foreground on a lighter background improves scan reliability.",
            contrast_ratio
        ));
    }

    if l1 > l2 {
        score -= 10;
        warnings.push("Inverted colors (light foreground on dark background) may fail on some older scanners.".to_string());
    }

    if margin < 2 {
        score -= 25;
        warnings.push("Quiet zone (margin) is below 2 modules. A margin of 4 modules is recommended.".to_string());
    } else if margin < 4 {
        score -= 10;
        warnings.push("Quiet zone is smaller than the standard 4 modules.".to_string());
    }

    let ec_upper = ec_level.to_uppercase();
    let recommended_max_logo_scale = match ec_upper.as_str() {
        "H" => 0.25,
        "Q" => 0.20,
        "M" => 0.14,
        _ => 0.08,
    };

    if has_logo {
        if ec_upper != "H" {
            score -= 20;
            warnings.push("Error correction Level H (30%) is recommended when placing a centre logo.".to_string());
        }
        if logo_scale > 0.30 {
            score -= 40;
            warnings.push("Logo exceeds 30% of QR width and will likely prevent scanning. Reduce logo size.".to_string());
        } else if logo_scale > recommended_max_logo_scale {
            score -= 18;
            warnings.push(format!(
                "Logo size ({:.0}%) exceeds recommended limit ({:.0}%) for Error Correction Level {}. Test with a real scanner.",
                logo_scale * 100.0,
                recommended_max_logo_scale * 100.0,
                ec_upper
            ));
        }
    }

    let clamped = score.clamp(0, 100) as u8;
    let status = if clamped >= 80 {
        "excellent"
    } else if clamped >= 55 {
        "caution"
    } else {
        "risky"
    }
    .to_string();

    ScanabilityReport {
        score: clamped,
        contrast_ratio: (contrast_ratio * 10.0).round() / 10.0,
        recommended_max_logo_scale,
        warnings,
        status,
    }
}

/// Basic deterministic SVG sanitizer that rejects or strips dangerous elements/attributes.
pub fn sanitize_svg_markup(svg: &str) -> Result<String, String> {
    let trimmed = svg.trim();
    if !trimmed.contains("<svg") {
        return Err("Uploaded file does not contain a valid <svg> root element.".to_string());
    }
    if trimmed.len() > 2 * 1024 * 1024 {
        return Err("SVG file exceeds maximum allowed size (2 MB).".to_string());
    }

    let lower = trimmed.to_lowercase();
    let forbidden_tokens = [
        "<script",
        "</script",
        "<foreignobject",
        "<iframe",
        "<object",
        "<embed",
        "javascript:",
        "vbscript:",
        "onload=",
        "onerror=",
        "onclick=",
        "onmouseover=",
        "onfocus=",
    ];

    for token in forbidden_tokens {
        if lower.contains(token) {
            return Err(format!(
                "SVG rejected for security reasons: contains disallowed construct '{}'.",
                token
            ));
        }
    }

    Ok(trimmed.to_string())
}
