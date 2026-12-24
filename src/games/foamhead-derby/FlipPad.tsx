import React, { useEffect, useRef, useState } from 'react';
import { buzz } from '../../hub/partyCoach';
import { CardBack, RaceCardFace } from './pieces';
import type { RaceCard } from './types';

/** How far a finger may leave the pad before the card goes back on the deck. Pushing it up is a throw, so there is more room there. */
const MARGIN_PX = 14;
const MARGIN_UP_PX = 90;
/** Taps this soon after the pad appears were meant for whatever was there before. */
const SETTLE_MS = 350;
/** The big screen drops the card when it hears nothing for a while, so a long drumroll keeps saying so. */
const STILL_HERE_MS = 5000;

export interface FlipPadProps {
  onFlip: () => void;
  /** The card is being held up, or was put back. Drives the drumroll on the big screen. */
  onHold?: (holding: boolean) => void;
  disabled?: boolean;
  /**
   * The card is on its way. The pad stays where it is until the flip has played out, so the page
   * doesn't move under a thumb that is just letting go.
   */
  spent?: string | null;
  /** The card, for a player who has peeked at it. */
  face?: RaceCard | null;
  /** What the card would do right now. */
  does?: string;
  /** The card that was flipped. It turns over here when it does on the big screen. */
  shown?: RaceCard | null;
}

/**
 * The top of the deck, under your thumb. Hold it for a drumroll, let go to flip it, or slide off to
 * put it back. It moves with the finger from the first pixel, and one tap or the Enter key work too.
 */
export const FlipPad: React.FC<FlipPadProps> = ({ onFlip, onHold, disabled: off, spent = null, face = null, does, shown = null }) => {
  const disabled = off || spent !== null;
  const [move, setMove] = useState({ x: 0, y: 0 });
  const [mode, setMode] = useState<'rest' | 'held' | 'away' | 'thrown'>('rest');
  const start = useRef<{ x: number; y: number } | null>(null);
  const timers = useRef<number[]>([]);
  const born = useRef(Date.now());
  const holdRef = useRef(onHold);
  holdRef.current = onHold;

  const quiet = () => {
    timers.current.forEach((t) => window.clearInterval(t));
    timers.current = [];
  };
  useEffect(() => () => {
    quiet();
    if (start.current) holdRef.current?.(false);
  }, []);

  const letGo = () => {
    start.current = null;
    quiet();
    onHold?.(false);
  };
  const throwCard = () => {
    letGo();
    setMode('thrown');
    buzz([10, 30, 45]);
    onFlip();
    // If the move did not go through, the card drops back onto the deck.
    window.setTimeout(() => { setMode('rest'); setMove({ x: 0, y: 0 }); }, 900);
  };
  const putBack = () => {
    letGo();
    setMode('rest');
    setMove({ x: 0, y: 0 });
  };

  const hint = spent
    ?? (mode === 'held' ? 'Drumroll… let go to flip'
      : mode === 'away' ? 'Let go to put it back'
      : face ? 'Hold for a drumroll, let go to flip it' : 'Hold for a drumroll, let go to flip');
  return (
    <button
      type="button"
      className="fd-pad"
      data-mode={mode}
      data-spent={spent !== null || undefined}
      data-shown={shown ? '' : undefined}
      disabled={disabled}
      aria-label={face ? 'Flip this card for everyone' : 'Flip the card'}
      style={{ '--lift': `${move.y}px`, '--slide': `${move.x}px` } as React.CSSProperties}
      onPointerDown={(e) => {
        if (disabled || mode === 'thrown' || e.button !== 0 || Date.now() - born.current < SETTLE_MS) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, y: e.clientY };
        setMode('held');
        buzz(14);
        onHold?.(true);
        let beat = 0;
        timers.current = [
          window.setInterval(() => buzz(6 + Math.min(16, beat++)), 170),
          window.setInterval(() => holdRef.current?.(true), STILL_HERE_MS),
        ];
      }}
      onPointerMove={(e) => {
        if (!start.current) return;
        const pad = e.currentTarget.getBoundingClientRect();
        const off = e.clientX < pad.left - MARGIN_PX || e.clientX > pad.right + MARGIN_PX
          || e.clientY > pad.bottom + MARGIN_PX || e.clientY < pad.top - MARGIN_UP_PX;
        setMode(off ? 'away' : 'held');
        setMove({
          x: Math.max(-90, Math.min(90, e.clientX - start.current.x)),
          y: Math.max(-170, Math.min(50, e.clientY - start.current.y)),
        });
      }}
      onPointerUp={() => {
        if (!start.current) return;
        if (mode === 'away') putBack();
        else throwCard();
      }}
      onPointerCancel={() => { if (start.current) putBack(); }}
      // Without this, a quick tap also clicks whatever ends up under the finger.
      onTouchEnd={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // Pointer taps are handled above. This is Enter, Space or a screen reader.
        if (e.detail === 0 && mode === 'rest') throwCard();
      }}
    >
      <span className="fd-pad-deck" aria-hidden="true"><CardBack /><CardBack /></span>
      <span className="fd-pad-card" aria-hidden="true" key={shown?.id}>{shown ? <RaceCardFace card={shown} /> : face ? <RaceCardFace card={face} does={does} /> : <CardBack />}</span>
      <span className="fd-pad-hint">{hint}</span>
    </button>
  );
};
