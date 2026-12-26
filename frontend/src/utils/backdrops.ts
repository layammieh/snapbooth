export type SceneId =
  | 'curtain' | 'bluecurtain' | 'studio' | 'lavender' | 'checks' | 'hearts' | 'clouds' | 'beach'
  | 'sunset' | 'blossom' | 'garden' | 'snow' | 'fairylights' | 'city' | 'stars';

/** 'rooms' keeps each person in their own room instead of a shared scene. */
export type BackdropId = 'rooms' | SceneId;

export const SCENES: { id: SceneId; label: string }[] = [
  { id: 'curtain', label: 'Pink curtain' },
  { id: 'bluecurtain', label: 'Blue curtain' },
  { id: 'studio', label: 'Cream studio' },
  { id: 'lavender', label: 'Lavender' },
  { id: 'checks', label: 'Mint checks' },
  { id: 'hearts', label: 'Hearts' },
  { id: 'clouds', label: 'In the clouds' },
  { id: 'beach', label: 'Beach' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'blossom', label: 'Cherry blossom' },
  { id: 'garden', label: 'Garden' },
  { id: 'snow', label: 'Snowy day' },
  { id: 'fairylights', label: 'Fairy lights' },
  { id: 'city', label: 'City night' },
  { id: 'stars', label: 'Starry night' },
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

function drapes(ctx: CanvasRenderingContext2D, top: string, bottom: string, shade: string) {
  fill(ctx, [[0, top], [1, bottom]]);
  const fold = W / 18;
  for (let x = 0; x < W; x += fold) {
    const g = ctx.createLinearGradient(x, 0, x + fold, 0);
    g.addColorStop(0, `rgba(${shade},0.32)`);
    g.addColorStop(0.35, 'rgba(255,255,255,0.22)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.06)');
    g.addColorStop(1, `rgba(${shade},0.32)`);
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, fold + 1, H);
  }
}

function puff(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rgb: string, alpha: number) {
  [[-0.9, 0.15, 0.6], [-0.35, -0.2, 0.8], [0.35, -0.1, 0.75], [0.95, 0.2, 0.55], [0, 0.25, 0.8]]
    .forEach(([dx, dy, r]) => glow(ctx, x + dx * s, y + dy * s, r * s, rgb, alpha));
}

