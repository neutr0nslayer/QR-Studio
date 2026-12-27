import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Link2,
  Radio,
  Send,
  UploadCloud,
} from 'lucide-react';

interface BeamConfig {
  port: number;
  maxFileSizeMB: number;
  fileTtlMinutes: number;
  publicUrl: string;
}

interface TransferItem {
  id: string;
  name: string;
  size: number;
  expiresAt: number;
  downloadPageUrl: string;
  directDownloadUrl: string;
  qrDataUrl?: string;
}

interface ShortLinkItem {
  code: string;
  originalUrl: string;
  shortUrl: string;
  expiresAt: number;
  clicks: number;
  qrDataUrl?: string;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return 'Expired';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const BeamDropPage: React.FC = () => {
  const [tab, setTab] = useState<'files' | 'links'>('files');
  const [connected, setConnected] = useState(false);
  const [config, setConfig] = useState<BeamConfig>({
    port: 3055,
    maxFileSizeMB: 150,
    fileTtlMinutes: 60,
    publicUrl: window.location.origin,
  });

  // File transfer state
  const [dragActive, setDragActive] = useState(false);
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [activeTransfer, setActiveTransfer] = useState<TransferItem | null>(null);
  const [fileHistory, setFileHistory] = useState<TransferItem[]>([]);

  // Shortener state
  const [longUrl, setLongUrl] = useState('');
  const [customAlias, setCustomAlias] = useState('');
  const [ttlMinutes, setTtlMinutes] = useState(60);
  const [shortening, setShortening] = useState(false);
  const [activeLink, setActiveLink] = useState<ShortLinkItem | null>(null);
  const [linkHistory, setLinkHistory] = useState<ShortLinkItem[]>([]);

  // Shared UI feedback & countdown tick
  const [now, setNow] = useState(() => Date.now());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2600);
  };

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    fetch('/api/config')
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as BeamConfig;
        setConfig(data);
        setConnected(true);
      })
      .catch(() => setConnected(false));

    try {
      const fh = JSON.parse(localStorage.getItem('beamdrop_history') || '[]') as TransferItem[];
      setFileHistory(fh.filter((h) => h.expiresAt > Date.now()));
    } catch {
      // ignore
    }
    try {
      const lh = JSON.parse(localStorage.getItem('beamdrop_links_history') || '[]') as ShortLinkItem[];
      setLinkHistory(lh.filter((h) => !h.expiresAt || h.expiresAt > Date.now()));
    } catch {
      // ignore
    }
  }, []);

  const persistFileHistory = (items: TransferItem[]) => {
    const valid = items.filter((h) => h.expiresAt > Date.now()).slice(0, 6);
    setFileHistory(valid);
    localStorage.setItem('beamdrop_history', JSON.stringify(valid));
  };

  const persistLinkHistory = (items: ShortLinkItem[]) => {
    const valid = items.filter((h) => !h.expiresAt || h.expiresAt > Date.now()).slice(0, 6);
    setLinkHistory(valid);
    localStorage.setItem('beamdrop_links_history', JSON.stringify(valid));
  };

  const handleStageFile = (file: File | undefined) => {
    setErrorMsg(null);
    if (!file) return;
    if (file.size > config.maxFileSizeMB * 1024 * 1024) {
      setErrorMsg(`File exceeds maximum limit of ${config.maxFileSizeMB} MB.`);
      return;
    }
    setStagedFile(file);
  };

  const handleStartUpload = () => {
    if (!stagedFile) return;
    if (!connected) {
      setErrorMsg('BeamDrop server is not reachable. Start the stack with `docker compose up --build -d`.');
      return;
    }

    setErrorMsg(null);
    setUploading(true);
    setUploadPct(0);

    const formData = new FormData();
    formData.append('file', stagedFile);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload', true);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        setUploadPct(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      setUploading(false);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as { success?: boolean; file?: TransferItem; error?: string };
          if (data.success && data.file) {
            setActiveTransfer(data.file);
            setStagedFile(null);
            persistFileHistory([data.file, ...fileHistory.filter((h) => h.id !== data.file!.id)]);
            flash('Transfer ready! Scan the QR code to download.');
            return;
          }
          setErrorMsg(data.error || 'Upload failed.');
        } catch {
          setErrorMsg('Invalid server response.');
        }
      } else {
        try {
          const err = JSON.parse(xhr.responseText) as { error?: string };
          setErrorMsg(err.error || `Upload failed (${xhr.status}).`);
        } catch {
          setErrorMsg(`Upload failed (${xhr.status}).`);
        }
      }
    };

    xhr.onerror = () => {
      setUploading(false);
      setErrorMsg('Network error while uploading file.');
    };

    xhr.send(formData);
  };

  const handleBurnFile = async (id: string) => {
    if (!window.confirm('Permanently delete this file from the server now?')) return;
    try {
      const res = await fetch(`/api/file/${id}`, { method: 'DELETE' });
      if (res.ok) {
        persistFileHistory(fileHistory.filter((h) => h.id !== id));
        if (activeTransfer?.id === id) setActiveTransfer(null);
        flash('File burned and permanently deleted.');
      } else {
        setErrorMsg('Failed to burn file.');
      }
    } catch {
      setErrorMsg('Error communicating with BeamDrop server.');
    }
  };

  const handleShorten = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!connected) {
      setErrorMsg('BeamDrop server is not reachable. Start the stack with `docker compose up --build -d`.');
      return;
    }
    if (!longUrl.trim()) {
      setErrorMsg('Please enter a destination URL.');
      return;
    }

    setShortening(true);
    try {
      const res = await fetch('/api/shorten', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: longUrl.trim(),
          customCode: customAlias.trim(),
          ttlMinutes,
        }),
      });
      const data = (await res.json()) as { success?: boolean; link?: ShortLinkItem; error?: string };
      if (res.ok && data.success && data.link) {
        setActiveLink(data.link);
        setLongUrl('');
        setCustomAlias('');
        persistLinkHistory([data.link, ...linkHistory.filter((l) => l.code !== data.link!.code)]);
        flash('Short link & QR code generated!');
      } else {
        setErrorMsg(data.error || 'Failed to shorten URL.');
      }
    } catch {
      setErrorMsg('Network error while shortening URL.');
    } finally {
      setShortening(false);
    }
  };

  const handleBurnLink = async (code: string) => {
    if (!window.confirm('Permanently burn and delete this short link?')) return;
    try {
      const res = await fetch(`/api/link/${code}`, { method: 'DELETE' });
      if (res.ok) {
        persistLinkHistory(linkHistory.filter((l) => l.code !== code));
        if (activeLink?.code === code) setActiveLink(null);
        flash('Short link permanently burned.');
      } else {
        setErrorMsg('Failed to burn link.');
      }
    } catch {
      setErrorMsg('Error communicating with BeamDrop server.');
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash(`${label} copied!`);
    } catch {
      setErrorMsg('Clipboard access denied.');
    }
  };

  const saveDataUrlPng = (src: string, filename: string) => {
    const a = document.createElement('a');
    a.href = src;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const inputCls =
    'w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-400">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">BeamDrop — Ephemeral QR Transfer &amp; Shortener</h2>
              <p className="text-xs text-slate-400">
                Drop files up to {config.maxFileSizeMB} MB or shorten URLs with instant QR codes &amp; auto self-destruction.
              </p>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              connected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            {connected ? 'BeamDrop Server Online' : 'Offline — Run Docker Compose for Live Transfers'}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-950/80 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('files');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'files' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Send className="h-3.5 w-3.5" /> File Transfer (QR)
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('links');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === 'links' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" /> Link Shortener (QR)
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {/* TAB 1: FILE TRANSFER */}
      {tab === 'files' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            {!activeTransfer ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
                {!stagedFile && !uploading && (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      handleStageFile(e.dataTransfer.files?.[0]);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition ${
                      dragActive
                        ? 'border-cyan-400 bg-cyan-500/10'
                        : 'border-slate-700 bg-slate-950/60 hover:border-slate-600'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      onChange={(e) => {
                        handleStageFile(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                    <UploadCloud className="mx-auto mb-3 h-11 w-11 text-cyan-400" />
                    <p className="text-sm font-semibold text-white">
                      Drop any file here, or click to browse
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Up to {config.maxFileSizeMB} MB · Auto-deletes after {config.fileTtlMinutes} minutes
                    </p>
                  </div>
                )}

                {stagedFile && !uploading && (
                  <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white">{stagedFile.name}</div>
                        <div className="text-xs text-slate-400">
                          {formatBytes(stagedFile.size)} · {stagedFile.type || 'Binary File'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStagedFile(null)}
                        className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                      >
                        Change
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleStartUpload}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 py-3 text-sm font-semibold text-white hover:bg-cyan-500"
                    >
                      <Send className="h-4 w-4" /> Beam File &amp; Generate QR
                    </button>
                  </div>
                )}

                {uploading && (
                  <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-5">
                    <div className="flex justify-between text-xs text-slate-300">
                      <span>Uploading {stagedFile?.name}...</span>
                      <span className="font-semibold text-cyan-300">{uploadPct}%</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-cyan-500 transition-all"
                        style={{ width: `${uploadPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-white">{activeTransfer.name}</h3>
                    <p className="text-xs text-slate-400">{formatBytes(activeTransfer.size)}</p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
                    <Clock className="h-3.5 w-3.5" />
                    {formatCountdown(activeTransfer.expiresAt - now)}
                  </div>
                </div>

                <div className="flex justify-center rounded-xl border border-slate-800 bg-white p-4">
                  <img
                    src={
                      activeTransfer.qrDataUrl ||
                      `/api/qr?text=${encodeURIComponent(activeTransfer.downloadPageUrl)}`
                    }
                    alt="BeamDrop Transfer QR"
                    className="h-56 w-56"
                  />
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={activeTransfer.downloadPageUrl}
                    className={`${inputCls} font-mono text-xs`}
                  />
                  <button
                    type="button"
                    onClick={() => copyText(activeTransfer.downloadPageUrl, 'Download link')}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-cyan-600 px-4 text-xs font-semibold text-white hover:bg-cyan-500"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <a
                    href={activeTransfer.directDownloadUrl}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      saveDataUrlPng(
                        activeTransfer.qrDataUrl ||
                          `/api/qr?text=${encodeURIComponent(activeTransfer.downloadPageUrl)}`,
                        `beamdrop-qr-${activeTransfer.name}.png`
                      )
                    }
                    className="rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Save QR
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTransfer(null)}
                    className="rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Send Another
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBurnFile(activeTransfer.id)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                  >
                    <Flame className="h-3.5 w-3.5" /> Burn Now
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right: Recent Transfers */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
                Active Session Transfers
              </h3>
              {fileHistory.filter((h) => h.expiresAt > now).length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No active file transfers yet. Uploaded files appear here until they expire or are burned.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {fileHistory
                    .filter((h) => h.expiresAt > now)
                    .map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-slate-200">{item.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {formatBytes(item.size)} · {formatCountdown(item.expiresAt - now)}
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActiveTransfer(item)}
                            className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-slate-700"
                          >
                            QR
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBurnFile(item.id)}
                            className="rounded-lg bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
                            title="Burn file"
                          >
                            <Flame className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LINK SHORTENER */}
      {tab === 'links' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            {!activeLink ? (
              <form
                onSubmit={handleShorten}
                className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
              >
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Destination URL</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={longUrl}
                      onChange={(e) => setLongUrl(e.target.value)}
                      placeholder="https://example.com/very/long/url"
                      className={inputCls}
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const txt = await navigator.clipboard.readText();
                          if (txt) setLongUrl(txt.trim());
                        } catch {
                          // ignore
                        }
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs text-slate-200 hover:bg-slate-700"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5" /> Paste
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      Custom Alias (Optional)
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-700/80 bg-slate-950/80 pl-3">
                      <span className="text-xs text-slate-500">/s/</span>
                      <input
                        type="text"
                        value={customAlias}
                        onChange={(e) => setCustomAlias(e.target.value)}
                        placeholder="my-link"
                        className="w-full bg-transparent px-2 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Auto-Expire After</label>
                    <select
                      value={ttlMinutes}
                      onChange={(e) => setTtlMinutes(parseInt(e.target.value, 10))}
                      className={inputCls}
                    >
                      <option value={15}>15 minutes</option>
                      <option value={60}>1 hour</option>
                      <option value={360}>6 hours</option>
                      <option value={1440}>24 hours</option>
                      <option value={10080}>7 days</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={shortening}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 py-3 text-sm font-semibold text-white hover:bg-cyan-500 disabled:opacity-40"
                >
                  <Link2 className="h-4 w-4" />
                  {shortening ? 'Shortening...' : 'Shorten URL & Generate QR'}
                </button>
              </form>
            ) : (
              <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-cyan-300">/s/{activeLink.code}</h3>
                    <p className="truncate text-xs text-slate-400">{activeLink.originalUrl}</p>
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
                    <Clock className="h-3.5 w-3.5" />
                    {formatCountdown(activeLink.expiresAt - now)}
                  </div>
                </div>

                <div className="flex justify-center rounded-xl border border-slate-800 bg-white p-4">
                  <img
                    src={
                      activeLink.qrDataUrl ||
                      `/api/qr?text=${encodeURIComponent(activeLink.shortUrl)}`
                    }
                    alt="Short Link QR"
                    className="h-56 w-56"
                  />
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    readOnly
                    value={activeLink.shortUrl}
                    className={`${inputCls} font-mono text-xs`}
                  />
                  <button
                    type="button"
                    onClick={() => copyText(activeLink.shortUrl, 'Short link')}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-cyan-600 px-4 text-xs font-semibold text-white hover:bg-cyan-500"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <a
                    href={activeLink.shortUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Open
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      saveDataUrlPng(
                        activeLink.qrDataUrl ||
                          `/api/qr?text=${encodeURIComponent(activeLink.shortUrl)}`,
                        `beamdrop-link-${activeLink.code}.png`
                      )
                    }
                    className="rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Save QR
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveLink(null)}
                    className="rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    Shorten Another
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBurnLink(activeLink.code)}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                  >
                    <Flame className="h-3.5 w-3.5" /> Burn Link
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
                Active Short Links
              </h3>
              {linkHistory.filter((l) => !l.expiresAt || l.expiresAt > now).length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No active short links yet. Created links appear here with live countdowns.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {linkHistory
                    .filter((l) => !l.expiresAt || l.expiresAt > now)
                    .map((item) => (
                      <div
                        key={item.code}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-cyan-300">
                            /s/{item.code}
                          </div>
                          <div className="truncate text-[11px] text-slate-400">
                            {item.originalUrl}
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActiveLink(item)}
                            className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-slate-700"
                          >
                            QR
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBurnLink(item.code)}
                            className="rounded-lg bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
                            title="Burn link"
                          >
                            <Flame className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
