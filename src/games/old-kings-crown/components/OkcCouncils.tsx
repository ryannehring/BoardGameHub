import React, { useEffect, useRef } from 'react';
import { BookOpen, Coins, Flag, Gavel, Swords } from 'lucide-react';
import { useGlide } from '../../../hub/useGlide';
import { COUNCIL_IDS, COUNCIL_INFO, FACTION_CARDS } from '../data';
import { powerFor, whyNot } from '../powers';
import { count, getCardVotes, getCouncilVotes, markersCount, playerOf, titleOf } from '../rules';
import type { Words } from '../tell';
import type { CardInstance, CouncilId, OkcPlayerState, OkcState } from '../types';
import { CardPic, colorOf, showIt, type InspectTarget, type Travel } from './OkcBits';

const ICONS = { relics: Coins, secrets: BookOpen, oaths: Swords };
const USE = { relics: '', secrets: 'Put your markers on places', oaths: 'Bring supporters back' };

interface OkcCouncilsProps {
  state: OkcState;
  me: OkcPlayerState | null;
  words: Words;
  /** The hand card that can be sent to a council now. */
  card: CardInstance | null;
  tip?: React.ReactNode;
  travel: Travel;
  onSend: (council: CouncilId) => void;
  onUse: (power: string) => void;
  onLook: (target: InspectTarget) => void;
}

/** The three councils: who sits there, and what the votes are good for. */
export const OkcCouncils: React.FC<OkcCouncilsProps> = ({ state, me, words, card, tip, travel, onSend, onUse, onLook }) => {
  const root = useRef<HTMLElement>(null);
  useGlide(root, travel.board, travel);
  // A card has just been sent to a council that may be out of sight.
  const sizes = COUNCIL_IDS.map((id) => state.councils[id].length);
  const known = useRef(sizes);
  useEffect(() => {
    const at = sizes.findIndex((n, i) => n > known.current[i]);
    known.current = sizes;
    if (at >= 0) showIt(root.current?.querySelectorAll('.okc-council')[at]);
  }, [sizes.join()]);
  return (
    <section ref={root} className="okc-panel">
      <h2>The councils</h2>
      {tip}
      {COUNCIL_IDS.map((id) => {
        const Icon = ICONS[id];
        const { name, season, text } = COUNCIL_INFO[id];
        const entries = state.councils[id];
        const votes = state.players.map((p) => ({ p, n: getCouncilVotes(state, id, p.id) })).filter(({ p, n }) => n > 0 || entries.some((e) => e.ownerId === p.id));
        const power = `council:${id}`;
        const usable = me && id !== 'relics' && powerFor(state, me, power) !== null && whyNot(state, me, power) === null;
        const worth = me && card ? getCardVotes(state, me, card) : 0;
        return (
          <article key={id} className="okc-council">
            <header>
              <Icon size={20} aria-hidden="true" />
              <h3>{name}</h3>
              <small>{season}</small>
            </header>
            <p>{text}</p>
            {entries.length === 0 ? <p className="okc-empty">Nobody sits here.</p> : (
              <>
                <ul className="okc-votes">
                  {votes.map(({ p, n }) => <li key={p.id} style={colorOf(p.faction)}>{words.name(p.id)}: {count(n, 'vote')}</li>)}
                </ul>
                <div className="okc-seated">
                  {entries.map((entry, i) => {
                    const owner = playerOf(state, entry.ownerId);
                    return entry.card ? (
                      <button key={entry.card.uid} type="button" style={colorOf(owner.faction)} data-glide={`card-${entry.card.uid}`} data-glide-from={owner.id === me?.id ? 'hand' : `chip-${owner.id}`} onClick={() => onLook({ kind: 'card', card: entry.card!, note: `It sits in the ${name} for ${words.low(owner.id)}.` })} aria-label={`Show ${FACTION_CARDS[entry.card.defId].title}`}>
                        <CardPic card={entry.card} />
                        <span><Gavel size={12} aria-hidden="true" />{getCardVotes(state, owner, entry.card)}</span>
                      </button>
                    ) : (
                      <span key={`marker-${i}`} className="okc-flag" style={colorOf(owner.faction)} title={`A marker of ${words.low(owner.id)}`}>
                        <Flag size={18} aria-hidden="true" />{markersCount(state, owner) ? 1 : 0}
                      </span>
                    );
                  })}
                </div>
              </>
            )}
            {card && (worth > 0
              ? <button type="button" className="okc-use" aria-label={`Send ${titleOf(card)} to the ${name}: ${count(worth, 'vote')}`} onClick={() => onSend(id)}>Send it here: {count(worth, 'vote')}</button>
              : <em className="okc-why">{titleOf(card)} has no vote.</em>)}
            {!card && usable && <button type="button" className="okc-use" onClick={() => onUse(power)}>{USE[id]}</button>}
          </article>
        );
      })}
    </section>
  );
};
