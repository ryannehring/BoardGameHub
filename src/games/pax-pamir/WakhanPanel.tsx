import { useEffect, useRef } from 'react';
import { ArrowLeft, Bot, Eye, X } from 'lucide-react';
import { isTypingInInput } from '../../hub/useTabletopPreferences';
import { COALITION_HEX, COALITION_NAME, REGION_NAME } from './data';
import type { ActKind, PamirState, WakhanNote } from './types';
import { cardLabel, currentLine } from './wakhan';
import {
  WAKHAN_LINE_TEXT,
  allCourtCards,
  backCard,
  blackColumn,
  frontCard,
  highestPriority,
  redSide,
} from './wakhanCards';

const SIDE_NAME = { top: 'Top / Left', bottom: 'Bottom / Right' } as const;

const ACT_WORD: Record<ActKind, string> = {
  tax: 'tax',
  gift: 'gift',
  build: 'build',
  move: 'move',
  betray: 'betray',
  battle: 'battle',
};

const CARD_PRIORITY = [
  'Opponents’ cards',
  'Matches the favored suit',
  'Patriot of the dominant coalition',
  'Prize of the dominant coalition',
  'Other patriots',
  'Leveraged cards',
  'Highest rank',
  'Highest card number',
];

const HOW_SHE_PLAYS = [
  'She has no hand. A card she buys is played at once, as one action.',
  'She counts as loyal to all three coalitions. When one must be picked, she uses the leftmost on her card that no other player shares.',
  'She rules with her tribes plus the largest single coalition’s armies in a region.',
  'Her armies need no roads to move.',
  'If the Dominance Check would score her the most points, or win her the game, she buys it before anything else.',
  'After two actions she takes a bonus action with each favored court card, left to right.',
  'She never waives a bribe. You may waive any part of a bribe she owes you.',
];

const NOTE_KIND: Record<WakhanNote['at'], string> = {
  line: 'Action',
  ambition: 'Ambition',
  bonus: 'Bonus',
  cleanup: 'Cleanup',
  bribe: 'Bribe',
};

