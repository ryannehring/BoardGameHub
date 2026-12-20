import React, { useState } from 'react';
import { RotateCw } from 'lucide-react';
import { useIsTouch, useMediaQuery } from './useViewport';

const DISMISS_KEY = 'bgh-rotate-dismissed';

type LockableOrientation = ScreenOrientation & { lock?: (o: 'landscape') => Promise<void> };

/** Android browsers can be turned sideways from a button; iPhones can only be turned by hand. */
function canLockLandscape(): boolean {
  return (
    typeof document.documentElement.requestFullscreen === 'function' &&
    typeof (screen.orientation as LockableOrientation | undefined)?.lock === 'function'
  );
}

/**
 * Most tables are wider than they are tall, so games open sideways on phones by default.
 * Disappears as soon as the phone is turned; "Keep upright" is remembered for the session.
 */
export const RotateHint: React.FC<{ gameName: string }> = ({ gameName }) => {
  const isTouch = useIsTouch();
  const isUprightPhone = useMediaQuery('(max-width: 600px) and (orientation: portrait)');
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (!isTouch || !isUprightPhone || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* private mode: the choice just lasts until the page reloads */
    }
  };

  const goSideways = async () => {
    try {
      await document.documentElement.requestFullscreen();
      await (screen.orientation as LockableOrientation).lock?.('landscape');
    } catch {
      /* refused by the browser: turning the phone by hand still works */
    }
  };

  return (
    <div className="hub-rotate-hint" role="dialog" aria-modal="true" aria-labelledby="hub-rotate-title">
      <RotateCw size={44} aria-hidden="true" />
      <h2 id="hub-rotate-title">Turn your phone sideways</h2>
      <p>
        {gameName} is laid out for a wide screen. If nothing changes when you turn it, switch off
        your phone&apos;s rotation lock.
      </p>
      {canLockLandscape() && (
        <button type="button" className="btn btn-primary" onClick={goSideways}>
          Go sideways
        </button>
      )}
      <button type="button" className="btn" onClick={dismiss}>
        Keep upright
      </button>
    </div>
  );
};
