import React from 'react';
import { RotateCcw } from 'lucide-react';
import type { EcLevel, QrDesignConfig, QrEyeStyle, QrPattern } from '../types';
import { DEFAULT_DESIGN } from '../types';

interface DesignCustomizerProps {
  design: QrDesignConfig;
  onChange: (next: QrDesignConfig) => void;
}

export const DesignCustomizer: React.FC<DesignCustomizerProps> = ({ design, onChange }) => {
  const update = (patch: Partial<QrDesignConfig>) => onChange({ ...design, ...patch });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
          Colors, Patterns & Eyes
        </span>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_DESIGN, size: design.size })}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 transition hover:bg-slate-800"
        >
          <RotateCcw className="h-3 w-3" /> Reset Design
        </button>
      </div>

      {/* Colors */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs text-slate-400">Foreground</label>
          <input
            type="color"
            value={design.foreground}
            onChange={(e) =>
              update({
                foreground: e.target.value,
                eyeFrameColor:
                  design.eyeFrameColor === design.foreground ? e.target.value : design.eyeFrameColor,
                eyeBallColor:
                  design.eyeBallColor === design.foreground ? e.target.value : design.eyeBallColor,
              })
            }
            className="h-10 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-400">Background</label>
          <input
            type="color"
            value={design.background}
            onChange={(e) => update({ background: e.target.value })}
            className="h-10 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-400">Eye Frame</label>
          <input
            type="color"
            value={design.eyeFrameColor}
            onChange={(e) => update({ eyeFrameColor: e.target.value })}
            className="h-10 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-slate-400">Eye Center</label>
          <input
            type="color"
            value={design.eyeBallColor}
            onChange={(e) => update({ eyeBallColor: e.target.value })}
            className="h-10 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1"
          />
        </div>
      </div>

      {/* Gradient Toggle */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
        <div className="flex items-center justify-between">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-200">
            <input
              type="checkbox"
              checked={design.useGradient}
              onChange={(e) => update({ useGradient: e.target.checked })}
              className="h-4 w-4 rounded border-slate-700 accent-indigo-500"
            />
            Enable Foreground Gradient
          </label>
          {design.useGradient && (
            <div className="flex items-center gap-2">
              <select
                value={design.gradientType}
                onChange={(e) =>
                  update({ gradientType: e.target.value as QrDesignConfig['gradientType'] })
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200"
              >
                <option value="linear">Linear</option>
                <option value="radial">Radial</option>
              </select>
              <input
                type="color"
                value={design.gradientColor}
                onChange={(e) => update({ gradientColor: e.target.value })}
                className="h-7 w-12 cursor-pointer rounded border border-slate-700 bg-slate-900"
              />
            </div>
          )}
        </div>
      </div>

      {/* Patterns & Eyes */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs text-slate-400">Module Pattern</label>
          <div className="grid grid-cols-2 gap-1.5">
            {(['square', 'rounded', 'dots', 'diamond'] as QrPattern[]).map((pat) => (
              <button
                key={pat}
                type="button"
                onClick={() => update({ pattern: pat })}
                className={`rounded-lg border px-2.5 py-2 text-xs font-medium capitalize transition ${
                  design.pattern === pat
                    ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700'
                }`}
              >
                {pat}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs text-slate-400">Eye / Marker Style</label>
          <div className="grid grid-cols-3 gap-1.5">
            {(['square', 'rounded', 'circle'] as QrEyeStyle[]).map((style) => (
              <button
                key={style}
                type="button"
                onClick={() => update({ eyeStyle: style })}
                className={`rounded-lg border px-2 py-2 text-xs font-medium capitalize transition ${
                  design.eyeStyle === style
                    ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700'
                }`}
              >
                {style}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Quiet Zone & Error Correction */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <div className="mb-1 flex justify-between text-xs text-slate-400">
            <span>Quiet Zone (Margin)</span>
            <span className="text-slate-200">{design.margin} modules</span>
          </div>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={design.margin}
            onChange={(e) => update({ margin: parseInt(e.target.value, 10) })}
            className="w-full accent-indigo-500"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs text-slate-400">Error Correction Level</label>
          <div className="grid grid-cols-4 gap-1.5">
            {([
              { id: 'L', pct: '7%' },
              { id: 'M', pct: '15%' },
              { id: 'Q', pct: '25%' },
              { id: 'H', pct: '30%' },
            ] as { id: EcLevel; pct: string }[]).map((ec) => (
              <button
                key={ec.id}
                type="button"
                onClick={() => update({ errorCorrection: ec.id })}
                className={`rounded-lg border py-1.5 text-center text-xs transition ${
                  design.errorCorrection === ec.id
                    ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                    : 'border-slate-800 bg-slate-900 text-slate-400'
                }`}
              >
                <div className="font-semibold">{ec.id}</div>
                <div className="text-[10px] opacity-75">{ec.pct}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
