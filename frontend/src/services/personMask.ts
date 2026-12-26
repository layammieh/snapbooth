import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';

// Google's small person-detection model (about 250 KB). It runs in the browser:
// no picture is uploaded.
const MODEL_URL = import.meta.env.VITE_SEGMENTER_MODEL_URL
  || 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

let loading: Promise<ImageSegmenter> | null = null;

export function loadPersonMasker(): Promise<ImageSegmenter> {
  loading ??= (async () => {
    const { ImageSegmenter } = await import('@mediapipe/tasks-vision');
    const create = (delegate: 'GPU' | 'CPU') => ImageSegmenter.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'IMAGE',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
    try {
      return await create('GPU');
    } catch {
      return create('CPU');
    }
  })();
  // Let a later attempt try again after a network failure
  loading.catch(() => { loading = null; });
  return loading;
}

/**
 * Finds the person in a picture. Returns a canvas that is opaque where they
 * are. Pass the same `memory` for each frame of a video to steady the edges.
 */
export function maskPerson(
  segmenter: ImageSegmenter,
  picture: HTMLCanvasElement,
  memory?: { previous?: Float32Array }
): HTMLCanvasElement {
  const result = segmenter.segment(picture);
  const mask = result.confidenceMasks![0];
  const confidence = mask.getAsFloat32Array();
  const { width, height } = mask;
  const previous = memory?.previous?.length === confidence.length ? memory.previous : undefined;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(width, height);
  const next = memory ? new Float32Array(confidence.length) : undefined;
  for (let i = 0; i < confidence.length; i++) {
    const c = previous ? confidence[i] * 0.65 + previous[i] * 0.35 : confidence[i];
    if (next) next[i] = c;
    // Push uncertain pixels to one side, leaving a narrow soft edge
    const t = Math.min(1, Math.max(0, (c - 0.35) / 0.4));
    image.data[i * 4 + 3] = 255 * t * t * (3 - 2 * t);
  }
  if (memory) memory.previous = next;
  ctx.putImageData(image, 0, 0);
  result.close();
  return canvas;
}
