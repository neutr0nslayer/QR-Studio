import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileJson,
  FolderOpen,
  Image as ImageIcon,
  LayoutDashboard,
  Menu,
  QrCode,
  Radio,
  ScanLine,
  Settings,
  Share2,
  ShieldCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  DEFAULT_DESIGN,
  DEFAULT_LOGO,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  type AppSettings,
  type ModuleRoute,
  type QrContentState,
  type QrDesignConfig,
  type QrLogoConfig,
  type SavedRecord,
  type SessionStats,
  type SocialProfileConfig,
} from './types';
import { initQrEngine } from './lib/qrEngine';
import {
  clearAllLocalData,
  deleteRecord,
  listSavedRecords,
  loadSettings,
  persistSettings,
  saveRecord,
} from './lib/db';
import { exportSingleRecordJson } from './lib/configSchema';
import { triggerDownload } from './lib/qrRenderer';
import { DashboardPage } from './dashboard/DashboardPage';
import { QrGeneratorPage } from './qr-generator/QrGeneratorPage';
import { SocialQrPage } from './social-generator/SocialQrPage';
import { SocialProfilePage } from './social-profile/SocialProfilePage';
import { LocalLibraryPage } from './local-library/LocalLibraryPage';
import { JsonManagerPage } from './json-manager/JsonManagerPage';
import { DocumentScannerPage } from './document-scanner/DocumentScannerPage';
import { ImageResizerPage } from './image-resizer/ImageResizerPage';
import { BeamDropPage } from './beamdrop/BeamDropPage';
import { SettingsPage } from './settings/SettingsPage';

interface NavItem {
  id: ModuleRoute;
  label: string;
  icon: React.ReactNode;
}

const QR_NAV_ITEMS: NavItem[] = [
  { id: 'qr', label: 'QR Generator', icon: <QrCode className="h-4 w-4" /> },
  { id: 'social', label: 'Social Media QR', icon: <Share2 className="h-4 w-4" /> },
  { id: 'profile', label: 'Social Profile', icon: <UserCircle2 className="h-4 w-4" /> },
];

const STANDALONE_NAV_ITEMS: NavItem[] = [
  { id: 'resizer', label: 'Image Resizer', icon: <ImageIcon className="h-4 w-4" /> },
  { id: 'scanner', label: 'Document Scanner', icon: <ScanLine className="h-4 w-4" /> },
  { id: 'beamdrop', label: 'BeamDrop', icon: <Radio className="h-4 w-4" /> },
  { id: 'library', label: 'Saved Library', icon: <FolderOpen className="h-4 w-4" /> },
  { id: 'json', label: 'JSON Import/Export', icon: <FileJson className="h-4 w-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
];

const ALL_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
  ...QR_NAV_ITEMS,
  ...STANDALONE_NAV_ITEMS,
];

