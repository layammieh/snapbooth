import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowLeftRight, ArrowRight, Camera, FlipHorizontal2, LogOut, Mic, MicOff, RefreshCcw, Wifi, WifiOff,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { BoothHeader, BoothStep, CountdownOption } from '../components/BoothHeader';
import { BackdropPicker, LightSliders } from '../components/BackdropPicker';
import { CustomizeStep } from '../components/CustomizeStep';
import { DuoStage } from '../components/DuoStage';
import { LayoutSelector } from '../components/LayoutSelector';
import { InviteCard, LdrLobby } from '../components/LdrLobby';
import { PhotoStrip } from '../components/PhotoStrip';
import { SaveSheet } from '../components/SaveSheet';
import { ToastContainer } from '../components/ToastContainer';
import { useCamera, useCountdown } from '../hooks/useCamera';
import { useEditor } from '../hooks/useEditor';
import { useLdrRoom } from '../hooks/useLdrRoom';
import { usePersonMasker } from '../hooks/usePersonMasker';
import { useSharedState } from '../hooks/useSharedState';
import { useStripExport } from '../hooks/useStripExport';
import { useToast } from '../hooks/useToast';
import { loadIceServers } from '../services/ldrConnection';
import { buildCSSFilter } from '../utils/canvas';
import type { BackdropId } from '../utils/backdrops';
import { captureLayer, DuoShot, LayerData, renderShot } from '../utils/duoScene';
import { CapturedPhoto, DEFAULT_ADJUSTMENTS, EditorHistoryEntry, getPhotoCountForLayout, LayoutType } from '../types';

const PARTNER_PHOTO_TIMEOUT_MS = 20000;

interface SharedBooth extends EditorHistoryEntry {
  step: BoothStep;
  countdown: CountdownOption;
  hostOnLeft: boolean;
  backdrop: BackdropId;
  hostLight: number;
  guestLight: number;
  footerText: string;
  layout: LayoutType;
}

type BoothMessage =
  | { t: 'hello' }
  | { t: 'sync'; shared: SharedBooth; shots: DuoShot[] }
  | { t: 'patch'; patch: Partial<SharedBooth> }
  | { t: 'mirror'; on: boolean }
  | { t: 'ready'; on: boolean }
  | { t: 'ask-shoot' }
  | { t: 'shoot'; id: string; seconds: number; hostOnLeft: boolean }
  | { t: 'half'; id: string; layer: LayerData }
  | { t: 'cancel'; id: string }
  | { t: 'remove'; id: string }
  | { t: 'clear' };

// A photo being taken: complete once both halves are in
interface PendingShot {
  id: string;
  hostOnLeft: boolean;
  mine?: LayerData;
  theirs?: LayerData;
}

const isLayer = (value: unknown): value is LayerData => {
  const layer = value as LayerData | null;
  return !!layer && typeof layer.picture === 'string' && layer.picture.startsWith('data:image/jpeg;base64,')
    && (layer.mask === null || (typeof layer.mask === 'string' && layer.mask.startsWith('data:image/png;base64,')));
};

