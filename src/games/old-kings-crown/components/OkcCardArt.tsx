import React from 'react';
import { ALL_KINGDOM_CARDS, ASSET_BASE } from '../data';
import type { FactionId } from '../types';

export const FactionCardArt: React.FC<{
  faction: FactionId;
  sheetIndex: number;
  width?: number;
  fluid?: boolean;
  faceDown?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
}> = ({
  faction,
  sheetIndex,
  width = 104,
  fluid = false,
  faceDown = false,
  onClick,
  title,
}) => {
  const idx = faceDown ? 19 : sheetIndex;
  const height = Math.round(width * 1.69);
  return (
    <div
      className="okc-faction-sprite"
      onClick={onClick}
      title={title}
      style={{
        ...(fluid ? { width: '100%', aspectRatio: '100 / 169' } : { width, height }),
        backgroundImage: `url('${ASSET_BASE}/sliced/${faction}_cards/${idx}.webp')`,
        cursor: onClick ? 'pointer' : 'default',
      }}
    />
  );
};

export const HqCardArt: React.FC<{
  sheetIndex: number;
  width?: number;
  onClick?: () => void;
}> = ({ sheetIndex, width = 108, onClick }) => {
  const height = Math.round(width * 1.38);
  return (
    <div
      className="okc-hq-sprite"
      onClick={onClick}
      style={{
        width,
        height,
        backgroundImage: `url('${ASSET_BASE}/sliced/hq_cards/${sheetIndex}.webp')`,
        cursor: onClick ? 'pointer' : 'default',
      }}
    />
  );
};

export const TacticTileArt: React.FC<{
  sheetIndex: number;
  width?: number;
  exhausted?: boolean;
  onClick?: () => void;
}> = ({ sheetIndex, width = 136, exhausted = false, onClick }) => {
  const height = Math.round(width * 0.68);
  return (
    <div
      className="okc-tactic-sprite"
      onClick={onClick}
      style={{
        width,
        height,
        backgroundImage: `url('${ASSET_BASE}/sliced/tactics/${sheetIndex}.webp')`,
        filter: exhausted ? 'grayscale(0.88) brightness(0.62)' : undefined,
        cursor: onClick ? 'pointer' : 'default',
      }}
    />
  );
};

export const KingdomCardArt: React.FC<{
  defId: string;
  width?: number;
  onClick?: () => void;
}> = ({ defId, width = 156, onClick }) => {
  const def = ALL_KINGDOM_CARDS[defId];
  if (!def) return null;
  const height = Math.round(width * 0.655);
  const isWild = def.expansion === 'wild';
  const dir = isWild ? 'wild_kingdom_cards' : 'kingdom_cards';

  return (
    <div
      className="okc-kingdom-sprite"
      onClick={onClick}
      style={{
        width,
        height,
        backgroundImage: `url('${ASSET_BASE}/sliced/${dir}/${def.sheetIndex}.webp')`,
        cursor: onClick ? 'pointer' : 'default',
      }}
    />
  );
};