function NoteList({ notes }: { notes: WakhanNote[] }) {
  if (!notes.length) return <p className="pp-fine">Nothing yet this turn.</p>;
  return (
    <ol className="pp-wk-notes" data-testid="pp-wakhan-notes">
      {notes.map((note, index) => (
        <li key={index} className={note.done ? '' : 'is-skipped'}>
          <span className="pp-wk-kind">
            {note.at === 'line' && note.line != null ? `Action ${note.line + 1}` : NOTE_KIND[note.at]}
          </span>
          <span>
            {note.done || note.at === 'bribe' ? note.text : `Skipped: ${note.text}.`}
            {note.why ? <em> {note.why}</em> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Her two face-up AI cards, drawn from the card data, and what she did with them. */
export function WakhanPanel({ state, onOpen }: { state: PamirState; onOpen?: () => void }) {
  const wakhan = state.wakhan!;
  const front = frontCard(wakhan);
  const back = backCard(wakhan);
  const now = currentLine(state);
  const acting = state.active === wakhan.seat && !state.over;
  const loyalty = state.players[wakhan.seat]!.loyalty;
  const side = redSide(wakhan);
  return (
    <section className="pp-wakhan" data-testid="pp-wakhan" aria-label="Wakhan’s AI cards">
      <div className="pp-wk-head">
        <strong>
          <Bot size={14} /> Wakhan’s AI cards
        </strong>
        <span className="pp-fine">{acting ? 'Her turn' : 'From her last turn'}</span>
        {onOpen ? (
          <button type="button" className="pp-btn is-quiet" data-testid="pp-wakhan-open" onClick={onOpen}>
            How she decides
          </button>
        ) : null}
      </div>
      <div className="pp-wk-body">
        <div className="pp-wk-card is-front">
          <span className="pp-wk-label">Loyalty</span>
          <div className="pp-wk-loyalties">
            {front.loyalties.map((coalition) => {
              const taken = state.players.some((person) => !person.wakhan && person.loyalty === coalition);
              const chosen = coalition === loyalty;
              return (
                <span
                  key={coalition}
                  className={`pp-wk-loyalty${chosen ? ' is-chosen' : ''}${taken ? ' is-taken' : ''}`}
                  style={{ borderColor: COALITION_HEX[coalition] }}
                  title={chosen ? 'She uses this one now' : taken ? 'Shared with another player' : 'Not needed'}
                >
                  {COALITION_NAME[coalition]}
                </span>
              );
            })}
          </div>
          <span className="pp-wk-label">Actions</span>
          <ol className="pp-wk-lines">
            {front.actions.map((line, index) => {
              const last = wakhan.notes.filter((note) => note.at === 'line' && note.line === index).at(-1);
              const status = now === index ? 'is-now' : last ? (last.done ? 'is-done' : 'is-skipped') : '';
              const word = now === index ? 'Next' : last ? (last.done ? 'Done' : 'Skipped') : '';
              return (
                <li key={index} className={status}>
                  <span>{WAKHAN_LINE_TEXT[line]}</span>
                  {word ? <b>{word}</b> : null}
                </li>
              );
            })}
          </ol>
          <span className="pp-wk-label">Regions, first to last</span>
          <p className="pp-wk-regions">{front.regions.map((region) => REGION_NAME[region]).join(' › ')}</p>
        </div>
        <div className="pp-wk-card is-back">
          <span className="pp-wk-label">Market column</span>
          <div className="pp-wk-columns">
            {back.columns.map((column, index) => (
              <span key={column} className={index === front.blackArrow ? 'is-chosen' : ''}>
                {column}
              </span>
            ))}
          </div>
          <span className="pp-wk-label">Row and side</span>
          <div className="pp-wk-sides">
            {back.sides.map((item, index) => (
              <span key={item} className={index === front.redArrow ? 'is-chosen' : ''}>
                {SIDE_NAME[item]}
              </span>
            ))}
          </div>
          <p className="pp-fine">
            Radicalize starts at the {side} row, column {blackColumn(wakhan)}, then looks left. Ties go{' '}
            {side === 'top' ? 'left' : 'right'}.
          </p>
        </div>
        <div className="pp-wk-turn">
          <span className="pp-wk-label">{acting ? 'This turn' : 'Last turn'}</span>
          <NoteList notes={wakhan.notes} />
        </div>
      </div>
    </section>
  );
}

export function WakhanModal({ state, onClose }: { state: PamirState; onClose: () => void }) {
  const top = highestPriority(state, allCourtCards(state));
  return (
    <div className="pp-modal-backdrop" onClick={onClose}>
      <div
        className="pp-modal is-wide"
        role="dialog"
        aria-modal="true"
        aria-label="Wakhan’s decisions"
        data-testid="pp-wakhan-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="pp-modal-head">
          <div>
            <p className="pp-kicker">Automated opponent</p>
            <h2>Wakhan</h2>
          </div>
          <button type="button" className="pp-icon-btn" onClick={onClose} aria-label="Close Wakhan’s decisions">
            <X size={18} />
          </button>
        </div>
        <WakhanPanel state={state} />
        <div className="pp-wk-rules">
          <div>
            <h3>Court card priority</h3>
            <ol>
              {CARD_PRIORITY.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
            <p className="pp-fine">
              {top
                ? `Top court card now: ${state.players[top.spot.owner]!.name}’s ${cardLabel(top.spot.card)} (${top.why}).`
                : 'No court cards in play.'}
            </p>
          </div>
          <div>
            <h3>How she plays</h3>
            <ul>
              {HOW_SHE_PLAYS.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A human ruler or hostage holder decides how much of Wakhan's bribe to take. */
export function WakhanBribeModal({
  state,
  peek,
  onPeek,
  onAnswer,
}: {
  state: PamirState;
  peek: boolean;
  onPeek: (peek: boolean) => void;
  onAnswer: (pay: number | null) => void;
}) {
  const ask = state.wakhan!.ask!;
  const main = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!peek) main.current?.focus();
  }, [peek]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTypingInInput(event) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.toLowerCase() !== 'p') return;
      event.preventDefault();
      event.stopPropagation();
      onPeek(!peek);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [peek, onPeek]);

  if (peek) {
    return (
      <div className="bgh-cs-peek-bar" role="status">
        <span className="bgh-cs-peek-label">
          <strong>Wakhan’s bribe</strong>
        </span>
        <button type="button" className="bgh-cs-btn is-primary" onClick={() => onPeek(false)}>
          <ArrowLeft size={13} /> Return to Choice <kbd className="bgh-cs-kbd">P</kbd>
        </button>
      </div>
    );
  }

  const who = state.players[ask.seat]!.name;
  const hers = state.players[state.wakhan!.seat]!;
  const card = [...hers.hand, ...hers.court].find((item) => item.id === ask.cardId);
  const most = Math.min(ask.amount, ask.purse);
  const short = ask.purse < ask.amount;
  const label = card ? cardLabel(card) : 'a card';
  return (
    <div className="pp-modal-backdrop">
      <div className="pp-modal is-card" role="dialog" aria-modal="true" aria-label="Wakhan’s bribe" data-testid="pp-wakhan-bribe">
        <div className="pp-modal-head">
          <div>
            <p className="pp-kicker">{who} decides</p>
            <h2>Wakhan owes you {ask.amount} ₹</h2>
          </div>
        </div>
        <p>
          {ask.kind === 'play'
            ? `She wants to play ${label} in ${card ? REGION_NAME[card.region] : 'your region'}, which you rule.`
            : `She wants to ${ask.act ? ACT_WORD[ask.act] : 'act'} with ${label}, where you have the most spies.`}{' '}
          She has {ask.purse} ₹.{most > 0 ? ' You may take less, or nothing.' : ''}
        </p>
        <div className="pp-row pp-wk-answers">
          {Array.from({ length: most }, (_, index) => most - index).map((pay) => (
            <button
              key={pay}
              ref={pay === most ? main : undefined}
              type="button"
              className={pay === most ? 'pp-btn is-gold' : 'pp-btn'}
              data-testid={`pp-bribe-${pay}`}
              onClick={() => onAnswer(pay)}
            >
              Take {pay} ₹
            </button>
          ))}
          <button
            ref={most === 0 ? main : undefined}
            type="button"
            className="pp-btn"
            data-testid="pp-bribe-0"
            onClick={() => onAnswer(0)}
          >
            Take nothing
          </button>
          {ask.kind === 'play' ? (
            <button type="button" className="pp-btn is-end" data-testid="pp-bribe-refuse" disabled={!short} onClick={() => onAnswer(null)}>
              Refuse
            </button>
          ) : null}
        </div>
        {ask.kind === 'play' ? (
          <p className="pp-fine">
            {short
              ? 'She cannot pay in full. If you refuse, her card is discarded.'
              : 'You cannot refuse: she can pay in full.'}
          </p>
        ) : null}
        <div className="pp-wk-peek">
          <button type="button" className="pp-btn is-quiet" onClick={() => onPeek(true)}>
            <Eye size={14} /> Peek Board <kbd className="bgh-cs-kbd">P</kbd>
          </button>
        </div>
      </div>
    </div>
  );
}
