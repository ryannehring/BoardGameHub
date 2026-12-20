import { useSyncExternalStore } from 'react';

/**
 * Shared viewport queries for phone and touch layouts. Keep these in step with
 * the media queries documented at the top of `src/styles/mobile.css`.
 */
export const PHONE_PORTRAIT_QUERY = '(max-width: 720px)';
export const PHONE_LANDSCAPE_QUERY = '(max-height: 500px) and (orientation: landscape)';
export const PHONE_QUERY = `${PHONE_PORTRAIT_QUERY}, ${PHONE_LANDSCAPE_QUERY}`;
export const TOUCH_QUERY = '(hover: none) and (pointer: coarse)';

function canMatch(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function';
}

/** Subscribes to a CSS media query and re-renders when it starts or stops matching. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (!canMatch()) return () => {};
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => (canMatch() ? window.matchMedia(query).matches : false),
    () => false
  );
}

/** True on a phone-sized viewport in either orientation. */
export function useIsPhone(): boolean {
  return useMediaQuery(PHONE_QUERY);
}

/** True on a narrow portrait phone viewport. */
export function useIsPhonePortrait(): boolean {
  return useMediaQuery(PHONE_PORTRAIT_QUERY);
}

/** True on a short landscape phone viewport. */
export function useIsPhoneLandscape(): boolean {
  return useMediaQuery(PHONE_LANDSCAPE_QUERY);
}

/** True when the primary pointer is a finger, so hover and right-click are unavailable. */
export function useIsTouch(): boolean {
  return useMediaQuery(TOUCH_QUERY);
}
