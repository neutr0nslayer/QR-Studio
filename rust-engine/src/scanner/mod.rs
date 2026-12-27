use serde::Serialize;

#[derive(Debug, Clone, Copy, Serialize)]
pub struct Point2D {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Serialize)]
pub struct CornerDetectionResult {
    /// Ordered [topLeft, topRight, bottomRight, bottomLeft] normalized to [0.0, 1.0].
    pub corners: [Point2D; 4],
    pub detected: bool,
    pub confidence: f64,
}

fn default_corners() -> [Point2D; 4] {
    [
        Point2D { x: 0.08, y: 0.08 },
        Point2D { x: 0.92, y: 0.08 },
        Point2D { x: 0.92, y: 0.92 },
        Point2D { x: 0.08, y: 0.92 },
    ]
}

fn cross(o: Point2D, a: Point2D, b: Point2D) -> f64 {
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
}

fn dist(a: Point2D, b: Point2D) -> f64 {
    ((a.x - b.x).powi(2) + (a.y - b.y).powi(2)).sqrt()
}

fn polygon_area(pts: &[Point2D]) -> f64 {
    if pts.len() < 3 {
        return 0.0;
    }
    let mut sum = 0.0;
    for i in 0..pts.len() {
        let j = (i + 1) % pts.len();
        sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
    }
    (sum * 0.5).abs()
}

fn convex_hull(mut points: Vec<Point2D>) -> Vec<Point2D> {
    if points.len() <= 3 {
        return points;
    }
    points.sort_by(|a, b| {
        a.x.partial_cmp(&b.x)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| a.y.partial_cmp(&b.y).unwrap_or(std::cmp::Ordering::Equal))
    });

    let mut lower: Vec<Point2D> = Vec::new();
    for p in &points {
        while lower.len() >= 2 && cross(lower[lower.len() - 2], lower[lower.len() - 1], *p) <= 0.0 {
            lower.pop();
        }
        lower.push(*p);
    }

    let mut upper: Vec<Point2D> = Vec::new();
    for p in points.iter().rev() {
        while upper.len() >= 2 && cross(upper[upper.len() - 2], upper[upper.len() - 1], *p) <= 0.0 {
            upper.pop();
        }
        upper.push(*p);
    }

    lower.pop();
    upper.pop();
    lower.extend(upper);
    lower
}

/// Reduces a convex hull polygon to 4 vertices by iteratively removing the vertex
/// that contributes the smallest triangle area with its neighbors.
fn reduce_hull_to_quad(mut hull: Vec<Point2D>) -> Option<[Point2D; 4]> {
    if hull.len() < 4 {
        return None;
    }
    while hull.len() > 4 {
        let n = hull.len();
        let mut min_idx = 0;
        let mut min_area = f64::INFINITY;
        for i in 0..n {
            let prev = hull[(i + n - 1) % n];
            let curr = hull[i];
            let next = hull[(i + 1) % n];
            let area = cross(prev, curr, next).abs() * 0.5;
            if area < min_area {
                min_area = area;
                min_idx = i;
            }
        }
        hull.remove(min_idx);
    }
    Some([hull[0], hull[1], hull[2], hull[3]])
}

/// Orders 4 points as [topLeft, topRight, bottomRight, bottomLeft].
fn order_quad(pts: [Point2D; 4]) -> [Point2D; 4] {
    let mut tl = pts[0];
    let mut tr = pts[0];
    let mut br = pts[0];
    let mut bl = pts[0];

    let mut min_sum = f64::INFINITY;
    let mut max_sum = f64::NEG_INFINITY;
    let mut min_diff = f64::INFINITY;
    let mut max_diff = f64::NEG_INFINITY;

    for p in pts {
        let sum = p.x + p.y;
        let diff = p.y - p.x;
        if sum < min_sum {
            min_sum = sum;
            tl = p;
        }
        if sum > max_sum {
            max_sum = sum;
            br = p;
        }
        if diff < min_diff {
            min_diff = diff;
            tr = p;
        }
        if diff > max_diff {
            max_diff = diff;
            bl = p;
        }
    }

    [tl, tr, br, bl]
}

fn is_valid_quad(quad: &[Point2D; 4]) -> bool {
    let area = polygon_area(quad);
    if area < 0.12 || area > 0.99 {
        return false;
    }
    // Check all edges have reasonable length
    for i in 0..4 {
        if dist(quad[i], quad[(i + 1) % 4]) < 0.12 {
            return false;
        }
    }
    // Check convexity (consistent cross product sign)
    let mut sign = 0.0;
    for i in 0..4 {
        let c = cross(quad[i], quad[(i + 1) % 4], quad[(i + 2) % 4]);
        if c.abs() < 1e-6 {
            return false;
        }
        if sign == 0.0 {
            sign = c;
        } else if sign * c < 0.0 {
            return false;
        }
    }
    true
}

