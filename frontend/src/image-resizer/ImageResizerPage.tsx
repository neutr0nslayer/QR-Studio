import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Cpu,
  Download,
  Image as ImageIcon,
  Lock,
  Loader2,
  Sliders,
  Trash2,
  Unlock,
  UploadCloud,
} from 'lucide-react';
import {
  RESIZER_PRESETS,
  checkResizerApiHealth,
  submitBatchResize,
  type BatchResizeOutcome,
  type ResizeModeKind,
  type ResizerFilter,
  type ResizerOutputFormat,
} from '../lib/imageResizerClient';
import { triggerDownload } from '../lib/qrRenderer';

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string;
  width?: number;
  height?: number;
  error?: string;
}

const MAX_FILES = 20;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const ACCEPTED_EXT = /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ImageResizerPage: React.FC = () => {
  const [apiAvailable, setApiAvailable] = useState<boolean>(false);
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [dragActive, setDragActive] = useState(false);

  const [mode, setMode] = useState<ResizeModeKind>('preset');
  const [width, setWidth] = useState<string>('1280');
  const [height, setHeight] = useState<string>('720');
  const [percentage, setPercentage] = useState<string>('50');
  const [presetId, setPresetId] = useState<string>('hd');
  const [maintainAspectRatio, setMaintainAspectRatio] = useState<boolean>(true);
  const [filter, setFilter] = useState<ResizerFilter>('lanczos3');
  const [outputFormat, setOutputFormat] = useState<ResizerOutputFormat>('webp');
  const [quality, setQuality] = useState<number>(85);
  const [maxSizeKb, setMaxSizeKb] = useState<string>('');

  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<BatchResizeOutcome | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const queueRef = useRef<QueuedFile[]>([]);
  queueRef.current = queue;

  useEffect(() => {
    checkResizerApiHealth().then(setApiAvailable).catch(() => setApiAvailable(false));
    return () => {
      queueRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const addFiles = (incoming: FileList | File[]) => {
    setErrorMsg(null);
    const list = Array.from(incoming);
    const remainingSlots = Math.max(0, MAX_FILES - queue.length);
    if (remainingSlots === 0) {
      setErrorMsg(`Maximum ${MAX_FILES} images per batch.`);
      return;
    }

    const toAdd = list.slice(0, remainingSlots).map((file) => {
      const previewUrl = URL.createObjectURL(file);
      let error: string | undefined;
      if (!file.type.startsWith('image/') && !ACCEPTED_EXT.test(file.name)) {
        error = 'Unsupported file format';
      } else if (file.size > MAX_FILE_BYTES) {
        error = 'Exceeds 20 MiB per-file limit';
      }

      const item: QueuedFile = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl,
        error,
      };

      if (!error) {
        const probe = new Image();
        probe.onload = () => {
          setQueue((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, width: probe.naturalWidth, height: probe.naturalHeight }
                : q
            )
          );
        };
        probe.src = previewUrl;
      }
      return item;
    });

    setQueue((prev) => [...prev, ...toAdd]);
  };

  const removeQueued = (id: string) => {
    setQueue((prev) => {
      const target = prev.find((q) => q.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((q) => q.id !== id);
    });
  };

  const clearQueue = () => {
    queue.forEach((q) => URL.revokeObjectURL(q.previewUrl));
    setQueue([]);
    setOutcome(null);
    setErrorMsg(null);
  };

  const handleSelectPreset = (id: string) => {
    setPresetId(id);
    const p = RESIZER_PRESETS.find((item) => item.id === id);
    if (p) {
      setWidth(String(p.width));
      setHeight(String(p.height));
    }
  };

  const handleProcess = async () => {
    setErrorMsg(null);
    const validFiles = queue.filter((q) => !q.error).map((q) => q.file);
    if (validFiles.length === 0) {
      setErrorMsg('Please add at least one valid image.');
      return;
    }

    let reqW: number | undefined;
    let reqH: number | undefined;
    let reqPct: number | undefined;

    if (mode === 'percentage') {
      const pct = parseFloat(percentage);
      if (!Number.isFinite(pct) || pct < 1 || pct > 500) {
        setErrorMsg('Percentage must be between 1% and 500%.');
        return;
      }
      reqPct = pct;
    } else if (mode === 'preset') {
      const p = RESIZER_PRESETS.find((item) => item.id === presetId) ?? RESIZER_PRESETS[3];
      reqW = p.width;
      reqH = p.height;
    } else {
      const parsedW = width.trim() ? parseInt(width, 10) : undefined;
      const parsedH = height.trim() ? parseInt(height, 10) : undefined;
      if (!parsedW && !parsedH) {
        setErrorMsg('Enter at least a target width or height.');
        return;
      }
      if ((parsedW && (parsedW < 1 || parsedW > 10000)) || (parsedH && (parsedH < 1 || parsedH > 10000))) {
        setErrorMsg('Dimensions must be between 1 and 10,000 px.');
        return;
      }
      reqW = parsedW;
      reqH = parsedH;
    }

    let parsedMaxKb: number | undefined;
    if (maxSizeKb.trim()) {
      const n = parseInt(maxSizeKb, 10);
      if (!Number.isFinite(n) || n < 1 || n > 51200) {
        setErrorMsg('Maximum file size must be between 1 KB and 51,200 KB.');
        return;
      }
      parsedMaxKb = n;
    }

    setProcessing(true);
    try {
      const res = await submitBatchResize(
        {
          files: validFiles,
          mode,
          width: reqW,
          height: reqH,
          percentage: reqPct,
          maintainAspectRatio,
          filter,
          outputFormat,
          quality,
          maxSizeKb: parsedMaxKb,
        },
        apiAvailable
      );
      setOutcome(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  const supportsQuality = outputFormat === 'jpeg' || outputFormat === 'webp';

  const inputCls =
    'w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none';

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/20 text-teal-400">
              <ImageIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">Image Resizer</h2>
              <p className="text-xs text-slate-400">
                Resize, convert, compress, and export ZIP archives with automatic temporary cleanup.
              </p>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              apiAvailable
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            {apiAvailable ? 'Rust + Axum Backend Active' : 'Local Browser Engine (Start Docker for Rust API)'}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Upload Zone + Queue + Results */}
        <div className="space-y-5 lg:col-span-7">
          {/* Drag-and-Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition ${
              dragActive
                ? 'border-teal-400 bg-teal-500/10'
                : 'border-slate-700 bg-slate-900/50 hover:border-slate-600 hover:bg-slate-900/80'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/tiff,.tif,.tiff"
              multiple
              onChange={(e) => {
                if (e.target.files?.length) addFiles(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
            <UploadCloud className="mx-auto mb-3 h-10 w-10 text-teal-400" />
            <p className="text-sm font-semibold text-white">
              Drag &amp; drop images here, or click to browse
            </p>
            <p className="mt-1 text-xs text-slate-400">
              PNG, JPEG, WebP, GIF (first frame), BMP, TIFF · Max {MAX_FILES} files · 20 MiB per file
            </p>
          </div>

          {/* Selected File Queue */}
          {queue.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
                  Selected Images ({queue.length}/{MAX_FILES})
                </span>
                <button
                  type="button"
                  onClick={clearQueue}
                  className="text-xs text-rose-400 hover:underline"
                >
                  Clear All
                </button>
              </div>

              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {queue.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="h-11 w-11 shrink-0 rounded-lg border border-slate-800 object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-200">
                          {item.file.name}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {item.width && item.height ? `${item.width} × ${item.height} px · ` : ''}
                          {formatBytes(item.file.size)}
                        </p>
                        {item.error && (
                          <p className="text-[11px] font-medium text-rose-400">{item.error}</p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeQueued(item.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                      aria-label={`Remove ${item.file.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Error Banner */}
          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Batch Results */}
          {outcome && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Batch Complete — {outcome.successful_images}/{outcome.total_images} Succeeded
                  </h3>
                  <p className="text-xs text-slate-400">
                    Processed via{' '}
                    <span className="text-teal-300">
                      {outcome.backend === 'rust-axum' ? 'Rust + Axum Server' : 'Local Browser Engine'}
                    </span>
                    {outcome.expires_in_seconds
                      ? ` · Temporary files auto-expire in ${Math.round(outcome.expires_in_seconds / 60)} min`
                      : ''}
                  </p>
                </div>

                {(outcome.zip_download_url || outcome.localZipBlob) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (outcome.zip_download_url) {
                        window.location.href = outcome.zip_download_url;
                      } else if (outcome.localZipBlob) {
                        triggerDownload(outcome.localZipBlob, 'resized-images.zip');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500"
                  >
                    <Archive className="h-4 w-4" /> Download All (.ZIP)
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {outcome.results.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {r.status === 'success' ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-200">
                          {r.output_filename ?? r.original_filename}
                        </p>
                        {r.status === 'success' ? (
                          <p className="text-[11px] text-slate-400">
                            {r.original_width && r.original_height
                              ? `${r.original_width}×${r.original_height} → `
                              : ''}
                            <span className="text-teal-300">
                              {r.output_width}×{r.output_height} px
                            </span>
                            {r.output_size_bytes ? ` · ${formatBytes(r.output_size_bytes)}` : ''}
                            {r.output_format ? ` · ${r.output_format.toUpperCase()}` : ''}
                          </p>
                        ) : (
                          <p className="text-[11px] text-rose-400">
                            {r.error?.message ?? 'Failed to process image.'}
                          </p>
                        )}
                      </div>
                    </div>

                    {r.status === 'success' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (r.download_url) {
                            window.location.href = r.download_url;
                          } else if (r.localBlob && r.output_filename) {
                            triggerDownload(r.localBlob, r.output_filename);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Resize & Output Settings Panel */}
        <div className="lg:col-span-5">
          <div className="sticky top-6 space-y-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-300 uppercase">
              <Sliders className="h-4 w-4 text-teal-400" /> Resize &amp; Output Settings
            </div>

            {/* Mutually Exclusive Resize Mode */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-950/80 p-1">
              {([
                { id: 'preset', label: 'Presets' },
                { id: 'custom', label: 'Custom px' },
                { id: 'percentage', label: 'Percentage' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    mode === m.id
                      ? 'bg-teal-600 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Mode-Specific Controls */}
            {mode === 'preset' && (
              <div className="grid grid-cols-2 gap-2">
                {RESIZER_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPreset(p.id)}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      presetId === p.id
                        ? 'border-teal-500 bg-teal-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold">{p.label}</div>
                    <div className="text-[11px] text-slate-400">
                      {p.width} × {p.height} px
                    </div>
                  </button>
                ))}
              </div>
            )}

            {mode === 'custom' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Width (px)</label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={width}
                    onChange={(e) => setWidth(e.target.value)}
                    placeholder="Auto"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Height (px)</label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={height}
                    onChange={(e) => setHeight(e.target.value)}
                    placeholder="Auto"
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            {mode === 'percentage' && (
              <div>
                <div className="mb-1 flex justify-between text-xs text-slate-400">
                  <span>Scale Percentage</span>
                  <span className="font-semibold text-teal-300">{percentage}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={200}
                  step={5}
                  value={Number(percentage) || 50}
                  onChange={(e) => setPercentage(e.target.value)}
                  className="w-full accent-teal-500"
                />
              </div>
            )}

            {/* Aspect Ratio Lock */}
            {mode !== 'percentage' && (
              <button
                type="button"
                onClick={() => setMaintainAspectRatio((v) => !v)}
                className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-medium transition ${
                  maintainAspectRatio
                    ? 'border-teal-500/40 bg-teal-500/10 text-teal-200'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400'
                }`}
              >
                <span className="flex items-center gap-2">
                  {maintainAspectRatio ? (
                    <Lock className="h-3.5 w-3.5" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" />
                  )}
                  Maintain Aspect Ratio
                </span>
                <span>{maintainAspectRatio ? 'Locked' : 'Stretch'}</span>
              </button>
            )}

            {/* Resize Filter & Output Format */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Resize Filter</label>
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as ResizerFilter)}
                  className={inputCls}
                >
                  <option value="lanczos3">Lanczos3 (Sharpest)</option>
                  <option value="catmull_rom">Catmull-Rom (Balanced)</option>
                  <option value="triangle">Triangle (Fast)</option>
                  <option value="gaussian">Gaussian (Smooth)</option>
                  <option value="nearest">Nearest (Pixel Art)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Output Format</label>
                <select
                  value={outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value as ResizerOutputFormat)}
                  className={inputCls}
                >
                  <option value="webp">WebP</option>
                  <option value="jpeg">JPEG</option>
                  <option value="png">PNG (Lossless)</option>
                  <option value="bmp">BMP</option>
                  <option value="tiff">TIFF</option>
                </select>
              </div>
            </div>

            {/* Quality Slider (only for JPEG / WebP) */}
            {supportsQuality ? (
              <div>
                <div className="mb-1 flex justify-between text-xs text-slate-400">
                  <span>{outputFormat.toUpperCase()} Quality</span>
                  <span className="font-semibold text-slate-200">{quality}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={1}
                  value={quality}
                  onChange={(e) => setQuality(parseInt(e.target.value, 10))}
                  className="w-full accent-teal-500"
                />
                {outputFormat === 'jpeg' && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Transparent regions are composited onto a clean white background for JPEG.
                  </p>
                )}
              </div>
            ) : (
              <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 text-[11px] text-slate-400">
                {outputFormat === 'png'
                  ? 'PNG uses lossless compression with full alpha transparency preserved.'
                  : `${outputFormat.toUpperCase()} does not use lossy quality settings.`}
              </p>
            )}

            {/* Maximum Output File Size (KB) */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-300">
                  Max Output File Size (Optional)
                </label>
                {maxSizeKb && (
                  <button
                    type="button"
                    onClick={() => setMaxSizeKb('')}
                    className="text-[11px] text-rose-400 hover:underline"
                  >
                    Clear limit
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type="number"
                  min={1}
                  max={51200}
                  value={maxSizeKb}
                  onChange={(e) => setMaxSizeKb(e.target.value)}
                  placeholder="No limit (e.g. 30)"
                  className={`${inputCls} pr-12`}
                />
                <span className="pointer-events-none absolute top-2.5 right-3.5 text-xs font-semibold text-slate-400">
                  KB
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[30, 50, 100, 200, 500].map((kb) => (
                  <button
                    key={kb}
                    type="button"
                    onClick={() => setMaxSizeKb(String(kb))}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      maxSizeKb === String(kb)
                        ? 'border-teal-500 bg-teal-500/20 text-teal-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {kb} KB
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">
                Automatically optimizes quality first, then scales dimensions if needed to stay under your KB limit.
              </p>
            </div>

            {/* Submit Button */}
            <button
              type="button"
              disabled={processing || queue.filter((q) => !q.error).length === 0}
              onClick={handleProcess}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-sm font-semibold text-white shadow-lg shadow-teal-500/20 transition hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {processing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Processing Batch...
                </>
              ) : (
                <>
                  <ImageIcon className="h-4 w-4" /> Resize {queue.filter((q) => !q.error).length}{' '}
                  Image{queue.filter((q) => !q.error).length === 1 ? '' : 's'}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
