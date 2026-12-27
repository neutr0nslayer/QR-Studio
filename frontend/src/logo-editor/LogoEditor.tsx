import React, { useRef, useState } from 'react';
import { AlertCircle, ImagePlus, RotateCcw, Trash2 } from 'lucide-react';
import type { LogoBgType, LogoShape, QrLogoConfig } from '../types';
import { DEFAULT_LOGO } from '../types';
import { SOCIAL_PLATFORMS, svgToDataUrl } from '../lib/logos';
import { sanitizeSvg } from '../lib/qrEngine';

interface LogoEditorProps {
  logo: QrLogoConfig;
  onChange: (next: QrLogoConfig) => void;
  onLogoActivated?: () => void;
}

const FEATURED_BUILTIN_IDS = [
  'whatsapp',
  'wechat',
  'instagram',
  'facebook',
  'youtube',
  'tiktok',
  'linkedin',
  'x',
  'telegram',
  'github',
  'discord',
  'spotify',
];

export const LogoEditor: React.FC<LogoEditorProps> = ({ logo, onChange, onLogoActivated }) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const update = (patch: Partial<QrLogoConfig>) => {
    const next = { ...logo, ...patch };
    onChange(next);
    if (patch.enabled && next.source !== 'none') {
      onLogoActivated?.();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
    if (!allowed.includes(file.type)) {
      setUploadError('Unsupported file format. Please upload PNG, JPG, SVG, or WebP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setUploadError('Logo file exceeds 2 MB limit. Please use a smaller image.');
      return;
    }

    try {
      if (file.type === 'image/svg+xml') {
        const text = await file.text();
        const safeSvg = sanitizeSvg(text);
        const dataUrl = svgToDataUrl(safeSvg);
        update({ enabled: true, source: 'upload', dataUrl, builtinId: undefined });
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Failed to read image file.'));
          reader.readAsDataURL(file);
        });
        update({ enabled: true, source: 'upload', dataUrl, builtinId: undefined });
      }
      onLogoActivated?.();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to process uploaded logo.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const builtinPlatforms = SOCIAL_PLATFORMS.filter((p) => FEATURED_BUILTIN_IDS.includes(p.id));

  return (
    <div className="space-y-5">
      {/* Upload & Remove */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500"
        >
          <ImagePlus className="h-4 w-4" />
          {logo.source === 'upload' ? 'Replace Custom Logo' : 'Upload Custom Logo'}
        </button>

        {logo.enabled && logo.source !== 'none' && (
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_LOGO, enabled: false, source: 'none' })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove Logo
          </button>
        )}

        <span className="text-xs text-slate-400">PNG, JPG, SVG (sanitized), WebP · Processed 100% locally</span>
      </div>

      {uploadError && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          {uploadError}
        </div>
      )}

      {/* Built-in Logo Library */}
      <div>
        <label className="mb-2 block text-xs font-medium text-slate-400">Built-in Platform Logos</label>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {builtinPlatforms.map((plat) => {
            const active = logo.enabled && logo.source === 'builtin' && logo.builtinId === plat.id;
            return (
              <button
                key={plat.id}
                type="button"
                onClick={() => {
                  update({
                    enabled: true,
                    source: 'builtin',
                    builtinId: plat.id,
                    dataUrl: undefined,
                  });
                  onLogoActivated?.();
                }}
                className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 text-xs transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-500/20 text-white'
                    : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700'
                }`}
              >
                <img src={svgToDataUrl(plat.svg)} alt={plat.name} className="h-7 w-7 rounded-md" />
                <span className="truncate text-[11px]">{plat.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Logo Customization Controls */}
      {logo.enabled && logo.source !== 'none' && (
        <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
              Logo Appearance & Placement
            </span>
            <button
              type="button"
              onClick={() =>
                update({
                  scale: DEFAULT_LOGO.scale,
                  offsetX: 0,
                  offsetY: 0,
                  padding: DEFAULT_LOGO.padding,
                  borderWidth: DEFAULT_LOGO.borderWidth,
                })
              }
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
            >
              <RotateCcw className="h-3 w-3" /> Center & Reset
            </button>
          </div>

          {/* Size & Padding */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-400">
                <span>Logo Size</span>
                <span className={logo.scale > 0.25 ? 'font-semibold text-amber-400' : 'text-slate-200'}>
                  {Math.round(logo.scale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.32}
                step={0.01}
                value={logo.scale}
                onChange={(e) => update({ scale: parseFloat(e.target.value) })}
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-400">
                <span>Padding</span>
                <span className="text-slate-200">{logo.padding}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                step={1}
                value={logo.padding}
                onChange={(e) => update({ padding: parseInt(e.target.value, 10) })}
                className="w-full accent-indigo-500"
              />
            </div>
          </div>

          {/* Position Offsets */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-400">
                <span>Horizontal Offset</span>
                <span className="text-slate-200">{Math.round(logo.offsetX * 100)}%</span>
              </div>
              <input
                type="range"
                min={-0.18}
                max={0.18}
                step={0.01}
                value={logo.offsetX}
                onChange={(e) => update({ offsetX: parseFloat(e.target.value) })}
                className="w-full accent-indigo-500"
              />
            </div>
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-400">
                <span>Vertical Offset</span>
                <span className="text-slate-200">{Math.round(logo.offsetY * 100)}%</span>
              </div>
              <input
                type="range"
                min={-0.18}
                max={0.18}
                step={0.01}
                value={logo.offsetY}
                onChange={(e) => update({ offsetY: parseFloat(e.target.value) })}
                className="w-full accent-indigo-500"
              />
            </div>
          </div>

          {/* Shape & Background */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs text-slate-400">Logo Frame Shape</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['square', 'rounded', 'circle'] as LogoShape[]).map((shape) => (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => update({ shape })}
                    className={`rounded-lg border px-2 py-1.5 text-xs capitalize transition ${
                      logo.shape === shape
                        ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    {shape}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-slate-400">Logo Background</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['transparent', 'white', 'custom'] as LogoBgType[]).map((bgType) => (
                  <button
                    key={bgType}
                    type="button"
                    onClick={() => update({ bgType })}
                    className={`rounded-lg border px-2 py-1.5 text-xs capitalize transition ${
                      logo.bgType === bgType
                        ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    {bgType}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Custom Background Color & Border */}
          <div className="grid gap-4 sm:grid-cols-3">
            {logo.bgType === 'custom' && (
              <div>
                <label className="mb-1 block text-xs text-slate-400">Bg Color</label>
                <input
                  type="color"
                  value={logo.bgColor}
                  onChange={(e) => update({ bgColor: e.target.value })}
                  className="h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1"
                />
              </div>
            )}
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-400">
                <span>Border Width</span>
                <span>{logo.borderWidth}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={logo.borderWidth}
                onChange={(e) => update({ borderWidth: parseInt(e.target.value, 10) })}
                className="w-full accent-indigo-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Border Color</label>
              <input
                type="color"
                value={logo.borderColor}
                onChange={(e) => update({ borderColor: e.target.value })}
                className="h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
