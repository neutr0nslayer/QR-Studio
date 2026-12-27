import QRCode from 'qrcode';
import type { EcLevel, QrContentType } from '../types';

export interface QrMatrix {
  size: number;
  version: number;
  ec_level: string;
  modules: boolean[];
  engine: 'rust-wasm' | 'local-ts';
}

export interface ScanabilityReport {
  score: number;
  contrast_ratio: number;
  recommended_max_logo_scale: number;
  warnings: string[];
  status: 'excellent' | 'caution' | 'risky';
}

export interface ValidationReport {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

interface WasmExports {
  default: () => Promise<unknown>;
  generate_qr_matrix: (content: string, ec: string) => {
    size: number;
    version: number;
    ec_level: string;
    modules: boolean[];
  };
  validate_qr_content: (qrType: string, content: string) => ValidationReport;
  check_scanability: (
    fg: string,
    bg: string,
    margin: number,
    hasLogo: boolean,
    logoScale: number,
    ec: string
  ) => ScanabilityReport;
  sanitize_svg: (svg: string) => string;
}

let wasmModule: WasmExports | null = null;
let wasmInitPromise: Promise<WasmExports | null> | null = null;

/**
 * Loads the compiled Rust WebAssembly module when available (Docker / wasm-pack build).
 * Gracefully falls back to the local TypeScript engine during plain `npm run dev` without Rust.
 */
export async function initQrEngine(): Promise<'rust-wasm' | 'local-ts'> {
  if (wasmModule) return 'rust-wasm';
  if (!wasmInitPromise) {
    wasmInitPromise = (async () => {
      try {
        const dynamicPath = '../wasm-pkg/qr_rust_engine.js';
        const mod = (await import(/* @vite-ignore */ dynamicPath)) as WasmExports;
        await mod.default();
        wasmModule = mod;
        return mod;
      } catch {
        return null;
      }
    })();
  }
  const loaded = await wasmInitPromise;
  return loaded ? 'rust-wasm' : 'local-ts';
}

export function getEngineMode(): 'rust-wasm' | 'local-ts' {
  return wasmModule ? 'rust-wasm' : 'local-ts';
}

export function generateQrMatrix(content: string, ecLevel: EcLevel): QrMatrix {
  if (!content.trim()) {
    throw new Error('QR content cannot be empty.');
  }

  if (wasmModule) {
    const res = wasmModule.generate_qr_matrix(content, ecLevel);
    return { ...res, engine: 'rust-wasm' };
  }

  const qr = QRCode.create(content, { errorCorrectionLevel: ecLevel });
  const size = qr.modules.size;
  const modules: boolean[] = new Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      modules[y * size + x] = Boolean(qr.modules.get(x, y));
    }
  }

  return {
    size,
    version: qr.version,
    ec_level: ecLevel,
    modules,
    engine: 'local-ts',
  };
}

export function validateQrContent(qrType: QrContentType, content: string): ValidationReport {
  if (wasmModule) {
    return wasmModule.validate_qr_content(qrType, content);
  }

  const errors: string[] = [];
  const warnings: string[] = [];
  const trimmed = content.trim();

  if (!trimmed) {
    return { valid: false, errors: ['Content cannot be empty.'], warnings };
  }
  if (trimmed.length > 2953) {
    errors.push('Content exceeds maximum QR capacity (2953 bytes).');
  } else if (trimmed.length > 800) {
    warnings.push('Long content produces a dense QR code that may be harder to scan.');
  }

  if (qrType === 'url' || qrType === 'custom_url' || qrType === 'social') {
    if (!/^https?:\/\//i.test(trimmed)) {
      errors.push('URL must start with http:// or https://');
    }
    if (/\s/.test(trimmed)) {
      errors.push('URL must not contain spaces.');
    }
  } else if (qrType === 'email') {
    if (!trimmed.startsWith('mailto:') && !trimmed.includes('@')) {
      errors.push('Please enter a valid email address.');
    }
  } else if (qrType === 'phone') {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 4) {
      errors.push('Phone number must contain at least 4 digits.');
    }
  } else if (qrType === 'whatsapp') {
    if (!trimmed.startsWith('https://wa.me/')) {
      errors.push('WhatsApp link must be a valid https://wa.me/ URL.');
    }
  } else if (qrType === 'wifi') {
    if (!trimmed.startsWith('WIFI:')) {
      errors.push('Wi-Fi payload must start with WIFI:');
    }
  } else if (qrType === 'geo') {
    if (!trimmed.startsWith('geo:')) {
      errors.push('Location payload must start with geo:');
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6);
  if (full.length !== 6) return [0, 0, 0];
  return [
    parseInt(full.slice(0, 2), 16) / 255,
    parseInt(full.slice(2, 4), 16) / 255,
    parseInt(full.slice(4, 6), 16) / 255,
  ];
}

