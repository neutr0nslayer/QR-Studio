export type ResizeModeKind = 'custom' | 'percentage' | 'preset';
export type ResizerOutputFormat = 'webp' | 'jpeg' | 'png' | 'bmp' | 'tiff';
export type ResizerFilter = 'lanczos3' | 'catmull_rom' | 'triangle' | 'gaussian' | 'nearest';

export interface ResizerPreset {
  id: string;
  label: string;
  width: number;
  height: number;
}

export const RESIZER_PRESETS: ResizerPreset[] = [
  { id: 'thumbnail', label: 'Thumbnail', width: 150, height: 150 },
  { id: 'small', label: 'Small', width: 320, height: 320 },
  { id: 'medium', label: 'Medium', width: 640, height: 640 },
  { id: 'hd', label: 'HD', width: 1280, height: 720 },
  { id: 'full_hd', label: 'Full HD', width: 1920, height: 1080 },
  { id: '4k', label: '4K', width: 3840, height: 2160 },
];

export interface BatchResizeRequest {
  files: File[];
  mode: ResizeModeKind;
  width?: number;
  height?: number;
  percentage?: number;
  maintainAspectRatio: boolean;
  filter: ResizerFilter;
  outputFormat: ResizerOutputFormat;
  quality: number;
  maxSizeKb?: number;
}

export interface ResizedFileResult {
  id: string;
  original_filename: string;
  output_filename?: string;
  original_width?: number;
  original_height?: number;
  output_width?: number;
  output_height?: number;
  output_size_bytes?: number;
  output_format?: string;
  download_url?: string;
  localBlob?: Blob;
  status: 'success' | 'failed';
  error?: { code: string; message: string };
}

export interface BatchResizeOutcome {
  batch_id: string;
  total_images: number;
  successful_images: number;
  failed_images: number;
  zip_download_url?: string;
  localZipBlob?: Blob;
  expires_in_seconds?: number;
  backend: 'rust-axum' | 'local-browser';
  results: ResizedFileResult[];
}

