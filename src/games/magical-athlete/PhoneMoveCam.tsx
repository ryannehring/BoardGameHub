import React, { useRef } from 'react';
import { SPACE_COORDS_PCT, StadiumTrackBoard } from './StadiumTrackBoard';
import { hopTravelMs, type HopFrame } from './racerHops';
import type { MagicalAthleteState } from './types';
import { tubePath, useTubeRide } from './whirlTubes';

/** Width the board is drawn at behind the window: big enough to follow one racer on a phone. */
const BOARD_PX = 1150;
const BOARD_RATIO = 975 / 3180;

/**
 * Phone close-up of the real board that follows the moving racer, so players in Shared Board mode
 * see the hops in their hand whichever tab they are on. Display only: taps go through it.
 */
export const PhoneMoveCam: React.FC<{ state: MagicalAthleteState; hops: HopFrame }> = ({ state, hops }) => {
  // Follow whichever racer is actively stepping in the sequence; otherwise stay with one of the movers.
  const followRef = useRef<string | null>(null);
  const ids = Object.keys(hops.at);
  if (hops.activeId && ids.includes(hops.activeId)) {
    followRef.current = hops.activeId;
  } else if (!followRef.current || !ids.includes(followRef.current)) {
    const active = state.turn?.activeRacerId;
    followRef.current = active && ids.includes(active) ? active : ids[0] ?? null;
  }
  const boardRef = useRef<HTMLDivElement>(null);
  const space = followRef.current ? hops.at[followRef.current] : -1;
  const tubeFrom = followRef.current ? hops.tube[followRef.current] : undefined;
  const spot = SPACE_COORDS_PCT[space];
  const centre = (p: { x: number; y: number }) =>
    `translate(${-(p.x / 100) * BOARD_PX}px, ${-(p.y / 100) * BOARD_PX * BOARD_RATIO}px)`;
  useTubeRide(
    boardRef,
    spot && tubeFrom !== undefined ? tubePath(tubeFrom, space, SPACE_COORDS_PCT[tubeFrom], spot) : null,
    hops.tubeMs,
    (p) => ({ transform: centre(p) })
  );
  if (!spot) return null;
  return (
    <div className="ma-move-cam" aria-hidden="true" inert>
      <div
        ref={boardRef}
        className="ma-move-cam-board"
        style={{
          width: BOARD_PX,
          transform: centre(spot),
          transitionDuration: tubeFrom !== undefined ? '0ms' : `${hopTravelMs(hops.stepMs)}ms`,
        }}
      >
        <StadiumTrackBoard state={state} hops={hops} compact />
      </div>
    </div>
  );
};
