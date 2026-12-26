import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import { maskPerson } from '../services/personMask';
import { BackdropId, getBackdrop } from './backdrops';
import { DUO_CELL_ASPECT } from './stripGeometry';

const PHOTO_HEIGHT = 1200;
// Each person fills a little over half the frame, so shoulders can overlap
const LAYER_SHARE = 0.58;
const LAYER_ASPECT = LAYER_SHARE * DUO_CELL_ASPECT;
const MASK_WIDTH = 256;
// In front of a shared backdrop, each person is drawn slightly smaller with
// their head centred here, so neither face ends up behind the other
const TOGETHER_SCALE = 0.86;
const HEAD_AT = 0.27;
const MAX_SHIFT = 0.16;

/** One person: their picture, and where in it they are (opaque = person). */
export interface PersonLayer {
  picture: CanvasImageSource & { width: number; height: number };
  mask: HTMLCanvasElement | null;
  /** Where their head is across the picture, 0 to 1 */
  headX: number;
  /** 1 = as filmed */
  light: number;
}

/** A layer in a form that can be sent to the partner. The mask is grayscale. */
export interface LayerData {
  picture: string;
  mask: string | null;
}

export interface DuoShot {
  id: string;
  hostOnLeft: boolean;
  host: LayerData;
  guest: LayerData;
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  return { canvas, ctx: canvas.getContext('2d')! };
}

/** The part of a camera picture used for the photo. Null until a frame arrives. */
export function grabPicture(video: HTMLVideoElement, mirrored: boolean, height: number): HTMLCanvasElement | null {
  const { videoWidth: vw, videoHeight: vh } = video;
  if (!vw || !vh || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
  const { canvas, ctx } = makeCanvas(height * LAYER_ASPECT, height);
  ctx.imageSmoothingQuality = 'high';
  if (mirrored) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  const sw = Math.min(vw, vh * LAYER_ASPECT);
  const sh = Math.min(vh, vw / LAYER_ASPECT);
  ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function findPerson(segmenter: ImageSegmenter, picture: CanvasImageSource, memory?: { previous?: Float32Array }) {
  const { canvas, ctx } = makeCanvas(MASK_WIDTH, MASK_WIDTH / LAYER_ASPECT);
  ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return maskPerson(segmenter, canvas, memory);
}

/** Finds the middle of the head: the upper part of the person in the mask. */
export function findHead(mask: HTMLCanvasElement): number {
  const { width, height } = mask;
  const { data } = mask.getContext('2d')!.getImageData(0, 0, width, height);
  let top = -1;
  let total = 0;
  let sum = 0;
  for (let y = 0; y < height; y++) {
    if (top >= 0 && y > top + (height - top) * 0.5) break;
    let rowTotal = 0;
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3];
      rowTotal += a;
      rowSum += a * x;
    }
    // Ignore specks above the head
    if (top < 0 && rowTotal > 255 * width * 0.06) top = y;
    if (top >= 0) {
      total += rowTotal;
      sum += rowSum;
    }
  }
  return total > 0 ? sum / total / width : 0.5;
}

export function captureLayer(video: HTMLVideoElement, mirrored: boolean, segmenter: ImageSegmenter | null): LayerData | null {
  const picture = grabPicture(video, mirrored, PHOTO_HEIGHT);
  if (!picture) return null;
  let mask: string | null = null;
  if (segmenter) {
    try {
      const alpha = findPerson(segmenter, picture);
      const { canvas, ctx } = makeCanvas(alpha.width, alpha.height);
      const image = alpha.getContext('2d')!.getImageData(0, 0, alpha.width, alpha.height);
      for (let i = 0; i < image.data.length; i += 4) {
        image.data[i] = image.data[i + 1] = image.data[i + 2] = image.data[i + 3];
        image.data[i + 3] = 255;
      }
      ctx.putImageData(image, 0, 0);
      mask = canvas.toDataURL('image/png');
    } catch (err) {
      console.error('Could not cut out the person', err);
    }
  }
  return { picture: picture.toDataURL('image/jpeg', 0.92), mask };
}

