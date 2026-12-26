import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

const SEND_MS = 60;
const SETTLE_MS = 1000;

/**
 * Keeps an object the same on both sides of a room. Local changes go out as
 * small patches; the partner's patches are passed to `apply`. If both people
 * change the same thing at once, the host's copy settles it a moment later.
 */
export function useSharedState<S extends object>(
  shared: S,
  { active, isHost, sendPatch, apply }: {
    active: boolean;
    isHost: boolean;
    sendPatch: (patch: Partial<S>) => void;
    apply: (patch: Partial<S>) => void;
  }
) {
  const latest = useRef(shared);
  const agreed = useRef(shared);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useLayoutEffect(() => { latest.current = shared; }, [shared]);

  useEffect(() => {
    if (!active || timer.current) return;
    timer.current = setTimeout(() => {
      timer.current = undefined;
      const patch: Partial<S> = {};
      for (const key of Object.keys(latest.current) as (keyof S)[]) {
        if (latest.current[key] !== agreed.current[key]) patch[key] = latest.current[key];
      }
      if (Object.keys(patch).length === 0) return;
      agreed.current = latest.current;
      sendPatch(patch);
    }, SEND_MS);
  }, [shared, active, sendPatch]);

  useEffect(() => {
    if (active) return;
    clearTimeout(timer.current);
    clearTimeout(settleTimer.current);
    timer.current = undefined;
  }, [active]);
  useEffect(() => () => {
    clearTimeout(timer.current);
    clearTimeout(settleTimer.current);
    timer.current = undefined;
  }, []);

  const receive = useCallback((patch: Partial<S>) => {
    latest.current = { ...latest.current, ...patch };
    agreed.current = { ...agreed.current, ...patch };
    apply(patch);
    if (isHost) {
      clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => {
        agreed.current = latest.current;
        sendPatch(latest.current);
      }, SETTLE_MS);
    }
  }, [apply, isHost, sendPatch]);

  /** The full current state, for a partner who has just joined. */
  const takeSnapshot = useCallback(() => {
    agreed.current = latest.current;
    return latest.current;
  }, []);

  return { receive, takeSnapshot };
}
