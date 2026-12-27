import React from 'react';
import { Settings as SettingsIcon, ShieldAlert, Trash2 } from 'lucide-react';
import type { AppSettings } from '../types';

interface SettingsPageProps {
  settings: AppSettings;
  savedCount: number;
  onChange: (next: AppSettings) => void;
  onClearAllData: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  savedCount,
  onChange,
  onClearAllData,
}) => {
  const update = (patch: Partial<AppSettings>) => onChange({ ...settings, ...patch });

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-700/50 text-slate-200">
            <SettingsIcon className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">Application Settings</h2>
            <p className="text-xs text-slate-400">
              Stored locally in IndexedDB. Analytics and third-party tracking are permanently disabled.
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Default Export Resolution</label>
              <select
                value={settings.defaultResolution}
                onChange={(e) => update({ defaultResolution: parseInt(e.target.value, 10) })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              >
                <option value={512}>512 × 512 px</option>
                <option value={1024}>1024 × 1024 px</option>
                <option value={2048}>2048 × 2048 px</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Default Export Format</label>
              <select
                value={settings.defaultFormat}
                onChange={(e) =>
                  update({ defaultFormat: e.target.value as AppSettings['defaultFormat'] })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              >
                <option value="png">PNG</option>
                <option value="jpg">JPG</option>
                <option value="svg">SVG</option>
                <option value="pdf">PDF</option>
              </select>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div>
              <div className="text-sm font-medium text-slate-200">
                Auto-switch to Error Correction Level H with Logo
              </div>
              <div className="text-xs text-slate-400">
                Improves QR scan reliability when a centre logo is added (30% data recovery).
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoHighEcWithLogo}
              onChange={(e) => update({ autoHighEcWithLogo: e.target.checked })}
              className="h-4 w-4 accent-indigo-500"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div>
              <div className="text-sm font-medium text-slate-200">Show Scanability Warnings</div>
              <div className="text-xs text-slate-400">
                Warn on low contrast, inverted colors, small quiet zones, or oversized logos.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.showScanabilityWarnings}
              onChange={(e) => update({ showScanabilityWarnings: e.target.checked })}
              className="h-4 w-4 accent-indigo-500"
            />
          </label>
        </div>
      </div>

      {/* Danger Zone: Clear Local Data */}
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-rose-200">Clear All Locally Saved Data</h3>
            <p className="mt-1 text-xs text-rose-200/75">
              Permanently deletes all {savedCount} saved QR configurations, social profiles, and custom
              settings from this browser&apos;s IndexedDB. Export a JSON backup first if needed.
            </p>
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Permanently erase all locally saved data in this browser?')) {
                  onClearAllData();
                }
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
            >
              <Trash2 className="h-3.5 w-3.5" /> Wipe All Local Data
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
