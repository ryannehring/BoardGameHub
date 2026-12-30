import React from 'react';
import { ChevronRight, Sparkles, ZoomIn } from 'lucide-react';
import { DiceTray } from './HothScenes';
import {
  BADGE_WORDS, getHothCardImage, getHothUnitMiniImage, HOTH_CARD_BACK_IMG, HOTH_DIE_FACE_IMG, HOTH_EMBLEM_IMG, HOTH_MEDAL_IMG, HOTH_STRUCT_IMG, HOTH_TERRAIN_IMG, TERRAIN_WORDS,
} from './hothAssets';
import { targetLetter, type HothBoardProps } from './HothBoard';
import { cardDef, cardLabel, cardPlayable, fullFigures, goalHexes, hexKey, seatToAct, SCENARIO_BY_ID, sectionsOf, UNIT_STATS, type FieldUnit, type HothState, type Side } from './hothEngine';
import { firePower, hitBy, moveWords, type HelpTopic } from './HothHelp';
import { SECTIONS } from './plan';
import { count, medalText, newsSince, rollStory, turnStep, TURN_STEPS, type Reader } from './story';
import type { Act, Play } from './usePlay';

/** A list that opens over the table. */
export type Sheet = 'overview' | 'cards' | 'support' | 'log';

/** What a table shows, on a phone as well as on a laptop. */
export interface HothTableView {
  state: HothState;
  /** Whose cards lie in front. Null for somebody who only watches, and while nobody has said who holds the device. */
  seat: 0 | 1 | null;
  /** Who is called "you". Nobody, when two people share the device. */
  reader: Reader;
  play: Play;
  /** What is happening, and what this player does now. */
  line: React.ReactNode;
  menu: React.ReactNode;
  board: Omit<HothBoardProps, 'minText'>;
  /** The hex that was tapped last. */
  infoKey: string | null;
  /** A scene is on, here or on the TV. The attack before it no longer matters. */
  telling: boolean;
  /** The way back to the result, after a look at the map. */
  result: React.ReactNode;
  onSheet: (sheet: Sheet) => void;
  /** Shows a card large. */
  onCard: (uid: string, side: Side) => void;
  onHelp: (topic: HelpTopic) => void;
  onTakeSeat?: () => void;
}

const pct = (chance: number) => `${Math.round(chance * 100)} %`;
const away = (hexes: number) => (hexes === 1 ? 'Next to it' : `${hexes} hexes away`);

/** The label is the key, so that a new meaning is a new button: a second tap never hits it by accident. */
export const ActButton: React.FC<{ act: Act; kind?: 'main' | 'back'; children?: React.ReactNode }> = ({ act, kind, children }) => (
  <button type="button" className={`hoth-btn${kind ? ` is-${kind}` : ''}`} disabled={act.disabled} onClick={act.run}>{children}{act.label}</button>
);

/** Medals and cards of one side. A tap opens everything about both armies. */
export const SeatChip: React.FC<{ view: HothTableView; seat: 0 | 1 }> = ({ view: { state, reader, onSheet }, seat }) => {
  const p = state.players[seat];
  const name = seat === reader ? 'You' : p.name;
  return (
    <button
      type="button" className={`hoth-chip is-${p.side}`} data-turn={(state.winner === null && seatToAct(state) === seat) || undefined}
      aria-label={`${name}: ${medalText(p)} medals, ${count(p.hand.length, 'card')} in the hand. Show both armies.`} onClick={() => onSheet('overview')}
    >
      <img src={HOTH_EMBLEM_IMG[p.side]} alt="" />
      <span>{name}</span>
      <b><img src={HOTH_MEDAL_IMG} alt="" />{medalText(p)}</b>
      <i><img src={HOTH_CARD_BACK_IMG} alt="" />{p.hand.length}</i>
    </button>
  );
};

