import React, { useState, useCallback } from 'react';
import { ArrowRight, ArrowLeft } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { BoothHeader, BoothStep, CountdownOption } from '../components/BoothHeader';
import { CameraView } from '../components/CameraView';
import { CustomizeStep } from '../components/CustomizeStep';
import { PhotoStrip } from '../components/PhotoStrip';
import { LayoutSelector } from '../components/LayoutSelector';
import { SaveSheet } from '../components/SaveSheet';
import { ToastContainer } from '../components/ToastContainer';
import { useEditor } from '../hooks/useEditor';
import { useStripExport } from '../hooks/useStripExport';
import { useToast } from '../hooks/useToast';
import { uploadToCloudinary } from '../services/cloudinary';
import { saveCreation } from '../services/db';
import { getPhotoCountForLayout, Creation } from '../types';

export function BoothPage() {
  const editor = useEditor();
  const { toasts, addToast, removeToast } = useToast();

  const [step, setStep] = useState<BoothStep>('layout');
  const [footerText, setFooterText] = useState('Snapbooth');
  const [countdown, setCountdown] = useState<CountdownOption>(3);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const { render, download, isExporting, previewImageUrl, closePreview } = useStripExport(editor, footerText, addToast);

  const maxPhotos = getPhotoCountForLayout(editor.layout);

  const handleCapture = useCallback((dataUrl: string) => {
    editor.addPhoto(dataUrl);
    if (editor.photos.length + 1 >= maxPhotos) {
      addToast(`All ${maxPhotos} photos captured! Moving to customization ✨`, 'success');
      setTimeout(() => {
        setStep('customize');
      }, 700);
    }
  }, [editor, maxPhotos, addToast]);

  const handleUpload = useCallback(async () => {
    if (editor.photos.length === 0) {
      addToast('Capture at least one photo first!', 'warning');
      return;
    }
    setIsUploading(true);
    setUploadProgress(0);

    try {
      const dataUrl = await render();

      const publicId = `snap-${uuidv4().slice(0, 8)}`;
      const result = await uploadToCloudinary(dataUrl, publicId, (p) => setUploadProgress(p));

      const creation: Creation = {
        id: uuidv4(),
        sessionId: uuidv4(),
        cloudinaryPublicId: result.publicId,
        cloudinaryUrl: result.secureUrl,
        thumbnailUrl: result.secureUrl,
        width: result.width,
        height: result.height,
        format: result.format,
        layout: editor.layout,
        uploadedAt: new Date(),
      };

      await saveCreation(creation);
      addToast('Saved to Cloud & Gallery! ☁️', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      addToast(msg.includes('signature') ? 'Backend not configured. Check Cloudinary settings.' : msg, 'error');
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  }, [editor.photos.length, editor.layout, render, addToast]);

  const restartWorkflow = () => {
    editor.resetAll();
    setFooterText('Snapbooth');
    setStep('layout');
  };

  const retakePhotos = () => {
    editor.setPhotos([]);
    setStep('capture');
  };

  return (
    <div className="booth-workflow-container">
      <BoothHeader
        step={step}
        onStepChange={setStep}
        editor={editor}
        countdown={countdown}
        onCountdownChange={setCountdown}
        onDownload={download}
        isExporting={isExporting}
        onReset={restartWorkflow}
        disabled={isCapturing}
      />

      {/* Main Step Body */}
      <div className="booth-step-body" style={{ flex: 1, overflow: 'auto', padding: '1rem', display: 'flex', flexDirection: 'column' }}>
        {/* STEP 1: LAYOUT SELECTION */}
        {step === 'layout' && (
          <div className="booth-layout-step" style={{
            maxWidth: 920,
            margin: '0 auto',
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '1.25rem',
            padding: '0.5rem',
          }}>
            <div style={{ textAlign: 'center' }}>
              <h2 style={{ fontFamily: 'Playfair Display, serif', fontSize: '1.8rem', color: 'var(--brown)', margin: '0 0 0.35rem' }}>
                Select Your Photo Strip Layout
              </h2>
              <p style={{ color: 'var(--warm-gray)', fontSize: '0.9rem', margin: 0 }}>
                Pick your classic vertical photostrip or grid format before taking photos.
              </p>
            </div>

            <div className="card" style={{ width: '100%', padding: '1.25rem 1.5rem', overflow: 'visible' }}>
              <LayoutSelector active={editor.layout} onChange={editor.setLayout} />
            </div>

            <button
              className="btn-primary animate-pulse-glow"
              onClick={() => setStep('capture')}
              style={{
                padding: '0.85rem 2.8rem',
                fontSize: '1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                boxShadow: 'var(--shadow-md)',
              }}
            >
              Continue to Camera ({maxPhotos} {maxPhotos === 1 ? 'Photo' : 'Photos'})
              <ArrowRight size={18} />
            </button>
          </div>
        )}

        {/* STEP 2: CAPTURE PHOTOS */}
        {step === 'capture' && (
          <div className="booth-capture-grid" style={{
            height: '100%',
            display: 'grid',
            gridTemplateColumns: '1fr 340px',
            gap: '1rem',
            maxWidth: 1200,
            margin: '0 auto',
            width: '100%',
            overflow: 'hidden',
          }}>
            {/* Camera Frame */}
            <div className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <CameraView
                onCapture={handleCapture}
                countdownSeconds={countdown}
                isCapturing={isCapturing}
                onCaptureStart={() => setIsCapturing(true)}
                onCaptureEnd={() => setIsCapturing(false)}
                maxPhotos={maxPhotos}
                currentPhotoCount={editor.photos.length}
                activeFilter={editor.filter}
                adjustments={editor.adjustments}
              />
            </div>

            {/* Live Strip Progress */}
            <div className="card booth-capture-sidebar" style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: '1rem',
              overflowY: 'auto',
            }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <span style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--brown)' }}>
                    Your Photo Strip
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--dusty-rose)', fontWeight: 600 }}>
                    {editor.photos.length} / {maxPhotos}
                  </span>
                </div>

                <PhotoStrip
                  photos={editor.photos}
                  layout={editor.layout}
                  background={editor.background}
                  borderWidth={editor.borderWidth}
                  borderColor={editor.borderColor}
                  activeFilter={editor.filter}
                  adjustments={editor.adjustments}
                  footerText={footerText}
                  onRemovePhoto={editor.removePhoto}
                  selectedIndex={editor.selectedPhotoIndex}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '1rem' }}>
                {editor.photos.length >= maxPhotos ? (
                  <button
                    className="btn-primary animate-pulse-glow"
                    onClick={() => setStep('customize')}
                    style={{ width: '100%', justifyContent: 'center', padding: '0.75rem' }}
                  >
                    Proceed to Customize <ArrowRight size={16} />
                  </button>
                ) : (
                  <p style={{ textAlign: 'center', fontSize: '0.75rem', color: 'var(--warm-gray)', margin: 0 }}>
                    Take {maxPhotos - editor.photos.length} more {maxPhotos - editor.photos.length === 1 ? 'photo' : 'photos'} to finish!
                  </p>
                )}

                <button
                  className="btn-ghost"
                  onClick={() => setStep('layout')}
                  style={{ width: '100%', justifyContent: 'center', fontSize: '0.8rem' }}
                >
                  <ArrowLeft size={14} /> Change Layout
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: CUSTOMIZE & DOWNLOAD */}
        {step === 'customize' && (
          <CustomizeStep
            editor={editor}
            footerText={footerText}
            onFooterTextChange={setFooterText}
            onDownload={download}
            isExporting={isExporting}
            onRetake={retakePhotos}
            onAddPhoto={() => setStep('capture')}
            onRemovePhoto={editor.removePhoto}
          />
        )}
      </div>

      <ToastContainer toasts={toasts} onRemove={removeToast} />
      {previewImageUrl && <SaveSheet imageUrl={previewImageUrl} onClose={closePreview} />}
    </div>
  );
}
