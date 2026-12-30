import React from 'react';
import { leaderImg } from '../std/assets';
import type { LeaderId } from '../six/types';

/** Where the face is on a leader's card, in parts of its width and height. */
const FACES: Record<LeaderId, [number, number]> = {
  amber: [0.56, 0.37], feyd: [0.3, 0.37], gurney: [0.55, 0.38], irulan: [0.62, 0.35], jessica: [0.35, 0.37], margot: [0.65, 0.37], muaddib: [0.68, 0.37], shaddam: [0.44, 0.38], staban: [0.62, 0.37],
};
const REVEREND_MOTHER: [number, number] = [0.61, 0.4];
const CARD_SHAPE = 629 / 900;
/** Keep every crop clear of the printed top title banner (ends at ~0.16), right DISCARD strip (~0.90), and bottom text box (~0.625). */
const MIN_TOP = 0.175;
const MAX_BOT = 0.625;
const MAX_RIGHT = 0.89;

/** The face of a leader, cut out of the card. `ratio` is width by height, and `zoom` how much wider the whole card would be. */
export const Portrait: React.FC<{ id: LeaderId; flipped?: boolean; ratio?: number; zoom?: number }> = ({ id, flipped = false, ratio = 1, zoom = 2.7 }) => {
  const [x, y] = id === 'jessica' && flipped ? REVEREND_MOTHER : FACES[id];
  const minZoom = 1 / ((MAX_BOT - MIN_TOP) * CARD_SHAPE * ratio);
  const z = Math.max(zoom, minZoom);
  const sizeY = z * CARD_SHAPE * ratio;
  const vw = 1 / z;
  const vh = 1 / sizeY;
  const x0 = Math.min(MAX_RIGHT - vw, Math.max(0, x - vw / 2));
  const y0 = Math.min(MAX_BOT - vh, Math.max(MIN_TOP, y - vh / 2));
  const px = z > 1 ? (x0 / (1 - vw)) * 100 : 50;
  const py = sizeY > 1 ? (y0 / (1 - vh)) * 100 : 50;
  return (
    <span
      className="dsx-portrait" aria-hidden="true"
      style={{ aspectRatio: ratio, backgroundImage: `url(${leaderImg(id, flipped)})`, backgroundSize: `${z * 100}% auto`, backgroundPosition: `${px}% ${py}%` }}
    />
  );
};
