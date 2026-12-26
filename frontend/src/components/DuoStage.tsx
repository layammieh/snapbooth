import React, { useEffect, useRef } from 'react';
import { Heart, Loader } from 'lucide-react';
import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import type { BackdropId } from '../utils/backdrops';
import { drawScene, findHead, findPerson, grabPicture, PersonLayer } from '../utils/duoScene';

const STAGE_HEIGHT = 560;
const FRAME_MS = 1000 / 24;

interface DuoStageProps {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  localOnLeft: boolean;
  localMirrored: boolean;
  remoteMirrored: boolean;
  localLight: number;
  remoteLight: number;
  backdrop: BackdropId;
  segmenter: ImageSegmenter | null;
  filter?: string;
  localVideoRef: React.RefObject<HTMLVideoElement | null>;
  count?: number | null;
  flashKey?: string | null;
  /** Shown in the partner's half while they are not there */
  placeholder?: React.ReactNode;
  children?: React.ReactNode;
}

/** Both people in one frame, drawn exactly as the photo will be. */
export function DuoStage(props: DuoStageProps) {
  const { localStream, remoteStream, localOnLeft, filter, localVideoRef, count = null, flashKey, placeholder, children } = props;
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  useEffect(() => { propsRef.current = props; });

  useEffect(() => {
    if (localVideoRef.current && localVideoRef.current.srcObject !== localStream) localVideoRef.current.srcObject = localStream;
  }, [localVideoRef, localStream]);
  useEffect(() => {
    if (remoteVideoRef.current && remoteVideoRef.current.srcObject !== remoteStream) remoteVideoRef.current.srcObject = remoteStream;
  }, [remoteStream]);

  useEffect(() => {
    const ctx = canvasRef.current!.getContext('2d')!;
    const people = {
      local: { memory: {} as { previous?: Float32Array }, layer: null as PersonLayer | null },
      remote: { memory: {} as { previous?: Float32Array }, layer: null as PersonLayer | null },
    };
    let frame = 0;
    let last = 0;
    let turn: 'local' | 'remote' = 'local';

    const refresh = (who: 'local' | 'remote') => {
      const p = propsRef.current;
      const person = people[who];
      const video = who === 'local' ? localVideoRef.current : remoteVideoRef.current;
      const stream = who === 'local' ? p.localStream : p.remoteStream;
      const picture = video && stream
        ? grabPicture(video, who === 'local' ? p.localMirrored : p.remoteMirrored, STAGE_HEIGHT)
        : null;
      if (!picture) {
        person.layer = null;
        person.memory = {};
        return;
      }
      const cutOut = p.segmenter && p.backdrop !== 'rooms';
      // Picture and mask come from the same frame, so edges don't trail behind
      const mask = cutOut ? findPerson(p.segmenter!, picture, person.memory) : null;
      const headX = mask ? findHead(mask) : 0.5;
      const before = person.layer?.mask ? person.layer.headX : headX;
      person.layer = {
        picture,
        mask,
        // Follow the head gently so the picture doesn't jitter
        headX: before + (headX - before) * 0.25,
        light: 1,
      };
    };

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < FRAME_MS) return;
      last = now;
      const p = propsRef.current;
      try {
        // Cutting people out is the slow part, so do one person per frame
        if (p.segmenter && p.backdrop !== 'rooms') {
          refresh(turn);
          turn = turn === 'local' ? 'remote' : 'local';
        } else {
          refresh('local');
          refresh('remote');
        }
      } catch (err) {
        console.error('Could not draw the live view', err);
      }
      const local = people.local.layer && { ...people.local.layer, light: p.localLight };
      const remote = people.remote.layer && { ...people.remote.layer, light: p.remoteLight };
      drawScene(ctx, p.localOnLeft ? local : remote, p.localOnLeft ? remote : local, p.backdrop);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [localVideoRef]);

  return (
    <div className="duo-stage">
      {/* Sources for the canvas. They stay rendered because phones pause hidden
          video, and muted because the partner's voice has its own element. */}
      <video ref={localVideoRef} className="duo-source" autoPlay playsInline muted aria-hidden="true" />
      <video ref={remoteVideoRef} className="duo-source" autoPlay playsInline muted aria-hidden="true" />
      <canvas
        ref={canvasRef}
        width={STAGE_HEIGHT * 1.5}
        height={STAGE_HEIGHT}
        role="img"
        aria-label="Live view of you and your partner"
        style={{ filter }}
      />
      <span className="duo-name" style={{ left: localOnLeft ? '25%' : '75%' }}>You</span>
      {remoteStream ? (
        <span className="duo-name" style={{ left: localOnLeft ? '75%' : '25%' }}>Partner <Heart size={10} fill="currentColor" /></span>
      ) : (
        <div className="duo-placeholder" style={{ left: localOnLeft ? '50%' : 0 }}>
          {placeholder ?? <Loader size={26} className="animate-spin" />}
        </div>
      )}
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