/** The five steps of a turn. The one that is on now stands out. */
export const Steps: React.FC<{ state: HothState }> = ({ state }) => {
  const now = turnStep(state);
  return (
    <ol className="hoth-steps" data-now={now} aria-label="The steps of a turn">
      {TURN_STEPS.map((step, i) => <li key={step} aria-current={i === now ? 'step' : undefined} data-done={i < now || undefined}>{step}</li>)}
    </ol>
  );
};

interface CardRowProps {
  view: HothTableView;
  uids: readonly string[];
  side: Side;
  choosing: boolean;
  /** `big` when the cards are all that matters, `wide` on a phone that waits without the map, `pick` for a choice of cards that are not in the hand. */
  size?: 'big' | 'wide' | 'pick';
}

/** Cards to choose from. A picked one is read in large letters beside them. */
export const CardRow: React.FC<CardRowProps> = ({ view: { state, seat, play, onCard }, uids, side, choosing, size }) => {
  const fresh = seat === null ? [] : state.players[seat].fresh ?? [];
  const inTurn = choosing && state.phase === 'play';
  return (
    // Beside a wide map: up to four cards in one row, more of them in two.
    <div className={`hoth-cards${size ? ` is-${size}` : ''}`} data-many={uids.length > 6 || undefined} data-two={uids.length > 4 || undefined} style={{ '--cols': uids.length > 4 ? Math.ceil(uids.length / 2) : Math.max(3, uids.length) } as React.CSSProperties}>
      {uids.map((uid) => {
        const { name, text } = cardLabel(uid);
        const on = play.cards.picked.has(uid);
        return (
          <button
            key={uid} type="button" className="hoth-card" aria-pressed={choosing ? on : undefined} data-off={(inTurn && !cardPlayable(state, uid)) || undefined} title={`${name}: ${text}`}
            onClick={() => (choosing ? play.cards.pick(uid) : onCard(uid, side))}
          >
            <img src={getHothCardImage(side, cardDef(uid).id)} alt="" draggable={false} />
            <span>{name}</span>
            {choosing && on && state.phase === 'fleet' ? <mark className="is-out">Goes</mark> : fresh.includes(uid) && <mark>New</mark>}
          </button>
        );
      })}
      {uids.length === 0 && <p>No cards.</p>}
    </div>
  );
};

/** A card in words, as large as people need it. */
const CardText: React.FC<{ view: HothTableView; uid: string; side: Side; note?: string }> = ({ view, uid, side, note }) => {
  const { name, text } = cardLabel(uid);
  return (
    <section className="hoth-read">
      <h3>{name}</h3>
      <p>{text}</p>
      {note && <p className="hoth-read-note">{note}</p>}
      <button type="button" className="hoth-icon" aria-label={`Show ${name} large`} onClick={() => view.onCard(uid, side)}><ZoomIn size={19} aria-hidden="true" /></button>
    </section>
  );
};

/** The card of this turn, so that everybody can look up what it says. */
export const CardInPlay: React.FC<{ view: HothTableView }> = ({ view: { state, onCard } }) => {
  const uid = state.strike?.card ?? state.pendingCardId;
  if (!uid || state.phase === 'over') return null;
  const { side } = state.players[state.active];
  const { name, text } = cardLabel(uid);
  return (
    <button type="button" className="hoth-inplay" onClick={() => onCard(uid, side)}>
      <img src={getHothCardImage(side, cardDef(uid).id)} alt="" />
      <span><b>{name}{state.chosenSection ? `, ${state.chosenSection}` : ''}</b>{text}</span>
    </button>
  );
};

/** What a unit can still do, or where it stands while units are chosen. */
function unitWord(state: HothState, unit: FieldUnit, ready: boolean): string {
  const ordered = state.orderedIds.includes(unit.id);
  const moved = state.moved[unit.id];
  switch (state.phase) {
    case 'order':
      return ordered ? 'Chosen' : sectionsOf(unit.col, unit.row).map((id) => SECTIONS.find((part) => part.id === id)!.label).join(' / ');
    case 'move':
      return moved ? (moved.rushed ? 'Went far' : 'Moved') : ready ? 'Can move' : 'Stays';
    case 'relocate':
      return state.relocatedIds.includes(unit.id) ? 'Moved' : ready ? 'Can move' : 'Stays';
    default:
      return ready ? 'Can fire' : moved?.rushed ? 'Went far' : state.attacked.includes(unit.id) ? 'Has fired' : 'No target';
  }
}