const PAINTERS: Record<SceneId, (ctx: CanvasRenderingContext2D) => void> = {
  curtain: (ctx) => drapes(ctx, '#E9B4C5', '#D594AC', '120,50,75'),
  bluecurtain: (ctx) => drapes(ctx, '#A9C6E6', '#7FA3CF', '35,65,115'),
  checks(ctx) {
    fill(ctx, [[0, '#F7FBF6'], [1, '#F7FBF6']]);
    const size = W / 12;
    ctx.fillStyle = '#BFE0CF';
    for (let row = 0; row < H / size; row++) {
      for (let col = row % 2; col < 12; col += 2) ctx.fillRect(col * size, row * size, size, size);
    }
  },
  clouds(ctx) {
    fill(ctx, [[0, '#8FBFEA'], [0.6, '#C4DFF5'], [1, '#F4E3EC']]);
    const r = seeded(41);
    for (let i = 0; i < 9; i++) puff(ctx, r() * W, H * (0.08 + r() * 0.5), 90 + r() * 110, '255,255,255', 0.75);
    for (let i = 0; i < 12; i++) puff(ctx, (i / 11) * W, H * (0.88 + r() * 0.12), 190 + r() * 90, '255,255,255', 0.85);
  },
  beach(ctx) {
    fill(ctx, [[0, '#8CCBEF'], [0.5, '#DFF3FA'], [0.501, '#3FA9BF'], [0.7, '#8FD8D8'], [0.76, '#EAD6AE'], [1, '#DDBF8D']]);
    glow(ctx, W * 0.5, H * 0.16, 300, '255,250,220', 0.95);
    const r = seeded(43);
    for (let i = 0; i < 5; i++) puff(ctx, r() * W, H * (0.1 + r() * 0.2), 60 + r() * 70, '255,255,255', 0.6);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 50; i++) ctx.fillRect(r() * W, H * (0.52 + r() * 0.17), 40 + r() * 130, 3);
    // Foam where the water meets the sand
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.74);
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, H * 0.73 + Math.sin(x / 130) * 12);
    for (let x = W; x >= 0; x -= 20) ctx.lineTo(x, H * 0.755 + Math.sin(x / 95) * 12);
    ctx.fill();
  },
  blossom(ctx) {
    fill(ctx, [[0, '#CFE4F4'], [0.6, '#FBE6EE'], [1, '#F5C9D8']]);
    const r = seeded(47);
    const pinks = ['#F7B9CD', '#F29DB9', '#FFE3EC', '#FFFFFF'];
    const branch = (x: number, y: number, angle: number, length: number, width: number) => {
      const x2 = x + Math.cos(angle) * length;
      const y2 = y + Math.sin(angle) * length;
      ctx.strokeStyle = '#8A6358';
      ctx.lineCap = 'round';
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      if (width > 5) {
        branch(x2, y2, angle + 0.25 + r() * 0.35, length * 0.78, width * 0.68);
        branch(x2, y2, angle - 0.25 - r() * 0.35, length * 0.78, width * 0.68);
      }
      for (let i = 0; i < 9; i++) {
        const cx = x + (x2 - x) * r() + (r() - 0.5) * 90;
        const cy = y + (y2 - y) * r() + (r() - 0.5) * 90;
        const size = 9 + r() * 10;
        ctx.fillStyle = pinks[Math.floor(r() * 4)];
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * size, cy + Math.sin(a) * size, size * 0.75, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#E57F9F';
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    branch(-30, H * 0.12, 0.1, 260, 26);
    branch(W + 30, H * 0.06, Math.PI - 0.15, 270, 26);
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = pinks[Math.floor(r() * 4)];
      ctx.beginPath();
      ctx.ellipse(r() * W, r() * H, 11, 6, r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  snow(ctx) {
    fill(ctx, [[0, '#A9C2DC'], [0.65, '#E3EDF6'], [1, '#FFFFFF']]);
    const r = seeded(53);
    const pine = (x: number, base: number, h: number, color: string) => {
      for (let i = 0; i < 4; i++) {
        const top = base - h + (h * i) / 5;
        const half = h * (0.13 + i * 0.055);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x + half, top + h * 0.38);
        ctx.lineTo(x - half, top + h * 0.38);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x + half * 0.42, top + h * 0.16);
        ctx.lineTo(x - half * 0.42, top + h * 0.16);
        ctx.fill();
      }
    };
    for (let i = 0; i < 16; i++) pine((i + r() * 0.7) * (W / 15), H * 0.72, 300 + r() * 180, '#9DB9C6');
    for (let i = 0; i < 9; i++) pine((i + r() * 0.6) * (W / 8), H * 0.84, 460 + r() * 260, '#5F8A8B');
    ctx.fillStyle = '#F8FBFE';
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, H * 0.8 + Math.sin(x / 260) * 28);
    ctx.lineTo(W, H);
    ctx.fill();
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.5})`;
      ctx.beginPath();
      ctx.arc(r() * W, r() * H, 2 + r() * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  fairylights(ctx) {
    fill(ctx, [[0, '#5B4038'], [1, '#8C6552']]);
    glow(ctx, W / 2, H * 0.4, W * 0.6, '255,205,150', 0.45);
    const r = seeded(59);
    for (let row = 0; row < 6; row++) {
      const y = 40 + row * 190;
      const sag = 70 + r() * 60;
      const at = (x: number) => y + Math.sin((x / W) * Math.PI * 2 + row * 1.7) * sag * 0.5 + sag;
      ctx.strokeStyle = 'rgba(45,28,22,0.7)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 20) ctx.lineTo(x, at(x));
      ctx.stroke();
      for (let x = 40 + r() * 60; x < W; x += 105) {
        glow(ctx, x, at(x) + 12, 62, '255,214,140', 0.75);
        ctx.fillStyle = '#FFF6DC';
        ctx.beginPath();
        ctx.arc(x, at(x) + 12, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
  city(ctx) {
    fill(ctx, [[0, '#1B2148'], [0.6, '#5A4585'], [1, '#C9789A']]);
    glow(ctx, W / 2, H * 0.17, 200, '255,246,220', 0.6);
    ctx.fillStyle = '#FFF4D8';
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.17, 62, 0, Math.PI * 2);
    ctx.fill();
    const r = seeded(61);
    [['#4A3F78', 0.38, 0.3], ['#262650', 0.55, 0.32]].forEach(([color, top, spread]) => {
      for (let x = -20; x < W;) {
        const w = 90 + r() * 110;
        const y = H * (Number(top) + r() * Number(spread));
        ctx.fillStyle = String(color);
        ctx.fillRect(x, y, w + 1, H - y);
        for (let wy = y + 24; wy < H; wy += 38) {
          for (let wx = x + 16; wx < x + w - 22; wx += 30) {
            if (r() > 0.45) continue;
            ctx.fillStyle = r() > 0.3 ? 'rgba(255,220,150,0.85)' : 'rgba(190,220,255,0.75)';
            ctx.fillRect(wx, wy, 13, 19);
          }
        }
        x += w;
      }
    });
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
