import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  Link as LinkIcon,
  ShieldCheck,
} from 'lucide-react';
import type { QrDesignConfig, QrLogoConfig } from '../types';
import { checkScanability, generateQrMatrix, type QrMatrix } from '../lib/qrEngine';
import { copyQrImageToClipboard, exportQrAsFile, renderQrToCanvas } from '../lib/qrRenderer';

interface QrPreviewPanelProps {
  content: string;
  destinationUrl?: string;
  design: QrDesignConfig;
  logo: QrLogoConfig;
  onResolutionChange: (size: number) => void;
  onSaveLocal?: () => void;
  onExportJson?: () => void;
  showWarnings?: boolean;
  filenameBase?: string;
}

export const QrPreviewPanel: React.FC<QrPreviewPanelProps> = ({
  content,
  destinationUrl,
  design,
  logo,
  onResolutionChange,
  onSaveLocal,
  onExportJson,
  showWarnings = true,
  filenameBase = 'qr-code',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [customSize, setCustomSize] = useState<string>(String(design.size));
  const [exporting, setExporting] = useState<string | null>(null);

  const { matrix, error } = useMemo<{ matrix: QrMatrix | null; error: string | null }>(() => {
    if (!content.trim()) return { matrix: null, error: null };
    try {
      return { matrix: generateQrMatrix(content, design.errorCorrection), error: null };
    } catch (err) {
      return {
        matrix: null,
        error: err instanceof Error ? err.message : 'Unable to generate QR code.',
      };
    }
  }, [content, design.errorCorrection]);

  const scanReport = useMemo(
    () =>
      checkScanability(
        design.foreground,
        design.background,
        design.margin,
        logo.enabled && logo.source !== 'none',
        logo.scale,
        design.errorCorrection
      ),
    [design.foreground, design.background, design.margin, design.errorCorrection, logo.enabled, logo.source, logo.scale]
  );

  useEffect(() => {
    setCustomSize(String(design.size));
  }, [design.size]);

  useEffect(() => {
    if (!matrix || !canvasRef.current) return;
    let active = true;
    renderQrToCanvas(canvasRef.current, matrix, design, logo, 560).catch(() => {
      if (active) setStatusMsg('Preview render issue');
    });
    return () => {
      active = false;
    };
  }, [matrix, design, logo]);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2600);
  };

  const handleDownload = async (fmt: 'png' | 'jpg' | 'svg' | 'pdf') => {
    if (!matrix) return;
    setExporting(fmt);
    try {
      await exportQrAsFile(fmt, matrix, design, logo, filenameBase);
      flash(`Downloaded ${fmt.toUpperCase()} (${design.size}×${design.size}px)`);
    } finally {
      setExporting(null);
    }
  };

  const handleCopyImage = async () => {
    if (!matrix) return;
    const res = await copyQrImageToClipboard(matrix, design, logo);
    if (res.ok) {
      flash('QR image copied to clipboard!');
    } else if (res.fallbackDownloaded) {
      flash('Image clipboard unavailable — downloaded PNG fallback.');
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      flash(`${label} copied!`);
    } catch {
      flash('Clipboard permission denied by browser.');
    }
  };

  const badgeColor =
    scanReport.status === 'excellent'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
      : scanReport.status === 'caution'
        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
        : 'bg-rose-500/15 text-rose-300 border-rose-500/30';

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl backdrop-blur">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-wide text-slate-200 uppercase">Live Preview</h3>
          {matrix && (
            <p className="text-xs text-slate-400">
              v{matrix.version} · {matrix.size}×{matrix.size} modules · EC {matrix.ec_level} ·{' '}
              <span className="text-indigo-400">
                {matrix.engine === 'rust-wasm' ? 'Rust/WASM' : 'Local Engine'}
              </span>
            </p>
          )}
        </div>
        <div className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${badgeColor}`}>
          {scanReport.status === 'excellent' ? (
            <ShieldCheck className="h-3.5 w-3.5" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" />
          )}
          Scanability {scanReport.score}%
        </div>
      </div>

      {/* Canvas Container */}
      <div className="flex aspect-square w-full items-center justify-center rounded-xl border border-slate-800 bg-slate-950/80 p-4">
        {error ? (
          <div className="text-center text-sm text-rose-400">
            <AlertTriangle className="mx-auto mb-2 h-8 w-8" />
            {error}
          </div>
        ) : !matrix ? (
          <div className="text-center text-sm text-slate-500">
            Enter valid content to generate a QR code in real time.
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            className="max-h-full max-w-full rounded-lg shadow-md"
            aria-label="Generated QR code preview"
          />
        )}
      </div>

      {/* Scanability warnings */}
      {showWarnings && scanReport.warnings.length > 0 && (
        <div className="mt-3 space-y-1.5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
          {scanReport.warnings.map((w, i) => (
            <div key={i} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Resolution Selector */}
      <div className="mt-4">
        <label className="mb-1.5 block text-xs font-medium text-slate-400">Export Resolution (px)</label>
        <div className="grid grid-cols-4 gap-1.5">
          {[512, 1024, 2048].map((res) => (
            <button
              key={res}
              type="button"
              onClick={() => onResolutionChange(res)}
              className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                design.size === res
                  ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                  : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-600'
              }`}
            >
              {res}px
            </button>
          ))}
          <input
            type="number"
            min={256}
            max={4096}
            step={64}
            value={customSize}
            onChange={(e) => {
              setCustomSize(e.target.value);
              const n = parseInt(e.target.value, 10);
              if (n >= 256 && n <= 4096) onResolutionChange(n);
            }}
            title="Custom pixel resolution"
            className="rounded-lg border border-slate-700 bg-slate-800/70 px-2 py-1.5 text-center text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Download Formats */}
      <div className="mt-4 grid grid-cols-4 gap-2">
        {(['png', 'jpg', 'svg', 'pdf'] as const).map((fmt) => (
          <button
            key={fmt}
            type="button"
            disabled={!matrix || exporting !== null}
            onClick={() => handleDownload(fmt)}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 px-2.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            {fmt.toUpperCase()}
          </button>
        ))}
      </div>

      {/* Clipboard & Quick Actions */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!matrix}
          onClick={handleCopyImage}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy Image
        </button>
        <button
          type="button"
          disabled={!content.trim()}
          onClick={() => handleCopyText(content, 'Encoded QR content')}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
        >
          <Copy className="h-3.5 w-3.5" />
          Copy Content
        </button>
        {destinationUrl && (
          <button
            type="button"
            onClick={() => handleCopyText(destinationUrl, 'Destination URL')}
            className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            <LinkIcon className="h-3.5 w-3.5" />
            Copy Destination URL
          </button>
        )}
      </div>

      {/* Save / JSON Export */}
      {(onSaveLocal || onExportJson) && (
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-800 pt-3">
          {onSaveLocal && (
            <button
              type="button"
              disabled={!matrix}
              onClick={onSaveLocal}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-40"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Save Locally
            </button>
          )}
          {onExportJson && (
            <button
              type="button"
              disabled={!matrix}
              onClick={onExportJson}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/20 disabled:opacity-40"
            >
              <FileJson className="h-3.5 w-3.5" />
              Export JSON
            </button>
          )}
        </div>
      )}

      {statusMsg && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Encoded Payload Peek */}
      {content.trim() && (
        <div className="mt-3 rounded-lg bg-slate-950/70 p-2.5">
          <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
            <span>Encoded Payload</span>
            <span>{content.length} chars</span>
          </div>
          <p className="truncate font-mono text-xs text-slate-300" title={content}>
            {content}
          </p>
        </div>
      )}
    </div>
  );
};
