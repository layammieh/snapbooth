import { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { DataConnection, MediaConnection } from 'peerjs';
import { generateInviteCode, getClientId, peerOptions, roomPeerId, silentAudioTrack } from '../services/ldrConnection';

export type LdrRole = 'host' | 'guest';
export type LdrStatus = 'idle' | 'connecting' | 'waiting' | 'connected' | 'partner-left';

const PING_MS = 3000;
const SILENCE_LIMIT_MS = 15000;
const JOIN_TIMEOUT_MS = 25000;
const REDIAL_MS = 2000;
// Browsers can take over half a minute to admit that a call has no route
const CALL_TIMEOUT_MS = 12000;

type ControlMessage = { t: '~ping' } | { t: '~bye' } | { t: '~full' };

/**
 * A two-person room. The host owns the invite code and the guest connects to it.
 * Carries both live video streams and arbitrary messages of type M.
 */
export function useLdrRoom<M extends { t: string }>(onMessage: (message: M) => void) {
  const [status, setStatus] = useState<LdrStatus>('idle');
  const [role, setRole] = useState<LdrRole | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  // The data line can work while the video call does not
  const [videoFailed, setVideoFailed] = useState(false);

  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const callRef = useRef<MediaConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastHeardRef = useRef(0);
  const joinTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onMessageRef = useRef(onMessage);
  useEffect(() => { onMessageRef.current = onMessage; });

  const send = useCallback((message: M | ControlMessage) => {
    if (connRef.current?.open) connRef.current.send(message);
  }, []);

  const dropPartner = useCallback(() => {
    const conn = connRef.current;
    const call = callRef.current;
    connRef.current = null;
    callRef.current = null;
    conn?.close();
    call?.close();
    setRemoteStream(null);
    setVideoFailed(false);
  }, []);

  const teardown = useCallback(() => {
    clearTimeout(joinTimerRef.current);
    if (connRef.current?.open) connRef.current.send({ t: '~bye' });
    dropPartner();
    const peer = peerRef.current;
    peerRef.current = null;
    // Give the goodbye a moment to go out before closing the line
    if (peer) setTimeout(() => peer.destroy(), 150);
  }, [dropPartner]);

  const fail = useCallback((message: string) => {
    teardown();
    setError(message);
    setStatus('idle');
    setRole(null);
  }, [teardown]);

  const partnerLeft = useCallback(() => {
    dropPartner();
    setStatus('partner-left');
  }, [dropPartner]);

  // `redial` is given on the side that places the calls
  const attachCall = useCallback((call: MediaConnection, redial?: () => void) => {
    const previous = callRef.current;
    callRef.current = call;
    previous?.close();
    let stream: MediaStream | null = null;
    // The stream object exists before any picture can arrive, so wait for the
    // route to work before showing it
    const showWhenLive = () => {
      const state = call.peerConnection?.iceConnectionState;
      if (callRef.current !== call || !stream || (state !== 'connected' && state !== 'completed')) return;
      clearTimeout(timer);
      setRemoteStream(stream);
      setVideoFailed(false);
    };
    const timer = setTimeout(() => {
      if (callRef.current !== call) return;
      setVideoFailed(true);
      if (redial) call.close();
    }, CALL_TIMEOUT_MS);
    call.peerConnection?.addEventListener('iceconnectionstatechange', showWhenLive);
    call.on('stream', (incoming) => {
      stream = incoming;
      showWhenLive();
    });
    call.on('error', (err) => console.error('Video call problem', err));
    call.on('close', () => {
      clearTimeout(timer);
      if (callRef.current !== call) return;
      callRef.current = null;
      setRemoteStream(null);
      setVideoFailed(true);
      if (redial) setTimeout(() => { if (!callRef.current) redial(); }, REDIAL_MS);
    });
  }, []);

  const attachConnection = useCallback((conn: DataConnection, onOpen: () => void) => {
    connRef.current = conn;
    conn.on('open', () => {
      if (connRef.current !== conn) return;
      clearTimeout(joinTimerRef.current);
      lastHeardRef.current = Date.now();
      setError(null);
      setStatus('connected');
      onOpen();
    });
    conn.on('data', (data) => {
      if (connRef.current !== conn) return;
      lastHeardRef.current = Date.now();
      const message = data as M | ControlMessage;
      if (message.t === '~ping') return;
      if (message.t === '~bye') partnerLeft();
      else if (message.t === '~full') fail('This booth already has two people in it.');
      else onMessageRef.current(message as M);
    });
    conn.on('close', () => {
      if (connRef.current === conn) partnerLeft();
    });
  }, [partnerLeft, fail]);

  // Losing the introduction server does not end a session, but a partner
  // cannot (re)join without it.
  const keepRegistered = useCallback((peer: Peer) => {
    peer.on('disconnected', () => {
      setTimeout(() => {
        if (peerRef.current === peer && !peer.destroyed && peer.disconnected) peer.reconnect();
      }, 2000);
    });
  }, []);

  const create = useCallback((stream: MediaStream) => {
    teardown();
    streamRef.current = stream;
    setError(null);
    setRole('host');
    setStatus('connecting');

    const open = (attempt: number) => {
      const newCode = generateInviteCode();
      const peer = new Peer(roomPeerId(newCode), peerOptions());
      peerRef.current = peer;
      let guestId: string | undefined;
      let ready = false;

      peer.on('open', () => {
        if (peerRef.current !== peer || ready) return;
        ready = true;
        setCode(newCode);
        setStatus('waiting');
      });
      peer.on('connection', (conn) => {
        const incomingId = (conn.metadata as { clientId?: string } | undefined)?.clientId;
        if (connRef.current && incomingId !== guestId) {
          conn.on('open', () => {
            conn.send({ t: '~full' });
            setTimeout(() => conn.close(), 1000);
          });
          return;
        }
        dropPartner();
        guestId = incomingId;
        attachConnection(conn, () => {});
        // A guest whose network never lets them through must not hold the seat
        setTimeout(() => {
          if (connRef.current === conn && !conn.open) {
            dropPartner();
            setStatus('waiting');
          }
        }, JOIN_TIMEOUT_MS);
      });
      peer.on('call', (call) => {
        // Only the partner in this room may start video
        if (!connRef.current || call.peer !== connRef.current.peer || !streamRef.current) {
          call.close();
          return;
        }
        call.answer(streamRef.current);
        attachCall(call);
      });
      peer.on('error', (err) => {
        if (peerRef.current !== peer) return;
        if (err.type === 'unavailable-id' && !ready && attempt < 4) {
          peer.destroy();
          open(attempt + 1);
        } else if (!ready) {
          fail('Could not create a booth. Check your internet connection and try again.');
        }
      });
      keepRegistered(peer);
    };
    open(0);
  }, [teardown, fail, dropPartner, attachConnection, attachCall, keepRegistered]);

  const join = useCallback((roomCode: string, stream: MediaStream) => {
    teardown();
    streamRef.current = stream;
    setError(null);
    setRole('guest');
    setCode(roomCode);
    setStatus('connecting');

    const peer = new Peer(peerOptions());
    peerRef.current = peer;
    joinTimerRef.current = setTimeout(() => {
      fail('Could not reach your partner. One of your networks may be blocking video calls. Try switching Wi-Fi or mobile data.');
    }, JOIN_TIMEOUT_MS);

    let started = false;
    peer.on('open', () => {
      if (peerRef.current !== peer || started) return;
      started = true;
      const conn = peer.connect(roomPeerId(roomCode), { reliable: true, metadata: { clientId: getClientId() } });
      attachConnection(conn, () => {
        const silence = streamRef.current!.getAudioTracks().length ? null : silentAudioTrack();
        const dial = () => {
          if (connRef.current !== conn || !conn.open || !streamRef.current) return;
          const tracks = streamRef.current.getTracks();
          if (silence && !tracks.some((t) => t.kind === 'audio')) tracks.push(silence);
          // Undefined while the introduction server is out of reach
          const call = peer.call(roomPeerId(roomCode), new MediaStream(tracks)) as MediaConnection | undefined;
          if (call) attachCall(call, dial);
          else setTimeout(() => { if (!callRef.current) dial(); }, REDIAL_MS);
        };
        dial();
      });
    });
    peer.on('error', (err) => {
      if (peerRef.current !== peer) return;
      if (err.type === 'peer-unavailable') {
        fail(`No open booth found for ${roomCode}. Check the code, and make sure your partner still has their booth open.`);
      } else if (!connRef.current?.open) {
        fail('Could not connect. Check your internet connection and try again.');
      }
    });
    keepRegistered(peer);
  }, [teardown, fail, attachConnection, attachCall, keepRegistered]);

  const leave = useCallback(() => {
    teardown();
    streamRef.current = null;
    setStatus('idle');
    setRole(null);
    setCode('');
    setError(null);
  }, [teardown]);

  /** Swap in a new camera without dropping the call. */
  const replaceStream = useCallback((stream: MediaStream) => {
    streamRef.current = stream;
    callRef.current?.peerConnection?.getSenders().forEach((sender) => {
      const track = stream.getTracks().find((t) => t.kind === sender.track?.kind);
      if (track && track !== sender.track) void sender.replaceTrack(track);
    });
  }, []);

  // Browsers can take a long time to notice that the other side vanished
  useEffect(() => {
    if (status !== 'connected') return;
    const timer = setInterval(() => {
      if (Date.now() - lastHeardRef.current > SILENCE_LIMIT_MS) partnerLeft();
      else send({ t: '~ping' });
    }, PING_MS);
    return () => clearInterval(timer);
  }, [status, send, partnerLeft]);

  useEffect(() => {
    const goodbye = () => send({ t: '~bye' });
    window.addEventListener('pagehide', goodbye);
    return () => window.removeEventListener('pagehide', goodbye);
  }, [send]);

  useEffect(() => teardown, [teardown]);

  return { status, role, code, error, remoteStream, videoFailed, create, join, leave, send, replaceStream };
}
