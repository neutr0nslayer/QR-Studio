export interface Point2D {
  x: number;
  y: number;
}

export type QuadCorners = [Point2D, Point2D, Point2D, Point2D];

export interface CornerDetectionOutput {
  corners: QuadCorners;
  detected: boolean;
  confidence: number;
  engine: 'rust-wasm' | 'local-ts';
}

interface ScannerWasmExports {
  default: () => Promise<unknown>;
  detect_document_corners?: (
    rgba: Uint8Array,
    width: number,
    height: number
  ) => { corners: QuadCorners; detected: boolean; confidence: number };
  perspective_warp_rgba?: (
    rgba: Uint8Array,
    srcW: number,
    srcH: number,
    corners: Float64Array,
    dstW: number,
    dstH: number
  ) => Uint8Array;
}

let wasmMod: ScannerWasmExports | null = null;
let wasmPromise: Promise<ScannerWasmExports | null> | null = null;

async function getScannerWasm(): Promise<ScannerWasmExports | null> {
  if (wasmMod) return wasmMod;
  if (!wasmPromise) {
    wasmPromise = (async () => {
      try {
        const dynamicPath = '../wasm-pkg/qr_rust_engine.js';
        const mod = (await import(/* @vite-ignore */ dynamicPath)) as ScannerWasmExports;
        await mod.default();
        if (typeof mod.detect_document_corners === 'function') {
          wasmMod = mod;
          return mod;
        }
        return null;
      } catch {
        return null;
      }
    })();
  }
  return wasmPromise;
}

export function defaultCorners(): QuadCorners {
  return [
    { x: 0.08, y: 0.08 },
    { x: 0.92, y: 0.08 },
    { x: 0.92, y: 0.92 },
    { x: 0.08, y: 0.92 },
  ];
}

export function fullFrameCorners(): QuadCorners {
  return [
    { x: 0.0, y: 0.0 },
    { x: 1.0, y: 0.0 },
    { x: 1.0, y: 1.0 },
    { x: 0.0, y: 1.0 },
  ];
}

function cross(o: Point2D, a: Point2D, b: Point2D): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function polygonArea(pts: Point2D[]): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(sum * 0.5);
}

function convexHull(points: Point2D[]): Point2D[] {
  if (points.length <= 3) return points;
  const sorted = [...points].sort((a, b) => (a.x !== b.x ? a.x - b.x : a.y - b.y));
  const lower: Point2D[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point2D[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function reduceHullToQuad(hull: Point2D[]): QuadCorners | null {
  if (hull.length < 4) return null;
  const pts = [...hull];
  while (pts.length > 4) {
    const n = pts.length;
    let minIdx = 0;
    let minArea = Infinity;
    for (let i = 0; i < n; i++) {
      const prev = pts[(i + n - 1) % n];
      const curr = pts[i];
      const next = pts[(i + 1) % n];
      const area = Math.abs(cross(prev, curr, next)) * 0.5;
      if (area < minArea) {
        minArea = area;
        minIdx = i;
      }
    }
    pts.splice(minIdx, 1);
  }
  return [pts[0], pts[1], pts[2], pts[3]];
}

function orderQuad(pts: QuadCorners): QuadCorners {
  let tl = pts[0];
  let tr = pts[0];
  let br = pts[0];
  let bl = pts[0];
  let minSum = Infinity;
  let maxSum = -Infinity;
  let minDiff = Infinity;
  let maxDiff = -Infinity;

  for (const p of pts) {
    const sum = p.x + p.y;
    const diff = p.y - p.x;
    if (sum < minSum) {
      minSum = sum;
      tl = p;
    }
    if (sum > maxSum) {
      maxSum = sum;
      br = p;
    }
    if (diff < minDiff) {
      minDiff = diff;
      tr = p;
    }
    if (diff > maxDiff) {
      maxDiff = diff;
      bl = p;
    }
  }
  return [tl, tr, br, bl];
}

function isValidQuad(quad: QuadCorners): boolean {
  const area = polygonArea(quad);
  if (area < 0.12 || area > 0.99) return false;
  for (let i = 0; i < 4; i++) {
    if (dist(quad[i], quad[(i + 1) % 4]) < 0.12) return false;
  }
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const c = cross(quad[i], quad[(i + 1) % 4], quad[(i + 2) % 4]);
    if (Math.abs(c) < 1e-6) return false;
    if (sign === 0) sign = c;
    else if (sign * c < 0) return false;
  }
  return true;
}

function detectCornersTs(rgba: Uint8ClampedArray, w: number, h: number): CornerDetectionOutput {
  if (w < 16 || h < 16) {
    return { corners: defaultCorners(), detected: false, confidence: 0, engine: 'local-ts' };
  }

  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const idx = i * 4;
    gray[i] = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
  }

  const blur = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      blur[y * w + x] =
        (gray[(y - 1) * w + (x - 1)] +
          2 * gray[(y - 1) * w + x] +
          gray[(y - 1) * w + (x + 1)] +
          2 * gray[y * w + (x - 1)] +
          4 * gray[y * w + x] +
          2 * gray[y * w + (x + 1)] +
          gray[(y + 1) * w + (x - 1)] +
          2 * gray[(y + 1) * w + x] +
          gray[(y + 1) * w + (x + 1)]) /
        16;
    }
  }

  const mag = new Float32Array(w * h);
  let sumMag = 0;
  let sumSq = 0;
  const count = Math.max(1, (w - 2) * (h - 2));

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const gx =
        -blur[(y - 1) * w + (x - 1)] +
        blur[(y - 1) * w + (x + 1)] -
        2 * blur[y * w + (x - 1)] +
        2 * blur[y * w + (x + 1)] -
        blur[(y + 1) * w + (x - 1)] +
        blur[(y + 1) * w + (x + 1)];

      const gy =
        -blur[(y - 1) * w + (x - 1)] -
        2 * blur[(y - 1) * w + x] -
        blur[(y - 1) * w + (x + 1)] +
        blur[(y + 1) * w + (x - 1)] +
        2 * blur[(y + 1) * w + x] +
        blur[(y + 1) * w + (x + 1)];

      const m = Math.hypot(gx, gy);
      mag[y * w + x] = m;
      sumMag += m;
      sumSq += m * m;
    }
  }

  const mean = sumMag / count;
  const stddev = Math.sqrt(Math.max(0, sumSq / count - mean * mean));
  const threshold = Math.max(38, mean + 1.35 * stddev);

  const marginX = Math.max(2, Math.floor(w / 50));
  const marginY = Math.max(2, Math.floor(h / 50));
  const edgePts: Point2D[] = [];

  for (let y = marginY; y < h - marginY; y++) {
    for (let x = marginX; x < w - marginX; x++) {
      if (mag[y * w + x] < threshold) continue;
      let neighbors = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (mag[(y + dy) * w + (x + dx)] >= threshold) neighbors++;
        }
      }
      if (neighbors >= 2) {
        edgePts.push({ x: x / w, y: y / h });
      }
    }
  }

  if (edgePts.length < 40) {
    return { corners: defaultCorners(), detected: false, confidence: 0, engine: 'local-ts' };
  }

  const hull = convexHull(edgePts);
  const rawQuad = reduceHullToQuad(hull);
  if (rawQuad) {
    const ordered = orderQuad(rawQuad);
    if (isValidQuad(ordered)) {
      const area = polygonArea(ordered);
      const confidence = Math.round(Math.min(0.98, Math.max(0.45, area / 0.85)) * 100) / 100;
      return { corners: ordered, detected: true, confidence, engine: 'local-ts' };
    }
  }

  return { corners: defaultCorners(), detected: false, confidence: 0, engine: 'local-ts' };
}

