import React from 'react';
import { getRacerStandeeUrl, MA_ASSETS } from './assets';
import { getRacerDef } from './data';
import type { RacerId } from './types';

interface RacerArtProps {
  racerId: RacerId;
  className?: string;
  isWeremouth?: boolean;
  size?: number;
}

/**
 * Renders the official die-cut CMYK / Angela Kirkwood standee artwork extracted
 * from Steam Workshop mod 3571528259 (or the W.E.R.E.M.O.U.T.H. transformation token).
 */
export const RacerArt: React.FC<RacerArtProps> = ({
  racerId,
  className,
  isWeremouth = false,
  size = 64,
}) => {
  const def = getRacerDef(racerId);
  const src = isWeremouth ? MA_ASSETS.tokens.weremouth : getRacerStandeeUrl(racerId);
  const alt = isWeremouth ? 'W.E.R.E.M.O.U.T.H.' : `${def.name} standee`;

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      width={size}
      height={size}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
      }}
      draggable={false}
    />
  );
};
