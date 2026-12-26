import React from 'react';
import { Download, Undo2, Redo2, RefreshCw, Check } from 'lucide-react';
import type { Editor } from '../hooks/useEditor';

export type BoothStep = 'layout' | 'capture' | 'customize';
export type CountdownOption = 0 | 3 | 5 | 10;

interface BoothHeaderProps {
  step: BoothStep;
  onStepChange: (step: BoothStep) => void;
  editor: Editor;
  countdown: CountdownOption;
  onCountdownChange: (seconds: CountdownOption) => void;
  onDownload: () => void;
  isExporting: boolean;
  onReset: () => void;
  /** Locks navigation while a photo is being taken */
  disabled?: boolean;
}

export function BoothHeader({
  step, onStepChange, editor, countdown, onCountdownChange, onDownload, isExporting, onReset, disabled = false,
}: BoothHeaderProps) {
  return (
    <div className="booth-header">
      {/* Step indicators */}
      <div className="booth-stepper">
        {([
          { id: 'layout', label: '1. Choose Layout' },
          { id: 'capture', label: '2. Capture Photos' },
          { id: 'customize', label: '3. Customize & Download' },
        ] as { id: BoothStep; label: string }[]).map((s, idx) => {
          const isActive = step === s.id;
          const isCompleted =
            (s.id === 'layout' && (step === 'capture' || step === 'customize')) ||
            (s.id === 'capture' && step === 'customize');

          return (
            <React.Fragment key={s.id}>
              {idx > 0 && (
                <div className="stepper-divider" style={{
                  width: 20,
                  height: 2,
                  background: isCompleted ? 'var(--dusty-rose)' : 'rgba(247,221,229,0.7)',
                  borderRadius: 1,
                }} />
              )}
              <button
                onClick={() => onStepChange(s.id)}
                disabled={disabled || (s.id === 'customize' && editor.photos.length === 0)}
                aria-current={isActive ? 'step' : undefined}
                className="stepper-btn"
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: (s.id === 'customize' && editor.photos.length === 0) ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.2rem 0.5rem',
                  borderRadius: 20,
                  color: isActive ? 'var(--brown)' : isCompleted ? 'var(--dusty-rose)' : 'var(--warm-gray)',
                  fontWeight: isActive ? 700 : isCompleted ? 600 : 400,
                  fontSize: '0.85rem',
                }}
              >
                <span style={{
                  width: 20,
                  height: 20,
                  borderRadius: '50%',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.7rem',
                  background: isActive ? 'var(--brown)' : isCompleted ? 'var(--soft-pink)' : 'var(--cream)',
                  color: isActive ? '#fff' : isCompleted ? 'var(--brown)' : 'var(--warm-gray)',
                }}>
                  {isCompleted ? <Check size={12} /> : idx + 1}
                </span>
                <span className="stepper-label">{s.label.split('. ')[1]}</span>
              </button>
            </React.Fragment>
          );
        })}
      </div>

      {/* Global actions */}
      <div className="booth-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        {step === 'capture' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', marginRight: '0.5rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--warm-gray)' }}>Timer:</span>
            {([0, 3, 5, 10] as CountdownOption[]).map((n) => (
              <button
                key={n}
                onClick={() => onCountdownChange(n)}
                disabled={disabled}
                style={{
                  padding: '0.2rem 0.5rem',
                  borderRadius: 6,
                  border: `1.5px solid ${countdown === n ? 'var(--dusty-rose)' : 'rgba(247,221,229,0.7)'}`,
                  background: countdown === n ? 'var(--soft-pink)' : 'transparent',
                  fontSize: '0.75rem',
                  fontWeight: countdown === n ? 700 : 400,
                  cursor: 'pointer',
                  color: countdown === n ? 'var(--brown)' : 'var(--warm-gray)',
                }}
              >
                {n === 0 ? 'Off' : `${n}s`}
              </button>
            ))}
          </div>
        )}

        {step === 'customize' && (
          <>
            <button
              className="btn-icon"
              onClick={editor.undo}
              disabled={!editor.canUndo}
              data-tooltip="Undo"
              style={{ opacity: editor.canUndo ? 1 : 0.4 }}
            >
              <Undo2 size={16} />
            </button>
            <button
              className="btn-icon"
              onClick={editor.redo}
              disabled={!editor.canRedo}
              data-tooltip="Redo"
              style={{ opacity: editor.canRedo ? 1 : 0.4 }}
            >
              <Redo2 size={16} />
            </button>
            <button
              className="btn-primary"
              onClick={onDownload}
              disabled={isExporting}
              style={{ padding: '0.45rem 1.25rem', fontSize: '0.85rem' }}
            >
              <Download size={15} /> Download Photo
            </button>
          </>
        )}

        <button
          className="btn-ghost"
          onClick={onReset}
          disabled={disabled}
          style={{ fontSize: '0.8rem', padding: '0.3rem 0.6rem' }}
        >
          <RefreshCw size={13} /> Reset
        </button>
      </div>
    </div>
  );
}