function solve8x8(mat: number[][], rhs: number[]): number[] | null {
  const a = mat.map((r) => [...r]);
  const b = [...rhs];

  for (let col = 0; col < 8; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(a[col][col]);
    for (let row = col + 1; row < 8; row++) {
      if (Math.abs(a[row][col]) > maxVal) {
        maxVal = Math.abs(a[row][col]);
        pivotRow = row;
      }
    }
    if (maxVal < 1e-12) return null;
    if (pivotRow !== col) {
      [a[col], a[pivotRow]] = [a[pivotRow], a[col]];
      [b[col], b[pivotRow]] = [b[pivotRow], b[col]];
    }

    const pivot = a[col][col];
    for (let j = col; j < 8; j++) a[col][j] /= pivot;
    b[col] /= pivot;

    for (let row = 0; row < 8; row++) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = col; j < 8; j++) a[row][j] -= factor * a[col][j];
      b[row] -= factor * b[col];
    }
  }
  return b;
}

function perspectiveWarpTs(
  rgba: Uint8ClampedArray,
  sw: number,
  sh: number,
  corners: QuadCorners,
  dw: number,
  dh: number
): Uint8ClampedArray {
  const srcPts: [number, number][] = [
    [corners[0].x * (sw - 1), corners[0].y * (sh - 1)],
    [corners[1].x * (sw - 1), corners[1].y * (sh - 1)],
    [corners[2].x * (sw - 1), corners[2].y * (sh - 1)],
    [corners[3].x * (sw - 1), corners[3].y * (sh - 1)],
  ];
  const dstPts: [number, number][] = [
    [0, 0],
    [dw - 1, 0],
    [dw - 1, dh - 1],
    [0, dh - 1],
  ];

  const mat: number[][] = [];
  const rhs: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [dx, dy] = dstPts[i];
    const [sx, sy] = srcPts[i];
    mat.push([dx, dy, 1, 0, 0, 0, -sx * dx, -sx * dy]);
    rhs.push(sx);
    mat.push([0, 0, 0, dx, dy, 1, -sy * dx, -sy * dy]);
    rhs.push(sy);
  }

  const h = solve8x8(mat, rhs);
  const out = new Uint8ClampedArray(dw * dh * 4);
  out.fill(255);
  if (!h) return out;

  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const denom = h[6] * x + h[7] * y + 1;
      if (Math.abs(denom) < 1e-9) continue;
      const sx = (h[0] * x + h[1] * y + h[2]) / denom;
      const sy = (h[3] * x + h[4] * y + h[5]) / denom;
      if (sx < 0 || sy < 0 || sx >= sw - 1 || sy >= sh - 1) continue;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const fx = sx - x0;
      const fy = sy - y0;

      const i00 = (y0 * sw + x0) * 4;
      const i10 = (y0 * sw + (x0 + 1)) * 4;
      const i01 = ((y0 + 1) * sw + x0) * 4;
      const i11 = ((y0 + 1) * sw + (x0 + 1)) * 4;
      const outIdx = (y * dw + x) * 4;

      for (let c = 0; c < 4; c++) {
        const top = rgba[i00 + c] * (1 - fx) + rgba[i10 + c] * fx;
        const bot = rgba[i01 + c] * (1 - fx) + rgba[i11 + c] * fx;
        out[outIdx + c] = Math.round(top * (1 - fy) + bot * fy);
      }
    }
  }
  return out;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Downscales an image to max 520px and runs Rust/WASM (or local TS fallback) corner detection.
 */
