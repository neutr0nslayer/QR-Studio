import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Code2,
  ExternalLink,
  FileJson,
  ImagePlus,
  Info,
  Plus,
  QrCode,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import type { QrDesignConfig, QrLogoConfig, SocialLinkItem, SocialProfileConfig } from '../types';
import { SOCIAL_PLATFORMS } from '../lib/logos';
import { buildStandaloneProfileHtml } from '../lib/profileHtmlExport';
import { triggerDownload } from '../lib/qrRenderer';
import { QrPreviewPanel } from '../components/QrPreviewPanel';

interface SocialProfilePageProps {
  profile: SocialProfileConfig;
  design: QrDesignConfig;
  logo: QrLogoConfig;
  showWarnings: boolean;
  onProfileChange: (next: SocialProfileConfig) => void;
  onDesignChange: (next: QrDesignConfig) => void;
  onSaveLocal: () => void;
  onExportJson: () => void;
}

export const SocialProfilePage: React.FC<SocialProfilePageProps> = ({
  profile,
  design,
  logo,
  showWarnings,
  onProfileChange,
  onDesignChange,
  onSaveLocal,
  onExportJson,
}) => {
  const [subTab, setSubTab] = useState<'info' | 'links' | 'theme' | 'qr'>('info');
  const [qrMode, setQrMode] = useState<'hosted' | 'vcard'>('hosted');
  const avatarRef = useRef<HTMLInputElement | null>(null);
  const bgImgRef = useRef<HTMLInputElement | null>(null);

  const update = (patch: Partial<SocialProfileConfig>) =>
    onProfileChange({ ...profile, ...patch });

  const updateTheme = (patch: Partial<SocialProfileConfig['theme']>) =>
    onProfileChange({ ...profile, theme: { ...profile.theme, ...patch } });

  const handleImageUpload = (file: File | undefined, onLoaded: (url: string) => void) => {
    if (!file || file.size > 2 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => onLoaded(String(reader.result));
    reader.readAsDataURL(file);
  };

  const addLink = () => {
    const item: SocialLinkItem = {
      id: `link-${Date.now()}`,
      platform: 'custom',
      title: 'My Custom Link',
      url: 'https://example.com',
      enabled: true,
    };
    update({ links: [...profile.links, item] });
  };

  const updateLink = (id: string, patch: Partial<SocialLinkItem>) => {
    update({
      links: profile.links.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  };

  const removeLink = (id: string) => {
    update({ links: profile.links.filter((l) => l.id !== id) });
  };

  const moveLink = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= profile.links.length) return;
    const copy = [...profile.links];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    update({ links: copy });
  };

  const handleExportHtml = () => {
    const html = buildStandaloneProfileHtml(profile);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const slug = (profile.name || 'social-profile').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerDownload(blob, `${slug}.html`);
  };

  const qrPayload = useMemo(() => {
    if (qrMode === 'hosted') {
      const url = (profile.hostedUrl ?? '').trim();
      return /^https?:\/\//i.test(url) ? url : '';
    }
    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${profile.name || 'Social Profile'}`,
    ];
    if (profile.bio) lines.push(`NOTE:${profile.bio}`);
    if (profile.email) lines.push(`EMAIL:${profile.email}`);
    if (profile.phone) lines.push(`TEL:${profile.phone}`);
    if (profile.website) lines.push(`URL:${profile.website}`);
    profile.links
      .filter((l) => l.enabled && l.url.trim())
      .slice(0, 6)
      .forEach((l) => lines.push(`URL:${l.url.trim()}`));
    lines.push('END:VCARD');
    return lines.join('\n');
  }, [qrMode, profile]);

  const inputCls =
    'w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none';

  const btnRadiusClass =
    profile.theme.buttonShape === 'pill'
      ? 'rounded-full'
      : profile.theme.buttonShape === 'sharp'
        ? 'rounded'
        : 'rounded-xl';

  const fontClass =
    profile.theme.fontFamily === 'serif'
      ? 'font-serif'
      : profile.theme.fontFamily === 'mono'
        ? 'font-mono'
        : 'font-sans';

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Builder */}
      <div className="space-y-5 lg:col-span-7">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-fuchsia-500/20 text-fuchsia-400">
                <UserCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-white">Custom Social Profile Creator</h2>
                <p className="text-xs text-slate-400">
                  Build a standalone link-in-bio page locally. Export as self-contained HTML or JSON.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportHtml}
                className="inline-flex items-center gap-1.5 rounded-xl bg-fuchsia-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-fuchsia-500"
              >
                <Code2 className="h-3.5 w-3.5" /> Export HTML
              </button>
              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 transition hover:bg-cyan-500/20"
              >
                <FileJson className="h-3.5 w-3.5" /> JSON
              </button>
              <button
                type="button"
                onClick={onSaveLocal}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
              >
                <BookmarkPlus className="h-3.5 w-3.5" /> Save
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-4 gap-1.5 rounded-xl bg-slate-950/80 p-1">
            {[
              { id: 'info', label: 'Profile Info' },
              { id: 'links', label: `Links (${profile.links.length})` },
              { id: 'theme', label: 'Theme' },
              { id: 'qr', label: 'Profile QR' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as 'info' | 'links' | 'theme' | 'qr')}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  subTab === t.id
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          {subTab === 'info' && (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <input
                  ref={avatarRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) =>
                    handleImageUpload(e.target.files?.[0], (avatarDataUrl) => update({ avatarDataUrl }))
                  }
                  className="hidden"
                />
                {profile.avatarDataUrl ? (
                  <img
                    src={profile.avatarDataUrl}
                    alt="Avatar"
                    className="h-16 w-16 rounded-full border border-slate-700 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-slate-700 bg-slate-950 text-slate-500">
                    <UserCircle2 className="h-8 w-8" />
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => avatarRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <ImagePlus className="h-3.5 w-3.5" /> Upload Avatar / Logo
                  </button>
                  {profile.avatarDataUrl && (
                    <button
                      type="button"
                      onClick={() => update({ avatarDataUrl: undefined })}
                      className="rounded-xl border border-rose-500/40 px-3 py-2 text-xs text-rose-300 hover:bg-rose-500/10"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">Profile / Business Name</label>
                <input
                  type="text"
                  value={profile.name}
                  onChange={(e) => update({ name: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">Bio / Description</label>
                <textarea
                  rows={3}
                  value={profile.bio}
                  onChange={(e) => update({ bio: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Email (Optional)</label>
                  <input
                    type="email"
                    value={profile.email ?? ''}
                    onChange={(e) => update({ email: e.target.value })}
                    placeholder="hello@studio.com"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Phone (Optional)</label>
                  <input
                    type="tel"
                    value={profile.phone ?? ''}
                    onChange={(e) => update({ phone: e.target.value })}
                    placeholder="+1 555 0100"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Website (Optional)</label>
                  <input
                    type="url"
                    value={profile.website ?? ''}
                    onChange={(e) => update({ website: e.target.value })}
                    placeholder="https://studio.com"
                    className={inputCls}
                  />
                </div>
              </div>
            </div>
          )}

          {subTab === 'links' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300 uppercase">
                  Social Accounts & Custom Buttons
                </span>
                <button
                  type="button"
                  onClick={addLink}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Link
                </button>
              </div>

              {profile.links.map((link, idx) => (
                <div
                  key={link.id}
                  className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={link.enabled}
                        onChange={(e) => updateLink(link.id, { enabled: e.target.checked })}
                        className="h-4 w-4 accent-indigo-500"
                      />
                      <select
                        value={link.platform}
                        onChange={(e) => {
                          const plat = e.target.value;
                          const meta = SOCIAL_PLATFORMS.find((p) => p.id === plat);
                          updateLink(link.id, {
                            platform: plat,
                            title: meta ? meta.name : link.title,
                          });
                        }}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200"
                      >
                        <option value="custom">Custom Button</option>
                        {SOCIAL_PLATFORMS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveLink(idx, -1)}
                        disabled={idx === 0}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveLink(idx, 1)}
                        disabled={idx === profile.links.length - 1}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLink(link.id)}
                        className="rounded-lg p-1 text-rose-400 hover:bg-rose-500/10"
                        title="Delete link"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={link.title}
                      onChange={(e) => updateLink(link.id, { title: e.target.value })}
                      placeholder="Button title"
                      className={inputCls}
                    />
                    <input
                      type="url"
                      value={link.url}
                      onChange={(e) => updateLink(link.id, { url: e.target.value })}
                      placeholder="https://..."
                      className={inputCls}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {subTab === 'theme' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Background</label>
                  <input
                    type="color"
                    value={profile.theme.backgroundColor}
                    onChange={(e) => updateTheme({ backgroundColor: e.target.value })}
                    className="h-10 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Text</label>
                  <input
                    type="color"
                    value={profile.theme.textColor}
                    onChange={(e) => updateTheme({ textColor: e.target.value })}
                    className="h-10 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Button</label>
                  <input
                    type="color"
                    value={profile.theme.buttonColor}
                    onChange={(e) => updateTheme({ buttonColor: e.target.value })}
                    className="h-10 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Button Text</label>
                  <input
                    type="color"
                    value={profile.theme.buttonTextColor}
                    onChange={(e) => updateTheme({ buttonTextColor: e.target.value })}
                    className="h-10 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Button Shape</label>
                  <select
                    value={profile.theme.buttonShape}
                    onChange={(e) =>
                      updateTheme({
                        buttonShape: e.target.value as SocialProfileConfig['theme']['buttonShape'],
                      })
                    }
                    className={inputCls}
                  >
                    <option value="rounded">Rounded</option>
                    <option value="pill">Pill</option>
                    <option value="sharp">Sharp</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Font Style</label>
                  <select
                    value={profile.theme.fontFamily}
                    onChange={(e) =>
                      updateTheme({
                        fontFamily: e.target.value as SocialProfileConfig['theme']['fontFamily'],
                      })
                    }
                    className={inputCls}
                  >
                    <option value="sans">Sans-serif</option>
                    <option value="serif">Serif</option>
                    <option value="mono">Monospace</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Layout</label>
                  <select
                    value={profile.theme.layout}
                    onChange={(e) =>
                      updateTheme({
                        layout: e.target.value as SocialProfileConfig['theme']['layout'],
                      })
                    }
                    className={inputCls}
                  >
                    <option value="centered">Centered</option>
                    <option value="card">Glass Card</option>
                    <option value="minimal">Minimal</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <input
                  ref={bgImgRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) =>
                    handleImageUpload(e.target.files?.[0], (backgroundImage) =>
                      updateTheme({ backgroundImage })
                    )
                  }
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => bgImgRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  <ImagePlus className="h-3.5 w-3.5" /> Background Image (Optional)
                </button>
                {profile.theme.backgroundImage && (
                  <button
                    type="button"
                    onClick={() => updateTheme({ backgroundImage: undefined })}
                    className="text-xs text-rose-400 hover:underline"
                  >
                    Remove Image
                  </button>
                )}
              </div>
            </div>
          )}

          {subTab === 'qr' && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3.5 text-xs text-indigo-200">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                <div>
                  <strong>Privacy Notice (FR-047):</strong> Local-only profiles are not uploaded to any
                  server. To share your HTML landing page via QR code with others, export the HTML file and
                  host it on any static host (GitHub Pages, Netlify, Cloudflare Pages, etc.), then paste
                  your public URL below — or generate an offline multi-link vCard QR.
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setQrMode('hosted')}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                    qrMode === 'hosted'
                      ? 'border-indigo-500 bg-indigo-500/20 text-indigo-100'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  Self-Hosted Profile URL
                </button>
                <button
                  type="button"
                  onClick={() => setQrMode('vcard')}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                    qrMode === 'vcard'
                      ? 'border-indigo-500 bg-indigo-500/20 text-indigo-100'
                      : 'border-slate-800 bg-slate-950 text-slate-400'
                  }`}
                >
                  Offline vCard + Links QR
                </button>
              </div>

              {qrMode === 'hosted' && (
                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Your Hosted Profile URL (where you uploaded the exported HTML)
                  </label>
                  <input
                    type="url"
                    value={profile.hostedUrl ?? ''}
                    onChange={(e) => update({ hostedUrl: e.target.value })}
                    placeholder="https://yourdomain.com/profile.html"
                    className={inputCls}
                  />
                </div>
              )}

              <QrPreviewPanel
                content={qrPayload}
                destinationUrl={qrMode === 'hosted' ? qrPayload : undefined}
                design={design}
                logo={logo}
                showWarnings={showWarnings}
                onResolutionChange={(size) => onDesignChange({ ...design, size })}
                filenameBase={`${(profile.name || 'profile').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr`}
              />
            </div>
          )}
        </div>
      </div>

      {/* Right Live Phone Preview */}
      <div className="lg:col-span-5">
        <div className="sticky top-6 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-slate-300 uppercase">
              Live Profile Preview
            </span>
            <button
              type="button"
              onClick={() => setSubTab('qr')}
              className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:underline"
            >
              <QrCode className="h-3.5 w-3.5" /> Generate QR
            </button>
          </div>

          <div
            className={`mx-auto min-h-[540px] w-full max-w-[340px] overflow-hidden rounded-[2rem] border-4 border-slate-800 p-6 shadow-2xl ${fontClass}`}
            style={{
              backgroundColor: profile.theme.backgroundColor,
              color: profile.theme.textColor,
              backgroundImage: profile.theme.backgroundImage
                ? `linear-gradient(rgba(0,0,0,0.4), rgba(0,0,0,0.55)), url(${profile.theme.backgroundImage})`
                : undefined,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div
              className={`flex flex-col items-center text-center ${
                profile.theme.layout === 'card'
                  ? 'rounded-2xl border border-white/15 bg-slate-950/65 p-5 backdrop-blur-md'
                  : ''
              }`}
            >
              {profile.avatarDataUrl ? (
                <img
                  src={profile.avatarDataUrl}
                  alt={profile.name}
                  className="mb-3 h-20 w-20 rounded-full border-2 border-white/30 object-cover"
                />
              ) : (
                <div className="mb-3 flex h-20 w-20 items-center justify-center rounded-full bg-white/10 text-2xl font-bold">
                  {(profile.name || 'S').slice(0, 1).toUpperCase()}
                </div>
              )}

              <h3 className="text-lg font-bold">{profile.name || 'My Profile'}</h3>
              {profile.bio && <p className="mt-1.5 text-xs opacity-85">{profile.bio}</p>}

              {(profile.email || profile.phone || profile.website) && (
                <div className="mt-2.5 flex flex-wrap justify-center gap-2 text-[11px] opacity-75">
                  {profile.email && <span>{profile.email}</span>}
                  {profile.phone && <span>{profile.phone}</span>}
                </div>
              )}

              <div className="mt-5 flex w-full flex-col gap-2.5">
                {profile.links
                  .filter((l) => l.enabled)
                  .map((link) => (
                    <a
                      key={link.id}
                      href={link.url || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex items-center justify-between px-4 py-3 text-xs font-semibold transition hover:opacity-90 ${btnRadiusClass}`}
                      style={{
                        backgroundColor: profile.theme.buttonColor,
                        color: profile.theme.buttonTextColor,
                      }}
                    >
                      <span className="truncate">{link.title || link.platform}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" />
                    </a>
                  ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
