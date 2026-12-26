import { LayoutType } from '../types';
import { getLayoutGrid } from './canvas';

// Shape of one frame in a long-distance strip: two 3:4 portraits, side by side.
export const DUO_CELL_ASPECT = 3 / 2;

export function isStripLayout(layout: LayoutType): boolean {
  return layout === '4strip' || layout === '3strip' || layout === '2v';
}

// On-screen strip width. Borders and stickers are sized in these pixels, and
// the export scales them up from here so it matches the preview.
export function getPreviewWidth(layout: LayoutType): number {
  return isStripLayout(layout) ? 220 : 300;
}

export interface StripGeometry {
  width: number;
  height: number;
  scale: number;
  cols: number;
  rows: number;
  border: number;
  gap: number;
  cellW: number;
  cellH: number;
  footerH: number;
  textFont: number;
  dateFont: number;
}

/**
 * The one description of where everything sits on a strip, used by both the
 * on-screen preview and the export.
 */
export function getStripGeometry(
  layout: LayoutType,
  width: number,
  borderWidth: number,
  duo = false
): StripGeometry {
  const strip = isStripLayout(layout);
  const { cols, rows } = getLayoutGrid(layout);
  const scale = width / getPreviewWidth(layout);
  const border = borderWidth * scale;
  const gap = width * 0.025;
  const cellW = (width - (gap + border) * 2 - gap * (cols - 1)) / cols;

  let height: number;
  let footerH: number;
  let cellH: number;
  if (duo) {
    // Every frame keeps the same shape, so nobody is cropped out when the
    // layout changes. The strip's height follows from its frames.
    footerH = width * (strip ? 0.3 : 0.17);
    cellH = cellW / DUO_CELL_ASPECT;
    height = cellH * rows + gap * (rows - 1) + (gap + border) * 2 + footerH;
  } else {
    // Standard prints: 2x6" strips, 4x6" for everything else.
    height = width * (strip ? 3 : 1.5);
    footerH = height * 0.11;
    cellH = (height - (gap + border) * 2 - footerH - gap * (rows - 1)) / rows;
  }

  return {
    width, height, scale, cols, rows, border, gap, cellW, cellH, footerH,
    textFont: width * (strip ? 0.068 : 0.052),
    dateFont: width * (strip ? 0.045 : 0.034),
  };
}