export async function detectCornersFromDataUrl(dataUrl: string): Promise<CornerDetectionOutput> {
  const img = await loadImage(dataUrl);
  const maxDim = 520;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(16, Math.round(img.naturalWidth * scale));
  const h = Math.max(16, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { corners: defaultCorners(), detected: false, confidence: 0, engine: 'local-ts' };
  }
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);

  const wasm = await getScannerWasm();
  if (wasm?.detect_document_corners) {
    try {
      const res = wasm.detect_document_corners(
        new Uint8Array(imgData.data.buffer),
        w,
        h
      );
      return { ...res, engine: 'rust-wasm' };
    } catch {
      // Fallback to local TS implementation
    }
  }

  return detectCornersTs(imgData.data, w, h);
}

/**
 * Perspective-warps (deskews & flattens) the selected quadrilateral from the original image
 * into a crisp rectangular Data URL using Rust/WASM when available or local TS fallback.
 */
export async function flattenDocumentFromDataUrl(
  dataUrl: string,
  corners: QuadCorners
): Promise<{ dataUrl: string; width: number; height: number; engine: 'rust-wasm' | 'local-ts' }> {
  const img = await loadImage(dataUrl);
  const maxSrcDim = 2000;
  const srcScale = Math.min(1, maxSrcDim / Math.max(img.naturalWidth, img.naturalHeight));
  const sw = Math.max(16, Math.round(img.naturalWidth * srcScale));
  const sh = Math.max(16, Math.round(img.naturalHeight * srcScale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = sw;
  srcCanvas.height = sh;
  const sctx = srcCanvas.getContext('2d');
  if (!sctx) throw new Error('Canvas context unavailable.');
  sctx.drawImage(img, 0, 0, sw, sh);
  const srcData = sctx.getImageData(0, 0, sw, sh);

  // Estimate natural width & height of the flattened document from quad edge lengths
  const px = (p: Point2D) => ({ x: p.x * sw, y: p.y * sh });
  const [tl, tr, br, bl] = corners.map(px);
  const topW = dist(tl, tr);
  const botW = dist(bl, br);
  const leftH = dist(tl, bl);
  const rightH = dist(tr, br);

  let dw = Math.max(64, Math.round((topW + botW) / 2));
  let dh = Math.max(64, Math.round((leftH + rightH) / 2));
  const maxDst = 1800;
  if (Math.max(dw, dh) > maxDst) {
    const r = maxDst / Math.max(dw, dh);
    dw = Math.round(dw * r);
    dh = Math.round(dh * r);
  }

  const wasm = await getScannerWasm();
  let warpedBytes: Uint8ClampedArray;
  let engine: 'rust-wasm' | 'local-ts' = 'local-ts';

  if (wasm?.perspective_warp_rgba) {
    try {
      const flatCorners = new Float64Array([
        corners[0].x,
        corners[0].y,
        corners[1].x,
        corners[1].y,
        corners[2].x,
        corners[2].y,
        corners[3].x,
        corners[3].y,
      ]);
      const res = wasm.perspective_warp_rgba(
        new Uint8Array(srcData.data.buffer),
        sw,
        sh,
        flatCorners,
        dw,
        dh
      );
      warpedBytes = new Uint8ClampedArray(res);
      engine = 'rust-wasm';
    } catch {
      warpedBytes = perspectiveWarpTs(srcData.data, sw, sh, corners, dw, dh);
    }
  } else {
    warpedBytes = perspectiveWarpTs(srcData.data, sw, sh, corners, dw, dh);
  }

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = dw;
  dstCanvas.height = dh;
  const dctx = dstCanvas.getContext('2d');
  if (!dctx) throw new Error('Destination canvas unavailable.');
  const outImgData = new ImageData(new Uint8ClampedArray(warpedBytes), dw, dh);
  dctx.putImageData(outImgData, 0, 0);

  return {
    dataUrl: dstCanvas.toDataURL('image/jpeg', 0.94),
    width: dw,
    height: dh,
    engine,
  };
}
