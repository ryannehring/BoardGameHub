import React from 'react';
import { CLAN_META, tileArt } from './assets';
import type { RebirthState } from './types';

/** Shown to anyone in a running room without a seat, such as a phone that closed its tab. */
export const RebirthSeatClaim: React.FC<{
  game: RebirthState;
  seatOwners: Record<string, string>;
  /** Link that opens this room as a screen that only watches. */
  watchHref?: string;
  onClaim: (playerId: string) => void;
}> = ({ game, seatOwners, watchHref, onClaim }) => (
  <section className="rb-card rb-claim" aria-label="Take your seat">
    <h2>Take your seat</h2>
    <p className="rb-muted">Pick your clan to play from this device.</p>
    {game.players
      .filter((p) => !p.ai)
      .map((p) => (
        <button
          key={p.id}
          type="button"
          className="rb-btn"
          style={{ '--cc': CLAN_META[p.clan].color } as React.CSSProperties}
          onClick={() => onClaim(String(p.id))}
        >
          <img src={tileArt(p.clan, 'back')} alt="" />
          <span>
            <strong>{p.name}</strong>
            <small>{CLAN_META[p.clan].name}</small>
          </span>
          <em>{seatOwners[String(p.id)] ? 'Take back' : 'Open'}</em>
        </button>
      ))}
    {watchHref ? <a href={watchHref}>Just watch</a> : null}
  </section>
);