/** The units of this turn, as buttons: on a small map they are easier to hit here. */
const Units: React.FC<{ view: HothTableView }> = ({ view: { state, play, board } }) => {
  if (!['order', 'move', 'relocate', 'battle'].includes(state.phase) || state.breakthrough || state.aim) return null;
  const { lit } = play.marks;
  const listed = state.units.filter((unit) => state.orderedIds.includes(unit.id) || lit.has(unit.id));
  if (listed.length === 0) return null;
  return (
    <div className="hoth-units" role="group" aria-label="Units of this turn" data-aiming={(state.phase === 'battle' && play.unit !== null) || undefined}>
      {listed.map((unit) => {
        const ready = lit.has(unit.id);
        const on = state.phase === 'order' ? state.orderedIds.includes(unit.id) : play.unit?.id === unit.id;
        const word = unitWord(state, unit, ready);
        return (
          <button
            key={unit.id} type="button" className={`is-${unit.side}`} aria-pressed={on} data-done={!ready || undefined}
            aria-label={`${UNIT_STATS[unit.kind].name}, ${count(unit.figures, 'figure')}: ${word}`} onClick={() => board.onHex?.(unit.col, unit.row)}
          >
            <img src={getHothUnitMiniImage(unit.kind, unit.figures)} alt="" />
            <b>{unit.figures}/{fullFigures(unit)}</b>
            <small>{word}</small>
          </button>
        );
      })}
    </div>
  );
};

const Targets: React.FC<{ view: HothTableView }> = ({ view: { state, play } }) => (
  <div className="hoth-targets" role="group" aria-label="Targets">
    {play.shots.map((shot, i) => {
      const unit = state.units.find((u) => u.id === shot.id);
      const structure = state.structures.find((s) => s.id === shot.id);
      return (
        <button key={shot.id} type="button" onClick={() => play.aimAt(shot.id)}>
          <img src={unit ? getHothUnitMiniImage(unit.kind, unit.figures) : HOTH_STRUCT_IMG[structure?.kind ?? 'shield']} alt="" />
          <span>
            <b>{play.shots.length > 1 && <i>{targetLetter(i)}</i>}{shot.name}</b>
            <small>{shot.detail}{shot.hexes !== null && `. ${away(shot.hexes)}`}</small>
            {shot.odds && <small>{count(shot.odds.dice, 'die', 'dice')}, {pct(shot.odds.hit)} {shot.odds.walker ? 'to bring it down' : 'to hit'}</small>}
          </span>
          <ChevronRight size={20} aria-hidden="true" />
        </button>
      );
    })}
  </div>
);

/** What the dice will probably do. Nothing is fired yet. */
const Odds: React.FC<{ view: HothTableView }> = ({ view: { state, play } }) => {
  const { shot, unit } = play;
  const odds = shot?.odds;
  if (!shot || !odds) return null;
  const target = state.units.find((u) => u.id === shot.id);
  const card = !unit && state.strike ? state.strike.card ?? state.pendingCardId : null;
  const by = unit ? UNIT_STATS[unit.kind].name : card ? cardLabel(card).name : 'The card';
  return (
    <section className="hoth-odds">
      <h3>{by} <span aria-hidden="true">→</span> <em>{shot.name}</em></h3>
      <ul>
        <li><b>{odds.dice}</b> {odds.dice === 1 ? 'die' : 'dice'}{shot.hexes !== null && `, ${away(shot.hexes).toLowerCase()}`}</li>
        <li><b>{pct(odds.hit)}</b> {odds.walker ? 'to bring it down' : 'to hit'}</li>
        {!odds.walker && target && target.figures > 1 && odds.destroy > 0 && <li><b>{pct(odds.destroy)}</b> to destroy it at once</li>}
        {odds.retreat > 0 && <li><b>{pct(odds.retreat)}</b> to push it back</li>}
      </ul>
      <p>
        {odds.hitFaces.map((face) => <img key={face} src={HOTH_DIE_FACE_IMG[face]} alt={face} />)}
        {odds.walker ? 'hit. They are rolled once more, and only a blast then brings it down. The chance counts that.'
          : !target ? 'destroys it.'
          : `${odds.hitFaces.length === 1 ? 'hits' : 'hit'}. Each hit takes 1 of its ${count(target.figures, 'figure')}.`}
      </p>
    </section>
  );
};