export async function checkResizerApiHealth(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch('/api/health', { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = (await res.json()) as { status?: string };
    return data.status === 'ok';
  } catch {
    return false;
  }
}

function safeOutputFilename(original: string, ext: string): string {
  const dot = original.lastIndexOf('.');
  const stemRaw = dot > 0 ? original.slice(0, dot) : original;
  const cleaned = stemRaw
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${cleaned || 'image'}-resized.${ext}`;
}

function formatExtension(fmt: ResizerOutputFormat): string {
  return fmt === 'jpeg' ? 'jpg' : fmt;
}

function formatMime(fmt: ResizerOutputFormat): string {
  switch (fmt) {
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'bmp':
      return 'image/bmp';
    case 'tiff':
      return 'image/tiff';
    default:
      return 'image/png';
  }
}

// ============================================================================
// Minimal Zero-Dependency Store-Mode ZIP Archive Builder (for Local Fallback)
// ============================================================================
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function buildLocalZipBlob(entries: { name: string; blob: Blob }[]): Promise<Blob> {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  const used = new Set<string>();

  for (const entry of entries) {
    let name = entry.name;
    let suffix = 2;
    while (used.has(name)) {
      const idx = entry.name.lastIndexOf('.');
      name =
        idx > 0
          ? `${entry.name.slice(0, idx)}-${suffix}${entry.name.slice(idx)}`
          : `${entry.name}-${suffix}`;
      suffix++;
    }
    used.add(name);

    const nameBytes = encoder.encode(name);
    const data = new Uint8Array(await entry.blob.arrayBuffer());
    const checksum = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true); // store (no compression needed for already-compressed images)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, data);
    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd] as BlobPart[], {
    type: 'application/zip',
  });
}

function calculateTargetDims(
  origW: number,
  origH: number,
  req: BatchResizeRequest
): { w: number; h: number } {
  if (req.mode === 'percentage' && req.percentage) {
    const f = req.percentage / 100;
    return {
      w: Math.max(1, Math.round(origW * f)),
      h: Math.max(1, Math.round(origH * f)),
    };
  }
  if (req.maintainAspectRatio) {
    if (req.width && req.height) {
      const s = Math.min(req.width / origW, req.height / origH);
      return {
        w: Math.max(1, Math.round(origW * s)),
        h: Math.max(1, Math.round(origH * s)),
      };
    }
    if (req.width) {
      const s = req.width / origW;
      return { w: req.width, h: Math.max(1, Math.round(origH * s)) };
    }
    if (req.height) {
      const s = req.height / origH;
      return { w: Math.max(1, Math.round(origW * s)), h: req.height };
    }
  }
  return {
    w: req.width ?? origW,
    h: req.height ?? origH,
  };
}

async function encodeCanvasBlob(
  img: HTMLImageElement,
  w: number,
  h: number,
  fmt: ResizerOutputFormat,
  filter: ResizerFilter,
  qualityPct: number
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  if (fmt === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.imageSmoothingEnabled = filter !== 'nearest';
  ctx.imageSmoothingQuality = filter === 'lanczos3' || filter === 'catmull_rom' ? 'high' : 'medium';
  ctx.drawImage(img, 0, 0, w, h);

  const mime = formatMime(fmt);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, mime, Math.max(0.05, Math.min(1, qualityPct / 100)))
  );
  if (!blob) throw new Error('Failed to encode output image.');
  return blob;
}

async function processBatchLocally(req: BatchResizeRequest): Promise<BatchResizeOutcome> {
  const batchId = crypto.randomUUID();
  const results: ResizedFileResult[] = [];
  const zipEntries: { name: string; blob: Blob }[] = [];

  for (const file of req.files) {
    const id = crypto.randomUUID();
    const objUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('The uploaded image could not be decoded.'));
        el.src = objUrl;
      });

      let { w, h } = calculateTargetDims(img.naturalWidth, img.naturalHeight, req);
      const effectiveFmt: ResizerOutputFormat =
        req.outputFormat === 'bmp' || req.outputFormat === 'tiff' ? 'png' : req.outputFormat;

      let blob = await encodeCanvasBlob(img, w, h, effectiveFmt, req.filter, req.quality);

      if (req.maxSizeKb && req.maxSizeKb > 0) {
        const maxBytes = req.maxSizeKb * 1024;
        const isLossy = effectiveFmt === 'jpeg' || effectiveFmt === 'webp';

        // Step A: Binary-search quality for lossy formats (JPEG / WebP)
        if (blob.size > maxBytes && isLossy) {
          let low = 10;
          let high = Math.max(10, req.quality);
          let best: Blob | null = null;
          while (low <= high) {
            const mid = Math.floor((low + high) / 2);
            const candidate = await encodeCanvasBlob(img, w, h, effectiveFmt, req.filter, mid);
            if (candidate.size <= maxBytes) {
              best = candidate;
              low = mid + 1;
            } else {
              high = mid - 1;
            }
          }
          blob = best ?? (await encodeCanvasBlob(img, w, h, effectiveFmt, req.filter, 10));
        }

        // Step B: Progressively scale down dimensions if still above maxBytes
        const fallbackQ = isLossy ? 15 : req.quality;
        for (let step = 0; step < 10 && blob.size > maxBytes && (w > 16 || h > 16); step++) {
          const ratio = Math.min(0.88, Math.max(0.45, Math.sqrt(maxBytes / blob.size)));
          w = Math.max(16, Math.floor(w * ratio));
          h = Math.max(16, Math.floor(h * ratio));
          blob = await encodeCanvasBlob(img, w, h, effectiveFmt, req.filter, fallbackQ);
        }
      }

      const outputFilename = safeOutputFilename(file.name, formatExtension(effectiveFmt));
      zipEntries.push({ name: outputFilename, blob });

      results.push({
        id,
        original_filename: file.name,
        output_filename: outputFilename,
        original_width: img.naturalWidth,
        original_height: img.naturalHeight,
        output_width: w,
        output_height: h,
        output_size_bytes: blob.size,
        output_format: effectiveFmt,
        localBlob: blob,
        status: 'success',
      });
    } catch (err) {
      results.push({
        id,
        original_filename: file.name,
        status: 'failed',
        error: {
          code: 'INVALID_IMAGE',
          message: err instanceof Error ? err.message : 'The uploaded image could not be processed.',
        },
      });
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }

  const successful = results.filter((r) => r.status === 'success').length;
  const localZipBlob = zipEntries.length > 0 ? await buildLocalZipBlob(zipEntries) : undefined;

  return {
    batch_id: batchId,
    total_images: results.length,
    successful_images: successful,
    failed_images: results.length - successful,
    localZipBlob,
    backend: 'local-browser',
    results,
  };
}

/**
 * Submits a batch resize job to the Rust + Axum backend (`/api/resize`) when reachable,
 * or falls back seamlessly to local in-browser processing when running without Docker.
 */
export async function submitBatchResize(
  req: BatchResizeRequest,
  useRustApi: boolean
): Promise<BatchResizeOutcome> {
  if (!useRustApi) {
    return processBatchLocally(req);
  }

  const form = new FormData();
  for (const f of req.files) {
    form.append('files', f, f.name);
  }
  if (req.mode === 'percentage' && req.percentage !== undefined) {
    form.append('percentage', String(req.percentage));
  } else {
    if (req.width !== undefined) form.append('width', String(req.width));
    if (req.height !== undefined) form.append('height', String(req.height));
  }
  form.append('maintain_aspect_ratio', String(req.maintainAspectRatio));
  form.append('resize_mode', req.filter);
  form.append('output_format', req.outputFormat);
  form.append('quality', String(req.quality));
  if (req.maxSizeKb !== undefined && req.maxSizeKb > 0) {
    form.append('max_size_kb', String(req.maxSizeKb));
  }

  const res = await fetch('/api/resize', { method: 'POST', body: form });
  if (!res.ok) {
    let msg = 'Resize request failed.';
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) msg = errBody.error.message;
    } catch {
      // ignore parse errors
    }
    throw new Error(msg);
  }

  const data = (await res.json()) as Omit<BatchResizeOutcome, 'backend'>;
  return { ...data, backend: 'rust-axum' };
}
