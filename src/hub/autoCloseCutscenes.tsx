import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Timer, TimerOff } from 'lucide-react';
import './autoCloseCutscenes.css';

/** How long a cutscene stays up before it closes by itself. */
export const CUTSCENE_AUTO_CLOSE_MS = 2000;
const STORAGE_KEY = 'bgh.cutscenes.autoClose';

const listeners = new Set<() => void>();
// Keeps the choice for this visit when the browser blocks storage.
let sessionChoice: boolean | null = null;

function read(): boolean {
  if (sessionChoice !== null) return sessionChoice;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function setCutsceneAutoClose(next: boolean): void {
  sessionChoice = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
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
 * null pauses the timer (nothing on show, the player is peeking, or the scene has to stay).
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
      closeRef.current();
      setClosings((n) => n + 1);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [enabled, sceneKey, closings, ms]);
}

/** Switch for the bottom of a cutscene. The bar drains as the scene runs out. */
export const AutoCloseSwitch: React.FC<{ sceneKey?: string | number; ms?: number }> = ({
  sceneKey,
  ms = CUTSCENE_AUTO_CLOSE_MS,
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
      {enabled && (
        <i key={sceneKey} aria-hidden="true" style={{ animationDuration: `${ms}ms` }} />
      )}
    </button>
  );
};
