export type BackdropId = 'rooms' | 'curtain' | 'studio' | 'lavender' | 'sunset' | 'stars' | 'hearts' | 'garden';

export const BACKDROPS: { id: BackdropId; label: string }[] = [
  { id: 'curtain', label: 'Pink curtain' },
  { id: 'studio', label: 'Cream studio' },
  { id: 'lavender', label: 'Lavender' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'stars', label: 'Starry night' },
  { id: 'hearts', label: 'Hearts' },
  { id: 'garden', label: 'Garden' },
  { id: 'rooms', label: 'Our own rooms' },
];

const W = 1800;
const H = 1200;

// Both partners draw their own copy, so "random" details must come out the same
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function fill(ctx: CanvasRenderingContext2D, stops: [number, string][]) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, tilt: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 0.9);
  ctx.bezierCurveTo(-1.5, -0.1, -0.8, -1.1, 0, -0.4);
  ctx.bezierCurveTo(0.8, -1.1, 1.5, -0.1, 0, 0.9);
  ctx.fill();
  ctx.restore();
}

const PAINTERS: Record<Exclude<BackdropId, 'rooms'>, (ctx: CanvasRenderingContext2D) => void> = {
  curtain(ctx) {
    fill(ctx, [[0, '#E9B4C5'], [1, '#D594AC']]);
    const fold = W / 18;
    for (let x = 0; x < W; x += fold) {
      const g = ctx.createLinearGradient(x, 0, x + fold, 0);
      g.addColorStop(0, 'rgba(120,50,75,0.32)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.22)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.06)');
      g.addColorStop(1, 'rgba(120,50,75,0.32)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, fold + 1, H);
    }
  },
  studio(ctx) {
    fill(ctx, [[0, '#F3E7D8'], [1, '#DCC7B2']]);
    glow(ctx, W / 2, H * 0.4, W * 0.6, '255,252,245', 0.85);
  },
  lavender(ctx) {
    fill(ctx, [[0, '#D9CDF0'], [1, '#B6A3DB']]);
    glow(ctx, W / 2, H * 0.4, W * 0.6, '250,246,255', 0.75);
  },
  sunset(ctx) {
    fill(ctx, [[0, '#7F6BB0'], [0.35, '#D98BA6'], [0.65, '#F6B48F'], [1, '#FBD9A5']]);
    glow(ctx, W / 2, H * 0.68, W * 0.35, '255,244,214', 0.95);
    ctx.fillStyle = 'rgba(255,240,230,0.28)';
    const r = seeded(11);
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.ellipse(r() * W, H * (0.12 + r() * 0.45), 120 + r() * 220, 9 + r() * 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  stars(ctx) {
    fill(ctx, [[0, '#151A3C'], [0.6, '#3A3470'], [1, '#6B4F8F']]);
    const r = seeded(7);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(255,250,235,${0.35 + r() * 0.65})`;
      ctx.beginPath();
      ctx.arc(r() * W, r() * H, 1 + r() * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 14; i++) glow(ctx, r() * W, r() * H * 0.8, 26 + r() * 26, '255,245,220', 0.7);
  },
  hearts(ctx) {
    fill(ctx, [[0, '#FCE4EB'], [1, '#F6CBD8']]);
    const r = seeded(23);
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 11; col++) {
        ctx.fillStyle = ['#EFA3B8', '#E684A0', '#FFFFFF'][Math.floor(r() * 3)];
        heart(ctx, (col + (row % 2 ? 0.5 : 0)) * (W / 10), (row + 0.4) * (H / 6.5), 26 + r() * 20, (r() - 0.5) * 0.7);
      }
    }
  },
  garden(ctx) {
    fill(ctx, [[0, '#DDEBD0'], [0.5, '#A9C79A'], [1, '#6F9A6B']]);
    const r = seeded(31);
    const colors = ['255,255,240', '246,190,205', '196,224,170', '255,226,170'];
    for (let i = 0; i < 90; i++) glow(ctx, r() * W, r() * H, 40 + r() * 120, colors[Math.floor(r() * 4)], 0.25 + r() * 0.4);
  },
};

const cache = new Map<BackdropId, HTMLCanvasElement>();

export function getBackdrop(id: BackdropId): HTMLCanvasElement | null {
  const paint = id === 'rooms' ? undefined : PAINTERS[id];
  if (!paint) return null;
  let canvas = cache.get(id);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    paint(canvas.getContext('2d')!);
    cache.set(id, canvas);
  }
  return canvas;
}

const thumbs = new Map<BackdropId, string>();

export function getBackdropThumb(id: BackdropId): string | null {
  const full = getBackdrop(id);
  if (!full) return null;
  let url = thumbs.get(id);
  if (!url) {
    const small = document.createElement('canvas');
    small.width = 120;
    small.height = 80;
    small.getContext('2d')!.drawImage(full, 0, 0, 120, 80);
    url = small.toDataURL('image/jpeg', 0.85);
    thumbs.set(id, url);
  }
  return url;
}
