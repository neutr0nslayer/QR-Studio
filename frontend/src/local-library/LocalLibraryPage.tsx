import React, { useMemo, useState } from 'react';
import {
  CopyPlus,
  Download,
  FolderOpen,
  Pencil,
  QrCode,
  Search,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import type { SavedRecord } from '../types';
import { exportBundleJson, exportSingleRecordJson } from '../lib/configSchema';
import { triggerDownload } from '../lib/qrRenderer';

interface LocalLibraryPageProps {
  records: SavedRecord[];
  onLoadRecord: (record: SavedRecord) => void;
  onDuplicateRecord: (record: SavedRecord) => void;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
}

export const LocalLibraryPage: React.FC<LocalLibraryPageProps> = ({
  records,
  onLoadRecord,
  onDuplicateRecord,
  onDeleteRecord,
  onClearAll,
}) => {
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'qr_config' | 'social_profile'>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      if (filterType !== 'all' && r.type !== filterType) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        (r.qr?.encodedContent ?? '').toLowerCase().includes(q) ||
        (r.profile?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [records, query, filterType]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleExportSelected = () => {
    const chosen =
      selectedIds.size > 0 ? records.filter((r) => selectedIds.has(r.id)) : filtered;
    if (chosen.length === 0) return;
    const json =
      chosen.length === 1 ? exportSingleRecordJson(chosen[0]) : exportBundleJson(chosen);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    triggerDownload(blob, chosen.length === 1 ? `${chosen[0].name}.json` : 'qr-studio-bundle.json');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <FolderOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">Saved Local Library (IndexedDB)</h2>
              <p className="text-xs text-slate-400">
                Stored strictly inside your browser. Zero cloud sync. Export JSON backups anytime.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportSelected}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              {selectedIds.size > 0
                ? `Export Selected (${selectedIds.size})`
                : `Export All (${filtered.length})`}
            </button>
            {records.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Delete all locally saved QR codes and social profiles?')) {
                    onClearAll();
                    setSelectedIds(new Set());
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear All
              </button>
            )}
          </div>
        </div>

        {/* Search & Filter */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search saved QR codes or profiles..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pr-3 pl-9 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex gap-1.5 rounded-xl bg-slate-950 p-1">
            {[
              { id: 'all', label: 'All' },
              { id: 'qr_config', label: 'QR Codes' },
              { id: 'social_profile', label: 'Social Profiles' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterType(f.id as 'all' | 'qr_config' | 'social_profile')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  filterType === f.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Records Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
          <FolderOpen className="mx-auto mb-3 h-10 w-10 text-slate-600" />
          <p className="text-sm font-medium text-slate-300">No saved configurations found</p>
          <p className="mt-1 text-xs text-slate-500">
            Save any QR code or social profile locally, or import a JSON backup.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((rec) => (
            <div
              key={rec.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-4 transition hover:border-slate-700"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(rec.id)}
                      onChange={() => toggleSelect(rec.id)}
                      className="h-4 w-4 accent-indigo-500"
                    />
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                        rec.type === 'social_profile'
                          ? 'bg-fuchsia-500/20 text-fuchsia-400'
                          : 'bg-indigo-500/20 text-indigo-400'
                      }`}
                    >
                      {rec.type === 'social_profile' ? (
                        <UserCircle2 className="h-5 w-5" />
                      ) : (
                        <QrCode className="h-5 w-5" />
                      )}
                    </div>
                  </label>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300 uppercase">
                    {rec.type === 'social_profile' ? 'Profile' : rec.qr?.qrType ?? 'QR'}
                  </span>
                </div>

                <h3 className="mt-3 truncate text-sm font-semibold text-white">{rec.name}</h3>
                <p className="mt-1 truncate font-mono text-xs text-slate-400">
                  {rec.type === 'social_profile'
                    ? `${rec.profile?.links.length ?? 0} links · ${rec.profile?.bio || 'No bio'}`
                    : rec.qr?.encodedContent || 'Empty payload'}
                </p>
                <p className="mt-2 text-[11px] text-slate-500">
                  Updated {new Date(rec.updatedAt).toLocaleString()}
                </p>
              </div>

              <div className="mt-4 flex items-center gap-1.5 border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => onLoadRecord(rec)}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-indigo-600/90 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  <Pencil className="h-3.5 w-3.5" /> Open / Edit
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateRecord(rec)}
                  title="Duplicate"
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                >
                  <CopyPlus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([exportSingleRecordJson(rec)], {
                      type: 'application/json;charset=utf-8',
                    });
                    triggerDownload(blob, `${rec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`);
                  }}
                  title="Export JSON"
                  className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteRecord(rec.id)}
                  title="Delete"
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