export function LdrPage() {
  const { code: invitedCode = '' } = useParams();
  const navigate = useNavigate();
  const { toasts, addToast, removeToast } = useToast();
  const editor = useEditor();
  const { setPhotos, applyExternal } = editor;

  const [micWanted, setMicWanted] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const camera = useCamera({ withAudio: micWanted });
  const { count, startCountdown, cancelCountdown } = useCountdown();

  const [step, setStep] = useState<BoothStep>('layout');
  const [countdown, setCountdown] = useState<CountdownOption>(3);
  const [hostOnLeft, setHostOnLeft] = useState(true);
  const [backdrop, setBackdrop] = useState<BackdropId>('curtain');
  const [hostLight, setHostLight] = useState(1);
  const [guestLight, setGuestLight] = useState(1);
  const [shots, setShots] = useState<DuoShot[]>([]);
  const [footerText, setFooterText] = useState('Snapbooth');
  const [partnerMirrored, setPartnerMirrored] = useState(true);
  const [partnerReady, setPartnerReady] = useState(true);
  const [starting, setStarting] = useState(false);
  const [synced, setSynced] = useState(false);
  const [shooting, setShooting] = useState(false);
  const [flashKey, setFlashKey] = useState<string | null>(null);

  const shotRef = useRef<PendingShot | null>(null);
  const shotTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const audioRef = useRef<HTMLAudioElement>(null);

  const handleMessageRef = useRef<(message: BoothMessage) => void>(() => {});
  const room = useLdrRoom<BoothMessage>(useCallback((m) => handleMessageRef.current(m), []));
  const { status, role, send, remoteStream, videoFailed, replaceStream } = room;
  const isHost = role === 'host';
  const connected = status === 'connected';

  // Loaded with separate frames too, so those photos can still switch later
  const masker = usePersonMasker(status !== 'idle');

  // Photos taken before the cut-out tool is ready could never share a background
  const settingUp = backdrop !== 'rooms' && !masker.segmenter && !masker.failed;
  const waitingForPartner = backdrop !== 'rooms' && !partnerReady;

  const maxPhotos = getPhotoCountForLayout(editor.layout);
  const photoCount = Math.min(shots.length, maxPhotos);
  const localOnLeft = isHost ? hostOnLeft : !hostOnLeft;
  const { download, isExporting, previewImageUrl, closePreview } = useStripExport(editor, footerText, addToast, true);

  // ── Shared booth state ────────────────────────────────────────────────
  const { layout, filter, adjustments, stickers, background, borderWidth, borderColor } = editor;
  const shared = useMemo<SharedBooth>(() => ({
    step, countdown, hostOnLeft, backdrop, hostLight, guestLight, footerText, layout, filter, adjustments, stickers, background, borderWidth, borderColor,
  }), [step, countdown, hostOnLeft, backdrop, hostLight, guestLight, footerText, layout, filter, adjustments, stickers, background, borderWidth, borderColor]);

  const applyShared = useCallback((patch: Partial<SharedBooth>) => {
    const { step: s, countdown: c, hostOnLeft: h, backdrop: b, hostLight: hl, guestLight: gl, footerText: f, ...design } = patch;
    if (s !== undefined) setStep(s);
    if (c !== undefined) setCountdown(c);
    if (h !== undefined) setHostOnLeft(h);
    if (b !== undefined) setBackdrop(b);
    if (hl !== undefined) setHostLight(hl);
    if (gl !== undefined) setGuestLight(gl);
    if (f !== undefined) setFooterText(f);
    if (Object.keys(design).length > 0) applyExternal(design);
  }, [applyExternal]);

  const sendPatch = useCallback((patch: Partial<SharedBooth>) => send({ t: 'patch', patch }), [send]);
  const { receive, takeSnapshot } = useSharedState(shared, {
    active: connected && synced, isHost, sendPatch, apply: applyShared,
  });

  // The strip's photos are drawn from both people's layers, so the background
  // and lighting can still change after the photo is taken
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const photos = await Promise.all(shots.map(async (shot): Promise<CapturedPhoto> => ({
          id: shot.id,
          dataUrl: await renderShot(shot, backdrop, hostLight, guestLight, masker.segmenter),
          capturedAt: new Date(),
          filter: 'original',
          adjustments: { ...DEFAULT_ADJUSTMENTS },
        })));
        if (!stale) setPhotos(photos);
      } catch {
        if (!stale) addToast('A photo could not be drawn. Try taking it again.', 'error');
      }
    }, 60);
    return () => { stale = true; clearTimeout(timer); };
  }, [shots, backdrop, hostLight, guestLight, masker.segmenter, setPhotos, addToast]);

  // ── Taking a photo together ───────────────────────────────────────────
  const endShot = useCallback(() => {
    clearTimeout(shotTimerRef.current);
    cancelCountdown();
    shotRef.current = null;
    setShooting(false);
  }, [cancelCountdown]);

  const finishShot = () => {
    const shot = shotRef.current;
    if (!shot?.mine || !shot.theirs) return;
    clearTimeout(shotTimerRef.current);
    shotRef.current = null;
    const { id, hostOnLeft: left, mine, theirs } = shot;
    setShots((s) => [...s, { id, hostOnLeft: left, host: isHost ? mine : theirs, guest: isHost ? theirs : mine }]);
    if (shots.length + 1 >= maxPhotos) {
      addToast(`All ${maxPhotos} photos taken! Time to decorate ✨`, 'success');
      if (isHost) setTimeout(() => setStep('customize'), 900);
    }
    setShooting(false);
  };

  const snap = () => {
    const shot = shotRef.current;
    if (!shot) return;
    const half = camera.videoRef.current && captureLayer(camera.videoRef.current, camera.isMirrored, masker.segmenter);
    if (!half) {
      send({ t: 'cancel', id: shot.id });
      endShot();
      addToast('Your camera was not ready. Try again.', 'error');
      return;
    }
    shot.mine = half;
    setFlashKey(shot.id);
    send({ t: 'half', id: shot.id, layer: half });
    shotTimerRef.current = setTimeout(() => {
      endShot();
      addToast("Your partner's photo did not arrive. Try again.", 'error');
    }, PARTNER_PHOTO_TIMEOUT_MS);
    finishShot();
  };
  // The countdown outlives the render that started it
  const snapRef = useRef(snap);
  useEffect(() => { snapRef.current = snap; });

  const beginShot = (shot: PendingShot, seconds: number) => {
    shotRef.current = shot;
    setShooting(true);
    if (seconds > 0) startCountdown(seconds, () => snapRef.current());
    else snap();
  };

  // The host starts every shot, so two people pressing at once take one photo
  const shoot = () => {
    if (!connected || !synced || shotRef.current || shooting || settingUp || waitingForPartner || step !== 'capture' || photoCount >= maxPhotos) return;
    if (!isHost) {
      send({ t: 'ask-shoot' });
      return;
    }
    const shot = { id: uuidv4(), hostOnLeft };
    send({ t: 'shoot', ...shot, seconds: countdown });
    beginShot(shot, countdown);
  };

  const cancelShot = () => {
    if (shotRef.current) send({ t: 'cancel', id: shotRef.current.id });
    endShot();
  };

  // ── Messages from the partner ─────────────────────────────────────────
  const handleMessage = (message: BoothMessage) => {
    switch (message.t) {
      case 'hello':
        if (!isHost) return;
        send({
          t: 'sync',
          shared: takeSnapshot(),
          shots,
        });
        send({ t: 'mirror', on: camera.isMirrored });
        setSynced(true);
        addToast('Your partner is here! 💕', 'success');
        break;
      case 'sync':
        receive(message.shared);
        setShots(message.shots.filter((s) => isLayer(s.host) && isLayer(s.guest)));
        setSynced(true);
        addToast("You're in the booth together! 💕", 'success');
        break;
      case 'patch': receive(message.patch); break;
      case 'mirror': setPartnerMirrored(message.on); break;
      case 'ready': setPartnerReady(message.on); break;
      case 'ask-shoot': if (isHost) shoot(); break;
      case 'shoot':
        if (!isHost) beginShot({ id: message.id, hostOnLeft: message.hostOnLeft }, message.seconds);
        break;
      case 'half':
        if (shotRef.current?.id === message.id && isLayer(message.layer)) {
          shotRef.current.theirs = message.layer;
          finishShot();
        }
        break;
      case 'cancel':
        if (shotRef.current?.id === message.id) {
          endShot();
          addToast('Photo cancelled', 'info');
        }
        break;
      case 'remove': setShots((s) => s.filter((shot) => shot.id !== message.id)); break;
      case 'clear': setShots([]); break;
    }
  };
  useEffect(() => { handleMessageRef.current = handleMessage; });

  // ── Connection lifecycle ──────────────────────────────────────────────
  useEffect(() => {
    if (connected) {
      if (role === 'guest') send({ t: 'hello' });
    } else {
      setSynced(false);
      endShot();
    }
  }, [connected, role, send, endShot]);

  useEffect(() => {
    if (synced) send({ t: 'mirror', on: camera.isMirrored });
  }, [synced, camera.isMirrored, send]);

  useEffect(() => {
    if (synced) send({ t: 'ready', on: !settingUp });
  }, [synced, settingUp, send]);

  useEffect(() => {
    camera.stream?.getAudioTracks().forEach((t) => { t.enabled = micOn; });
    if (camera.stream) replaceStream(camera.stream);
  }, [camera.stream, micOn, replaceStream]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.srcObject = remoteStream;
    if (!remoteStream) return;
    // Phones may refuse to start sound until the page is touched
    const play = () => { audio.play().then(stopTrying, () => {}); };
    const stopTrying = () => document.removeEventListener('click', play);
    document.addEventListener('click', play);
    play();
    return stopTrying;
  }, [remoteStream]);

  const { stopStream } = camera;
  useEffect(() => {
    if (room.error) stopStream();
  }, [room.error, stopStream]);

  useEffect(() => () => clearTimeout(shotTimerRef.current), []);

  // ── Actions ───────────────────────────────────────────────────────────
  const openCamera = async (then: (stream: MediaStream) => void) => {
    setStarting(true);
    const [stream] = await Promise.all([camera.startCamera(null, 'user'), loadIceServers()]);
    setStarting(false);
    if (stream) then(stream);
  };
  const createBooth = () => openCamera(room.create);
  const joinBooth = (code: string) => openCamera((stream) => room.join(code, stream));

  const leave = () => {
    if (shots.length > 0 && !window.confirm("Leave the booth? Photos you haven't downloaded will be lost.")) return;
    room.leave();
    camera.stopStream();
    editor.resetAll();
    setShots([]);
    setHostLight(1);
    setGuestLight(1);
    setFooterText('Snapbooth');
    setHostOnLeft(true);
    setStep('layout');
    navigate('/ldr', { replace: true });
  };

  const clearPhotos = () => {
    setShots([]);
    send({ t: 'clear' });
  };
  const reset = () => {
    editor.resetAll();
    setShots([]);
    setHostLight(1);
    setGuestLight(1);
    send({ t: 'clear' });
    setFooterText('Snapbooth');
    setStep('layout');
  };
  const deletePhoto = (id: string) => {
    setShots((s) => s.filter((shot) => shot.id !== id));
    send({ t: 'remove', id });
  };

  const switchCamera = () => {
    if (/Android|iPhone|iPad|Mobi/.test(navigator.userAgent)) {
      void camera.switchCamera();
      return;
    }
    const i = camera.devices.findIndex((d) => d.deviceId === camera.selectedDeviceId);
    void camera.selectDevice(camera.devices[(i + 1) % camera.devices.length].deviceId);
  };

  // ── Screens ───────────────────────────────────────────────────────────
  const toastsAndSheet = (
    <>
      <ToastContainer toasts={toasts} onRemove={removeToast} />
      {previewImageUrl && <SaveSheet imageUrl={previewImageUrl} onClose={closePreview} />}
    </>
  );

  const everTogether = connected || status === 'partner-left' || shots.length > 0;

  if (!everTogether && status !== 'waiting') {
    return (
      <>
        <LdrLobby
          key={invitedCode}
          initialCode={invitedCode}
          busy={starting || status === 'connecting'}
          error={room.error ?? camera.error}
          micWanted={micWanted}
          onMicWantedChange={setMicWanted}
          onCreate={createBooth}
          onJoin={joinBooth}
        />
        {toastsAndSheet}
      </>
    );
  }

  const hasMic = (camera.stream?.getAudioTracks().length ?? 0) > 0;
  const stage = (
    <DuoStage
      localStream={camera.stream}
      remoteStream={remoteStream}
      localOnLeft={localOnLeft}
      localMirrored={camera.isMirrored}
      remoteMirrored={partnerMirrored}
      localLight={isHost ? hostLight : guestLight}
      remoteLight={isHost ? guestLight : hostLight}
      backdrop={backdrop}
      segmenter={masker.segmenter}
      localVideoRef={camera.videoRef}
      filter={buildCSSFilter(filter, adjustments)}
      count={count}
      flashKey={flashKey}
      placeholder={connected ? undefined : (
        <>
          <span className="animate-float" style={{ fontSize: '2rem' }}>💌</span>
          <span>{status === 'waiting' ? 'Waiting for your partner…' : 'Your partner is away'}</span>
        </>
      )}
    >
      <div className="duo-controls">
        {hasMic && (
          <button className="btn-icon" onClick={() => setMicOn(!micOn)} aria-label={micOn ? 'Mute microphone' : 'Unmute microphone'} title={micOn ? 'Mute' : 'Unmute'}>
            {micOn ? <Mic size={16} /> : <MicOff size={16} color="#e87c7c" />}
          </button>
        )}
        <button className="btn-icon" onClick={camera.toggleMirror} aria-label="Mirror my camera" title="Mirror my camera">
          <FlipHorizontal2 size={16} />
        </button>
        {camera.devices.length > 1 && (
          <button className="btn-icon" onClick={switchCamera} disabled={shooting} aria-label="Switch camera" title="Switch camera">
            <RefreshCcw size={16} />
          </button>
        )}
        <button className="btn-icon" onClick={() => setHostOnLeft(!hostOnLeft)} disabled={shooting} aria-label="Swap sides" title="Swap sides">
          <ArrowLeftRight size={16} />
        </button>
      </div>
    </DuoStage>
  );

  const lightSliders = (
    <LightSliders
      mine={isHost ? hostLight : guestLight}
      partner={isHost ? guestLight : hostLight}
      onMineChange={isHost ? setHostLight : setGuestLight}
      onPartnerChange={isHost ? setGuestLight : setHostLight}
    />
  );
  const maskerNote = backdrop !== 'rooms' && !masker.segmenter && (
    <p className="ldr-note" role="status">
      {masker.failed
        ? <>The shared background could not load. <button className="btn-ghost" onClick={masker.retry}><RefreshCcw size={13} /> Try again</button></>
        : 'Setting up your shared background…'}
    </p>
  );

  if (status === 'waiting' && !everTogether) {
    return (
      <div className="ldr-waiting animate-fade-in">
        <div className="duo-stage-fit">{stage}</div>
        <InviteCard code={room.code} addToast={addToast} />
        <button className="btn-ghost" onClick={leave}><ArrowLeft size={14} /> Close booth</button>
        {toastsAndSheet}
      </div>
    );
  }

  return (
    <div className="booth-workflow-container">
      <audio ref={audioRef} autoPlay />
      <BoothHeader
        step={step}
        onStepChange={setStep}
        editor={editor}
        countdown={countdown}
        onCountdownChange={setCountdown}
        onDownload={download}
        isExporting={isExporting}
        onReset={reset}
        disabled={shooting}
      />

      <div className={`ldr-status${connected ? '' : ' away'}`} role="status">
        {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
        <span>
          {connected && 'Together in the booth. Anything you change, your partner sees too.'}
          {!connected && isHost && <>Your partner left. They can come back with code <strong>{room.code}</strong>.</>}
          {!connected && !isHost && (room.error ?? (status === 'connecting' ? 'Reconnecting…' : 'You lost touch with your partner.'))}
        </span>
        {!connected && !isHost && status !== 'connecting' && (
          <button className="btn-ghost" onClick={() => joinBooth(room.code)} disabled={starting}><RefreshCcw size={13} /> Rejoin</button>
        )}
        <button className="btn-ghost" onClick={leave}><LogOut size={13} /> Leave</button>
      </div>

      {connected && videoFailed && !remoteStream && (
        <p className="ldr-note ldr-video-trouble" role="alert">
          Your video and sound can't get through yet. Still trying. If it doesn't come back, one of you can switch between Wi-Fi and mobile data.
        </p>
      )}

      <div className="booth-step-body" style={{ flex: 1, overflow: 'auto', padding: '1rem', display: 'flex', flexDirection: 'column' }}>
        {step === 'layout' && (
          <div className="ldr-layout-step">
            <div className="duo-stage-small">{stage}</div>
            <div className="card" style={{ width: '100%', padding: '1.25rem 1.5rem' }}>
              <LayoutSelector active={layout} onChange={editor.setLayout} />
            </div>
            <button className="btn-primary" onClick={() => setStep('capture')} style={{ padding: '0.85rem 2.8rem', fontSize: '1rem' }}>
              Continue to Camera ({maxPhotos} {maxPhotos === 1 ? 'Photo' : 'Photos'}) <ArrowRight size={18} />
            </button>
          </div>
        )}

        {step === 'capture' && (
          <div className="booth-capture-grid ldr-capture-grid">
            <div className="ldr-capture-main">
              <div className="duo-stage-fit">{stage}</div>
              {maskerNote}
              <BackdropPicker value={backdrop} onChange={setBackdrop} />
              {count !== null ? (
                <button className="btn-secondary" onClick={cancelShot}>Cancel</button>
              ) : (
                <button
                  className="btn-primary"
                  onClick={shoot}
                  disabled={!connected || !synced || !remoteStream || shooting || settingUp || waitingForPartner || photoCount >= maxPhotos}
                  style={{ padding: '0.9rem 2.5rem', fontSize: '1rem' }}
                >
                  <Camera size={20} />
                  {photoCount >= maxPhotos ? 'All slots filled'
                    : shooting ? 'Developing…'
                    : !connected ? 'Waiting for your partner'
                    : settingUp || waitingForPartner ? 'Getting ready…'
                    : 'Take photo together'}
                </button>
              )}
              <p className="ldr-note">Either of you can press it. The countdown runs on both screens.</p>
            </div>

            <div className="card booth-capture-sidebar" style={{ padding: '1rem', overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', fontSize: '0.875rem', fontWeight: 600 }}>
                <span>Your Photo Strip</span>
                <span style={{ color: 'var(--dusty-rose)' }}>{photoCount} / {maxPhotos}</span>
              </div>
              <PhotoStrip
                photos={editor.photos}
                layout={layout}
                background={background}
                borderWidth={borderWidth}
                borderColor={borderColor}
                activeFilter={filter}
                adjustments={adjustments}
                footerText={footerText}
                onRemovePhoto={shooting ? undefined : deletePhoto}
                duo
              />
              {photoCount >= maxPhotos && (
                <button className="btn-primary" onClick={() => setStep('customize')} style={{ width: '100%', justifyContent: 'center', marginTop: '1rem' }}>
                  Proceed to Customize <ArrowRight size={16} />
                </button>
              )}
            </div>
          </div>
        )}

        {step === 'customize' && (
          <CustomizeStep
            editor={editor}
            footerText={footerText}
            onFooterTextChange={setFooterText}
            onDownload={download}
            isExporting={isExporting}
            onRetake={() => { clearPhotos(); setStep('capture'); }}
            onAddPhoto={() => setStep('capture')}
            onRemovePhoto={deletePhoto}
            duo
            placePanel={(
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div>
                  <p className="section-label">Background</p>
                  <BackdropPicker value={backdrop} onChange={setBackdrop} />
                </div>
                <div>
                  <p className="section-label">Match your lighting</p>
                  {lightSliders}
                </div>
              </div>
            )}
          />
        )}
      </div>
      {toastsAndSheet}
    </div>
  );
}

export default LdrPage;
