import React, { useEffect, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Camera, Download, FileUp, ScanLine, Trash2, X } from 'lucide-react';
import { triggerDownload } from '../lib/qrRenderer';

interface ScannedPage {
  id: string;
  originalUrl: string;
  filter: 'original' | 'grayscale' | 'bw' | 'color_boost';
  brightness: number;
  contrast: number;
}

interface DocumentScannerPageProps {
  onDocumentScanned: () => void;
}

export const DocumentScannerPage: React.FC<DocumentScannerPageProps> = ({ onDocumentScanned }) => {
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const activePage = pages.find((p) => p.id === activeId) ?? pages[0] ?? null;

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOpen(false);
  };

  useEffect(() => () => stopCamera(), []);

  const renderPageToCanvas = async (
    page: ScannedPage,
    canvas: HTMLCanvasElement
  ): Promise<void> => {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = page.originalUrl;
    });

    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const filterParts = [
      `brightness(${page.brightness}%)`,
      `contrast(${page.contrast}%)`,
    ];
    if (page.filter === 'grayscale') filterParts.push('grayscale(100%)');
    if (page.filter === 'bw') filterParts.push('grayscale(100%) contrast(185%)');
    if (page.filter === 'color_boost') filterParts.push('saturate(145%) contrast(115%)');

    ctx.filter = filterParts.join(' ');
    ctx.drawImage(img, 0, 0);
    ctx.filter = 'none';
  };

  useEffect(() => {
    if (!activePage || !previewCanvasRef.current) return;
    renderPageToCanvas(activePage, previewCanvasRef.current).catch(() => {});
  }, [activePage]);

  const addPageFromDataUrl = (url: string) => {
    const page: ScannedPage = {
      id: `page-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalUrl: url,
      filter: 'original',
      brightness: 100,
      contrast: 105,
    };
    setPages((prev) => [...prev, page]);
    setActiveId(page.id);
    onDocumentScanned();
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    files.forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => addPageFromDataUrl(String(reader.result));
      reader.readAsDataURL(file);
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  const openCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Camera access unavailable or denied. You can still upload document images.');
    }
  };

  const captureFromCamera = () => {
    if (!videoRef.current) return;
    const c = document.createElement('canvas');
    c.width = videoRef.current.videoWidth || 1280;
    c.height = videoRef.current.videoHeight || 720;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoRef.current, 0, 0, c.width, c.height);
    addPageFromDataUrl(c.toDataURL('image/jpeg', 0.92));
    stopCamera();
  };

  const updateActive = (patch: Partial<ScannedPage>) => {
    if (!activePage) return;
    setPages((prev) => prev.map((p) => (p.id === activePage.id ? { ...p, ...patch } : p)));
  };

  const exportImage = async (fmt: 'png' | 'jpg') => {
    if (!activePage) return;
    const c = document.createElement('canvas');
    await renderPageToCanvas(activePage, c);
    const mime = fmt === 'jpg' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, mime, 0.94));
    if (blob) triggerDownload(blob, `scanned-page.${fmt}`);
  };

  const exportMultiPagePdf = async () => {
    if (pages.length === 0) return;
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    for (let i = 0; i < pages.length; i++) {
      if (i > 0) pdf.addPage();
      const c = document.createElement('canvas');
      await renderPageToCanvas(pages[i], c);
      const dataUrl = c.toDataURL('image/jpeg', 0.9);
      const ratio = c.width / c.height;
      let w = 190;
      let h = w / ratio;
      if (h > 277) {
        h = 277;
        w = h * ratio;
      }
      pdf.addImage(dataUrl, 'JPEG', (210 - w) / 2, (297 - h) / 2, w, h);
    }
    pdf.save('scanned-document.pdf');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
              <ScanLine className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">Local Document Scanner (M-10)</h2>
              <p className="text-xs text-slate-400">
                100% browser-local document capture, enhancement, multi-page assembly, and PDF/image export.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <FileUp className="h-4 w-4" /> Upload Images
            </button>
            <button
              type="button"
              onClick={openCamera}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <Camera className="h-4 w-4" /> Scan with Camera
            </button>
          </div>
        </div>

        {cameraError && (
          <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            {cameraError}
          </p>
        )}

        {cameraOpen && (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-700 bg-black p-3">
            <video ref={videoRef} playsInline className="mx-auto max-h-80 rounded-lg" />
            <div className="mt-3 flex justify-center gap-2">
              <button
                type="button"
                onClick={captureFromCamera}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Capture Page
              </button>
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs text-slate-300"
              >
                <X className="h-3.5 w-3.5" /> Close
              </button>
            </div>
          </div>
        )}
      </div>

      {activePage ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <div className="flex min-h-[380px] items-center justify-center rounded-2xl border border-slate-800 bg-slate-950 p-4">
              <canvas ref={previewCanvasRef} className="max-h-[520px] max-w-full rounded-lg shadow-lg" />
            </div>

            {/* Multi-page Strip */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {pages.map((p, i) => (
                <div
                  key={p.id}
                  onClick={() => setActiveId(p.id)}
                  className={`relative shrink-0 cursor-pointer rounded-xl border p-1.5 ${
                    p.id === activePage.id
                      ? 'border-indigo-500 bg-indigo-500/15'
                      : 'border-slate-800 bg-slate-900'
                  }`}
                >
                  <img src={p.originalUrl} alt={`Page ${i + 1}`} className="h-16 w-12 rounded object-cover" />
                  <span className="mt-1 block text-center text-[10px] text-slate-400">P.{i + 1}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPages((prev) => prev.filter((item) => item.id !== p.id));
                    }}
                    className="absolute -top-1.5 -right-1.5 rounded-full bg-rose-600 p-0.5 text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
              <h3 className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
                Image Enhancement
              </h3>

              <div className="grid grid-cols-2 gap-1.5">
                {([
                  { id: 'original', label: 'Original' },
                  { id: 'grayscale', label: 'Grayscale' },
                  { id: 'bw', label: 'Black & White' },
                  { id: 'color_boost', label: 'Color Boost' },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => updateActive({ filter: f.id })}
                    className={`rounded-lg border py-2 text-xs font-medium ${
                      activePage.filter === f.id
                        ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs text-slate-400">
                  <span>Brightness</span>
                  <span>{activePage.brightness}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={160}
                  value={activePage.brightness}
                  onChange={(e) => updateActive({ brightness: parseInt(e.target.value, 10) })}
                  className="w-full accent-indigo-500"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs text-slate-400">
                  <span>Contrast</span>
                  <span>{activePage.contrast}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={200}
                  value={activePage.contrast}
                  onChange={(e) => updateActive({ contrast: parseInt(e.target.value, 10) })}
                  className="w-full accent-indigo-500"
                />
              </div>

              <div className="space-y-2 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={exportMultiPagePdf}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  <Download className="h-3.5 w-3.5" /> Export {pages.length}-Page PDF
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => exportImage('png')}
                    className="rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Save PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => exportImage('jpg')}
                    className="rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Save JPG
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
          <ScanLine className="mx-auto mb-3 h-10 w-10 text-slate-600" />
          <p className="text-sm font-medium text-slate-300">No pages scanned yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Upload document photos or use your device camera to enhance and combine pages into a PDF.
          </p>
        </div>
      )}
    </div>
  );
};
