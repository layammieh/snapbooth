import { DUO_CELL_ASPECT } from './stripGeometry';

const HEIGHT = 1200;
const HALF_WIDTH = (HEIGHT * DUO_CELL_ASPECT) / 2;

/** One person's half of the photo: the centre of their camera, cropped as shown on screen. */
export function captureHalf(video: HTMLVideoElement, mirrored: boolean): string | null {
  const { videoWidth: vw, videoHeight: vh } = video;
  if (!vw || !vh || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return null;
  const canvas = document.createElement('canvas');
  canvas.width = HALF_WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  if (mirrored) {
    ctx.translate(HALF_WIDTH, 0);
    ctx.scale(-1, 1);
  }
  const aspect = HALF_WIDTH / HEIGHT;
  const sw = Math.min(vw, vh * aspect);
  const sh = Math.min(vh, vw / aspect);
  ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, HALF_WIDTH, HEIGHT);
  return canvas.toDataURL('image/jpeg', 0.92);
}

/** Joins two halves into a single photo of both people. */
export async function joinHalves(left: string, right: string): Promise<string> {
  const images = await Promise.all([left, right].map((src) => new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Photo could not be read'));
    img.src = src;
  })));
  const canvas = document.createElement('canvas');
  canvas.width = HALF_WIDTH * 2;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;
  images.forEach((img, i) => ctx.drawImage(img, i * HALF_WIDTH, 0, HALF_WIDTH, HEIGHT));
  return canvas.toDataURL('image/jpeg', 0.93);
}
