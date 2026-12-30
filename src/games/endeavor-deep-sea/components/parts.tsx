import React from 'react';
import { specialistArt } from '../assets';
import { diveTokenById } from '../data';
import type { HelpTarget } from '../EndeavorHelpCard';
import { actionsOf, canUseCrew } from '../options';
import { crewName } from '../tell';
import type { EndeavorState, FactionId, GameAction, OwnedSpecialist } from '../types';
import { Symbol, type SymbolName } from './Symbol';

/** The views of the table. A phone shows one at a time. */
export type Place = 'ocean' | 'crew' | 'hire' | 'journals' | 'impact' | 'players';

/** “Are you sure?”, before something that costs a lot */
export interface Question {
  title: string;
  text: string;
  yes: string;
  no?: string;
  action: GameAction;
}

/** What every part of the table needs to know */
export interface TableView {
  state: EndeavorState;
  /** Who has this device, or null for somebody who only watches */
  seat: number | null;
  /** Who is “you”. Null on a device that several people share. */
  me: number | null;
  /** This device decides something now. */
  mine: boolean;
  compact: boolean;
  act: (action: GameAction) => void;
  ask: (question: Question) => void;
  inspect: (target: HelpTarget) => void;
}

/** Where on the table the next decision is made, if not in the bar alone */
export function placeOf(state: EndeavorState): Place | null {
  const prompt = state.pending[0];
  if (!prompt) return state.phase === 'recruit' ? 'hire' : !state.turnActivated && canUseCrew(state, state.activePlayer) ? 'crew' : null;
  switch (prompt.kind) {
    case 'impact':
      return 'impact';
    case 'promote':
    case 'reassign':
    case 'copy-specialist':
      return 'crew';
    case 'action-step':
    case 'pick-launch':
    case 'discover-place':
    case 'move-zone':
    case 'return-disc':
    case 'close-zone':
      return 'ocean';
    default:
      return null;
  }
}

/** A large button with a picture that says in words what it brings */
export const Choice: React.FC<{
  title: string; note?: string; symbol?: SymbolName; image?: string; bright?: boolean; pressed?: boolean; onClick: () => void;
}> = ({ title, note, symbol, image, bright = false, pressed, onClick }) => (
  <button type="button" className={`eds-choice${bright ? ' is-bright' : ''}`} aria-pressed={pressed} onClick={onClick}>
    {symbol && <Symbol name={symbol} />}
    {image && <img src={image} alt="" />}
    <span><b>{title}</b>{note && <small>{note}</small>}</span>
  </button>
);

/** A small number with its symbol, as on the player boards */
export const Amount: React.FC<{ symbol: SymbolName; label: string; value: number | string }> = ({ symbol, label, value }) => (
  <span className="eds-amount" title={`${label}: ${value}`}><Symbol name={symbol} label={label} /> {value}</span>
);

/** A picture that can be tapped for a closer look */
export const Picture: React.FC<{ src: string; name: string; className?: string; onClick: () => void }> = ({ src, name, className = '', onClick }) => (
  <button type="button" className={`eds-picture ${className}`} aria-label={`Look closely: ${name}`} onClick={onClick}><img src={src} alt="" loading="lazy" /></button>
);

export const crewArt = (sp: Pick<OwnedSpecialist, 'defId' | 'senior'>, faction: FactionId): string => specialistArt(sp.defId, sp.senior, faction);
export const ownName = (sp: Pick<OwnedSpecialist, 'defId' | 'senior'>): string => crewName(sp.defId, sp.senior);
export const isIdle = (sp: OwnedSpecialist): boolean => actionsOf(sp).length === 0;

/** What a Dive token does when it is used instead of traded, for the middle of a sentence */
export function tokenEffect(state: EndeavorState, seat: number, tokenId: string): string {
  const { effect, effectLabel, research } = diveTokenById(tokenId);
  if (effect.kind === 'discardDiscFor5Research' && state.players[seat].stagingDiscs === 0) return `no disc to pay, so only ${research} research`;
  return effectLabel.charAt(0).toLowerCase() + effectLabel.slice(1);
}
