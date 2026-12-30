import React from 'react';
import { getHothCardImage, getHothUnitMiniImage, HOTH_EMBLEM_IMG, HOTH_MEDAL_IMG } from './hothAssets';
import { cardDef, cardLabel, fullFigures, goalHexes, logText, type HothState, type Side } from './hothEngine';
import { HothDialog } from './HothDialog';
import { countdowns, count, medalText, seatDetail, sideOf, winsByGoal, type Reader } from './story';
import type { Play } from './usePlay';

interface SheetProps {
  state: HothState;
  reader: Reader;
  onClose: () => void;
}

/** Both armies, and what the mission is about. */
export const OverviewSheet: React.FC<SheetProps & { onLog: () => void }> = ({ state, reader, onClose, onLog }) => {
  const goals = [...new Set(goalHexes(state.setup.scenarioId).map((goal) => goal.text))];
  return (
    <HothDialog title={state.scenarioName} maxWidth={720} className="hoth-overview" onClose={onClose}>
      <p>{state.briefing}</p>
      {(goals.length > 0 || countdowns(state).length > 0) && (
        <ul>
          {goals.map((text) => <li key={text}>{text}</li>)}
          {countdowns(state).map((text) => <li key={text}>{text}</li>)}
        </ul>
      )}
      <div>
        {state.players.map((p, i) => (
          <section key={p.id} className={`is-${p.side}`}>
            <h3><img src={HOTH_EMBLEM_IMG[p.side]} alt="" />{i === reader ? 'You' : p.name}</h3>
            <p>{seatDetail(p)}</p>
            <p><img src={HOTH_MEDAL_IMG} alt="" /> {medalText(p)} {winsByGoal(p) ? 'medals. Wins by the mission goal.' : 'medals'}</p>
            <p>{count(p.hand.length, 'card')} in the hand, {p.deck.length} to draw. {count(p.campaign.length, 'support card')} left.</p>
            <div>
              {state.units.filter((unit) => unit.side === p.side).map((unit) => (
                <span key={unit.id}><img src={getHothUnitMiniImage(unit.kind, unit.figures)} alt="" />{unit.figures}/{fullFigures(unit)}</span>
              ))}
            </div>
          </section>
        ))}
      </div>
      <footer><button type="button" onClick={onLog}>What happened so far</button><button type="button" className="is-go" onClick={onClose}>Back to the battle</button></footer>
    </HothDialog>
  );
};

/** Every line since the start, the newest turn first. */
export const LogSheet: React.FC<SheetProps> = ({ state, reader, onClose }) => {
  const turns: { turn: number; lines: string[] }[] = [];
  for (const line of state.log) {
    const turn = line.turn ?? 1;
    if (turns.at(-1)?.turn !== turn) turns.push({ turn, lines: [] });
    turns.at(-1)!.lines.push(logText(state, line, sideOf(reader)));
  }
  return (
    <HothDialog title="What happened so far" className="hoth-log" onClose={onClose}>
      {turns.reverse().map(({ turn, lines }) => (
        <section key={turn}>
          <h3>Turn {turn}</h3>
          <ol>{lines.map((line, i) => <li key={i}>{line}</li>)}</ol>
        </section>
      ))}
    </HothDialog>
  );
};

const CardLine: React.FC<{ uid: string; side: Side; onCard: (uid: string, side: Side) => void; children?: React.ReactNode }> = ({ uid, side, onCard, children }) => {
  const { name, text } = cardLabel(uid);
  return (
    <li>
      <button type="button" className="hoth-card" aria-label={`Show ${name} large`} onClick={() => onCard(uid, side)}><img src={getHothCardImage(side, cardDef(uid).id)} alt="" /></button>
      <div>
        <h3>{name}</h3>
        <p>{text}</p>
        {children}
      </div>
    </li>
  );
};

/** The own cards in words: the hand, and what has been played. */
export const CardsSheet: React.FC<SheetProps & { seat: 0 | 1; onCard: (uid: string, side: Side) => void }> = ({ state, seat, onClose, onCard }) => {
  const { side, hand, discard, deck } = state.players[seat];
  return (
    <HothDialog title="Your cards" maxWidth={640} className="hoth-card-list" onClose={onClose}>
      <ul>{hand.map((uid) => <CardLine key={uid} uid={uid} side={side} onCard={onCard} />)}</ul>
      <h3>Played so far: {discard.length}. Still to draw: {deck.length}.</h3>
      <ul>{[...discard].reverse().map((uid) => <CardLine key={uid} uid={uid} side={side} onCard={onCard} />)}</ul>
    </HothDialog>
  );
};

/** The support cards, and why one of them does not help right now. */
export const SupportSheet: React.FC<{ play: Play; side: Side; onClose: () => void; onCard: (uid: string, side: Side) => void }> = ({ play, side, onClose, onCard }) => (
  <HothDialog title="Your support cards" maxWidth={640} className="hoth-card-list" onClose={onClose}>
    <p>Each one works once in this battle.</p>
    <ul>
      {play.support.map(({ uid, block, use }) => (
        <CardLine key={uid} uid={uid} side={side} onCard={onCard}>
          {block ? <p className="hoth-block">{block}</p> : <button type="button" className="hoth-btn is-main" onClick={() => { onClose(); use(); }}>Use it now</button>}
        </CardLine>
      ))}
    </ul>
    {play.support.length === 0 && <p>You have used them all.</p>}
  </HothDialog>
);

/** One card, large, with its text in letters that everybody can read. */
export const CardSheet: React.FC<{ uid: string; side: Side; onClose: () => void }> = ({ uid, side, onClose }) => {
  const { name, text } = cardLabel(uid);
  return (
    <HothDialog title={name} maxWidth={520} className="hoth-card-large" onClose={onClose}>
      <img src={getHothCardImage(side, cardDef(uid).id)} alt="" />
      <p>{text}</p>
    </HothDialog>
  );
};
