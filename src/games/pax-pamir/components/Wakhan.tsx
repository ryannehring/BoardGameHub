import React from 'react';
import { COALITION_NAME, REGION_NAME } from '../data';
import type { PamirState, WakhanNote } from '../types';
import { currentLine } from '../wakhan';
import { WAKHAN_LINE_TEXT, blackColumn, frontCard, redSide } from '../wakhanCards';
import { listed } from '../words';
import { Win } from './Windows';

const HOW_SHE_PLAYS = [
  'She has no hand. A card she buys is played at once, and both together are 1 action.',
  'She backs all three sides. Where one has to be named, it is the first one on her card that nobody else backs.',
  'She rules a region with her tribes and the armies of the strongest side there.',
  'Her armies need no roads to walk.',
  'If a Dominance Check would bring her the most points, she buys it before anything else.',
  'After her 2 actions, her cards of the favored suit act for free, from left to right.',
  'She never lets anybody off a bribe. If she owes you one, you may take less.',
];

const WHAT_COMES_FIRST = [
  'cards of an opponent',
  'cards of the favored suit',
  'patriots of the dominant side',
  'prizes of the dominant side',
  'other patriots',
  'cards played with rupees lent by the bank',
  'the most stars',
  'the highest card number',
];

const KIND: Record<WakhanNote['at'], string> = { line: 'Action', ambition: 'First', bonus: 'For free', cleanup: 'At the end', bribe: 'Bribe' };

/** Her card, what she did with it, and the rules she follows. */
export const WakhanWindow: React.FC<{ game: PamirState; onClose: () => void }> = ({ game, onClose }) => {
  const wakhan = game.wakhan!;
  const card = frontCard(wakhan);
  const next = currentLine(game);
  const playing = game.active === wakhan.seat && !game.over;
  const top = redSide(wakhan) === 'top';
  return (
    <Win label="How Wakhan decides" title="How Wakhan decides" onClose={onClose} testId="pp-wakhan">
      <p>Every turn she turns over a card. It lists what she tries, from top to bottom. What is not possible is skipped.</p>
      <section>
        <h3>{playing ? 'Her card for this turn' : 'Her last card'}</h3>
        <ol className="pp-wk-lines">
          {card.actions.map((line, i) => {
            const last = wakhan.notes.filter((note) => note.at === 'line' && note.line === i).at(-1);
            const state = next === i ? 'Next' : last ? (last.done ? 'Done' : 'Skipped') : null;
            return <li key={i} data-state={state?.toLowerCase()}><span>{WAKHAN_LINE_TEXT[line]}</span>{state && <b>{state}</b>}</li>;
          })}
        </ol>
        <p>Which card does she buy? She starts in the {top ? 'upper' : 'lower'} row at column {blackColumn(wakhan)} and looks to the left from there. She plays it at the {top ? 'left' : 'right'} end of her court.</p>
        <p>Where does she act? The first of these regions where it is possible: {listed(card.regions.map((region) => REGION_NAME[region]))}.</p>
        <p>Which side is hers for now? {COALITION_NAME[game.players[wakhan.seat]!.loyalty]}. The order on her card: {listed(card.loyalties.map((side) => COALITION_NAME[side]))}.</p>
      </section>
      <section>
        <h3>{playing ? 'What she has done so far' : 'What she did'}</h3>
        {wakhan.notes.length ? (
          <ol className="pp-wk-notes" data-testid="pp-wakhan-notes">
            {wakhan.notes.map((note, i) => (
              <li key={i} data-skipped={!note.done || undefined}>
                <b>{note.at === 'line' && note.line != null ? `Action ${note.line + 1}` : KIND[note.at]}</b>
                <span>{note.done || note.at === 'bribe' ? note.text : `Skipped: ${note.text}.`}{note.why && <small> {note.why}</small>}</span>
              </li>
            ))}
          </ol>
        ) : <p>Nothing yet in this turn.</p>}
      </section>
      <section>
        <h3>How she plays</h3>
        <ul>{HOW_SHE_PLAYS.map((line) => <li key={line}>{line}</li>)}</ul>
        <p>When she can choose between several cards, these come first: {listed(WHAT_COMES_FIRST)}.</p>
      </section>
    </Win>
  );
};