/** Everything about the hex that was tapped: who stands there, on what, and what the hex is worth. */
const Info: React.FC<{ view: HothTableView }> = ({ view: { state, infoKey, onHelp } }) => {
  if (!infoKey) return null;
  const kind = state.terrain[infoKey] ?? 'open';
  const unit = state.units.find((u) => hexKey(u.col, u.row) === infoKey);
  const structure = state.structures.find((s) => s.alive && hexKey(s.col, s.row) === infoKey);
  const goal = goalHexes(state.setup.scenarioId).find((g) => hexKey(g.col, g.row) === infoKey);
  const { ion } = SCENARIO_BY_ID[state.setup.scenarioId];
  const picture = unit ? getHothUnitMiniImage(unit.kind, unit.figures) : structure ? HOTH_STRUCT_IMG[structure.kind] : HOTH_TERRAIN_IMG[kind];
  const ground = TERRAIN_WORDS[kind];
  return (
    <section className={`hoth-info${unit ? ` is-${unit.side}` : structure ? ' is-rebel' : ''}`}>
      {picture && <img src={picture} alt="" />}
      <div>
        <h3>{unit ? UNIT_STATS[unit.kind].name : structure ? (structure.kind === 'ion' ? 'Ion cannon' : 'Shield generator') : ground.name}</h3>
        {unit && (
          <>
            <p>{unit.figures} of {count(fullFigures(unit), 'figure')} left. {moveWords(unit)}</p>
            <p>Dice: {firePower(unit.kind)}.</p>
            <p className="hoth-hit-by">Hit by {hitBy(unit.kind).map((face) => <img key={face} src={HOTH_DIE_FACE_IMG[face]} alt={face} />)} {unit.medalValue > 0 ? `Worth ${count(unit.medalValue, 'medal')}.` : 'Brings no medal.'}</p>
            {unit.badge && <p><b>{BADGE_WORDS[unit.badge].name}.</b> {BADGE_WORDS[unit.badge].text}</p>}
            {unit.pinned && <p>It cannot fire before it has left the building.</p>}
          </>
        )}
        {structure && <p>One blast destroys it.{structure.kind === 'ion' && ion ? ` Loaded ${state.ionCharge} of ${ion.need}. When it is full, it can fire instead of a card.` : ''}</p>}
        {kind !== 'open' || (!unit && !structure) ? <p>{(unit || structure) && <b>{ground.name}. </b>}{ground.text}</p> : null}
        {goal && <p className="hoth-info-goal">{goal.text}</p>}
        {(unit || kind !== 'open') && (
          <button type="button" className="hoth-link" onClick={() => onHelp(unit ? { tab: 'units', about: unit.kind } : { tab: 'ground', about: kind })}>{unit ? 'All units' : 'All kinds of ground'}</button>
        )}
      </div>
    </section>
  );
};

const lastRollVisible = (state: HothState, telling: boolean) => {
  const roll = state.lastRoll;
  return Boolean(roll && !roll.open && !telling && (roll.turn ?? state.turn) >= state.turn - (state.phase === 'play' ? 1 : 0));
};

/** The dice of the latest attack, once they have been told. Those of the turn before lie there until the next card is played. */
export const LastRoll: React.FC<{ view: HothTableView; size?: number }> = ({ view: { state, reader, telling }, size = 32 }) => {
  const roll = state.lastRoll;
  if (!roll || !lastRollVisible(state, telling)) return null;
  const { title, text } = rollStory(state, roll, reader);
  return (
    <section className="hoth-last">
      <h3>{title}</h3>
      <DiceTray key={roll.rollId} roll={roll} size={size} />
      <p>{text}</p>
    </section>
  );
};

