import React, { useState } from 'react';
import { ArrowRight, Copy, Heart, Link2, Loader, Mic, Share2, UserPlus } from 'lucide-react';
import { CODE_LENGTH, inviteLink, normalizeInviteCode } from '../services/ldrConnection';
import type { ToastType } from '../types';

interface LdrLobbyProps {
  initialCode: string;
  busy: boolean;
  error: string | null;
  micWanted: boolean;
  onMicWantedChange: (on: boolean) => void;
  onCreate: () => void;
  onJoin: (code: string) => void;
}

export function LdrLobby({ initialCode, busy, error, micWanted, onMicWantedChange, onCreate, onJoin }: LdrLobbyProps) {
  const [code, setCode] = useState(normalizeInviteCode(initialCode));
  const invited = initialCode.length > 0;

  const createCard = (
    <div className="card ldr-card" key="create">
      <div className="ldr-card-icon"><Heart size={22} /></div>
      <h2>Start a booth</h2>
      <p>Get an invite code and send it to your partner. The booth opens when they join.</p>
      <button className={invited ? 'btn-secondary' : 'btn-primary'} onClick={onCreate} disabled={busy}>
        <Heart size={16} /> Create invite code
      </button>
    </div>
  );

  const joinCard = (
    <form
      className="card ldr-card"
      key="join"
      onSubmit={(e) => { e.preventDefault(); if (code.length === CODE_LENGTH) onJoin(code); }}
    >
      <div className="ldr-card-icon" style={{ background: 'var(--lavender)' }}><UserPlus size={22} /></div>
      <h2>{invited ? "You're invited!" : 'Join your partner'}</h2>
      <label htmlFor="ldr-code">{invited ? 'Your partner is waiting in this booth.' : 'Enter the code your partner sent you.'}</label>
      <input
        id="ldr-code"
        className="input-field ldr-code-input"
        value={code}
        onChange={(e) => setCode(normalizeInviteCode(e.target.value))}
        placeholder="ABC234"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
      />
      <button type="submit" className="btn-primary" disabled={busy || code.length !== CODE_LENGTH}>
        Join booth <ArrowRight size={16} />
      </button>
    </form>
  );

  return (
    <div className="ldr-lobby animate-fade-in">
      <h1>Miles apart, <span>same photo strip.</span></h1>
      <p className="ldr-intro">
        Stand side by side in one frame, take your photos on the same countdown, and decorate the strip together.
      </p>

      {error && <div className="ldr-alert" role="alert">{error}</div>}

      <div className="ldr-cards">{invited ? [joinCard, createCard] : [createCard, joinCard]}</div>

      <label className="ldr-mic-choice">
        <input type="checkbox" checked={micWanted} onChange={(e) => onMicWantedChange(e.target.checked)} disabled={busy} />
        <Mic size={14} /> Turn on my microphone so we can talk
      </label>
      <p className="ldr-note">
        {busy
          ? <><Loader size={14} className="animate-spin" /> Opening the booth. Allow camera access if your browser asks.</>
          : 'Your browser will ask to use your camera. Your partner will see you as soon as you are both in.'}
      </p>
    </div>
  );
}

export function InviteCard({ code, addToast }: { code: string; addToast: (message: string, type?: ToastType) => void }) {
  const link = inviteLink(code);
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast(`${what} copied`, 'success');
    } catch {
      addToast('Copying was blocked. Select the code and copy it instead.', 'warning');
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'Snapbooth', text: `Join me in our photobooth! Code: ${code}`, url: link });
    } catch { /* closed the share sheet */ }
  };

  return (
    <div className="card ldr-invite">
      <p className="section-label" style={{ margin: 0 }}>Your invite code</p>
      <div className="ldr-code" data-testid="invite-code">{code}</div>
      <div className="ldr-invite-actions">
        <button className="btn-primary" onClick={() => copy(link, 'Invite link')}><Link2 size={16} /> Copy link</button>
        <button className="btn-secondary" onClick={() => copy(code, 'Code')}><Copy size={15} /> Copy code</button>
        {typeof navigator.share === 'function' && (
          <button className="btn-secondary" onClick={share}><Share2 size={15} /> Share</button>
        )}
      </div>
      <p className="ldr-note">Keep this page open. Only one person can join with this code.</p>
    </div>
  );
}
