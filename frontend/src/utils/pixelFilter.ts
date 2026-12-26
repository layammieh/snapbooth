// Safari does not support CanvasRenderingContext2D.filter, so exported strips
// would silently lose their filter there. This applies the same CSS filter
// functions to the pixels directly.

export const supportsCanvasFilter =
  typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;

type Matrix = number[]; // 3 rows of [r, g, b, offset]

function toMatrix(name: string, v: number): Matrix | null {
  switch (name) {
    case 'brightness':
      return [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0];
    case 'contrast': {
      const o = 255 * (0.5 - 0.5 * v);
      return [v, 0, 0, o, 0, v, 0, o, 0, 0, v, o];
    }
    case 'grayscale':
      return toMatrix('saturate', 1 - Math.min(1, v));
    case 'saturate':
      return [
        0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0,
        0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0,
        0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v, 0,
      ];
    case 'sepia': {
      const k = 1 - Math.min(1, v);
      return [
        0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0,
        0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0,
        0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0,
      ];
    }
    case 'hue-rotate': {
      const c = Math.cos((v * Math.PI) / 180);
      const s = Math.sin((v * Math.PI) / 180);
      return [
        0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0,
        0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283, 0,
        0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0,
      ];
    }
    default:
      return null;
  }
}

/** Applies a CSS filter string to a canvas in place. */
export function applyFilterToPixels(canvas: HTMLCanvasElement, filter: string): void {
  const matrices: Matrix[] = [];
  let blur = 0;
  for (const [, name, raw] of filter.matchAll(/([a-z-]+)\((-?[\d.]+)(?:px|deg)?\)/g)) {
    const value = parseFloat(raw);
    if (name === 'blur') blur += value;
    else {
      const m = toMatrix(name, value);
      if (m) matrices.push(m);
    }
  }

  const ctx = canvas.getContext('2d')!;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = image.data;
  const clamp = (n: number) => (n < 0 ? 0 : n > 255 ? 255 : n);
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    for (const m of matrices) {
      const nr = clamp(m[0] * r + m[1] * g + m[2] * b + m[3]);
      const ng = clamp(m[4] * r + m[5] * g + m[6] * b + m[7]);
      b = clamp(m[8] * r + m[9] * g + m[10] * b + m[11]);
      r = nr;
      g = ng;
    }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  ctx.putImageData(image, 0, 0);

  // Shrinking and enlarging again is a close enough stand-in for a blur.
  if (blur >= 0.5) {
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(canvas.width / (1 + blur)));
    small.height = Math.max(1, Math.round(canvas.height / (1 + blur)));
    const sctx = small.getContext('2d')!;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(canvas, 0, 0, small.width, small.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
  }
}
