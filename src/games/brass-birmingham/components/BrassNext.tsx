import React from 'react';
import { TilePicture } from '../BrassBoard';
import { BRASS_ASSETS } from '../assets';
import { INDUSTRY_META, tileTitle } from '../data';
import { getLowestTileDef } from '../engine';
import { pointsText } from '../tell';
import type { IndustryTileDef, PlayerState } from '../types';
import { INDUSTRY_ORDER } from '../viewHelpers';

export const Price: React.FC<{ def: IndustryTileDef }> = ({ def }) => (
  <strong className="bb-price">
    £{def.cost}
    {(['coal', 'iron'] as const).flatMap((kind) => Array.from({ length: kind === 'coal' ? def.coalCost : def.ironCost }, (_, i) => (
      <img key={`${kind}${i}`} src={BRASS_ASSETS.tokens[kind]} alt={` + 1 ${kind}`} draggable={false} />
    )))}
  </strong>
);

/** Beside the map: the building of each kind that comes next, with its price. */
export const BrassNext: React.FC<{ player: PlayerState; onAll: () => void }> = ({ player, onAll }) => (
  <section className="bb-next" aria-label="Your next buildings">
    <h2>Next buildings</h2>
    <button type="button" onClick={onAll}>All tiles</button>
    <ul>
      {INDUSTRY_ORDER.map((type) => {
        const def = getLowestTileDef(player, type);
        return (
          <li key={type} title={def ? tileTitle(type, def.level) : undefined}>
            {def ? <TilePicture type={type} level={def.level} color={player.color} size={38} /> : <i />}
            <span>
              <b>{def ? tileTitle(type, def.level) : INDUSTRY_META[type].label}</b>
              <small>{def ? pointsText(def.vp) : 'none left'}</small>
            </span>
            {def && <Price def={def} />}
          </li>
        );
      })}
    </ul>
  </section>
);
