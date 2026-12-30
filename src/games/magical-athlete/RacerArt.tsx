import React from 'react';
import { getRacerStandeeUrl, MA_ASSETS } from './assets';
import type { RacerId } from './types';

interface RacerArtProps {
  racerId: RacerId;
  isWeremouth?: boolean;
  /** The racer whose power this one has right now, shown as a small round badge. */
  borrowed?: RacerId | null;
  /** Pixels, or a length that grows with the text around it. */
  size?: number | string;
  /** Most figures are tall and thin, so that a row of text needs less room beside them. */
  width?: number | string;
}

/**
 * Renders the official die-cut CMYK / Angela Kirkwood standee artwork extracted
 * from Steam Workshop mod 3571528259 (or the W.E.R.E.M.O.U.T.H. transformation token).
 */
export const RacerArt: React.FC<RacerArtProps> = ({
  racerId,
  isWeremouth = false,
  borrowed = null,
  size = 64,
  width = size,
}) => {
  const img = (
    <img
      src={isWeremouth ? MA_ASSETS.tokens.weremouth : getRacerStandeeUrl(racerId)}
      alt=""
      style={{
        width,
        height: size,
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
      }}
      draggable={false}
    />
  );
  if (!borrowed) return img;
  return (
    <span className="ma-art" style={{ ['--art' as string]: typeof size === 'number' ? `${size}px` : size }}>
      {img}
      <span className="ma-power-badge" aria-hidden="true">
        <img src={getRacerStandeeUrl(borrowed)} alt="" draggable={false} />
      </span>
    </span>
  );
};
