import { useCallback, useEffect, useState } from 'react';

const STORAGE_PREFIX = 'bgh.cutscenes.';

/**
 * Returns true if the keyboard event originates from an editable form element
 * so global game hotkeys never interfere with typing names, seeds, or search queries.
 */
export function isTypingInInput(e: KeyboardEvent): boolean {
  const target = e.target as HTMLElement | null;
  if (!target) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

/**
 * Shared persistent Settings toggle for Combat / Action / Scoring Cutscene Pop-ups.
 * - Defaults to `true` (or `false` when the OS prefers reduced motion and no explicit choice is saved).
 * - Persists per-game in `localStorage` under `bgh.cutscenes.<gameId>` so toggling Cutscenes OFF
 *   gives players streamlined direct-on-board gameplay across matches.
 */
export function useCutscenesPreference(gameId: string): {
  cutscenesEnabled: boolean;
  setCutscenesEnabled: (next: boolean) => void;
  toggleCutscenes: () => void;
} {
  const storageKey = `${STORAGE_PREFIX}${gameId}`;

  const readSaved = useCallback((key: string): boolean => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem(key);
      if (saved === '0' || saved === 'false') return false;
      if (saved === '1' || saved === 'true') return true;
    } catch {
      // Ignore storage access errors in private/sandboxed contexts
    }
    try {
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        return false;
      }
    } catch {
      // Ignore matchMedia errors
    }
    return true;
  }, []);

  const [cutscenesEnabled, setCutscenesState] = useState<boolean>(() => readSaved(storageKey));

  // Sync if gameId changes without writing the previous game's value into the new key.
  useEffect(() => {
    setCutscenesState(readSaved(storageKey));
  }, [storageKey, readSaved]);

  const persist = useCallback((next: boolean) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(storageKey, next ? '1' : '0');
    } catch {
      // Ignore storage write errors
    }
  }, [storageKey]);

  const setCutscenesEnabled = useCallback((next: boolean) => {
    setCutscenesState(next);
    persist(next);
  }, [persist]);

  const toggleCutscenes = useCallback(() => {
    setCutscenesState((prev) => {
      const next = !prev;
      persist(next);
      return next;
    });
  }, [persist]);

  return { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes };
}
