import React from 'react';
import { X } from 'lucide-react';
import { SUIT_HEX } from '../data';
import { cardName, courtLimit, handLimit } from '../engine';
import { PAX_PAMIR_CUTOUT_ASSETS as ART } from '../paxPamirCutoutAssets';
import { say } from '../tell';
import type { ActKind, Card, Coalition, CourtCard, PamirState, Prompt, Suit } from '../types';
import { placeOf, seatCylinderSrc, SUIT_SYMBOL } from '../viewHelpers';
import { rupees } from '../words';
import { CardLine, Thumb } from './CardFaces';

/*
 * What a player decides right now. It has one place on every screen: at the bottom of a phone, and on a laptop
 * where one's own cards lie. The row with the button that carries it out stays in sight.
 */

export const Dock: React.FC<{ label: string; head: React.ReactNode; onClose?: () => void; closeLabel?: string; testId?: string; children: React.ReactNode }> = ({
  label, head, onClose, closeLabel = 'Do something else', testId, children,
}) => (
  <section className="pp-dock" aria-label={label} data-testid={testId}>
    <header>
      {head}
      {onClose && <button type="button" className="pp-x" onClick={onClose} aria-label={closeLabel} title={closeLabel}><X size={20} /></button>}
    </header>
    {children}
  </section>
);

/** The end of a decision: the choice in words, and the one button that carries it out. */
export const Confirm: React.FC<{ words: React.ReactNode; go: string; ready: boolean; testId?: string; onGo: () => void }> = ({ words, go, ready, testId, onGo }) => (
  <footer>
    <p aria-live="polite">{words}</p>
    <button type="button" className="pp-btn is-gold" disabled={!ready} data-testid={testId} onClick={onGo}>{go}</button>
  </footer>
);

/** What an answer is about, as a picture. */
const AnswerPicture: React.FC<{ game: PamirState; prompt: Prompt; value: string }> = ({ game, prompt, value }) => {
  const seat = game.players[prompt.seat]!;
  const block = (side: Coalition) => <img src={ART.blocks[side]} alt="" />;
  const cylinder = (of: number) => <img src={seatCylinderSrc(of)} alt="" />;
  switch (prompt.kind) {
    case 'rumor':
    case 'persuasive-methods':
      return cylinder(Number(value));
    case 'pashtunwali-values':
      return <b style={{ color: SUIT_HEX[value as Suit] }}>{SUIT_SYMBOL[value as Suit]}</b>;
    case 'road':
      return block(prompt.ctx.coalition as Coalition);
    case 'infrastructure':
      return block(seat.loyalty);
    case 'relocate': {
      if (/^(army|road):/.test(value)) return block(prompt.ctx.coalition as Coalition);
      return cylinder(prompt.seat);
    }
    default: {
      const card = placeOf(game, value.replace(/^(hand|court|spy):/, ''))?.card;
      return card ? <Thumb card={card} /> : null;
    }
  }
};

/** A question in the middle of something. Give it `prompt.n` as key: a new question must look new. */
export const PromptPanel: React.FC<{ game: PamirState; prompt: Prompt; me: number | null; onAnswer: (value: string) => void; children?: React.ReactNode }> = ({
  game, prompt, me, onAnswer, children,
}) => (
  <Dock label={say(game, prompt.title, me)} testId="pp-prompt-panel" head={<h2>{say(game, prompt.title, me)}</h2>}>
    <div className="pp-dock-body">
      <p>{say(game, prompt.text, me)}</p>
      {children}
      <div className="pp-answers">
        {prompt.options.map(({ value, label, disabled }) => (
          <div key={value}>
            <button type="button" disabled={Boolean(disabled)} data-testid={`pp-answer-${value}`} onClick={() => onAnswer(value)}>
              <AnswerPicture game={game} prompt={prompt} value={value} />
              <span>{say(game, label, me)}</span>
            </button>
            {disabled && <small>{disabled}</small>}
          </div>
        ))}
      </div>
    </div>
  </Dock>
);