function luminance([r, g, b]: [number, number, number]): number {
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function checkScanability(
  fgHex: string,
  bgHex: string,
  margin: number,
  hasLogo: boolean,
  logoScale: number,
  ecLevel: EcLevel
): ScanabilityReport {
  if (wasmModule) {
    return wasmModule.check_scanability(fgHex, bgHex, margin, hasLogo, logoScale, ecLevel);
  }

  const warnings: string[] = [];
  let score = 100;

  const l1 = luminance(parseHexRgb(fgHex));
  const l2 = luminance(parseHexRgb(bgHex));
  const contrast = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);

  if (contrast < 3.0) {
    score -= 45;
    warnings.push(`Very low contrast (${contrast.toFixed(1)}:1). Increase contrast for reliable scanning.`);
  } else if (contrast < 4.5) {
    score -= 20;
    warnings.push(`Moderate contrast (${contrast.toFixed(1)}:1). Darker foreground on light background works best.`);
  }
  if (l1 > l2) {
    score -= 10;
    warnings.push('Inverted colors (light modules on dark background) may fail on some scanners.');
  }
  if (margin < 2) {
    score -= 25;
    warnings.push('Quiet zone is below 2 modules. Standard scanners expect at least 4 modules.');
  } else if (margin < 4) {
    score -= 10;
    warnings.push('Quiet zone is below the recommended 4 modules.');
  }

  const maxMap: Record<EcLevel, number> = { H: 0.25, Q: 0.2, M: 0.14, L: 0.08 };
  const recommendedMax = maxMap[ecLevel];

  if (hasLogo) {
    if (ecLevel !== 'H') {
      score -= 20;
      warnings.push('Error correction Level H (30%) is recommended when embedding a centre logo.');
    }
    if (logoScale > 0.3) {
      score -= 40;
      warnings.push('Logo exceeds 30% of QR width and may prevent scanning. Reduce logo size.');
    } else if (logoScale > recommendedMax) {
      score -= 18;
      warnings.push(
        `Logo size (${Math.round(logoScale * 100)}%) exceeds recommended ${Math.round(recommendedMax * 100)}% for Level ${ecLevel}. Test with a real scanner.`
      );
    }
  }

  const clamped = Math.max(0, Math.min(100, score));
  const status: ScanabilityReport['status'] =
    clamped >= 80 ? 'excellent' : clamped >= 55 ? 'caution' : 'risky';

  return {
    score: clamped,
    contrast_ratio: Math.round(contrast * 10) / 10,
    recommended_max_logo_scale: recommendedMax,
    warnings,
    status,
  };
}

export function sanitizeSvg(svgInput: string): string {
  if (wasmModule) {
    return wasmModule.sanitize_svg(svgInput);
  }
  const trimmed = svgInput.trim();
  if (!trimmed.includes('<svg')) {
    throw new Error('Uploaded SVG does not contain a valid <svg> root element.');
  }
  if (trimmed.length > 2 * 1024 * 1024) {
    throw new Error('SVG exceeds maximum allowed size (2 MB).');
  }
  const lower = trimmed.toLowerCase();
  const forbidden = [
    '<script',
    '</script',
    '<foreignobject',
    '<iframe',
    '<object',
    '<embed',
    'javascript:',
    'vbscript:',
    'onload=',
    'onerror=',
    'onclick=',
    'onmouseover=',
    'onfocus=',
  ];
  for (const token of forbidden) {
    if (lower.includes(token)) {
      throw new Error(`SVG rejected for security reasons: contains disallowed construct '${token}'.`);
    }
  }
  return trimmed;
}

/**
 * Formats structured form fields into standard QR payload strings.
 */
export function buildQrPayload(qrType: QrContentType, fields: Record<string, string>): string {
  const f = (k: string) => (fields[k] ?? '').trim();

  switch (qrType) {
    case 'url':
    case 'custom_url':
      return f('url');
    case 'text':
      return f('text');
    case 'phone': {
      const phone = f('phone').replace(/\s+/g, '');
      return phone ? `tel:${phone}` : '';
    }
    case 'email': {
      const to = f('email');
      if (!to) return '';
      const params = new URLSearchParams();
      if (f('subject')) params.set('subject', f('subject'));
      if (f('body')) params.set('body', f('body'));
      const qs = params.toString();
      return qs ? `mailto:${to}?${qs}` : `mailto:${to}`;
    }
    case 'sms': {
      const phone = f('phone').replace(/\s+/g, '');
      if (!phone) return '';
      const msg = f('message');
      return msg ? `SMSTO:${phone}:${msg}` : `SMSTO:${phone}:`;
    }
    case 'wifi': {
      const ssid = f('ssid');
      if (!ssid) return '';
      const enc = f('encryption') || 'WPA';
      const pass = f('password');
      const hidden = f('hidden') === 'true' ? 'true' : 'false';
      const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
      return `WIFI:T:${enc};S:${esc(ssid)};P:${esc(pass)};H:${hidden};;`;
    }
    case 'vcard': {
      const first = f('firstName');
      const last = f('lastName');
      if (!first && !last && !f('org')) return '';
      const lines = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        `N:${last};${first};;;`,
        `FN:${[first, last].filter(Boolean).join(' ') || f('org')}`,
      ];
      if (f('org')) lines.push(`ORG:${f('org')}`);
      if (f('title')) lines.push(`TITLE:${f('title')}`);
      if (f('phone')) lines.push(`TEL;TYPE=CELL:${f('phone')}`);
      if (f('email')) lines.push(`EMAIL:${f('email')}`);
      if (f('website')) lines.push(`URL:${f('website')}`);
      if (f('address')) lines.push(`ADR:;;${f('address')};;;;`);
      lines.push('END:VCARD');
      return lines.join('\n');
    }
    case 'geo': {
      const lat = f('lat');
      const lng = f('lng');
      if (!lat || !lng) return '';
      const label = f('label');
      return label ? `geo:${lat},${lng}?q=${encodeURIComponent(label)}` : `geo:${lat},${lng}`;
    }
    case 'whatsapp': {
      const country = f('countryCode').replace(/\D/g, '');
      const phone = f('phone').replace(/\D/g, '');
      const full = `${country}${phone}`;
      if (!full) return '';
      const msg = f('message');
      return msg ? `https://wa.me/${full}?text=${encodeURIComponent(msg)}` : `https://wa.me/${full}`;
    }
    case 'social':
      return f('url');
    default:
      return f('url') || f('text');
  }
}
