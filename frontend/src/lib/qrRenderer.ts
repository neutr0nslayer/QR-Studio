import { jsPDF } from 'jspdf';
import type { QrDesignConfig, QrLogoConfig } from '../types';
import { getPlatformById, svgToDataUrl } from './logos';
import type { QrMatrix } from './qrEngine';

function isFinderModule(x: number, y: number, n: number): boolean {
  const inTL = x < 7 && y < 7;
  const inTR = x >= n - 7 && y < 7;
  const inBL = x < 7 && y >= n - 7;
  return inTL || inTR || inBL;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawFinderEye(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  cellSize: number,
  design: QrDesignConfig
) {
  const outer = 7 * cellSize;
  const inner = 5 * cellSize;
  const core = 3 * cellSize;

  const drawShape = (x: number, y: number, s: number, fill: string, radiusFactor: number) => {
    ctx.fillStyle = fill;
    if (design.eyeStyle === 'circle') {
      ctx.beginPath();
      ctx.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (design.eyeStyle === 'rounded') {
      drawRoundedRect(ctx, x, y, s, s, s * radiusFactor);
      ctx.fill();
    } else {
      ctx.fillRect(x, y, s, s);
    }
  };

  drawShape(originX, originY, outer, design.eyeFrameColor, 0.25);
  drawShape(originX + cellSize, originY + cellSize, inner, design.background, 0.22);
  drawShape(originX + 2 * cellSize, originY + 2 * cellSize, core, design.eyeBallColor, 0.3);
}

export function resolveLogoDataUrl(logo: QrLogoConfig): string | null {
  if (!logo.enabled || logo.source === 'none') return null;
  if (logo.source === 'upload' && logo.dataUrl) return logo.dataUrl;
  if (logo.source === 'builtin' && logo.builtinId) {
    const plat = getPlatformById(logo.builtinId);
    if (plat) return svgToDataUrl(plat.svg);
  }
  return null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export async function renderQrToCanvas(
  canvas: HTMLCanvasElement,
  matrix: QrMatrix,
  design: QrDesignConfig,
  logo: QrLogoConfig,
  overrideSize?: number
): Promise<void> {
  const pxSize = overrideSize ?? design.size;
  canvas.width = pxSize;
  canvas.height = pxSize;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const n = matrix.size;
  const totalCells = n + design.margin * 2;
  const cellSize = pxSize / totalCells;

  // Background
  ctx.fillStyle = design.background;
  ctx.fillRect(0, 0, pxSize, pxSize);

  // Foreground fill (solid or gradient)
  let fgFill: string | CanvasGradient = design.foreground;
  if (design.useGradient) {
    const grad =
      design.gradientType === 'radial'
        ? ctx.createRadialGradient(pxSize / 2, pxSize / 2, pxSize * 0.05, pxSize / 2, pxSize / 2, pxSize * 0.65)
        : ctx.createLinearGradient(0, 0, pxSize, pxSize);
    grad.addColorStop(0, design.foreground);
    grad.addColorStop(1, design.gradientColor);
    fgFill = grad;
  }

  // Draw data modules (skip finder patterns so we can draw custom styled eyes)
  ctx.fillStyle = fgFill;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!matrix.modules[y * n + x]) continue;
      if (isFinderModule(x, y, n)) continue;

      const px = (x + design.margin) * cellSize;
      const py = (y + design.margin) * cellSize;

      switch (design.pattern) {
        case 'dots': {
          ctx.beginPath();
          ctx.arc(px + cellSize / 2, py + cellSize / 2, cellSize * 0.43, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'rounded': {
          const inset = cellSize * 0.06;
          drawRoundedRect(ctx, px + inset, py + inset, cellSize - inset * 2, cellSize - inset * 2, cellSize * 0.3);
          ctx.fill();
          break;
        }
        case 'diamond': {
          const cx = px + cellSize / 2;
          const cy = py + cellSize / 2;
          const r = cellSize * 0.48;
          ctx.beginPath();
          ctx.moveTo(cx, cy - r);
          ctx.lineTo(cx + r, cy);
          ctx.lineTo(cx, cy + r);
          ctx.lineTo(cx - r, cy);
          ctx.closePath();
          ctx.fill();
          break;
        }
        default: {
          ctx.fillRect(px, py, Math.ceil(cellSize), Math.ceil(cellSize));
        }
      }
    }
  }

  // Draw 3 finder eyes
  const mOff = design.margin * cellSize;
  drawFinderEye(ctx, mOff, mOff, cellSize, design);
  drawFinderEye(ctx, mOff + (n - 7) * cellSize, mOff, cellSize, design);
  drawFinderEye(ctx, mOff, mOff + (n - 7) * cellSize, cellSize, design);

  // Draw centre logo if enabled
  const logoUrl = resolveLogoDataUrl(logo);
  if (logoUrl) {
    try {
      const img = await loadImage(logoUrl);
      const qrActiveSize = n * cellSize;
      const clampedScale = Math.max(0.08, Math.min(0.35, logo.scale));
      const boxSize = qrActiveSize * clampedScale;
      const cx = pxSize / 2 + logo.offsetX * qrActiveSize;
      const cy = pxSize / 2 + logo.offsetY * qrActiveSize;
      const bx = cx - boxSize / 2;
      const by = cy - boxSize / 2;
      const padPx = (logo.padding / 100) * boxSize * 1.4;
      const borderPx = (logo.borderWidth / 256) * pxSize;

      ctx.save();
      const buildClipPath = () => {
        if (logo.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(cx, cy, boxSize / 2, 0, Math.PI * 2);
        } else if (logo.shape === 'rounded') {
          drawRoundedRect(ctx, bx, by, boxSize, boxSize, boxSize * 0.22);
        } else {
          ctx.beginPath();
          ctx.rect(bx, by, boxSize, boxSize);
        }
      };

      if (logo.bgType !== 'transparent') {
        buildClipPath();
        ctx.fillStyle = logo.bgType === 'white' ? '#ffffff' : logo.bgColor;
        ctx.fill();
      }

      if (logo.borderWidth > 0) {
        buildClipPath();
        ctx.lineWidth = Math.max(1, borderPx);
        ctx.strokeStyle = logo.borderColor;
        ctx.stroke();
      }

      buildClipPath();
      ctx.clip();

      const innerW = Math.max(4, boxSize - padPx * 2);
      const innerH = Math.max(4, boxSize - padPx * 2);
      const aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
      let drawW = innerW;
      let drawH = innerH;
      if (aspect > 1) {
        drawH = innerW / aspect;
      } else {
        drawW = innerH * aspect;
      }
      ctx.drawImage(img, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
      ctx.restore();
    } catch {
      // Ignore transient image decode failures
    }
  }
}

export function buildQrSvgString(
  matrix: QrMatrix,
  design: QrDesignConfig,
  logo: QrLogoConfig
): string {
  const n = matrix.size;
  const total = n + design.margin * 2;
  const sizePx = design.size;
  const fgRef = design.useGradient ? 'url(#qrFgGrad)' : design.foreground;

  const defs: string[] = [];
  if (design.useGradient) {
    if (design.gradientType === 'radial') {
      defs.push(
        `<radialGradient id="qrFgGrad" cx="50%" cy="50%" r="65%"><stop offset="0%" stop-color="${design.foreground}"/><stop offset="100%" stop-color="${design.gradientColor}"/></radialGradient>`
      );
    } else {
      defs.push(
        `<linearGradient id="qrFgGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${design.foreground}"/><stop offset="100%" stop-color="${design.gradientColor}"/></linearGradient>`
      );
    }
  }

  const shapes: string[] = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!matrix.modules[y * n + x] || isFinderModule(x, y, n)) continue;
      const px = x + design.margin;
      const py = y + design.margin;
      if (design.pattern === 'dots') {
        shapes.push(`<circle cx="${px + 0.5}" cy="${py + 0.5}" r="0.43"/>`);
      } else if (design.pattern === 'rounded') {
        shapes.push(`<rect x="${px + 0.06}" y="${py + 0.06}" width="0.88" height="0.88" rx="0.28"/>`);
      } else if (design.pattern === 'diamond') {
        shapes.push(
          `<polygon points="${px + 0.5},${py + 0.02} ${px + 0.98},${py + 0.5} ${px + 0.5},${py + 0.98} ${px + 0.02},${py + 0.5}"/>`
        );
      } else {
        shapes.push(`<rect x="${px}" y="${py}" width="1" height="1"/>`);
      }
    }
  }

  const eyeSvg = (ox: number, oy: number) => {
    const mk = (x: number, y: number, s: number, fill: string, rf: number) => {
      if (design.eyeStyle === 'circle') {
        return `<circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s / 2}" fill="${fill}"/>`;
      }
      const rx = design.eyeStyle === 'rounded' ? s * rf : 0;
      return `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${rx}" fill="${fill}"/>`;
    };
    return [
      mk(ox, oy, 7, design.eyeFrameColor, 0.25),
      mk(ox + 1, oy + 1, 5, design.background, 0.22),
      mk(ox + 2, oy + 2, 3, design.eyeBallColor, 0.3),
    ].join('');
  };

  const m = design.margin;
  const eyes = [eyeSvg(m, m), eyeSvg(m + n - 7, m), eyeSvg(m, m + n - 7)].join('');

  let logoMarkup = '';
  const logoUrl = resolveLogoDataUrl(logo);
  if (logoUrl) {
    const scale = Math.max(0.08, Math.min(0.35, logo.scale));
    const box = n * scale;
    const cx = total / 2 + logo.offsetX * n;
    const cy = total / 2 + logo.offsetY * n;
    const bx = cx - box / 2;
    const by = cy - box / 2;
    const pad = (logo.padding / 100) * box * 1.4;
    const rx = logo.shape === 'circle' ? box / 2 : logo.shape === 'rounded' ? box * 0.22 : 0;
    const bgFill = logo.bgType === 'transparent' ? 'none' : logo.bgType === 'white' ? '#ffffff' : logo.bgColor;
    const strokeAttr =
      logo.borderWidth > 0
        ? ` stroke="${logo.borderColor}" stroke-width="${(logo.borderWidth / 256) * total}"`
        : '';

    defs.push(`<clipPath id="qrLogoClip"><rect x="${bx}" y="${by}" width="${box}" height="${box}" rx="${rx}"/></clipPath>`);
    logoMarkup = `<rect x="${bx}" y="${by}" width="${box}" height="${box}" rx="${rx}" fill="${bgFill}"${strokeAttr}/><image href="${logoUrl}" x="${bx + pad}" y="${by + pad}" width="${Math.max(0.5, box - pad * 2)}" height="${Math.max(0.5, box - pad * 2)}" preserveAspectRatio="xMidYMid meet" clip-path="url(#qrLogoClip)"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" shape-rendering="geometricPrecision">${
    defs.length ? `<defs>${defs.join('')}</defs>` : ''
  }<rect width="${total}" height="${total}" fill="${design.background}"/><g fill="${fgRef}">${shapes.join('')}</g>${eyes}${logoMarkup}</svg>`;
}

export async function exportQrAsFile(
  format: 'png' | 'jpg' | 'svg' | 'pdf',
  matrix: QrMatrix,
  design: QrDesignConfig,
  logo: QrLogoConfig,
  filenameBase = 'qr-code'
): Promise<void> {
  if (format === 'svg') {
    const svgStr = buildQrSvgString(matrix, design, logo);
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `${filenameBase}.svg`);
    return;
  }

  const canvas = document.createElement('canvas');
  await renderQrToCanvas(canvas, matrix, design, logo, design.size);

  if (format === 'pdf') {
    const dataUrl = canvas.toDataURL('image/png');
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const imgSizeMm = 120;
    const x = (210 - imgSizeMm) / 2;
    const y = 45;
    pdf.addImage(dataUrl, 'PNG', x, y, imgSizeMm, imgSizeMm);
    pdf.setFontSize(10);
    pdf.setTextColor(100);
    pdf.text('Generated locally with QR Studio (Privacy-First)', 105, y + imgSizeMm + 12, {
      align: 'center',
    });
    pdf.save(`${filenameBase}.pdf`);
    return;
  }

  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const ext = format === 'jpg' ? 'jpg' : 'png';
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.96));
  if (blob) {
    triggerDownload(blob, `${filenameBase}.${ext}`);
  }
}

export async function copyQrImageToClipboard(
  matrix: QrMatrix,
  design: QrDesignConfig,
  logo: QrLogoConfig
): Promise<{ ok: boolean; fallbackDownloaded?: boolean }> {
  const canvas = document.createElement('canvas');
  await renderQrToCanvas(canvas, matrix, design, logo, Math.min(design.size, 1024));
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return { ok: false };

  if (navigator.clipboard && 'ClipboardItem' in window) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return { ok: true };
    } catch {
      triggerDownload(blob, 'qr-code.png');
      return { ok: false, fallbackDownloaded: true };
    }
  }

  triggerDownload(blob, 'qr-code.png');
  return { ok: false, fallbackDownloaded: true };
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
