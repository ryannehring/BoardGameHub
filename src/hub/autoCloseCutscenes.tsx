import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Timer, TimerOff } from 'lucide-react';
import { holdTaps, windowIsOnTop } from './taps';
import './autoCloseCutscenes.css';

/** How long a cutscene stays up before it closes by itself, counted from its result. */
export const CUTSCENE_AUTO_CLOSE_MS = 2000;

/** The same for a scene with more to read, by the number of its words. */
export const readingMs = (text: string): number =>
  Math.min(6500, Math.max(CUTSCENE_AUTO_CLOSE_MS, 1100 + 130 * text.split(/\s+/).filter(Boolean).length));
const STORAGE_KEY = 'bgh.cutscenes.autoClose';

/** A TV has a choice of its own: nobody taps there, whatever its owner has chosen for playing alone on that laptop. */
const keyNow = () => (document.documentElement.hasAttribute('data-bgh-tv') ? `${STORAGE_KEY}.tv` : STORAGE_KEY);

const listeners = new Set<() => void>();
// Keeps the choice for this visit when the browser blocks storage.
const sessionChoice = new Map<string, boolean>();

function read(): boolean {
  const key = keyNow();
  if (sessionChoice.has(key)) return sessionChoice.get(key)!;
  try {
    return window.localStorage.getItem(key) !== '0';
  } catch {
    return true;
  }
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function setCutsceneAutoClose(next: boolean): void {
  const key = keyNow();
  sessionChoice.set(key, next);
  try {
    window.localStorage.setItem(key, next ? '1' : '0');
  } catch {
    // The choice still holds until the page is reloaded.
  }
  listeners.forEach((notify) => notify());
}

/** One setting for every game on this device. On by default. */
export function useCutsceneAutoClose(): boolean {
  return useSyncExternalStore(subscribe, read, () => true);
}

/**
 * Closes a cutscene after a moment. `sceneKey` names the scene, so a new one gets its full time;
 * null pauses the timer (nothing on show, dice still rolling, the player is peeking, or the scene has to stay).
 */
export function useAutoCloseCutscene(
  sceneKey: string | number | null,
  onClose: () => void,
  ms = CUTSCENE_AUTO_CLOSE_MS
): void {
  const enabled = useCutsceneAutoClose();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Counts closings, so a queued scene with the same name still gets a timer.
  const [closings, setClosings] = useState(0);
  useEffect(() => {
    if (!enabled || sceneKey === null) return;
    const timer = window.setTimeout(() => {
      if (!windowIsOnTop()) holdTaps();
      closeRef.current();
      setClosings((n) => n + 1);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [enabled, sceneKey, closings, ms]);
}

/** Switch for the bottom of a cutscene. The bar drains as the scene runs out. */
export const AutoCloseSwitch: React.FC<{ sceneKey?: string | number; ms?: number; /** The time has not started yet. */ paused?: boolean }> = ({
  sceneKey,
  ms = CUTSCENE_AUTO_CLOSE_MS,
  paused = false,
}) => {
  const enabled = useCutsceneAutoClose();
  return (
    <button
      type="button"
      className="bgh-autoclose"
      aria-pressed={enabled}
      onClick={() => setCutsceneAutoClose(!enabled)}
    >
      {enabled ? <Timer size={14} /> : <TimerOff size={14} />}
      Auto-close: {enabled ? 'ON' : 'OFF'}
      {enabled && !paused && (
        <i key={sceneKey} aria-hidden="true" style={{ animationDuration: `${ms}ms` }} />
      )}
    </button>
  );
};