/** Nobody has played a card yet. */
export const untouched = (state: HothState) => state.log.length <= 1;

/** What has happened since this player’s last turn, newest first. Before the first card, what the mission is about. */
const Feed: React.FC<{ view: HothTableView; lines: number; skip?: number }> = ({ view: { state, reader, onSheet }, lines, skip = 0 }) => {
  if (untouched(state)) return <section className="hoth-feed"><h3>How to win</h3><p>{state.briefing}</p></section>;
  const news = newsSince(state, reader).slice(skip);
  if (news.length === 0) return null;
  return (
    <section className="hoth-feed">
      <ol>{news.slice(0, lines).map((line, i) => <li key={`${news.length - i} ${line}`}>{line}</li>)}</ol>
      <button type="button" className="hoth-link" onClick={() => onSheet('log')}>Everything so far</button>
    </section>
  );
};

interface SituationProps {
  view: HothTableView;
  /** How much of the story there is room for, and how much of it stands somewhere else already. */
  lines: number;
  skip?: number;
  /** Comes before the story. */
  children?: React.ReactNode;
}

/** What matters right now: the words of a card, the units, the targets, the odds. */
export const Situation: React.FC<SituationProps> = ({ view, lines, skip, children }) => {
  const { state, seat, play } = view;
  const { cards, reading } = play;
  const side = state.players[seat ?? state.active].side;
  const feedLines = lastRollVisible(state, view.telling) ? Math.min(lines, 2) : lines;
  if (!play.canAct) {
    return <><LastRoll view={view} /><CardInPlay view={view} /><Info view={view} />{children}<Feed view={view} lines={feedLines} skip={skip} /></>;
  }
  if (play.shot) return <><Odds view={view} />{children}</>;
  const uids = cards.from === 'discard' ? [...state.players[state.active].discard].reverse() : cards.from === 'recon' ? state.reconChoices : [];
  const read = reading?.uid ?? (state.phase === 'fleet' ? undefined : [...cards.picked][0]);
  const quiet = (state.phase === 'play' && !reading) || (state.phase === 'battle' && !play.unit) || state.phase === 'retreat' || state.phase === 'draw';
  return (
    <>
      {uids.length > 0 && <CardRow view={view} uids={uids} side={side} choosing size="pick" />}
      {read && <CardText view={view} uid={read} side={side} note={reading?.playable === false ? undefined : reading?.note} />}
      <CardInPlay view={view} />
      {play.parts && (
        <div className="hoth-parts" role="group" aria-label="Part of the map">
          {play.parts.map((part) => (
            <button key={part.id} type="button" disabled={part.units === 0} onClick={part.run}><b>{part.label}</b><span>{part.units === 0 ? 'no unit' : count(part.units, 'unit')}</span></button>
          ))}
        </div>
      )}
      <Units view={view} />
      {play.shots.length > 0 && <Targets view={view} />}
      <Info view={view} />
      {quiet && <LastRoll view={view} />}
      {children}
      {state.phase === 'play' && !reading && <Feed view={view} lines={feedLines} skip={skip} />}
    </>
  );
};

/** The support cards of this player, and whether one of them helps right now. */
export const SupportKey: React.FC<{ view: HothTableView }> = ({ view: { play, onSheet } }) => {
  const cards = play.support.length;
  if (cards === 0) return null;
  const ready = play.support.filter((card) => !card.block).length;
  return (
    <button type="button" className="hoth-btn hoth-support-key" data-ready={ready > 0 || undefined} aria-label={`${count(cards, 'support card')}${ready > 0 ? `, ${ready} can be used now` : ''}`} onClick={() => onSheet('support')}>
      <Sparkles size={18} aria-hidden="true" /> <span>Support</span> <b>{cards}</b>
    </button>
  );
};
