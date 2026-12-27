import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Globe,
  Mail,
  MapPin,
  MessageSquare,
  Palette,
  Phone,
  Sparkles,
  Type,
  UserSquare2,
  Wifi,
  Image as ImageIcon,
} from 'lucide-react';
import type { QrContentState, QrContentType, QrDesignConfig, QrLogoConfig } from '../types';
import { buildQrPayload, validateQrContent } from '../lib/qrEngine';
import { QrPreviewPanel } from '../components/QrPreviewPanel';
import { DesignCustomizer } from './DesignCustomizer';
import { LogoEditor } from '../logo-editor/LogoEditor';

interface QrGeneratorPageProps {
  qrState: QrContentState;
  design: QrDesignConfig;
  logo: QrLogoConfig;
  autoHighEcWithLogo: boolean;
  showWarnings: boolean;
  onQrChange: (next: QrContentState) => void;
  onDesignChange: (next: QrDesignConfig) => void;
  onLogoChange: (next: QrLogoConfig) => void;
  onSaveLocal: (name: string) => void;
  onExportJson: (name: string) => void;
}

const QR_TYPES: { id: QrContentType; label: string; icon: React.ReactNode }[] = [
  { id: 'url', label: 'Website URL', icon: <Globe className="h-4 w-4" /> },
  { id: 'text', label: 'Plain Text', icon: <Type className="h-4 w-4" /> },
  { id: 'wifi', label: 'Wi-Fi', icon: <Wifi className="h-4 w-4" /> },
  { id: 'vcard', label: 'vCard Contact', icon: <UserSquare2 className="h-4 w-4" /> },
  { id: 'email', label: 'Email', icon: <Mail className="h-4 w-4" /> },
  { id: 'phone', label: 'Phone', icon: <Phone className="h-4 w-4" /> },
  { id: 'sms', label: 'SMS', icon: <MessageSquare className="h-4 w-4" /> },
  { id: 'geo', label: 'Location', icon: <MapPin className="h-4 w-4" /> },
  { id: 'custom_url', label: 'Custom URL', icon: <Sparkles className="h-4 w-4" /> },
];

