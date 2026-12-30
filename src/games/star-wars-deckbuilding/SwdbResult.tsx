import React from 'react';
import { Flag, Trophy } from 'lucide-react';
import '../../hub/finalCount.css';
import { NextGame, type RoomLan } from '../../hub/tableRoom';
import { FactionEmblem } from './Cards';
import { baseImageUrl, getBaseDef, otherFaction } from './data';
import { getPlayer } from './engine';
import { seatFaction } from './factions';
import { personIn, whyWon, type Reader } from './tell';
import type { StarWarsDeckState } from './types';

interface SwdbResultProps {
  state: StarWarsDeckState;
  reader: Reader;
  lan: RoomLan;
  onLook: () => void;
  /** Without a room: the same two once more, or back to the first page. */
  onAgain: () => void;
  onNewGame: () => void;
}

/** Who won and why, with the bases that each side has destroyed. */
export const SwdbResult: React.FC<SwdbResultProps> = ({ state, reader, lan, onLook, onAgain, onNewGame }) => {
  const winner = state.winner!;
  const who = personIn(state, winner, reader);
  return (
    <div className="fc-root tc-theme sw-result" data-theme="galactic" role="dialog" aria-modal="true" aria-label="The result">
      <header>
        {reader !== null && !who.me ? <Flag size={64} className="is-lost" aria-hidden="true" /> : <Trophy size={72} aria-hidden="true" />}
        <div>
          <h2>{who.me ? 'You win!' : `${who.name} wins!`}</h2>
          <p>{whyWon(state, reader)}</p>
        </div>
      </header>
      <div className="sw-result-sides">
        {[winner, otherFaction(winner)].map((seat) => {
          const { name } = personIn(state, seat, reader);
          const destroyed = getPlayer(state, otherFaction(seat)).destroyedBaseIds;
          return (
            <section key={seat} data-won={seat === winner || undefined}>
              <h3><FactionEmblem affiliation={seatFaction(state, seat)} size={24} /> {name} destroyed {destroyed.length === 0 ? 'no base' : destroyed.length === 1 ? '1 base' : `${destroyed.length} bases`}</h3>
              {destroyed.length > 0 && (
                <div>{destroyed.map((id) => <figure key={id}><img src={baseImageUrl(id)} alt="" /><figcaption>{getBaseDef(id).name}</figcaption></figure>)}</div>
              )}
            </section>
          );
        })}
      </div>
      <footer>
        <NextGame lan={lan} seats={state.players.map((p) => ({ id: p.faction, name: p.name }))} onLocal={onAgain} theme="galactic" />
        <div>
          <button type="button" onClick={onLook}>Look at the table</button>
          {!lan.roomId && <button type="button" onClick={onNewGame}>Change something</button>}
        </div>
      </footer>
    </div>
  );
};
