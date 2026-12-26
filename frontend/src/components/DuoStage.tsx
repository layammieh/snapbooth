import React, { useEffect, useRef } from 'react';
import { Heart, Loader } from 'lucide-react';

export function StreamVideo({ stream, mirrored, filter, videoRef, label }: {
  stream: MediaStream | null;
  mirrored: boolean;
  filter?: string;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
  label: string;
}) {
  const ownRef = useRef<HTMLVideoElement>(null);
  const ref = videoRef ?? ownRef;
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
  }, [ref, stream]);

  // Always muted: the partner's voice plays from its own element
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      aria-label={label}
      style={{ transform: mirrored ? 'scaleX(-1)' : 'none', filter }}
    />
  );
}

interface DuoStageProps {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  localOnLeft: boolean;
  localMirrored: boolean;
  remoteMirrored: boolean;
  filter?: string;
  localVideoRef?: React.RefObject<HTMLVideoElement | null>;
  count?: number | null;
  flashKey?: string | null;
  /** Shown in the partner's half while they are not there */
  placeholder?: React.ReactNode;
  children?: React.ReactNode;
}

/** Both cameras in one frame, cropped exactly as the photo will be. */
export function DuoStage({
  localStream, remoteStream, localOnLeft, localMirrored, remoteMirrored,
  filter, localVideoRef, count = null, flashKey, placeholder, children,
}: DuoStageProps) {
  return (
    <div className="duo-stage">
      <div className="duo-half" style={{ order: localOnLeft ? 0 : 1 }}>
        <StreamVideo stream={localStream} mirrored={localMirrored} filter={filter} videoRef={localVideoRef} label="Your camera" />
        <span className="duo-name">You</span>
      </div>
      <div className="duo-half" style={{ order: localOnLeft ? 1 : 0 }}>
        {remoteStream ? (
          <>
            <StreamVideo stream={remoteStream} mirrored={remoteMirrored} filter={filter} label="Your partner's camera" />
            <span className="duo-name">Partner <Heart size={10} fill="currentColor" /></span>
          </>
        ) : (
          <div className="duo-placeholder">
            {placeholder ?? <Loader size={26} className="animate-spin" />}
          </div>
        )}
      </div>
      {count !== null && (
        <div className="countdown-overlay">
          <div key={count} className="countdown-number animate-countdown">{count}</div>
        </div>
      )}
      {flashKey && <div key={flashKey} className="duo-flash" />}
      {children}
    </div>
  );
}
