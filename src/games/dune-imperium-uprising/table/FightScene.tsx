import React, { useEffect, useRef, useState } from 'react';
import { CombatCutsceneModal } from '../../../hub/CombatCutsceneShell';
import { conflictImg } from '../std/assets';
import { BATTLE_ICON_NAMES, CONFLICTS } from '../std/data';
import { Portrait } from './Portrait';
import { colorOf, nameOf, plural, prizeText, small, who, type AnyState, type Seat } from './facts';

/** The prize card is looked at first, then one fighter after the other, the weakest first. */
const FIRST_MS = 1500;
const NEXT_MS = 1100;
/** Time to read who got what. */
const READ_MS = 9000;
const PLACES = ['No prize', '1st prize', '2nd prize', '3rd prize'];

export const FightScene: React.FC<{ s: AnyState; me: Seat | null; peek: boolean; onPeek: () => void; onOff: () => void; onClose: () => void }> = ({ s, me, peek, onPeek, onOff, onClose }) => {
  const r = s.combat!;
  const c = CONFLICTS[r.conflict]!;
  const n = r.ranks.length;
  const [told, setTold] = useState(0);
  useEffect(() => {
    if (told > n) return;
    const timer = window.setTimeout(() => setTold(told + 1), told === 0 ? FIRST_MS : NEXT_MS);
    return () => window.clearTimeout(timer);
  }, [told, n]);
  // On a low screen the list is longer than the window: who is told now is in sight.
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { list.current?.querySelector('[data-told]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [told]);
  const winner = r.ranks.find((x) => x.place === 1);
  const notes = [
    n === 1 ? 'Nobody else sent troops.' : '',
    r.pair && winner ? `The second ${small(BATTLE_ICON_NAMES[c.icon])} picture: 1 point for ${winner.seat === me ? 'you' : nameOf(s, winner.seat)}.` : '',
  ].filter(Boolean).join(' ');
  const end = [!n ? 'Nobody sent troops. Nobody gets the prize.'
    : winner ? (winner.seat === me ? 'You win the fight!' : `${nameOf(s, winner.seat)} wins the fight.`)
    : 'A tie at the top: nobody gets the first prize.', notes].filter(Boolean).join(' ');
  return (
    <CombatCutsceneModal
      kicker={`Round ${r.round}: the fight`} title={c.name} subtitle={end} accentColor="#f5b942" className="dsx-scene" rolling={told <= n} autoCloseMs={READ_MS}
      peekBoard={peek} onTogglePeek={onPeek} onDisableCutscenes={onOff} onClose={onClose}
    >
      <div className="dsx-ranks" data-few={n < 3 || undefined}>
        <img src={conflictImg(c.id)} alt={c.name} />
        <ol ref={list}>
          {r.ranks.map((x, i) => {
            const p = s.players[x.seat]!;
            const prize = x.place === 1 ? c.first : x.place === 2 ? c.second : x.place === 3 ? c.third : null;
            const force = [x.troops && plural(x.troops, 'troop'), x.worms && plural(x.worms, 'sandworm'), x.swords && plural(x.swords, 'sword')].filter(Boolean).join(', ');
            return (
              <li key={x.seat} data-told={told >= n - i || undefined} data-won={x.place === 1 || undefined} style={{ ['--seat' as string]: colorOf(s.mode, x.seat) }}>
                <Portrait id={p.leader} flipped={p.reverendMother} ratio={0.83} />
                <span><strong>{who(s, x.seat, me)}</strong><small>{force}</small></span>
                <b>{x.strength}</b>
                <p><em>{PLACES[x.place]}</em>{prize && ` ${prizeText(s, prize)}${x.worms ? ', twice for the sandworm' : ''}`}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </CombatCutsceneModal>
  );
};
