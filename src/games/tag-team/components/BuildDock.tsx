import React, { useLayoutEffect, useRef } from 'react';
import { Plus } from 'lucide-react';
import { ALL_FIGHT_CARDS } from '../fighters';
import { FightCardView } from '../FightCardView';
import type { HelpTarget } from '../TagTeamHelpCard';
import { TT_CUTOUT_ASSETS } from '../ttCutoutAssets';
import type { TagTeamPlayerState } from '../types';
import { showInRow } from '../viewHelpers';

interface BuildDockProps {
  player: TagTeamPlayerState;
  /** Whose card Morgan's player has seen. */
  otherName: string;
  /** Which of the three cards. */
  pick: number | null;
  /** How many cards of the row come before it. */
  place: number | null;
  onPick: (index: number) => void;
  onPlace: (index: number) => void;
  onHelp: (target: HelpTarget) => void;
  children?: React.ReactNode;
}

/** Between two fights: keep one of three cards, and put it anywhere in the row. */
export const BuildDock: React.FC<BuildDockProps> = ({ player, otherName, pick, place, onPick, onPlace, onHelp, children }) => {
  const { buildOptions, fightDeck, crowSeenCardId } = player;
  const picked = pick === null ? null : ALL_FIGHT_CARDS[buildOptions[pick]];
  const seen = crowSeenCardId ? ALL_FIGHT_CARDS[crowSeenCardId] : null;
  const row = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => showInRow(row.current, row.current?.querySelector("[aria-pressed='true']")), [place, picked]);
  const gap = (at: number) => (
    <li key={`gap-${at}`} className="tt-gap">
      <button type="button" aria-pressed={place === at} data-ready={picked !== null || undefined} onClick={() => onPlace(at)} aria-label={`Make it card ${at + 1}`}>
        {place === at && picked ? <img src={picked.imageUrl} alt="" /> : <Plus size={22} aria-hidden="true" />}
        <span>{at + 1}</span>
      </button>
    </li>
  );
  return (
    <div className="tt-build">
      {seen && (
        <p className="tt-crow">
          <img src={TT_CUTOUT_ASSETS.tokens.crow} alt="" />
          <span>{otherName} adds <button type="button" onClick={() => onHelp({ kind: 'card', id: seen.id })}>{seen.name}</button>. You do not know where.</span>
        </p>
      )}
      <h2><i>1</i> Keep one of these cards</h2>
      <div className="tt-options">
        {buildOptions.map((id, i) => (
          <FightCardView key={`${id}-${i}`} card={ALL_FIGHT_CARDS[id]} selected={pick === i} onClick={() => onPick(i)} onZoom={() => onHelp({ kind: 'card', id })} />
        ))}
      </div>
      <p className="tt-option-text" aria-live="polite">
        {picked
          ? <><b>{picked.name}:</b> {picked.description}{picked.instantBonus && <> Bonus as soon as you add it: {picked.instantBonus.label}</>}</>
          : 'Tap a card to read what it does. The other two go back under your pile.'}
      </p>
      <h2><i>2</i> Choose its place in your row</h2>
      <ol className="tt-places" ref={row}>
        {fightDeck.map((slot, i) => (
          <React.Fragment key={slot.uid}>
            {gap(i)}
            <li>
              <FightCardView
                card={ALL_FIGHT_CARDS[slot.cardId]} flipped={slot.flipped} badge={String(i + 1 + (place !== null && place <= i ? 1 : 0))}
                onZoom={() => onHelp({ kind: 'card', id: slot.cardId, flipped: slot.flipped })}
              />
            </li>
          </React.Fragment>
        ))}
        {gap(fightDeck.length)}
      </ol>
      {children}
    </div>
  );
};
