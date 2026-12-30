import React, { useRef } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { useGlide } from '../../../hub/useGlide';
import { ACQUIRE_WORDS, ALL_KINGDOM_CARDS, SEASON_WORDS } from '../data';
import { whyNot } from '../powers';
import { getOccupyingStrength, playerOf, rivalsOf, roadCard, roadSpaces, titleOf } from '../rules';
import type { Words } from '../tell';
import type { OkcPlayerState, OkcState, RoadSpace } from '../types';
import { colorOf, kingdomImage, Thing, type InspectTarget, type Travel } from './OkcBits';

const SPACES: Partial<Record<RoadSpace, string>> = {
  second: 'Only you see it (Old King’s Eye)',
  third: 'Only you see it (Old King’s Eye)',
};

export const kingdomKicker = (id: string): string => {
  const { season, acquireMode } = ALL_KINGDOM_CARDS[id];
  return `${SEASON_WORDS[season]} · ${ACQUIRE_WORDS[acquireMode]}`;
};

interface OkcRoadProps {
  state: OkcState;
  me: OkcPlayerState | null;
  words: Words;
  /** It is my turn to choose. */
  choosing: boolean;
  tip?: React.ReactNode;
  travel: Travel;
  onUse: (power: string) => void;
  onKeep: () => void;
  onLook: (target: InspectTarget) => void;
}

/** The Great Road with its Kingdom cards, and what a bid can bring. */
export const OkcRoad: React.FC<OkcRoadProps> = ({ state, me, words, choosing, tip, travel, onUse, onKeep, onLook }) => {
  const spaces = choosing && me ? roadSpaces(state, me) : (['top', 0, 1, 2] as RoadSpace[]).filter((s) => roadCard(state, s));
  const others = me ? rivalsOf(state, me.id).filter((p) => p.occupiedKingdom.length > 0) : [];
  const take = (id: string, label: string, title: string) => {
    const why = whyNot(state, me!, id);
    return why === null ? <button type="button" className="okc-use" aria-label={`${label}: ${title}`} onClick={() => onUse(id)}>{label}</button> : <em className="okc-why">{why}</em>;
  };
  const open = state.phase === 'spring_resolve_bids' ? state.bidReport : undefined;
  const sealOwner = state.questions?.find((q) => q.kind === 'royal_seal')?.playerId ?? null;
  const root = useRef<HTMLElement>(null);
  useGlide(root, travel.board, travel);
  return (
    <section ref={root} className="okc-panel" data-glide-spot="road">
      <h2>The Great Road</h2>
      {tip}
      {open ? (
        <ol className="okc-bids">
          {open.bids.map(({ playerId, strength }) => {
            const waits = state.bidQueue.findIndex((b) => b.playerId === playerId);
            const now = sealOwner ? playerId === sealOwner : !state.questions?.length && waits === 0;
            return (
              <li key={playerId} style={colorOf(playerOf(state, playerId).faction)} data-now={now || undefined} data-done={(!sealOwner && waits < 0) || undefined}>
                {words.name(playerId)} <b>{strength}</b> {sealOwner ? (playerId === sealOwner && <ArrowRight size={15} aria-label="deciding Royal Seal" />) : waits < 0 ? <Check size={15} aria-label="has chosen" /> : now && <ArrowRight size={15} aria-label="chooses now" />}
              </li>
            );
          })}
        </ol>
      ) : state.phase !== 'spring_bids' && state.round < state.maxRounds && <p className="okc-lead">These four are for the bids of next spring.</p>}
      <ul className="okc-things">
        {spaces.map((space) => {
          const id = roadCard(state, space)!;
          return (
            <Thing key={id} image={kingdomImage(id)} title={ALL_KINGDOM_CARDS[id].title} kicker={SPACES[space] ?? kingdomKicker(id)} text={ALL_KINGDOM_CARDS[id].rulesText} glide={`kingdom-${id}`} onLook={() => onLook({ kind: 'kingdom', id })}>
              {choosing && take(`road:${id}`, 'Take it', ALL_KINGDOM_CARDS[id].title)}
            </Thing>
          );
        })}
      </ul>
      {choosing && others.length > 0 && (
        <>
          <h3>Or steal one</h3>
          <ul className="okc-things">
            {others.flatMap((p) => p.occupiedKingdom.map((slot, i) => (
              <Thing
                key={slot.kingdomDefId} image={kingdomImage(slot.kingdomDefId)} title={ALL_KINGDOM_CARDS[slot.kingdomDefId].title} text={ALL_KINGDOM_CARDS[slot.kingdomDefId].rulesText}
                kicker={`${words.whose(p.id)} · ${slot.occupyingCard ? `${titleOf(slot.occupyingCard)} guards it with ${getOccupyingStrength(p, i)}` : 'guarded with 10'}`}
                onLook={() => onLook({ kind: 'kingdom', id: slot.kingdomDefId })}
              >
                {take(`steal:${slot.kingdomDefId}`, `Steal it from ${p.name}`, ALL_KINGDOM_CARDS[slot.kingdomDefId].title)}
              </Thing>
            )))}
          </ul>
        </>
      )}
      {choosing && <button type="button" className="okc-btn okc-keep" onClick={onKeep}>Keep my card and take nothing</button>}
    </section>
  );
};
