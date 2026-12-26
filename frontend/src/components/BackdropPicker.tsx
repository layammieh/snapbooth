import React, { useEffect, useRef, useState } from 'react';
import { Columns2, Users } from 'lucide-react';
import { BackdropId, getBackdropThumb, SceneId, SCENES } from '../utils/backdrops';

interface BackdropPickerProps {
  value: BackdropId;
  onChange: (id: BackdropId) => void;
}

/** Same background for both, or each person's own room. */
export function BackdropPicker({ value, onChange }: BackdropPickerProps) {
  const together = value !== 'rooms';
  // Remembered so switching back returns to the scene they had
  const [lastScene, setLastScene] = useState<SceneId>('curtain');
  if (together && value !== lastScene) setLastScene(value);

  // Keep the chosen scene in view, also when the partner picks it
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = listRef.current;
    const chosen = list?.querySelector<HTMLElement>('.active');
    if (list && chosen) list.scrollLeft = chosen.offsetLeft - (list.clientWidth - chosen.offsetWidth) / 2;
  }, [value]);

  return (
    <div className="backdrop-picker">
      <div className="backdrop-mode" role="group" aria-label="Same background or separate">
        <button type="button" className={together ? 'active' : ''} aria-pressed={together} onClick={() => onChange(lastScene)}>
          <Users size={15} /> Same background
        </button>
        <button type="button" className={together ? '' : 'active'} aria-pressed={!together} onClick={() => onChange('rooms')}>
          <Columns2 size={15} /> Separate frames
        </button>
      </div>
      {together ? (
        <div className="backdrop-scenes" role="group" aria-label="Shared background" ref={listRef}>
          {SCENES.map(({ id, label }) => (
            <button key={id} type="button" className={value === id ? 'active' : ''} aria-pressed={value === id} onClick={() => onChange(id)}>
              <span className="backdrop-thumb" style={{ background: `url(${getBackdropThumb(id)}) center / cover` }} />
              {label}
            </button>
          ))}
        </div>
      ) : (
        <p className="ldr-note">Each of you keeps your own room behind you.</p>
      )}
    </div>
  );
}

interface LightSlidersProps {
  mine: number;
  partner: number;
  onMineChange: (value: number) => void;
  onPartnerChange: (value: number) => void;
}

/** Evens out two differently lit rooms. */
export function LightSliders({ mine, partner, onMineChange, onPartnerChange }: LightSlidersProps) {
  const rows = [
    { label: 'You', value: mine, set: onMineChange },
    { label: 'Partner', value: partner, set: onPartnerChange },
  ];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {rows.map(({ label, value, set }) => (
        <label key={label} className="light-row">
          <span>{label}</span>
          <input type="range" min={0.5} max={1.8} step={0.05} value={value} onChange={(e) => set(Number(e.target.value))} />
          <span>{Math.round(value * 100)}%</span>
        </label>
      ))}
    </div>
  );
}
