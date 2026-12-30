import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { PartyLook } from '../../../hub/partyLobby';
import { SPIRITS } from '../engine/spirits';
import type { BoardId, SpiritId } from '../engine/types';
import { FIRST_GAME, SPIRIT_INTRO, SPIRITS_BY_EASE } from '../spiritIntro';
import { SpiritPortrait } from './SpiritPortrait';
import './spiritPick.css';

export const BOARDS: readonly BoardId[] = ['A', 'B', 'C', 'D'];

/** How a player shows up before the game. */
export const lookOfSpirit = (id: SpiritId | null): PartyLook =>
  id ? { image: `${import.meta.env.BASE_URL}assets/spirit-island/portraits/${id}.webp`, color: SPIRITS[id].color } : { badge: '?', color: '#d8c69c' };

interface PickProps<T extends string> {
  value: T | null;
  /** What somebody else has, with their name. */
  taken: Partial<Record<T, string>>;
  onPick: (id: T) => void;
}

/** Which spirit do you want to be? The easy ones first, the others one tap away. */
export function SpiritPick({ value, taken, onPick }: PickProps<SpiritId>) {
  const [all, setAll] = useState(false);
  const open = all || (value !== null && !FIRST_GAME.includes(value));
  return <section className="si-pick">
    <h2>Which spirit are you?</h2>
    <ul>
      {(open ? SPIRITS_BY_EASE : FIRST_GAME).map(id => <li key={id}>
        <button type="button" aria-pressed={value === id} disabled={Boolean(taken[id])} style={{ '--spirit-color': SPIRITS[id].color } as React.CSSProperties} onClick={() => onPick(id)}>
          <SpiritPortrait id={id} />
          <span>
            <b>{SPIRITS[id].name}</b>
            <small>{SPIRIT_INTRO[id]}</small>
            {taken[id] ? <em>{taken[id]} plays it</em> : FIRST_GAME.includes(id) && <em>Good for a first game</em>}
          </span>
          {value === id && <Check size={22} strokeWidth={3} aria-label="Chosen" />}
        </button>
      </li>)}
    </ul>
    {!open && <button type="button" className="si-pick-more" onClick={() => setAll(true)}>{SPIRITS_BY_EASE.length - FIRST_GAME.length} more spirits, not for a first game <ChevronDown size={17} /></button>}
  </section>;
}

export function BoardPick({ value, taken, onPick }: PickProps<BoardId>) {
  return <section className="si-pick">
    <h2>Your part of the island</h2>
    <div role="group" aria-label="Your part of the island">
      {BOARDS.map(id => <button key={id} type="button" aria-pressed={value === id} disabled={Boolean(taken[id])} aria-label={taken[id] ? `${id}, ${taken[id]} has it` : id} onClick={() => onPick(id)}>{id}</button>)}
    </div>
    <p>Any will do. The parts are joined into one island, and you start on yours.</p>
  </section>;
}

/** The choice on top of a page. It stays until the player says that this is the one. */
export function ChooseSpirit({ spirit, onDone, children }: { spirit: SpiritId | null; onDone: () => void; children: React.ReactNode }) {
  return <div className="si-choose" role="dialog" aria-modal="true" aria-label="Choose your spirit">
    <div>{children}</div>
    <footer><button type="button" disabled={!spirit} onClick={onDone}>{spirit ? `Go on with ${SPIRITS[spirit].name}` : 'Tap a spirit'}</button></footer>
  </div>;
}
