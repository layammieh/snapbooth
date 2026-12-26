import React from 'react';

interface SaveSheetProps {
  imageUrl: string;
  onClose: () => void;
}

/** Shown on phones, where saving to Photos needs a long-press or the share sheet. */
export function SaveSheet({ imageUrl, onClose }: SaveSheetProps) {
  return (
    <div
      className="modal-overlay"
      onClick={() => onClose()}
      style={{ zIndex: 99999, padding: '1rem' }}
    >
      <div
        className="modal-box"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: 360,
          width: '100%',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1rem',
          textAlign: 'center',
        }}
      >
        <h3 style={{ margin: 0, fontFamily: 'Playfair Display, serif', fontSize: '1.2rem', color: 'var(--brown)' }}>
          Your Photo Strip is Ready! 📸
        </h3>
        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--warm-gray)' }}>
          Press & hold the photo below and tap <strong>"Save to Photos"</strong> or use the button below:
        </p>

        <div style={{
          maxHeight: '50vh',
          overflowY: 'auto',
          borderRadius: 10,
          boxShadow: 'var(--shadow-md)',
          background: 'var(--cream)',
          padding: 4,
        }}>
          <img
            src={imageUrl}
            alt="Snapbooth Strip"
            style={{
              maxHeight: '48vh',
              width: 'auto',
              display: 'block',
              borderRadius: 6,
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', width: '100%' }}>
          <button
            className="btn-primary"
            onClick={async () => {
              try {
                const res = await fetch(imageUrl);
                const blob = await res.blob();
                const file = new File([blob], `snapbooth-${Date.now()}.png`, { type: 'image/png' });
                if (navigator.canShare && navigator.canShare({ files: [file] })) {
                  await navigator.share({ files: [file], title: 'Snapbooth' });
                }
              } catch {}
            }}
            style={{ flex: 1, padding: '0.6rem', fontSize: '0.85rem', justifyContent: 'center' }}
          >
            Share / Save to Photos
          </button>
          <button
            className="btn-secondary"
            onClick={() => onClose()}
            style={{ padding: '0.6rem 1rem', fontSize: '0.85rem' }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