export default function App() {
  const [route, setRoute] = useState<ModuleRoute>('dashboard');
  const [qrSectionOpen, setQrSectionOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [engineMode, setEngineMode] = useState<'rust-wasm' | 'local-ts'>('local-ts');
  const [toast, setToast] = useState<string | null>(null);

  const [qrState, setQrState] = useState<QrContentState>({
    qrType: 'url',
    fields: { url: 'https://example.com' },
    encodedContent: 'https://example.com',
  });
  const [design, setDesign] = useState<QrDesignConfig>(DEFAULT_DESIGN);
  const [logo, setLogo] = useState<QrLogoConfig>(DEFAULT_LOGO);
  const [profile, setProfile] = useState<SocialProfileConfig>(DEFAULT_PROFILE);
  const [records, setRecords] = useState<SavedRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [stats, setStats] = useState<SessionStats>({
    qrGenerated: 1,
    profilesCreated: 0,
    documentsScanned: 0,
  });

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  useEffect(() => {
    initQrEngine().then(setEngineMode).catch(() => {});
    listSavedRecords().then(setRecords).catch(() => {});
    loadSettings()
      .then((s) => {
        setSettings(s);
        setDesign((prev) => ({ ...prev, size: s.defaultResolution }));
      })
      .catch(() => {});
  }, []);

  const refreshLibrary = async () => {
    const items = await listSavedRecords();
    setRecords(items);
  };

  const handleSaveQr = async (
    name: string,
    overrideContent?: string,
    overrideFields?: Record<string, string>,
    overrideType?: QrContentState['qrType']
  ) => {
    const now = new Date().toISOString();
    const record: SavedRecord = {
      id: crypto.randomUUID(),
      version: '1.0',
      type: 'qr_config',
      name: name.trim() || 'QR Configuration',
      createdAt: now,
      updatedAt: now,
      qr: {
        qrType: overrideType ?? qrState.qrType,
        fields: overrideFields ?? qrState.fields,
        encodedContent: overrideContent ?? qrState.encodedContent,
      },
      design,
      logo,
    };
    await saveRecord(record);
    await refreshLibrary();
    setStats((s) => ({ ...s, qrGenerated: s.qrGenerated + 1 }));
    notify(`Saved "${record.name}" locally in IndexedDB.`);
  };

  const handleExportQrJson = (
    name: string,
    overrideContent?: string,
    overrideFields?: Record<string, string>,
    overrideType?: QrContentState['qrType']
  ) => {
    const now = new Date().toISOString();
    const record: SavedRecord = {
      id: crypto.randomUUID(),
      version: '1.0',
      type: 'qr_config',
      name: name.trim() || 'QR Configuration',
      createdAt: now,
      updatedAt: now,
      qr: {
        qrType: overrideType ?? qrState.qrType,
        fields: overrideFields ?? qrState.fields,
        encodedContent: overrideContent ?? qrState.encodedContent,
      },
      design,
      logo,
    };
    const json = exportSingleRecordJson(record);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    triggerDownload(blob, `${record.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`);
    notify('Exported QR configuration JSON.');
  };

  const handleSaveProfile = async () => {
    const now = new Date().toISOString();
    const record: SavedRecord = {
      id: crypto.randomUUID(),
      version: '1.0',
      type: 'social_profile',
      name: profile.name.trim() || 'Social Profile',
      createdAt: now,
      updatedAt: now,
      design,
      logo,
      profile,
    };
    await saveRecord(record);
    await refreshLibrary();
    setStats((s) => ({ ...s, profilesCreated: s.profilesCreated + 1 }));
    notify(`Saved social profile "${record.name}" locally.`);
  };

  const handleExportProfileJson = () => {
    const now = new Date().toISOString();
    const record: SavedRecord = {
      id: crypto.randomUUID(),
      version: '1.0',
      type: 'social_profile',
      name: profile.name.trim() || 'Social Profile',
      createdAt: now,
      updatedAt: now,
      design,
      logo,
      profile,
    };
    const blob = new Blob([exportSingleRecordJson(record)], {
      type: 'application/json;charset=utf-8',
    });
    triggerDownload(blob, `${record.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-profile.json`);
    notify('Exported social profile JSON.');
  };

  const handleLoadRecord = (rec: SavedRecord) => {
    setDesign(rec.design);
    setLogo(rec.logo);
    if (rec.type === 'social_profile' && rec.profile) {
      setProfile(rec.profile);
      setRoute('profile');
    } else if (rec.qr) {
      setQrState(rec.qr);
      setRoute('qr');
    }
    notify(`Loaded "${rec.name}".`);
  };

  const handleDuplicateRecord = async (rec: SavedRecord) => {
    const now = new Date().toISOString();
    const copy: SavedRecord = {
      ...rec,
      id: crypto.randomUUID(),
      name: `${rec.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    await saveRecord(copy);
    await refreshLibrary();
    notify(`Duplicated "${rec.name}".`);
  };

  const handleDeleteRecord = async (id: string) => {
    await deleteRecord(id);
    await refreshLibrary();
    notify('Configuration deleted from local storage.');
  };

  const handleImportRecords = async (imported: SavedRecord[], openFirst: boolean) => {
    for (const rec of imported) {
      await saveRecord(rec);
    }
    await refreshLibrary();
    if (openFirst && imported[0]) {
      handleLoadRecord(imported[0]);
    }
  };

  const handleSettingsChange = async (next: AppSettings) => {
    setSettings(next);
    setDesign((prev) => ({ ...prev, size: next.defaultResolution }));
    await persistSettings(next);
  };

  const handleClearAll = async () => {
    await clearAllLocalData();
    setRecords([]);
    setSettings(DEFAULT_SETTINGS);
    notify('All locally saved data has been cleared.');
  };

  const go = (next: ModuleRoute) => {
    setRoute(next);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800/80 bg-slate-950/90 p-4 lg:flex">
        <button
          type="button"
          onClick={() => go('dashboard')}
          className="flex items-center gap-3 rounded-xl px-2 py-2 text-left"
        >
          <img src="/icon.svg" alt="QR Studio" className="h-9 w-9 rounded-xl shadow" />
          <div>
            <div className="text-sm font-bold tracking-tight text-white">QR Studio</div>
            <div className="text-[11px] text-slate-400">Privacy-First Platform</div>
          </div>
        </button>

        <nav className="mt-5 flex-1 space-y-1 overflow-y-auto">
          {/* Dashboard */}
          <button
            type="button"
            onClick={() => go('dashboard')}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              route === 'dashboard'
                ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20'
                : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
            }`}
          >
            <LayoutDashboard className="h-4 w-4" />
            Dashboard
          </button>

          {/* Expandable QR Section */}
          <div>
            <button
              type="button"
              onClick={() => setQrSectionOpen((open) => !open)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                route === 'qr' || route === 'social' || route === 'profile'
                  ? 'bg-slate-900 text-indigo-300'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
              }`}
              aria-expanded={qrSectionOpen}
            >
              <span className="flex items-center gap-2.5">
                <QrCode className="h-4 w-4" />
                QR
              </span>
              {qrSectionOpen ? (
                <ChevronDown className="h-4 w-4 opacity-75" />
              ) : (
                <ChevronRight className="h-4 w-4 opacity-75" />
              )}
            </button>

            {qrSectionOpen && (
              <div className="mt-1 ml-3 space-y-1 border-l border-slate-800 pl-2.5">
                {QR_NAV_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                      route === item.id
                        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20'
                        : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Standalone Navigation Items */}
          {STANDALONE_NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => go(item.id)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                route === item.id
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              {item.id === 'library' && records.length > 0 && (
                <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                  {records.length}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            Zero Account · Local Only
          </div>
          <p className="mt-1">
            Engine:{' '}
            <span className="text-indigo-300">
              {engineMode === 'rust-wasm' ? 'Rust + WASM' : 'Local Browser'}
            </span>
          </p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="flex items-center justify-between border-b border-slate-800 bg-slate-950/90 px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="QR Studio" className="h-8 w-8 rounded-lg" />
            <span className="text-sm font-bold text-white">QR Studio</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-lg border border-slate-800 p-2 text-slate-300"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <nav className="grid grid-cols-2 gap-1.5 border-b border-slate-800 bg-slate-900 p-3 lg:hidden">
            {ALL_NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                  route === item.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-950/60 text-slate-300'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>
        )}

        {/* Content Viewport */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">
          {route === 'dashboard' && (
            <DashboardPage
              stats={stats}
              savedCount={records.length}
              engineMode={engineMode}
              onNavigate={go}
            />
          )}

          {route === 'qr' && (
            <QrGeneratorPage
              qrState={qrState}
              design={design}
              logo={logo}
              autoHighEcWithLogo={settings.autoHighEcWithLogo}
              showWarnings={settings.showScanabilityWarnings}
              onQrChange={(next) => {
                setQrState(next);
                if (next.encodedContent && next.encodedContent !== qrState.encodedContent) {
                  setStats((s) => ({ ...s, qrGenerated: s.qrGenerated + 1 }));
                }
              }}
              onDesignChange={setDesign}
              onLogoChange={setLogo}
              onSaveLocal={(name) => handleSaveQr(name)}
              onExportJson={(name) => handleExportQrJson(name)}
            />
          )}

          {route === 'social' && (
            <SocialQrPage
              design={design}
              logo={logo}
              showWarnings={settings.showScanabilityWarnings}
              onDesignChange={setDesign}
              onLogoChange={setLogo}
              onSaveLocal={(name, payload, fields) => handleSaveQr(name, payload, fields, 'social')}
              onExportJson={(name, payload, fields) =>
                handleExportQrJson(name, payload, fields, 'social')
              }
            />
          )}

          {route === 'profile' && (
            <SocialProfilePage
              profile={profile}
              design={design}
              logo={logo}
              showWarnings={settings.showScanabilityWarnings}
              onProfileChange={setProfile}
              onDesignChange={setDesign}
              onSaveLocal={handleSaveProfile}
              onExportJson={handleExportProfileJson}
            />
          )}

          {route === 'library' && (
            <LocalLibraryPage
              records={records}
              onLoadRecord={handleLoadRecord}
              onDuplicateRecord={handleDuplicateRecord}
              onDeleteRecord={handleDeleteRecord}
              onClearAll={handleClearAll}
            />
          )}

          {route === 'json' && (
            <JsonManagerPage records={records} onImportRecords={handleImportRecords} />
          )}

          {route === 'scanner' && (
            <DocumentScannerPage
              onDocumentScanned={() =>
                setStats((s) => ({ ...s, documentsScanned: s.documentsScanned + 1 }))
              }
            />
          )}

          {route === 'resizer' && <ImageResizerPage />}

          {route === 'beamdrop' && <BeamDropPage />}

          {route === 'settings' && (
            <SettingsPage
              settings={settings}
              savedCount={records.length}
              onChange={handleSettingsChange}
              onClearAllData={handleClearAll}
            />
          )}
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-slate-900/95 px-4 py-3 text-xs font-medium text-emerald-200 shadow-2xl backdrop-blur">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
