import React from 'react';
import { BRASS_ASSETS } from '../assets';
import { getPlayerIncomeLevel } from '../engine';
import { earnsText, incomeText, pointsText } from '../tell';
import type { BrassState, PlayerState } from '../types';

interface BrassPlayersProps {
  state: BrassState;
  youId: string | null;
  /** Whom the game waits for. */
  actingId: string | null;
  /** Small screens: one line of numbers instead of a portrait. */
  compact: boolean;
  onPlayer: (id: string) => void;
}

/** Everybody in the order of this round. Pieces for the map set out from here. */
export const BrassPlayers: React.FC<BrassPlayersProps> = ({ state, youId, actingId, compact, onPlayer }) => (
  <div className={compact ? 'bb-chips' : 'bb-people'} role="group" aria-label="Players, in the order of this round">
    {state.turnOrder.map((id) => {
      const seat = state.players.findIndex((p) => p.id === id);
      const player: PlayerState = state.players[seat];
      const name = id === youId ? 'You' : player.name;
      const income = getPlayerIncomeLevel(player);
      const you = id === youId;
      const facts = `£${player.money}, ${earnsText(income, you)} every round, ${pointsText(player.vp)}`;
      const earns = income < 0 ? `pays £${-income}` : `earns £${income}`;
      return (
        <button
          key={id} type="button" className={compact ? 'bb-chip' : 'bb-person'} data-acting={id === actingId || undefined} data-you={id === youId || undefined} data-glide-spot={`seat-${id}`}
          style={{ '--p': player.color } as React.CSSProperties} aria-label={`${name}: ${facts}`} title={compact ? undefined : `${name}: look at the tiles in stock`} onClick={() => onPlayer(id)}
        >
          {compact ? (
            <>
              <b><i>{name}</i> <strong>{player.vp}★</strong></b>
              <span>{state.players.length < 4 ? `£${player.money}, ${earns}` : `£${player.money} ${incomeText(income)}`}</span>
            </>
          ) : (
            <>
              <img src={BRASS_ASSETS.portraits[seat % 4]} alt="" draggable={false} />
              <span>
                <b>{name}</b>
                <strong>{pointsText(player.vp)}</strong>
                <span>£{player.money}, {earns}</span>
                {player.spentThisRound > 0 && <small>spent £{player.spentThisRound}</small>}
              </span>
            </>
          )}
        </button>
      );
    })}
  </div>
);