export const QrGeneratorPage: React.FC<QrGeneratorPageProps> = ({
  qrState,
  design,
  logo,
  autoHighEcWithLogo,
  showWarnings,
  onQrChange,
  onDesignChange,
  onLogoChange,
  onSaveLocal,
  onExportJson,
}) => {
  const [activeTab, setActiveTab] = useState<'content' | 'design' | 'logo'>('content');
  const [configName, setConfigName] = useState('My QR Code');

  const setType = (qrType: QrContentType) => {
    const encodedContent = buildQrPayload(qrType, qrState.fields);
    onQrChange({ ...qrState, qrType, encodedContent });
  };

  const setField = (key: string, value: string) => {
    const fields = { ...qrState.fields, [key]: value };
    const encodedContent = buildQrPayload(qrState.qrType, fields);
    onQrChange({ ...qrState, fields, encodedContent });
  };

  const validation = useMemo(
    () => validateQrContent(qrState.qrType, qrState.encodedContent),
    [qrState.qrType, qrState.encodedContent]
  );

  const handleLogoActivated = () => {
    if (autoHighEcWithLogo && design.errorCorrection !== 'H') {
      onDesignChange({ ...design, errorCorrection: 'H' });
    }
  };

  const inputCls =
    'w-full rounded-xl border border-slate-700/80 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none';

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Editor Column */}
      <div className="space-y-5 lg:col-span-7">
        {/* Header & Name */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">Standard QR Code Generator</h2>
              <p className="text-xs text-slate-400">
                All encoding & logo compositing happens locally in your browser.
              </p>
            </div>
            <input
              type="text"
              value={configName}
              onChange={(e) => setConfigName(e.target.value)}
              placeholder="Configuration label..."
              className="w-48 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Sub-navigation Tabs */}
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-950/80 p-1">
            {[
              { id: 'content', label: '1. Content', icon: <Type className="h-3.5 w-3.5" /> },
              { id: 'design', label: '2. Design', icon: <Palette className="h-3.5 w-3.5" /> },
              { id: 'logo', label: '3. Logo', icon: <ImageIcon className="h-3.5 w-3.5" /> },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id as 'content' | 'design' | 'logo')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                  activeTab === t.id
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

        {/* Active Tab Card */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          {activeTab === 'content' && (
            <div className="space-y-5">
              {/* Type Selector */}
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {QR_TYPES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setType(item.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-xs font-medium transition ${
                      qrState.qrType === item.id
                        ? 'border-indigo-500 bg-indigo-500/20 text-indigo-100'
                        : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                ))}
              </div>

              {/* Dynamic Fields */}
              <div className="space-y-3">
                {(qrState.qrType === 'url' || qrState.qrType === 'custom_url') && (
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Destination URL</label>
                    <input
                      type="url"
                      value={qrState.fields.url ?? ''}
                      onChange={(e) => setField('url', e.target.value)}
                      placeholder="https://example.com"
                      className={inputCls}
                    />
                  </div>
                )}

                {qrState.qrType === 'text' && (
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Plain Text</label>
                    <textarea
                      rows={4}
                      value={qrState.fields.text ?? ''}
                      onChange={(e) => setField('text', e.target.value)}
                      placeholder="Enter any message, note, or code..."
                      className={inputCls}
                    />
                  </div>
                )}

                {qrState.qrType === 'phone' && (
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Phone Number</label>
                    <input
                      type="tel"
                      value={qrState.fields.phone ?? ''}
                      onChange={(e) => setField('phone', e.target.value)}
                      placeholder="+1 555 010 9999"
                      className={inputCls}
                    />
                  </div>
                )}

                {qrState.qrType === 'email' && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Recipient Email</label>
                      <input
                        type="email"
                        value={qrState.fields.email ?? ''}
                        onChange={(e) => setField('email', e.target.value)}
                        placeholder="hello@example.com"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Subject (Optional)</label>
                      <input
                        type="text"
                        value={qrState.fields.subject ?? ''}
                        onChange={(e) => setField('subject', e.target.value)}
                        placeholder="Inquiry"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Body (Optional)</label>
                      <textarea
                        rows={3}
                        value={qrState.fields.body ?? ''}
                        onChange={(e) => setField('body', e.target.value)}
                        placeholder="Message text..."
                        className={inputCls}
                      />
                    </div>
                  </>
                )}

                {qrState.qrType === 'sms' && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Phone Number</label>
                      <input
                        type="tel"
                        value={qrState.fields.phone ?? ''}
                        onChange={(e) => setField('phone', e.target.value)}
                        placeholder="+15550109999"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Pre-filled SMS Message</label>
                      <textarea
                        rows={3}
                        value={qrState.fields.message ?? ''}
                        onChange={(e) => setField('message', e.target.value)}
                        placeholder="Hello!"
                        className={inputCls}
                      />
                    </div>
                  </>
                )}

                {qrState.qrType === 'wifi' && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs text-slate-400">Network Name (SSID)</label>
                      <input
                        type="text"
                        value={qrState.fields.ssid ?? ''}
                        onChange={(e) => setField('ssid', e.target.value)}
                        placeholder="OfficeGuestWiFi"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Security Type</label>
                      <select
                        value={qrState.fields.encryption ?? 'WPA'}
                        onChange={(e) => setField('encryption', e.target.value)}
                        className={inputCls}
                      >
                        <option value="WPA">WPA / WPA2 / WPA3</option>
                        <option value="WEP">WEP</option>
                        <option value="nopass">Open (No Password)</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Password</label>
                      <input
                        type="text"
                        value={qrState.fields.password ?? ''}
                        onChange={(e) => setField('password', e.target.value)}
                        placeholder="••••••••"
                        className={inputCls}
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-300 sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={qrState.fields.hidden === 'true'}
                        onChange={(e) => setField('hidden', e.target.checked ? 'true' : 'false')}
                        className="h-4 w-4 accent-indigo-500"
                      />
                      Hidden SSID network
                    </label>
                  </div>
                )}

                {qrState.qrType === 'vcard' && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">First Name</label>
                      <input
                        type="text"
                        value={qrState.fields.firstName ?? ''}
                        onChange={(e) => setField('firstName', e.target.value)}
                        placeholder="Alex"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Last Name</label>
                      <input
                        type="text"
                        value={qrState.fields.lastName ?? ''}
                        onChange={(e) => setField('lastName', e.target.value)}
                        placeholder="Rivera"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Organization</label>
                      <input
                        type="text"
                        value={qrState.fields.org ?? ''}
                        onChange={(e) => setField('org', e.target.value)}
                        placeholder="Acme Labs"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Job Title</label>
                      <input
                        type="text"
                        value={qrState.fields.title ?? ''}
                        onChange={(e) => setField('title', e.target.value)}
                        placeholder="Product Engineer"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Phone</label>
                      <input
                        type="tel"
                        value={qrState.fields.phone ?? ''}
                        onChange={(e) => setField('phone', e.target.value)}
                        placeholder="+1 555 010 9999"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Email</label>
                      <input
                        type="email"
                        value={qrState.fields.email ?? ''}
                        onChange={(e) => setField('email', e.target.value)}
                        placeholder="alex@example.com"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs text-slate-400">Website</label>
                      <input
                        type="url"
                        value={qrState.fields.website ?? ''}
                        onChange={(e) => setField('website', e.target.value)}
                        placeholder="https://example.com"
                        className={inputCls}
                      />
                    </div>
                  </div>
                )}

                {qrState.qrType === 'geo' && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Latitude</label>
                      <input
                        type="text"
                        value={qrState.fields.lat ?? ''}
                        onChange={(e) => setField('lat', e.target.value)}
                        placeholder="23.8103"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Longitude</label>
                      <input
                        type="text"
                        value={qrState.fields.lng ?? ''}
                        onChange={(e) => setField('lng', e.target.value)}
                        placeholder="90.4125"
                        className={inputCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs text-slate-400">Location Label (Optional)</label>
                      <input
                        type="text"
                        value={qrState.fields.label ?? ''}
                        onChange={(e) => setField('label', e.target.value)}
                        placeholder="Main Office"
                        className={inputCls}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Validation Feedback */}
              {!validation.valid && qrState.encodedContent.trim() !== '' && (
                <div className="space-y-1 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {validation.errors.map((err, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                      <span>{err}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'design' && <DesignCustomizer design={design} onChange={onDesignChange} />}
          {activeTab === 'logo' && (
            <LogoEditor logo={logo} onChange={onLogoChange} onLogoActivated={handleLogoActivated} />
          )}
        </div>
      </div>

      {/* Right Preview Column */}
      <div className="lg:col-span-5">
        <div className="sticky top-6">
          <QrPreviewPanel
            content={validation.valid ? qrState.encodedContent : ''}
            destinationUrl={
              qrState.qrType === 'url' || qrState.qrType === 'custom_url'
                ? qrState.encodedContent
                : undefined
            }
            design={design}
            logo={logo}
            showWarnings={showWarnings}
            onResolutionChange={(size) => onDesignChange({ ...design, size })}
            onSaveLocal={() => onSaveLocal(configName || 'QR Code')}
            onExportJson={() => onExportJson(configName || 'QR Code')}
            filenameBase={configName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'qr-code'}
          />
        </div>
      </div>
    </div>
  );
};
