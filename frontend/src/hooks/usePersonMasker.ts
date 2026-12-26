import { useCallback, useEffect, useState } from 'react';
import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import { loadPersonMasker } from '../services/personMask';

/** Loads the person cut-out tool once `wanted` is true. */
export function usePersonMasker(wanted: boolean) {
  const [segmenter, setSegmenter] = useState<ImageSegmenter | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    loadPersonMasker().then(setSegmenter, (err) => {
      console.error('Could not load the cut-out tool', err);
      setFailed(true);
    });
  }, []);

  useEffect(() => {
    if (wanted && !segmenter) load();
  }, [wanted, segmenter, load]);

  return { segmenter, failed, retry: load };
}
