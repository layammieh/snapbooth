import { useState, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
  EditorState, CapturedPhoto, StickerItem, FilterType, AdjustmentSettings,
  LayoutType, PrintSettings, DEFAULT_ADJUSTMENTS, EditorHistoryEntry
} from '../types';

const DEFAULT_PRINT: PrintSettings = {
  width: 4, height: 6, unit: 'in', dpi: 300, orientation: 'portrait',
};

const INITIAL_STATE: EditorState = {
  photos: [],
  selectedPhotoIndex: null,
  layout: '4strip',
  filter: 'original',
  adjustments: { ...DEFAULT_ADJUSTMENTS },
  stickers: [],
  selectedStickerId: null,
  background: '#FFFFFF',
  borderWidth: 16,
  borderColor: '#FFFFFF',
  printSettings: DEFAULT_PRINT,
  past: [],
  future: [],
};

// Edits to the same thing in quick succession (dragging a sticker, sliding a
// slider) undo as one step.
const COALESCE_MS = 700;

type Design = Partial<EditorHistoryEntry>;

function snapshot(state: EditorState, keys: string[]): Design {
  return Object.fromEntries(keys.map((k) => [k, state[k as keyof EditorHistoryEntry]]));
}

function commit(state: EditorState, patch: Design, tag: string, at: number): EditorState {
  const last = state.past[state.past.length - 1];
  const merge = last && last.tag === tag && at - last.at < COALESCE_MS && state.future.length === 0;
  const past = merge
    ? [...state.past.slice(0, -1), { ...last, at }]
    : [...state.past.slice(-99), { tag, at, design: snapshot(state, Object.keys(patch)) }];
  return { ...state, ...patch, past, future: [] };
}

export function useEditor() {
  const [state, setState] = useState<EditorState>(INITIAL_STATE);

  const edit = useCallback((tag: string, change: (s: EditorState) => Design) => {
    const at = Date.now();
    setState((s) => commit(s, change(s), tag, at));
  }, []);

  const addPhoto = useCallback((dataUrl: string, id: string = uuidv4()) => {
    const photo: CapturedPhoto = {
      id,
      dataUrl,
      capturedAt: new Date(),
      filter: 'original',
      adjustments: { ...DEFAULT_ADJUSTMENTS },
    };
    setState((s) => ({ ...s, photos: [...s.photos, photo] }));
    return photo;
  }, []);

  const removePhoto = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      photos: s.photos.filter((p) => p.id !== id),
      selectedPhotoIndex: null,
    }));
  }, []);

  const setPhotos = useCallback((photos: CapturedPhoto[]) => {
    setState((s) => ({ ...s, photos, selectedPhotoIndex: null }));
  }, []);

  const setLayout = useCallback((layout: LayoutType) => {
    setState((s) => ({ ...s, layout }));
  }, []);

  const setFilter = useCallback((filter: FilterType) => {
    edit('filter', () => ({ filter }));
  }, [edit]);

  const updateAdjustment = useCallback(<K extends keyof AdjustmentSettings>(
    key: K, value: AdjustmentSettings[K]
  ) => {
    edit(`adjust:${key}`, (s) => ({ adjustments: { ...s.adjustments, [key]: value } }));
  }, [edit]);

  const addSticker = useCallback((sticker: Omit<StickerItem, 'id'>) => {
    const newSticker: StickerItem = { ...sticker, id: uuidv4() };
    edit(`add:${newSticker.id}`, (s) => ({ stickers: [...s.stickers, newSticker] }));
    setState((s) => ({ ...s, selectedStickerId: newSticker.id }));
    return newSticker.id;
  }, [edit]);

  const updateSticker = useCallback((id: string, updates: Partial<StickerItem>) => {
    edit(`sticker:${id}`, (s) => ({
      stickers: s.stickers.map((st) => st.id === id ? { ...st, ...updates } : st),
    }));
  }, [edit]);

  const removeSticker = useCallback((id: string) => {
    edit(`remove:${id}`, (s) => ({ stickers: s.stickers.filter((st) => st.id !== id) }));
    setState((s) => ({ ...s, selectedStickerId: null }));
  }, [edit]);

  const selectSticker = useCallback((id: string | null) => {
    setState((s) => ({ ...s, selectedStickerId: id }));
  }, []);

  const setBackground = useCallback((color: string) => {
    edit('background', () => ({ background: color }));
  }, [edit]);

  const setBorder = useCallback((width: number, color: string) => {
    edit('border', () => ({ borderWidth: width, borderColor: color }));
  }, [edit]);

  const setPrintSettings = useCallback((settings: Partial<PrintSettings>) => {
    setState((s) => ({ ...s, printSettings: { ...s.printSettings, ...settings } }));
  }, []);

  // Changes made elsewhere (a partner's edits) stay out of this undo history
  const applyExternal = useCallback((patch: Design & { layout?: LayoutType }) => {
    setState((s) => ({ ...s, ...patch }));
  }, []);

  const undo = useCallback(() => {
    setState((s) => {
      const last = s.past[s.past.length - 1];
      if (!last) return s;
      const redoEntry = { ...last, at: 0, design: snapshot(s, Object.keys(last.design)) };
      return { ...s, ...last.design, past: s.past.slice(0, -1), future: [...s.future, redoEntry] };
    });
  }, []);

  const redo = useCallback(() => {
    setState((s) => {
      const next = s.future[s.future.length - 1];
      if (!next) return s;
      const undoEntry = { ...next, at: 0, design: snapshot(s, Object.keys(next.design)) };
      return { ...s, ...next.design, past: [...s.past, undoEntry], future: s.future.slice(0, -1) };
    });
  }, []);

  // Start over: photos and decorations go, the chosen layout stays
  const resetAll = useCallback(() => {
    setState((s) => ({ ...INITIAL_STATE, layout: s.layout, printSettings: s.printSettings }));
  }, []);

  return {
    ...state,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    addPhoto,
    removePhoto,
    setPhotos,
    setLayout,
    setFilter,
    updateAdjustment,
    addSticker,
    updateSticker,
    removeSticker,
    selectSticker,
    setBackground,
    setBorder,
    setPrintSettings,
    applyExternal,
    undo,
    redo,
    resetAll,
  };
}

export type Editor = ReturnType<typeof useEditor>;
