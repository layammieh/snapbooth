import { FilterType, AdjustmentSettings, StickerItem, LayoutType, PrintSettings } from '../types';
import { getStripGeometry } from './stripGeometry';
import { applyFilterToPixels, supportsCanvasFilter } from './pixelFilter';

// Build CSS filter string from filter type and adjustments. Blur is in preview
// pixels, so the export passes its scale to keep the same softness.
export function buildCSSFilter(filter: FilterType, adj: AdjustmentSettings, scale = 1): string {
  const base = `brightness(${adj.brightness / 100}) saturate(${adj.saturation / 100}) contrast(${adj.contrast / 100}) blur(${adj.blur * scale}px)`;

  const filterMap: Record<FilterType, string> = {
    original: base,
    bw: `${base} grayscale(1)`,
    sepia: `${base} sepia(0.8)`,
    vintage: `${base} sepia(0.4) saturate(0.8) brightness(0.9)`,
    warm: `${base} sepia(0.2) saturate(1.3)`,
    cool: `${base} hue-rotate(180deg) saturate(0.9)`,
    softglow: `${base} brightness(1.1) contrast(0.9) saturate(1.1)`,
    retro: `${base} sepia(0.5) saturate(1.3) hue-rotate(-15deg) contrast(0.9)`,
    film: `${base} contrast(1.1) saturate(0.8) sepia(0.15)`,
    dreamy: `${base} brightness(1.1) saturate(0.8) blur(${0.5 * scale}px)`,
    bright: `${base} brightness(1.3) saturate(1.1) contrast(0.9)`,
    contrast: `${base} contrast(1.4) saturate(1.1)`,
  };

  return filterMap[filter] || base;
}

// Get pixel dimensions from print settings - always portrait for photobooth strips
export function getPrintPixels(settings: PrintSettings, layout?: LayoutType): { width: number; height: number } {
  let widthIn: number;
  let heightIn: number;

  switch (settings.unit) {
    case 'cm':
      widthIn = settings.width / 2.54;
      heightIn = settings.height / 2.54;
      break;
    case 'mm':
      widthIn = settings.width / 25.4;
      heightIn = settings.height / 25.4;
      break;
    default: // in
      widthIn = settings.width;
      heightIn = settings.height;
  }

  // Base portrait dimensions (width < height)
  let w = Math.min(widthIn, heightIn);
  let h = Math.max(widthIn, heightIn);

  // If specific photostrip layout (2x6" or 1:3 ratio)
  if (layout === '4strip' || layout === '3strip' || layout === '2v') {
    w = 2; // standard 2x6 strip
    h = 6;
  } else if (layout === '6grid' || layout === '4grid') {
    w = 4;
    h = 6;
  }

  const finalWidth = Math.round(w * settings.dpi);
  const finalHeight = Math.round(h * settings.dpi);

  return { width: finalWidth, height: finalHeight };
}

// Get layout columns/rows
export function getLayoutGrid(layout: LayoutType): { cols: number; rows: number } {
  const map: Record<LayoutType, { cols: number; rows: number }> = {
    single:   { cols: 1, rows: 1 },
    '2h':     { cols: 2, rows: 1 },
    '2v':     { cols: 1, rows: 2 },
    '3strip': { cols: 1, rows: 3 },
    '4strip': { cols: 1, rows: 4 },
    '4grid':  { cols: 2, rows: 2 },
    '6grid':  { cols: 2, rows: 3 },
    custom:   { cols: 2, rows: 2 },
  };
  return map[layout] || { cols: 1, rows: 1 };
}

export function getPhotoCountForLayout(layout: LayoutType): number {
  const map: Record<LayoutType, number> = {
    single:   1,
    '2h':     2,
    '2v':     2,
    '3strip': 3,
    '4strip': 4,
    '4grid':  4,
    '6grid':  6,
    custom:   4,
  };
  return map[layout] || 1;
}

export interface StripDesign {
  layout: LayoutType;
  filter: FilterType;
  adjustments: AdjustmentSettings;
  stickers: StickerItem[];
  background: string;
  borderWidth: number;
  borderColor: string;
  footerText: string;
}

export function isDarkBackground(background: string): boolean {
  const c = background.toLowerCase();
  return c === '#000000' || c === '#1a1a2e';
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Cover-fit an image into a w x h canvas, with the filter baked in
function renderCell(img: HTMLImageElement, w: number, h: number, filter: string): HTMLCanvasElement {
  const cell = document.createElement('canvas');
  cell.width = Math.max(1, Math.round(w));
  cell.height = Math.max(1, Math.round(h));
  const ctx = cell.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';

  const cellAspect = w / h;
  let sw = img.width, sh = img.height;
  if (img.width / img.height > cellAspect) sw = img.height * cellAspect;
  else sh = img.width / cellAspect;

  if (supportsCanvasFilter) ctx.filter = filter;
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, cell.width, cell.height);
  if (!supportsCanvasFilter) applyFilterToPixels(cell, filter);
  return cell;
}

