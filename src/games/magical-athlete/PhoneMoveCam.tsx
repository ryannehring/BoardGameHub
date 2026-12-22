import React, { useRef } from 'react';
import { SPACE_COORDS_PCT, StadiumTrackBoard } from './StadiumTrackBoard';
import { hopTravelMs, type HopFrame } from './racerHops';
import type { MagicalAthleteState } from './types';

/** Width the board is drawn at behind the window: big enough to follow one racer on a phone. */
const BOARD_PX = 1150;
const BOARD_RATIO = 975 / 3180;

/**
 * Phone close-up of the real board that follows the moving racer, so players in Shared Board mode
 * see the hops in their hand whichever tab they are on. Display only: taps go through it.
 */
export const PhoneMoveCam: React.FC<{ state: MagicalAthleteState; hops: HopFrame }> = ({ state, hops }) => {
  // Follow the racer whose turn it is when it is moving; otherwise stay with one of the movers.
  const followRef = useRef<string | null>(null);
  const ids = Object.keys(hops.at);
  if (!followRef.current || !ids.includes(followRef.current)) {
    const active = state.turn?.activeRacerId;
    followRef.current = active && ids.includes(active) ? active : ids[0] ?? null;
  }
  const spot = followRef.current ? SPACE_COORDS_PCT[hops.at[followRef.current]] : undefined;
  if (!spot) return null;
  const x = (spot.x / 100) * BOARD_PX;
  const y = (spot.y / 100) * BOARD_PX * BOARD_RATIO;
  return (
    <div className="ma-move-cam" aria-hidden="true" inert>
      <div
        className="ma-move-cam-board"
        style={{
          width: BOARD_PX,
          transform: `translate(${-x}px, ${-y}px)`,
          transitionDuration: `${hopTravelMs(hops.stepMs)}ms`,
        }}
      >
        <StadiumTrackBoard state={state} hops={hops} compact />
      </div>
    </div>
  );
};
