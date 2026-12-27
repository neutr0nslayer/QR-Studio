import React from 'react';
import {
  Cpu,
  FileJson,
  FolderOpen,
  Image as ImageIcon,
  Lock,
  QrCode,
  Radio,
  ScanLine,
  Settings,
  Share2,
  ShieldCheck,
  UserCircle2,
  WifiOff,
} from 'lucide-react';
import type { ModuleRoute, SessionStats } from '../types';

interface DashboardPageProps {
  stats: SessionStats;
  savedCount: number;
  engineMode: 'rust-wasm' | 'local-ts';
  onNavigate: (route: ModuleRoute) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  stats,
  savedCount,
  engineMode,
  onNavigate,
}) => {
  const modules: {
    route: ModuleRoute;
    title: string;
    desc: string;
    icon: React.ReactNode;
    accent: string;
  }[] = [
    {
      route: 'qr',
      title: 'Standard QR Generator',
      desc: 'URLs, Wi-Fi, vCard, Email, SMS, Phone, Geo & custom center logos.',
      icon: <QrCode className="h-5 w-5" />,
      accent: 'bg-indigo-500/20 text-indigo-400',
    },
    {
      route: 'social',
      title: 'Social Media QR',
      desc: '18 platforms (incl. WhatsApp & WeChat) plus Custom option with icons.',
      icon: <Share2 className="h-5 w-5" />,
      accent: 'bg-violet-500/20 text-violet-400',
    },
    {
      route: 'profile',
      title: 'Social Profile',
      desc: 'Design a custom link-in-bio page & export self-contained HTML or JSON.',
      icon: <UserCircle2 className="h-5 w-5" />,
      accent: 'bg-fuchsia-500/20 text-fuchsia-400',
    },
    {
      route: 'resizer',
      title: 'Image Resizer',
      desc: 'Batch resize, set max KB size, convert formats & download ZIP archives.',
      icon: <ImageIcon className="h-5 w-5" />,
      accent: 'bg-teal-500/20 text-teal-400',
    },
    {
      route: 'scanner',
      title: 'Document Scanner',
      desc: 'Multi-camera capture, auto corner detection, deskew & PDF export.',
      icon: <ScanLine className="h-5 w-5" />,
      accent: 'bg-sky-500/20 text-sky-400',
    },
    {
      route: 'beamdrop',
      title: 'BeamDrop',
      desc: 'Ephemeral 150 MB QR file transfer & link shortener with instant burn.',
      icon: <Radio className="h-5 w-5" />,
      accent: 'bg-cyan-500/20 text-cyan-400',
    },
    {
      route: 'library',
      title: 'Saved Local Library',
      desc: 'Manage IndexedDB configurations locally with search & multi-export.',
      icon: <FolderOpen className="h-5 w-5" />,
      accent: 'bg-amber-500/20 text-amber-400',
    },
    {
      route: 'json',
      title: 'JSON Import & Export',
      desc: 'Schema v1.0 portable backups and instant restoration without accounts.',
      icon: <FileJson className="h-5 w-5" />,
      accent: 'bg-cyan-500/20 text-cyan-400',
    },
    {
      route: 'settings',
      title: 'Application Settings',
      desc: 'Export defaults, scanability alerts, and one-click local data wipe.',
      icon: <Settings className="h-5 w-5" />,
      accent: 'bg-slate-500/20 text-slate-300',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/70 p-6 sm:p-8">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Privacy-First · Zero Login · 100% Local Processing
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            QR Code Generator & Social Profile Studio
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            Generate customizable QR codes with centre logos, WhatsApp links, 17 social platforms, and
            standalone HTML link-in-bio pages — directly in your browser with Rust + WebAssembly.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('qr')}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-500"
            >
              Create QR Code
            </button>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="rounded-xl border border-slate-700 bg-slate-800/80 px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              Build Social Profile
            </button>
          </div>
        </div>
      </div>

      {/* Local Session Stats (No Tracking) */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'QR Codes (Session)', value: stats.qrGenerated },
          { label: 'Locally Saved Configs', value: savedCount },
          { label: 'Social Profiles Created', value: stats.profilesCreated },
          { label: 'Documents Scanned', value: stats.documentsScanned },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="text-2xl font-bold text-white">{s.value}</div>
            <div className="mt-1 text-xs text-slate-400">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Module Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {modules.map((m) => (
          <button
            key={m.route}
            type="button"
            onClick={() => onNavigate(m.route)}
            className="group flex flex-col items-start rounded-2xl border border-slate-800 bg-slate-900/70 p-5 text-left transition hover:-translate-y-0.5 hover:border-indigo-500/50 hover:bg-slate-900"
          >
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${m.accent}`}>
              {m.icon}
            </div>
            <h3 className="mt-4 text-sm font-semibold text-white group-hover:text-indigo-300">
              {m.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">{m.desc}</p>
          </button>
        ))}
      </div>

      {/* Privacy & Runtime Guarantees */}
      <div className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 sm:grid-cols-3">
        <div className="flex items-start gap-3">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <div>
            <div className="text-xs font-semibold text-slate-200">No Accounts or Cloud DB</div>
            <p className="mt-0.5 text-xs text-slate-400">
              Your QR payloads, logos, and profiles never leave your device.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Cpu className="mt-0.5 h-5 w-5 shrink-0 text-indigo-400" />
          <div>
            <div className="text-xs font-semibold text-slate-200">
              Active Engine: {engineMode === 'rust-wasm' ? 'Rust + WebAssembly' : 'Local Browser Engine'}
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Docker builds compile the Rust engine to WASM automatically.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-cyan-400" />
          <div>
            <div className="text-xs font-semibold text-slate-200">Offline PWA Ready</div>
            <p className="mt-0.5 text-xs text-slate-400">
              Installable progressive web app with local service-worker caching.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
