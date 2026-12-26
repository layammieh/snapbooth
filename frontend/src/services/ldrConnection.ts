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
  if (import.meta.env.VITE_ICE_SERVERS) {
    try {
      options.config = { iceServers: JSON.parse(import.meta.env.VITE_ICE_SERVERS) };
    } catch {
      console.error('VITE_ICE_SERVERS is not valid JSON; using the default servers.');
    }
  }
  return options;
}

/** A silent track, so a guest without a microphone can still hear their partner. */
export function silentAudioTrack(): MediaStreamTrack {
  const context = new AudioContext();
  return context.createMediaStreamDestination().stream.getAudioTracks()[0];
}
