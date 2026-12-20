import React, { useState } from 'react';
import { Maximize } from 'lucide-react';
import { getPublicUrl } from './publicUrl';
import { useIsTouch, useMediaQuery } from './useViewport';

function isIosDevice(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    // iPads report themselves as Macs, but Macs have no touch screen.
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  );
}

/**
 * Phone browsers keep their address bar and tabs over the table. Opening the hub from a
 * Home Screen icon removes them, so phones that are still in a browser tab get the steps.
 */
export const PlayFullScreen: React.FC = () => {
  const isTouch = useIsTouch();
  const isAppWindow = useMediaQuery('(display-mode: standalone), (display-mode: fullscreen)');
  const [open, setOpen] = useState(false);

  const isInstalled =
    isAppWindow || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!isTouch || isInstalled) return null;

  const ios = isIosDevice();
  const canGoFullScreen = !ios && typeof document.documentElement.requestFullscreen === 'function';
  const addressIsTemporary = /\.trycloudflare\.com\/?$/.test(getPublicUrl() ?? '');

  return (
    <section className="hub-fullscreen-card" aria-label="Play full screen">
      <button
        type="button"
        className="btn hub-fullscreen-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Maximize size={16} aria-hidden="true" /> Play full screen, without browser bars
      </button>
      {open && (
        <div className="hub-fullscreen-steps">
          <ol>
            {ios ? (
              <>
                <li>
                  Tap <strong>Share</strong> in Safari. If you don&apos;t see it, tap{' '}
                  <strong>•••</strong> first.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
                </li>
              </>
            ) : (
              <>
                <li>Open your browser&apos;s menu.</li>
                <li>
                  Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
                </li>
              </>
            )}
            <li>
              Open <strong>Board Games</strong> from your Home Screen
              {getPublicUrl() ? ' and enter the table passcode once' : ''}.
            </li>
          </ol>
          {addressIsTemporary && (
            <p>If the host sends you a new link later, delete the old icon and add it again.</p>
          )}
          {canGoFullScreen && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void document.documentElement.requestFullscreen().catch(() => {})}
            >
              Go full screen now
            </button>
          )}
        </div>
      )}
    </section>
  );
};
