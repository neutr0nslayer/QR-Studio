use crate::qr::QrMatrixResult;

pub fn render_svg(
    matrix: &QrMatrixResult,
    fg_color: &str,
    bg_color: &str,
    margin: u32,
    size_px: u32,
    pattern: &str,
) -> String {
    let n = matrix.size as u32;
    let total = n + margin * 2;
    let mut out = String::with_capacity(matrix.modules.len() * 24 + 256);

    out.push_str(&format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" width="{size_px}" height="{size_px}" shape-rendering="geometricPrecision">"#,
        total = total,
        size_px = size_px
    ));
    out.push_str(&format!(
        r#"<rect width="{total}" height="{total}" fill="{bg}"/>"#,
        total = total,
        bg = bg_color
    ));

    out.push_str(&format!(r#"<g fill="{fg}">"#, fg = fg_color));

    for y in 0..matrix.size {
        for x in 0..matrix.size {
            if !matrix.modules[y * matrix.size + x] {
                continue;
            }
            let px = x as u32 + margin;
            let py = y as u32 + margin;
            match pattern {
                "dots" => {
                    out.push_str(&format!(
                        r#"<circle cx="{}.5" cy="{}.5" r="0.44"/>"#,
                        px, py
                    ));
                }
                "rounded" => {
                    out.push_str(&format!(
                        r#"<rect x="{}.05" y="{}.05" width="0.9" height="0.9" rx="0.28" ry="0.28"/>"#,
                        px, py
                    ));
                }
                _ => {
                    out.push_str(&format!(
                        r#"<rect x="{}" y="{}" width="1" height="1"/>"#,
                        px, py
                    ));
                }
            }
        }
    }

    out.push_str("</g></svg>");
    out
}
