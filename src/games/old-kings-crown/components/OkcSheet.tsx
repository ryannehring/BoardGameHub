import React from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { ALL_KINGDOM_CARDS, COUNCIL_INFO, FACTIONS, TACTICS, wordsIn } from '../data';
import { getEffectiveCardDef } from '../rules';
import type { Words } from '../tell';
import type { Choice, OkcState, Step } from '../types';
import { CardPic, cardWords, colorOf, kingdomImage, tacticImage } from './OkcBits';

export interface OkcSheetProps {
  state: OkcState;
  words: Words;
  title: string;
  /** What this power does, in full. */
  text: string;
  /** null: nothing to choose, only to confirm. */
  step: Step | null;
  /** What is picked in this step. */
  now: readonly string[];
  /** The last step: its button does it. */
  last: boolean;
  /** What the last button says. */
  go: string;
  onNow: (picks: string[]) => void;
  /** Goes on with these picks, or does it. */
  onNext: (picks: string[]) => void;
  onBack?: () => void;
  /** Leave it out for a question that has to be answered. */
  onClose?: () => void;
}

const isPicture = (choices: readonly Choice[]) => choices.some((c) => c.card || c.kingdom || c.tactic);

/** Every choice of the game is made here: a card, a region, a rival, or one of a few sentences. */
export const OkcSheet: React.FC<OkcSheetProps> = ({ state, words, title, text, step, now, last, go, onNow, onNext, onBack, onClose }) => {
  const toggle = (id: string) => {
    if (!step) return;
    if (step.kind === 'option' && step.max === 1 && step.min > 0) return onNext([id]);
    if (now.includes(id)) onNow(now.filter((x) => x !== id));
    else onNow(step.max === 1 ? [id] : [...now, id].slice(-step.max));
  };
  const picked = step?.choices.find((c) => c.id === now[now.length - 1]);
  const about = !picked ? null
    : picked.card ? `${cardWords(picked.card)}. ${getEffectiveCardDef(picked.card).rulesText ?? ''}`
    : picked.kingdom ? ALL_KINGDOM_CARDS[picked.kingdom].rulesText
    : picked.tactic ? TACTICS[picked.tactic].rulesText
    : null;
  const enough = !step || (now.length >= step.min && (now.length > 0 || step.min === 0));
  const label = !step ? go
    : now.length === 0 ? (step.min === 0 ? step.nothing || 'Nothing' : step.max > 1 ? `Choose ${step.min}` : 'Choose one first')
    : now.length < step.min ? `${now.length} of ${step.min} chosen`
    : last ? go : 'Next';
  return (
    <section className="okc-sheet" role="group" aria-label={title}>
      <header>
        {onBack && <button type="button" onClick={onBack} aria-label="One step back"><ChevronLeft size={22} /></button>}
        <h2>{title}</h2>
        {onClose && <button type="button" onClick={onClose} aria-label={`Close: ${title}`}><X size={22} /></button>}
      </header>
      <div className="okc-sheet-body">
        {text && <p className="okc-lead">{text}</p>}
        {wordsIn(text).map((w) => <p key={w.word} className="okc-lead"><b>{w.word}:</b> {w.text}</p>)}
        {step && <h3>{step.ask}{step.max > 1 && step.max < 99 && step.min !== step.max && !/up to/i.test(step.ask) ? ` (up to ${step.max})` : ''}</h3>}
        {step?.show && step.show.length > 0 && (
          <ul className="okc-shown">
            {step.show.map((c) => <li key={c.id}>{c.card && <CardPic card={c.card} />}<span>{c.label}</span><small>{c.note}</small></li>)}
          </ul>
        )}
        {step && step.choices.length > 0 && (
          <div className="okc-choices" data-pictures={isPicture(step.choices) ? (step.choices.some((c) => c.card) ? 'tall' : 'wide') : undefined} data-kind={step.kind}>
            {step.choices.map((c) => {
              const player = c.playerId ? state.players.find((p) => p.id === c.playerId) : undefined;
              return (
                <button key={c.id} type="button" aria-pressed={step.kind === 'option' && step.max === 1 && step.min > 0 ? undefined : now.includes(c.id)} style={player && colorOf(player.faction)} onClick={() => toggle(c.id)}>
                  {c.card && <CardPic card={c.card} />}
                  {c.kingdom && <img src={kingdomImage(c.kingdom)} alt="" />}
                  {c.tactic && <img src={tacticImage(c.tactic)} alt="" />}
                  <span>{player ? `${words.name(player.id)}${c.note ? '' : `, ${FACTIONS[player.faction].shortName}`}` : c.label}</span>
                  {c.council && <small>{COUNCIL_INFO[c.council].short}</small>}
                  {c.note && <small>{words.read(c.note)}</small>}
                </button>
              );
            })}
          </div>
        )}
        {about && <p className="okc-about"><b>{picked!.label}</b> {about}</p>}
      </div>
      {!(step?.kind === 'option' && step.max === 1 && step.min > 0) && (
        <div className="okc-do">
          <button type="button" className={now.length > 0 || !step?.max || step.min > 0 ? 'okc-go' : 'okc-btn'} disabled={!enough} onClick={() => onNext([...now])}>{label}</button>
        </div>
      )}
    </section>
  );
};