const ACT_WORD: Record<ActKind, string> = {
  tax: 'take a tax with', gift: 'give a gift with', build: 'build with', move: 'move with', betray: 'betray somebody with', battle: 'battle with',
};

/** Wakhan owes this player money, and the player says how much to take. */
export const WakhanAsks: React.FC<{ game: PamirState; onAnswer: (pay: number | null) => void }> = ({ game, onAnswer }) => {
  const { kind, cardId, act, amount, purse } = game.wakhan!.ask!;
  const card = placeOf(game, cardId)?.card as CourtCard | undefined;
  const name = card ? cardName(card) : 'a card';
  const most = Math.min(amount, purse);
  const title = `Wakhan owes you ${rupees(amount)}`;
  return (
    <Dock label={title} testId="pp-wakhan-bribe" head={<h2>{title}</h2>}>
      <div className="pp-dock-body">
        <p>
          {kind === 'play' ? `She wants to play ${name} in a region you rule.` : `She wants to ${act ? ACT_WORD[act] : 'use'} ${name}, and you have the most spies on it.`}
          {' '}She has {rupees(purse)}.{most < amount && kind === 'play' && ' You may refuse, because that is not enough: then her card is thrown away.'}
        </p>
        <div className="pp-answers">
          {Array.from({ length: most }, (_, i) => most - i).map((pay) => (
            <div key={pay}><button type="button" data-testid={`pp-bribe-${pay}`} onClick={() => onAnswer(pay)}><img src={ART.tokens.rupeeCoin} alt="" /><span>Take {rupees(pay)}</span></button></div>
          ))}
          <div><button type="button" data-testid="pp-bribe-0" onClick={() => onAnswer(0)}><span>Take nothing, she may go on</span></button></div>
          {kind === 'play' && (
            <div>
              <button type="button" data-testid="pp-bribe-refuse" disabled={purse >= amount} onClick={() => onAnswer(null)}><span>Refuse</span></button>
              {purse >= amount && <small>Not possible: she can pay all of it.</small>}
            </div>
          )}
        </div>
      </div>
    </Dock>
  );
};

/** At the end of a turn: too many cards in the hand or in the court. */
export const DiscardPanel: React.FC<{
  game: PamirState; pile: 'court' | 'hand'; chosen: string | null; onChoose: (cardId: string) => void; onCard: (card: Card) => void; onGo: (index: number) => void;
}> = ({ game, pile, chosen, onChoose, onCard, onGo }) => {
  const person = game.players[game.active]!;
  const cards = person[pile];
  const limit = pile === 'court' ? courtLimit(person) : handLimit(person);
  const index = cards.findIndex((card) => card.id === chosen);
  const card = cards[index];
  const title = `Too many cards in your ${pile}`;
  return (
    <Dock label={title} testId="pp-discard" head={<h2>{title}</h2>}>
      <div className="pp-dock-body">
        <p>{pile === 'court' ? 'Your court has room for' : 'Your hand may hold'} {limit === 1 ? '1 card' : `${limit} cards`}, and you have {cards.length}. Choose one to throw away.</p>
        <div className="pp-picks">
          {cards.map((item) => (
            <div key={item.id}>
              <button type="button" aria-pressed={item.id === chosen} onClick={() => onChoose(item.id)}><CardLine card={item} /></button>
              <button type="button" className="pp-read" onClick={() => onCard(item)} aria-label={`Read ${cardName(item)}`}>Read</button>
            </div>
          ))}
        </div>
      </div>
      <Confirm
        words={!card ? 'Nothing chosen yet.' : pile === 'court' && card.impacts.includes('leverage') ? 'This card brought you 2 rupees. You pay them back now.' : pile === 'court' && card.spies.length ? 'Spies on it go back to their players.' : 'It does not come back.'}
        go={card ? `Throw away ${cardName(card)}` : 'Throw away'} ready={Boolean(card)} testId="pp-discard-confirm" onGo={() => onGo(index)}
      />
    </Dock>
  );
};