/// Detects the 4 document corners from an RGBA image buffer.
pub fn detect_corners(rgba: &[u8], width: u32, height: u32) -> CornerDetectionResult {
    let w = width as usize;
    let h = height as usize;
    if w < 16 || h < 16 || rgba.len() < w * h * 4 {
        return CornerDetectionResult {
            corners: default_corners(),
            detected: false,
            confidence: 0.0,
        };
    }

    // 1. Grayscale conversion
    let mut gray = vec![0.0f32; w * h];
    for i in 0..(w * h) {
        let idx = i * 4;
        gray[i] = 0.299 * rgba[idx] as f32
            + 0.587 * rgba[idx + 1] as f32
            + 0.114 * rgba[idx + 2] as f32;
    }

    // 2. 3x3 Gaussian blur
    let mut blur = vec![0.0f32; w * h];
    for y in 1..(h - 1) {
        for x in 1..(w - 1) {
            let sum = gray[(y - 1) * w + (x - 1)]
                + 2.0 * gray[(y - 1) * w + x]
                + gray[(y - 1) * w + (x + 1)]
                + 2.0 * gray[y * w + (x - 1)]
                + 4.0 * gray[y * w + x]
                + 2.0 * gray[y * w + (x + 1)]
                + gray[(y + 1) * w + (x - 1)]
                + 2.0 * gray[(y + 1) * w + x]
                + gray[(y + 1) * w + (x + 1)];
            blur[y * w + x] = sum / 16.0;
        }
    }

    // 3. Sobel gradient magnitude
    let mut mag = vec![0.0f32; w * h];
    let mut sum_mag = 0.0f64;
    let mut sum_sq = 0.0f64;
    let count = ((w - 2) * (h - 2)) as f64;

    for y in 1..(h - 1) {
        for x in 1..(w - 1) {
            let gx = -blur[(y - 1) * w + (x - 1)]
                + blur[(y - 1) * w + (x + 1)]
                - 2.0 * blur[y * w + (x - 1)]
                + 2.0 * blur[y * w + (x + 1)]
                - blur[(y + 1) * w + (x - 1)]
                + blur[(y + 1) * w + (x + 1)];

            let gy = -blur[(y - 1) * w + (x - 1)]
                - 2.0 * blur[(y - 1) * w + x]
                - blur[(y - 1) * w + (x + 1)]
                + blur[(y + 1) * w + (x - 1)]
                + 2.0 * blur[(y + 1) * w + x]
                + blur[(y + 1) * w + (x + 1)];

            let m = (gx * gx + gy * gy).sqrt();
            mag[y * w + x] = m;
            sum_mag += m as f64;
            sum_sq += (m as f64) * (m as f64);
        }
    }

    let mean = sum_mag / count.max(1.0);
    let variance = (sum_sq / count.max(1.0) - mean * mean).max(0.0);
    let stddev = variance.sqrt();
    let threshold = (mean + 1.35 * stddev).max(38.0) as f32;

    // 4. Binary edge map + 3x3 neighbor density filter to drop isolated noise
    let margin_x = (w / 50).max(2);
    let margin_y = (h / 50).max(2);
    let mut edge_pts: Vec<Point2D> = Vec::new();

    for y in margin_y..(h - margin_y) {
        for x in margin_x..(w - margin_x) {
            if mag[y * w + x] < threshold {
                continue;
            }
            let mut neighbors = 0u8;
            for dy in -1isize..=1 {
                for dx in -1isize..=1 {
                    if dx == 0 && dy == 0 {
                        continue;
                    }
                    let ny = (y as isize + dy) as usize;
                    let nx = (x as isize + dx) as usize;
                    if mag[ny * w + nx] >= threshold {
                        neighbors += 1;
                    }
                }
            }
            if neighbors >= 2 {
                edge_pts.push(Point2D {
                    x: x as f64 / w as f64,
                    y: y as f64 / h as f64,
                });
            }
        }
    }

    if edge_pts.len() < 40 {
        return CornerDetectionResult {
            corners: default_corners(),
            detected: false,
            confidence: 0.0,
        };
    }

    // 5. Convex hull -> reduce to best-fit 4-corner quadrilateral
    let hull = convex_hull(edge_pts);
    if let Some(raw_quad) = reduce_hull_to_quad(hull) {
        let ordered = order_quad(raw_quad);
        if is_valid_quad(&ordered) {
            let area = polygon_area(&ordered);
            let confidence = ((area / 0.85).clamp(0.45, 0.98) * 100.0).round() / 100.0;
            return CornerDetectionResult {
                corners: ordered,
                detected: true,
                confidence,
            };
        }
    }

    CornerDetectionResult {
        corners: default_corners(),
        detected: false,
        confidence: 0.0,
    }
}

