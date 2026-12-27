import React, { useMemo, useState } from 'react';
import { Share2, Palette, Image as ImageIcon, AlertCircle, Sparkles } from 'lucide-react';
import type { QrDesignConfig, QrLogoConfig } from '../types';
import {
  SOCIAL_PLATFORMS,
  getPlatformById,
  normalizeSocialUrl,
  svgToDataUrl,
} from '../lib/logos';
import { validateQrContent } from '../lib/qrEngine';
import { QrPreviewPanel } from '../components/QrPreviewPanel';
import { DesignCustomizer } from '../qr-generator/DesignCustomizer';
import { LogoEditor } from '../logo-editor/LogoEditor';

interface SocialQrPageProps {
  design: QrDesignConfig;
  logo: QrLogoConfig;
  showWarnings: boolean;
  onDesignChange: (next: QrDesignConfig) => void;
  onLogoChange: (next: QrLogoConfig) => void;
  onSaveLocal: (name: string, payload: string, fields: Record<string, string>) => void;
  onExportJson: (name: string, payload: string, fields: Record<string, string>) => void;
}

export const SocialQrPage: React.FC<SocialQrPageProps> = ({
  design,
  logo,
  showWarnings,
  onDesignChange,
  onLogoChange,
  onSaveLocal,
  onExportJson,
}) => {
  const [platformId, setPlatformId] = useState('instagram');
  const [customPlatformName, setCustomPlatformName] = useState('My Platform');
  const [accountInput, setAccountInput] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [usePlatformLogo, setUsePlatformLogo] = useState(true);
  const [tab, setTab] = useState<'account' | 'design' | 'logo'>('account');

  const isCustom = platformId === 'custom';
  const platform = isCustom ? undefined : (getPlatformById(platformId) ?? SOCIAL_PLATFORMS[0]);
  const displayName = isCustom ? customPlatformName.trim() || 'Custom' : (platform?.name ?? 'Social');

  const resolvedUrl = useMemo(() => {
    const base = normalizeSocialUrl(platformId, accountInput);
    if (!base) return '';
    if (platformId === 'whatsapp' && waMessage.trim() && base.startsWith('https://wa.me/')) {
      const sep = base.includes('?') ? '&' : '?';
      return `${base}${sep}text=${encodeURIComponent(waMessage.trim())}`;
    }
    return base;
  }, [platformId, accountInput, waMessage]);

  const validation = useMemo(
    () => (resolvedUrl ? validateQrContent('social', resolvedUrl) : { valid: false, errors: [], warnings: [] }),
    [resolvedUrl]
  );

  const effectiveLogo: QrLogoConfig = useMemo(() => {
    if (logo.source === 'upload' && logo.enabled) return logo;
    if (!isCustom && usePlatformLogo) {
      return {
        ...logo,
        enabled: true,
        source: 'builtin',
        builtinId: platformId,
      };
    }
    return { ...logo, enabled: false };
  }, [logo, usePlatformLogo, platformId, isCustom]);

  const effectiveDesign: QrDesignConfig = useMemo(() => {
    if (effectiveLogo.enabled && design.errorCorrection !== 'H') {
      return { ...design, errorCorrection: 'H' };
    }
    return design;
  }, [design, effectiveLogo.enabled]);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-7">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400">
              <Share2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">Social Media QR Generator</h2>
              <p className="text-xs text-slate-400">
                {SOCIAL_PLATFORMS.length} platforms (including WhatsApp & WeChat) plus a Custom option with brand logos.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-950/80 p-1">
            {[
              { id: 'account', label: 'Platform & Account', icon: <Share2 className="h-3.5 w-3.5" /> },
              { id: 'design', label: 'QR Design', icon: <Palette className="h-3.5 w-3.5" /> },
              { id: 'logo', label: 'Custom Logo', icon: <ImageIcon className="h-3.5 w-3.5" /> },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as 'account' | 'design' | 'logo')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                  tab === t.id
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          {tab === 'account' && (
            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-400">Select Platform</label>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {SOCIAL_PLATFORMS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPlatformId(p.id)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 text-xs transition ${
                        platformId === p.id
                          ? 'border-indigo-500 bg-indigo-500/20 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <img src={svgToDataUrl(p.svg)} alt={p.name} className="h-7 w-7 rounded-md" />
                      <span className="truncate text-[11px]">{p.name}</span>
                    </button>
                  ))}

                  {/* Custom Social Platform Option */}
                  <button
                    type="button"
                    onClick={() => setPlatformId('custom')}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 text-xs transition ${
                      isCustom
                        ? 'border-indigo-500 bg-indigo-500/20 text-white'
                        : 'border-dashed border-slate-700 bg-slate-950/60 text-slate-300 hover:border-indigo-500/60 hover:text-white'
                    }`}
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <span className="truncate text-[11px]">Custom</span>
                  </button>
                </div>
              </div>

              {isCustom && (
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Custom Platform / Label</label>
                  <input
                    type="text"
                    value={customPlatformName}
                    onChange={(e) => setCustomPlatformName(e.target.value)}
                    placeholder="e.g. Mastodon, Bluesky, Portfolio"
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  {isCustom
                    ? `${displayName} Profile URL`
                    : platformId === 'whatsapp'
                      ? 'WhatsApp Number (with country code) or wa.me URL'
                      : `${displayName} Username or Profile URL`}
                </label>
                <input
                  type="text"
                  value={accountInput}
                  onChange={(e) => setAccountInput(e.target.value)}
                  placeholder={
                    isCustom
                      ? 'https://your-platform.com/username'
                      : `${platform?.placeholder} or ${platform?.baseUrl}${platform?.placeholder}`
                  }
                  className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                {resolvedUrl && (
                  <p className="mt-1.5 break-all font-mono text-xs text-indigo-300">
                    Resolved URL: {resolvedUrl}
                  </p>
                )}
              </div>

              {platformId === 'whatsapp' && (
                <div>
                  <label className="mb-1 block text-xs text-slate-400">
                    Pre-filled WhatsApp Message (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={waMessage}
                    onChange={(e) => setWaMessage(e.target.value)}
                    placeholder="Hello! I scanned your QR code."
                    className="w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              )}

              {!validation.valid && resolvedUrl !== '' && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                  <span>{validation.errors.join(' ')}</span>
                </div>
              )}

              {!isCustom ? (
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                  <div>
                    <div className="text-sm font-medium text-slate-200">Use {displayName} Center Logo</div>
                    <div className="text-xs text-slate-400">
                      Switch to the Custom Logo tab to upload your own brand logo instead.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={usePlatformLogo}
                    onChange={(e) => setUsePlatformLogo(e.target.checked)}
                    className="h-4 w-4 accent-indigo-500"
                  />
                </label>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
                  <div>
                    <div className="text-sm font-medium text-slate-200">Custom Platform Logo</div>
                    <div className="text-xs text-slate-400">
                      Upload your own PNG, JPG, SVG, or WebP logo in the Custom Logo tab.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('logo')}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                  >
                    Upload Logo
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'design' && <DesignCustomizer design={effectiveDesign} onChange={onDesignChange} />}
          {tab === 'logo' && <LogoEditor logo={effectiveLogo} onChange={onLogoChange} />}
        </div>
      </div>

      <div className="lg:col-span-5">
        <div className="sticky top-6">
          <QrPreviewPanel
            content={validation.valid ? resolvedUrl : ''}
            destinationUrl={validation.valid ? resolvedUrl : undefined}
            design={effectiveDesign}
            logo={effectiveLogo}
            showWarnings={showWarnings}
            onResolutionChange={(size) => onDesignChange({ ...design, size })}
            onSaveLocal={() =>
              onSaveLocal(`${displayName} — ${accountInput || 'Profile'}`, resolvedUrl, {
                platform: platformId,
                platformName: displayName,
                url: resolvedUrl,
              })
            }
            onExportJson={() =>
              onExportJson(`${displayName} — ${accountInput || 'Profile'}`, resolvedUrl, {
                platform: platformId,
                platformName: displayName,
                url: resolvedUrl,
              })
            }
            filenameBase={`${displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr`}
          />
        </div>
      </div>
    </div>
  );
};
