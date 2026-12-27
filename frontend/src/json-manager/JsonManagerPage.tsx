import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileJson, Upload } from 'lucide-react';
import type { SavedRecord } from '../types';
import { exportBundleJson, validateAndParseConfigJson } from '../lib/configSchema';
import { triggerDownload } from '../lib/qrRenderer';

interface JsonManagerPageProps {
  records: SavedRecord[];
  onImportRecords: (imported: SavedRecord[], openFirst: boolean) => void;
}

const SAMPLE_JSON = `{
  "version": "1.0",
  "type": "social_profile",
  "profile": {
    "name": "My Business",
    "bio": "Welcome to our privacy-first business hub",
    "links": [
      { "platform": "instagram", "title": "Instagram", "url": "https://instagram.com/example" },
      { "platform": "whatsapp", "title": "WhatsApp", "url": "https://wa.me/8801000000000" },
      { "platform": "youtube", "title": "YouTube", "url": "https://youtube.com/@example" }
    ]
  },
  "design": {
    "foreground": "#000000",
    "background": "#FFFFFF",
    "logo_position": "center",
    "error_correction": "H"
  }
}`;

export const JsonManagerPage: React.FC<JsonManagerPageProps> = ({
  records,
  onImportRecords,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [rawJson, setRawJson] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const processJson = (text: string, openFirst: boolean) => {
    setErrors([]);
    setWarnings([]);
    setSuccessMsg(null);
    const res = validateAndParseConfigJson(text);
    if (!res.ok) {
      setErrors(res.errors);
      setWarnings(res.warnings);
      return;
    }
    setWarnings(res.warnings);
    onImportRecords(res.records, openFirst);
    setSuccessMsg(`Imported ${res.records.length} configuration(s) into your local library.`);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json')) {
      setErrors(['Please select a .json file.']);
      return;
    }
    const text = await file.text();
    setRawJson(text);
    processJson(text, true);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleExportAll = () => {
    if (records.length === 0) return;
    const json = exportBundleJson(records);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    triggerDownload(blob, `qr-studio-backup-${new Date().toISOString().slice(0, 10)}.json`);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-7">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-400">
              <FileJson className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">JSON Import & Export (Schema v1.0)</h2>
              <p className="text-xs text-slate-400">
                Portable configurations without accounts. Strict schema validation & script sanitization.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              <Upload className="h-4 w-4" /> Upload JSON File
            </button>
            <button
              type="button"
              onClick={() => setRawJson(SAMPLE_JSON)}
              className="rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              Load Sample v1.0 JSON
            </button>
          </div>

          <div className="mt-4">
            <label className="mb-1.5 block text-xs text-slate-400">Or Paste Configuration JSON</label>
            <textarea
              rows={11}
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              placeholder='{ "version": "1.0", "type": "qr_config", ... }'
              className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3.5 font-mono text-xs text-slate-200 placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!rawJson.trim()}
              onClick={() => processJson(rawJson, true)}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-40"
            >
              Validate, Import & Open
            </button>
            <button
              type="button"
              disabled={!rawJson.trim()}
              onClick={() => processJson(rawJson, false)}
              className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
            >
              Import to Library Only
            </button>
          </div>

          {errors.length > 0 && (
            <div className="mt-4 space-y-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
              {errors.map((err, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}

          {warnings.length > 0 && (
            <div className="mt-3 space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              {warnings.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          )}

          {successMsg && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-sm font-semibold text-white">Export Local Backup Bundle</h3>
          <p className="mt-1 text-xs text-slate-400">
            Because data stays in your browser (IndexedDB), clearing browser storage will erase saved
            items. Export a full JSON backup to transfer or safeguard your configurations.
          </p>

          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="text-2xl font-bold text-white">{records.length}</div>
            <div className="text-xs text-slate-400">Configurations ready for bundle export</div>
          </div>

          <button
            type="button"
            disabled={records.length === 0}
            onClick={handleExportAll}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cyan-500 disabled:opacity-40"
          >
            <Download className="h-4 w-4" /> Export All as JSON Bundle
          </button>
        </div>
      </div>
    </div>
  );
};