/// Solves an 8x8 linear system A * x = b using Gaussian elimination with partial pivoting.
fn solve_8x8(mut a: [[f64; 8]; 8], mut b: [f64; 8]) -> Option<[f64; 8]> {
    for col in 0..8 {
        let mut pivot_row = col;
        let mut max_val = a[col][col].abs();
        for row in (col + 1)..8 {
            if a[row][col].abs() > max_val {
                max_val = a[row][col].abs();
                pivot_row = row;
            }
        }
        if max_val < 1e-12 {
            return None;
        }
        if pivot_row != col {
            a.swap(col, pivot_row);
            b.swap(col, pivot_row);
        }

        let pivot = a[col][col];
        for j in col..8 {
            a[col][j] /= pivot;
        }
        b[col] /= pivot;

        for row in 0..8 {
            if row == col {
                continue;
            }
            let factor = a[row][col];
            for j in col..8 {
                a[row][j] -= factor * a[col][j];
            }
            b[row] -= factor * b[col];
        }
    }
    Some(b)
}

/// Computes inverse homography mapping destination rectangle -> source quad,
/// then warps the RGBA image using bilinear interpolation.
pub fn perspective_warp(
    rgba: &[u8],
    src_w: u32,
    src_h: u32,
    corners: &[f64],
    dst_w: u32,
    dst_h: u32,
) -> Result<Vec<u8>, String> {
    if corners.len() != 8 {
        return Err("Expected 8 corner coordinates [tl_x, tl_y, tr_x, tr_y, br_x, br_y, bl_x, bl_y].".to_string());
    }
    let sw = src_w as usize;
    let sh = src_h as usize;
    let dw = dst_w as usize;
    let dh = dst_h as usize;

    if sw < 2 || sh < 2 || dw < 2 || dh < 2 || rgba.len() < sw * sh * 4 {
        return Err("Invalid source or destination image dimensions.".to_string());
    }

    // Source quad in pixel coordinates
    let src_pts = [
        (corners[0] * (src_w - 1) as f64, corners[1] * (src_h - 1) as f64), // TL
        (corners[2] * (src_w - 1) as f64, corners[3] * (src_h - 1) as f64), // TR
        (corners[4] * (src_w - 1) as f64, corners[5] * (src_h - 1) as f64), // BR
        (corners[6] * (src_w - 1) as f64, corners[7] * (src_h - 1) as f64), // BL
    ];

    // Destination rectangle in pixel coordinates
    let dst_pts = [
        (0.0, 0.0),
        ((dst_w - 1) as f64, 0.0),
        ((dst_w - 1) as f64, (dst_h - 1) as f64),
        (0.0, (dst_h - 1) as f64),
    ];

    let mut mat = [[0.0f64; 8]; 8];
    let mut rhs = [0.0f64; 8];

    for i in 0..4 {
        let (dx, dy) = dst_pts[i];
        let (sx, sy) = src_pts[i];
        let r1 = i * 2;
        let r2 = i * 2 + 1;

        mat[r1] = [dx, dy, 1.0, 0.0, 0.0, 0.0, -sx * dx, -sx * dy];
        rhs[r1] = sx;

        mat[r2] = [0.0, 0.0, 0.0, dx, dy, 1.0, -sy * dx, -sy * dy];
        rhs[r2] = sy;
    }

    let h = solve_8x8(mat, rhs).ok_or_else(|| "Degenerate corner quadrilateral.".to_string())?;
    let mut out = vec![255u8; dw * dh * 4];

    for y in 0..dh {
        let yf = y as f64;
        for x in 0..dw {
            let xf = x as f64;
            let denom = h[6] * xf + h[7] * yf + 1.0;
            if denom.abs() < 1e-9 {
                continue;
            }
            let sx = (h[0] * xf + h[1] * yf + h[2]) / denom;
            let sy = (h[3] * xf + h[4] * yf + h[5]) / denom;

            if sx < 0.0 || sy < 0.0 || sx >= (sw - 1) as f64 || sy >= (sh - 1) as f64 {
                continue;
            }

            let x0 = sx.floor() as usize;
            let y0 = sy.floor() as usize;
            let x1 = x0 + 1;
            let y1 = y0 + 1;
            let fx = sx - x0 as f64;
            let fy = sy - y0 as f64;

            let i00 = (y0 * sw + x0) * 4;
            let i10 = (y0 * sw + x1) * 4;
            let i01 = (y1 * sw + x0) * 4;
            let i11 = (y1 * sw + x1) * 4;

            let out_idx = (y * dw + x) * 4;
            for c in 0..4 {
                let top = rgba[i00 + c] as f64 * (1.0 - fx) + rgba[i10 + c] as f64 * fx;
                let bot = rgba[i01 + c] as f64 * (1.0 - fx) + rgba[i11 + c] as f64 * fx;
                let val = top * (1.0 - fy) + bot * fy;
                out[out_idx + c] = val.clamp(0.0, 255.0).round() as u8;
            }
        }
    }

    Ok(out)
}
