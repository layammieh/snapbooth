import type { PeerOptions } from 'peerjs';

// Letters and digits that are hard to mix up when read out loud (no 0/O, 1/I/L)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;

export function generateInviteCode(): string {
  let code = '';
  while (code.length < CODE_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    // Skip the uneven tail so every character is equally likely
    if (byte < 256 - (256 % ALPHABET.length)) code += ALPHABET[byte % ALPHABET.length];
  }
  return code;
}

export function normalizeInviteCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}

export function inviteLink(code: string): string {
  return `${window.location.origin}/ldr/${code}`;
}

export function roomPeerId(code: string): string {
  return `snapbooth-ldr-${code}`;
}

/** Identifies this tab, so a partner who refreshes can take their place back. */
export function getClientId(): string {
  const key = 'snapbooth-ldr-client';
  let id = sessionStorage.getItem(key);
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem(key, id);
  }
  return id;
}

// Help two browsers find a direct route to each other
const STUN_SERVERS: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const RELAY_LOOKUP_MS = 6000;

let iceServers: RTCIceServer[] | null = null;

/**
 * Finds the relay (TURN) servers that carry the call when no direct route
 * exists, which is common on mobile data. Call before opening a booth. PeerJS's
 * built-in relays are not used: their addresses no longer exist.
 */
export async function loadIceServers(): Promise<void> {
  if (iceServers) return;
  const url = import.meta.env.VITE_ICE_SERVERS_URL;
  if (!url) return;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(RELAY_LOOKUP_MS) });
    if (!response.ok) throw new Error(`Relay lookup answered ${response.status}`);
    const body = await response.json();
    const found = Array.isArray(body) ? body : body.iceServers;
    if (!Array.isArray(found)) throw new Error('Relay lookup returned no servers');
    iceServers = found;
  } catch (err) {
    // Many couples can still connect directly; the next booth tries again
    console.error('Could not get relay servers', err);
  }
}

/**
 * By default partners are introduced by PeerJS's free public server, and photos
 * and video then go directly between the two browsers. Both can be replaced
 * through environment variables (see .env.example).
 */
export function peerOptions(): PeerOptions {
  const options: PeerOptions = { debug: 1 };
  const host = import.meta.env.VITE_PEER_HOST;
  if (host) {
    options.host = host;
    options.port = Number(import.meta.env.VITE_PEER_PORT || 443);
    options.path = import.meta.env.VITE_PEER_PATH || '/';
    options.secure = import.meta.env.VITE_PEER_SECURE !== 'false';
  }
  let relays = iceServers ?? [];
  if (import.meta.env.VITE_ICE_SERVERS) {
    try {
      relays = [...relays, ...JSON.parse(import.meta.env.VITE_ICE_SERVERS)];
    } catch {
      console.error('VITE_ICE_SERVERS is not valid JSON; ignoring it.');
    }
  }
  options.config = { iceServers: [...STUN_SERVERS, ...relays] };
  return options;
}

/** A silent track, so a guest without a microphone can still hear their partner. */
export function silentAudioTrack(): MediaStreamTrack {
  const context = new AudioContext();
  return context.createMediaStreamDestination().stream.getAudioTracks()[0];
}