// Main export function: render layout to canvas
export async function renderPhotoStrip(
  photos: string[], // data URLs
  design: StripDesign,
  outputWidth: number,
  duo = false
): Promise<string> {
  const { layout, background, stickers } = design;
  const g = getStripGeometry(layout, outputWidth, design.borderWidth, duo);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(g.width);
  canvas.height = Math.round(g.height);
  const ctx = canvas.getContext('2d')!;

  await document.fonts?.ready;

  // Background
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Border
  if (g.border > 0) {
    ctx.strokeStyle = design.borderColor;
    ctx.lineWidth = g.border;
    ctx.strokeRect(g.border / 2, g.border / 2, canvas.width - g.border, canvas.height - g.border);
  }

  const cssFilter = buildCSSFilter(design.filter, design.adjustments, g.scale);

  for (let i = 0; i < Math.min(photos.length, g.cols * g.rows); i++) {
    const x = g.gap + g.border + (i % g.cols) * (g.cellW + g.gap);
    const y = g.gap + g.border + Math.floor(i / g.cols) * (g.cellH + g.gap);
    ctx.save();
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, g.cellW, g.cellH, 4 * g.scale);
    else ctx.rect(x, y, g.cellW, g.cellH);
    ctx.clip();
    try {
      const img = await loadImage(photos[i]);
      ctx.drawImage(renderCell(img, g.cellW, g.cellH, cssFilter), x, y, g.cellW, g.cellH);
    } catch {
      // Placeholder
      ctx.fillStyle = '#f0e8ec';
      ctx.fillRect(x, y, g.cellW, g.cellH);
    }
    ctx.restore();
  }

  const dark = isDarkBackground(background);
  const footerTop = canvas.height - g.border - g.gap - g.footerH;

  // Date stamp (bottom right)
  const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  ctx.save();
  ctx.font = `600 ${g.dateFont}px 'Playfair Display', Georgia, serif`;
  ctx.fillStyle = dark ? '#B5ABA7' : '#8C7B75';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(dateStr, canvas.width - g.gap - g.border - 4 * g.scale, footerTop + g.footerH * 0.78);
  ctx.restore();

  // User custom message (center of footer)
  const text = design.footerText.trim();
  if (text) {
    const mainColor = dark ? '#FFFFFF' : '#51413B';
    const textY = footerTop + g.footerH * 0.38;
    const maxWidth = canvas.width - (g.gap + g.border) * 2;
    const setFont = (size: number) => { ctx.font = `700 ${size}px 'Playfair Display', Georgia, serif`; };

    ctx.save();
    ctx.textBaseline = 'middle';
    setFont(g.textFont);
    const measured = ctx.measureText(text).width;
    if (measured > maxWidth) setFont((g.textFont * maxWidth) / measured);

    if (text.toLowerCase() === 'snapbooth') {
      const snapPart = text.slice(0, 4);
      const boothPart = text.slice(4);
      const snapWidth = ctx.measureText(snapPart).width;
      const startX = (canvas.width - snapWidth - ctx.measureText(boothPart).width) / 2;
      ctx.textAlign = 'left';
      ctx.fillStyle = mainColor;
      ctx.fillText(snapPart, startX, textY);
      ctx.fillStyle = '#D4A0B5';
      ctx.fillText(boothPart, startX + snapWidth, textY);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = mainColor;
      ctx.fillText(text, canvas.width / 2, textY);
    }
    ctx.restore();
  }

  // Stickers go last so they can overlap the footer, as they do on screen
  for (const sticker of stickers) {
    ctx.save();
    ctx.translate((sticker.x / 100) * canvas.width, (sticker.y / 100) * canvas.height);
    ctx.rotate(((sticker.rotation || 0) * Math.PI) / 180);
    const scale = (sticker.scale || 1) * g.scale;
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (sticker.type === 'text') {
      ctx.font = `600 ${sticker.fontSize || 20}px '${sticker.fontFamily || 'DM Sans'}'`;
      ctx.fillStyle = sticker.color || '#51413B';
    } else {
      ctx.font = `${(sticker.width || 36) * 0.8}px serif`;
      ctx.fillStyle = '#000000';
    }
    ctx.fillText(sticker.content, 0, 0);
    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}

// Download helper with full iOS Safari, Web Share API, and blob support
export async function downloadCanvas(dataUrl: string, filename: string, format: 'png' | 'jpeg' = 'png'): Promise<boolean> {
  const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  try {
    // 1. Convert dataUrl to Blob
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], filename, { type: mimeType });

    // 2. iOS Safari: Web Share API (lets user tap "Save Image" straight to Camera Roll)
    if (isIOS && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: 'Snapbooth Photo Strip',
        });
        return true;
      } catch (err: unknown) {
        if ((err as Error)?.name === 'AbortError') {
          return true; // User cancelled share sheet
        }
      }
    }

    // 3. Standard download link via Blob Object URL
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    }, 1000);

    // 4. iOS Safari fallback if silent download fails
    if (isIOS) {
      setTimeout(() => {
        // Open image directly so user can long-press "Save to Photos"
        const newWindow = window.open(dataUrl, '_blank');
        if (!newWindow) {
          window.location.href = dataUrl;
        }
      }, 300);
    }

    return true;
  } catch (e) {
    console.error('Download error, falling back to window.open', e);
    // Ultimate fallback
    window.open(dataUrl, '_blank');
    return false;
  }
}