// The picture with its brightness adjusted. Done with blending rather than
// ctx.filter, which Safari lacks.
function drawLit(ctx: CanvasRenderingContext2D, layer: PersonLayer, w: number, h: number) {
  ctx.drawImage(layer.picture, 0, 0, w, h);
  if (layer.light > 1) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, layer.light - 1);
    ctx.drawImage(layer.picture, 0, 0, w, h);
  } else if (layer.light < 1) {
    ctx.globalAlpha = 1 - layer.light;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

/**
 * Draws both people into one frame: together in front of the backdrop, or each
 * in their own room when there is no backdrop or someone could not be cut out.
 */
export function drawScene(
  ctx: CanvasRenderingContext2D,
  left: PersonLayer | null,
  right: PersonLayer | null,
  backdropId: BackdropId
): void {
  const { width: W, height: H } = ctx.canvas;
  const layerW = W * LAYER_SHARE;
  const backdrop = getBackdrop(backdropId);
  const together = backdrop && [left, right].every((l) => !l || l.mask);

  ctx.clearRect(0, 0, W, H);
  if (together) ctx.drawImage(backdrop, 0, 0, W, H);

  [left, right].forEach((layer, i) => {
    if (!layer) return;
    const onLeft = i === 0;
    const { canvas, ctx: c } = makeCanvas(layerW, H);
    drawLit(c, layer, canvas.width, H);

    if (!together) {
      const inset = (canvas.width - W / 2) / 2;
      ctx.drawImage(canvas, inset, 0, W / 2, H, onLeft ? 0 : W / 2, 0, W / 2, H);
      return;
    }

    const w = canvas.width * TOGETHER_SCALE;
    const home = onLeft ? 0 : W - w;
    const wanted = (onLeft ? HEAD_AT : 1 - HEAD_AT) * W - layer.headX * w;
    const x = Math.max(home - MAX_SHIFT * W, Math.min(home + MAX_SHIFT * W, wanted));

    c.imageSmoothingQuality = 'high';
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(layer.mask!, 0, 0, canvas.width, H);
    // Where the camera's view ends mid-frame, fade out instead of a hard cut
    const fade = c.createLinearGradient(0, 0, canvas.width, 0);
    fade.addColorStop(0, x > 1 ? 'rgba(0,0,0,0)' : '#000');
    fade.addColorStop(0.08, '#000');
    fade.addColorStop(0.92, '#000');
    fade.addColorStop(1, x + w < W - 1 ? 'rgba(0,0,0,0)' : '#000');
    c.fillStyle = fade;
    c.fillRect(0, 0, canvas.width, H);
    ctx.drawImage(canvas, x, H * (1 - TOGETHER_SCALE), w, H * TOGETHER_SCALE);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Photo could not be read'));
    img.src = src;
  });
}

// Decoded layers, kept while the shot exists so changing the backdrop is quick
const decoded = new WeakMap<LayerData, Promise<Omit<PersonLayer, 'light'>>>();

function decodeLayer(data: LayerData) {
  let layer = decoded.get(data);
  if (!layer) {
    layer = (async () => {
      const picture = await loadImage(data.picture);
      if (!data.mask) return { picture, mask: null, headX: 0.5 };
      const img = await loadImage(data.mask);
      const { canvas, ctx } = makeCanvas(img.width, img.height);
      ctx.drawImage(img, 0, 0);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < image.data.length; i += 4) image.data[i + 3] = image.data[i];
      ctx.putImageData(image, 0, 0);
      return { picture, mask: canvas, headX: findHead(canvas) };
    })();
    decoded.set(data, layer);
  }
  return layer;
}

// A photo taken with separate frames before the cut-out tool had loaded has no
// mask. Find the person afterwards, so it can still move to a shared scene.
async function prepareLayer(data: LayerData, segmenter: ImageSegmenter | null) {
  const layer = await decodeLayer(data);
  if (!layer.mask && segmenter) {
    try {
      const mask = findPerson(segmenter, layer.picture);
      layer.headX = findHead(mask);
      layer.mask = mask;
    } catch (err) {
      console.error('Could not cut out the person', err);
    }
  }
  return layer;
}

export async function renderShot(
  shot: DuoShot,
  backdrop: BackdropId,
  hostLight: number,
  guestLight: number,
  segmenter: ImageSegmenter | null
): Promise<string> {
  const cutter = backdrop === 'rooms' ? null : segmenter;
  const [host, guest] = await Promise.all([prepareLayer(shot.host, cutter), prepareLayer(shot.guest, cutter)]);
  const h = { ...host, light: hostLight };
  const g = { ...guest, light: guestLight };
  const { canvas, ctx } = makeCanvas(PHOTO_HEIGHT * DUO_CELL_ASPECT, PHOTO_HEIGHT);
  drawScene(ctx, shot.hostOnLeft ? h : g, shot.hostOnLeft ? g : h, backdrop);
  return canvas.toDataURL('image/jpeg', 0.93);
}
