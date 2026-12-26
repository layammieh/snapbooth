import { useCallback, useState } from 'react';
import { renderPhotoStrip, downloadCanvas, getPrintPixels } from '../utils/canvas';
import type { Editor } from './useEditor';
import type { ToastType } from '../types';

export function useStripExport(
  editor: Editor,
  footerText: string,
  addToast: (message: string, type?: ToastType) => void,
  duo = false
) {
  const [isExporting, setIsExporting] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  const render = useCallback(() => {
    // Each person only gets half a frame, so long-distance strips are drawn at
    // twice the resolution to keep faces sharp.
    const width = getPrintPixels(editor.printSettings, editor.layout).width * (duo ? 2 : 1);
    return renderPhotoStrip(
      editor.photos.map((p) => p.dataUrl),
      { ...editor, footerText },
      width,
      duo
    );
  }, [editor, footerText, duo]);

  const download = useCallback(async () => {
    if (editor.photos.length === 0) {
      addToast('Capture at least one photo first!', 'warning');
      return;
    }
    setIsExporting(true);
    try {
      const dataUrl = await render();
      const isMobile = /iPad|iPhone|iPod|Android/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (isMobile) setPreviewImageUrl(dataUrl);
      await downloadCanvas(dataUrl, `snapbooth-${Date.now()}.png`, 'png');
      addToast('Photo strip ready! 🎉', 'success');
    } catch {
      addToast('Export failed. Please try again.', 'error');
    } finally {
      setIsExporting(false);
    }
  }, [editor.photos.length, render, addToast]);

  const closePreview = useCallback(() => setPreviewImageUrl(null), []);

  return { render, download, isExporting, previewImageUrl, closePreview };
}
