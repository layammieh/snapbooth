import React, { useState } from 'react';
import { Camera, Download, SlidersHorizontal, Sticker, Layout, Image } from 'lucide-react';
import { PhotoStrip } from './PhotoStrip';
import { FilterPanel } from './FilterPanel';
import { StickerPanel } from './StickerPanel';
import type { Editor } from '../hooks/useEditor';

type CustomizeTab = 'place' | 'filters' | 'borders' | 'stickers';

interface CustomizeStepProps {
  editor: Editor;
  footerText: string;
  onFooterTextChange: (text: string) => void;
  onDownload: () => void;
  isExporting: boolean;
  onRetake: () => void;
  onAddPhoto: () => void;
  onRemovePhoto: (id: string) => void;
  duo?: boolean;
  /** Adds a "Place" tab for the long-distance booth */
  placePanel?: React.ReactNode;
}

export function CustomizeStep({
  editor, footerText, onFooterTextChange, onDownload, isExporting, onRetake, onAddPhoto, onRemovePhoto, duo = false, placePanel,
}: CustomizeStepProps) {
  const [customizeTab, setCustomizeTab] = useState<CustomizeTab>(placePanel ? 'place' : 'filters');
  const sampleImage = editor.photos[0]?.dataUrl;

  return (
    <div className="booth-customize-grid" style={{
      height: '100%',
      display: 'grid',
      gridTemplateColumns: '1fr 380px',
      gap: '1rem',
      maxWidth: 1250,
      margin: '0 auto',
      width: '100%',
      overflow: 'hidden',
    }}>
      {/* Left: Strip Preview and Quick Controls */}
      <div className="card booth-customize-preview" style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        padding: '1.5rem 1rem',
        overflowY: 'auto',
        maxHeight: '100%',
        background: 'linear-gradient(135deg, rgba(255,249,242,0.8), rgba(247,221,229,0.3))',
      }}>
        <div style={{
          width: '100%',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          flex: 1,
          padding: '0.5rem 0',
        }}>
          <PhotoStrip
            photos={editor.photos}
            layout={editor.layout}
            background={editor.background}
            borderWidth={editor.borderWidth}
            borderColor={editor.borderColor}
            activeFilter={editor.filter}
            adjustments={editor.adjustments}
            stickers={editor.stickers}
            selectedStickerId={editor.selectedStickerId}
            onSelectSticker={editor.selectSticker}
            onUpdateSticker={editor.updateSticker}
            onRemoveSticker={editor.removeSticker}
            footerText={footerText}
            onFooterTextChange={onFooterTextChange}
            onRemovePhoto={onRemovePhoto}
            onEmptySlotClick={onAddPhoto}
            selectedIndex={editor.selectedPhotoIndex}
              duo={duo}
          />
        </div>

        <div style={{
          display: 'flex',
          gap: '0.75rem',
          marginTop: '1rem',
          width: '100%',
          justifyContent: 'center',
          flexWrap: 'wrap',
          flexShrink: 0,
        }}>
          <button
            className="btn-primary"
            onClick={onDownload}
            disabled={isExporting}
            style={{ padding: '0.75rem 2rem', fontSize: '0.95rem' }}
          >
            <Download size={18} /> Download
          </button>
          <button
            className="btn-secondary"
            onClick={onRetake}
            style={{ padding: '0.75rem 1.25rem', fontSize: '0.85rem' }}
          >
            <Camera size={16} /> Retake Photos
          </button>
        </div>
      </div>

      {/* Right: Customization Controls (Filters, Borders, Stickers) */}
      <div className="card" style={{
        display: 'flex',
        flexDirection: 'column',
        padding: 0,
        overflow: 'hidden',
      }}>
        {/* Tabs */}
        <div style={{
          display: 'flex',
          padding: '0.65rem 0.75rem',
          gap: '0.5rem',
          borderBottom: '1.5px solid rgba(212,160,181,0.3)',
          background: 'linear-gradient(180deg, #F5EAE6 0%, #EDE1DC 100%)',
          boxShadow: 'inset 0 1px 3px rgba(81,65,59,0.06)',
        }}>
          {[
            ...(placePanel ? [{ id: 'place', label: 'Place', icon: <Image size={15} /> }] : []),
              { id: 'filters', label: 'Filters', icon: <SlidersHorizontal size={15} /> },
            { id: 'borders', label: 'Borders & Color', icon: <Layout size={15} /> },
            { id: 'stickers', label: 'Stickers', icon: <Sticker size={15} /> },
          ].map((tab) => {
            const isActive = customizeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setCustomizeTab(tab.id as CustomizeTab)}
                className={isActive ? 'tab-active' : 'tab-inactive'}
                style={{
                  flex: 1,
                  padding: '0.6rem 0.5rem',
                  fontSize: '0.8rem',
                  fontWeight: isActive ? 700 : 500,
                  cursor: 'pointer',
                  border: isActive ? '1.5px solid var(--dusty-rose)' : '1px solid rgba(140,123,117,0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  borderRadius: 12,
                  background: isActive ? '#FFFFFF' : 'rgba(255,255,255,0.5)',
                  color: isActive ? 'var(--brown)' : 'var(--warm-gray)',
                  boxShadow: isActive ? '0 2px 8px rgba(81,65,59,0.12)' : 'none',
                  transition: 'all 0.2s ease',
                }}
              >
                <span style={{ color: isActive ? 'var(--dusty-rose)' : 'inherit', display: 'flex', alignItems: 'center' }}>
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1.25rem' }}>
          {customizeTab === 'place' && placePanel}
            {customizeTab === 'filters' && (
            <FilterPanel
              sampleImage={sampleImage}
              activeFilter={editor.filter}
              adjustments={editor.adjustments}
              onFilterChange={editor.setFilter}
              onAdjustmentChange={(k, v) => editor.updateAdjustment(k, v)}
            />
          )}

          {customizeTab === 'borders' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <p className="section-label">Border Width</p>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={editor.borderWidth}
                    onChange={(e) => editor.setBorder(parseInt(e.target.value) || 0, editor.borderColor)}
                    style={{ flex: 1 }}
                  />
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--brown)', minWidth: 36 }}>
                    {editor.borderWidth}px
                  </span>
                </div>
              </div>

              <div>
                <p className="section-label">Border Color</p>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                  {['#FFFFFF', '#51413B', '#D4A0B5', '#E9E1F5', '#000000', '#FDE8EF', '#D4E8D4', '#E8C47C'].map((c) => (
                    <button
                      key={c}
                      onClick={() => editor.setBorder(editor.borderWidth, c)}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        background: c,
                        border: editor.borderColor === c ? '2.5px solid var(--brown)' : '1.5px solid rgba(0,0,0,0.15)',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    />
                  ))}
                </div>
                <input
                  type="color"
                  className="input-field"
                  value={editor.borderColor}
                  onChange={(e) => editor.setBorder(editor.borderWidth, e.target.value)}
                  style={{ height: 38, padding: '2px 6px', width: '100%' }}
                />
              </div>

              <div>
                <p className="section-label">Background Color</p>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                  {['#FFFFFF', '#FFF9F2', '#F7DDE5', '#E9E1F5', '#000000', '#FDE8EF', '#D4E8D4', '#1a1a2e'].map((c) => (
                    <button
                      key={c}
                      onClick={() => editor.setBackground(c)}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        background: c,
                        border: editor.background === c ? '2.5px solid var(--brown)' : '1.5px solid rgba(0,0,0,0.15)',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    />
                  ))}
                </div>
                <input
                  type="color"
                  className="input-field"
                  value={editor.background}
                  onChange={(e) => editor.setBackground(e.target.value)}
                  style={{ height: 38, padding: '2px 6px', width: '100%' }}
                />
              </div>
            </div>
          )}

          {customizeTab === 'stickers' && (
            <StickerPanel
              stickers={editor.stickers}
              selectedId={editor.selectedStickerId}
              onAddSticker={editor.addSticker}
              onUpdateSticker={editor.updateSticker}
              onRemoveSticker={editor.removeSticker}
              onSelectSticker={editor.selectSticker}
            />
          )}
        </div>
      </div>
    </div>
  );
}
