import React from 'react';
import { BACKDROPS, BackdropId, getBackdropThumb } from '../utils/backdrops';

interface BackdropPickerProps {
  value: BackdropId;
  onChange: (id: BackdropId) => void;
}

export function BackdropPicker({ value, onChange }: BackdropPickerProps) {
  return (
    <div className="backdrop-picker" role="group" aria-label="Background">
      {BACKDROPS.map(({ id, label }) => {
        const thumb = getBackdropThumb(id);
        return (
          <button key={id} type="button" className={value === id ? 'active' : ''} aria-pressed={value === id} onClick={() => onChange(id)}>
            <span
              className="backdrop-thumb"
              style={{ background: thumb ? `url(${thumb}) center / cover` : 'linear-gradient(90deg, #cdb8a6 50%, #8f7f86 50%)' }}
            />
            {label}
          </button>
        );
      })}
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
