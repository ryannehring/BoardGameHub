import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CombatCutsceneModal } from '../../hub/CombatCutsceneShell';
import { useMatchMemory } from '../../hub/partyCoach';
import { RollingDie, type DieValue } from '../../hub/RollingDie';
import { useGlide } from '../../hub/useGlide';
import { useSteps } from '../../hub/useSteps';
import { EVENT_CARD_BY_ID } from './cardsData';
import { retreats } from './combatCards';
import { COMPANIONS } from './mapData';
import { battleTitle, battleWords, doing, huntWords, personIn, roundWords, say, SIDE_NAME, type Reader } from './story';
import type { ActionDieFace, ArmyStack, BattleRollSummary, HuntRecord, Side, StoryEvent, WotrState } from './types';
import {
  answerChoice, armyIn, cardsForbidden, chooseDefence, combatChoice, COMBAT, combatHand, combatProblem, continueOrEndBattle, count, defenceOptions,
  huntChoices, otherSide, placeName, pressCosts, resolveHuntDamageChoice, submitCombatCard, useStaff, type HuntChoice,
} from './wotrEngine';
import { Options, type Option } from './usePlay';
import { CardPicture, Corruption, DieFace, PICTURE, Portrait, troopsOf } from './WotrPieces';

/* The four moments in which this game lives: a new round, the hunt, a battle, and a card that is played. */

type Move = (state: WotrState) => WotrState;
type EventOf<K extends StoryEvent['kind']> = Extract<StoryEvent, { kind: K }>;

export interface SceneFrame {
  reader: Reader;
  /** The side that can decide something on this device right now. */
  decides: Side | null;
  act: (move: Move) => void;
  /** The reader has seen it all. */
  close: () => void;
  /** Without a show: only what has to be decided. */
  quick: boolean;
  /** Nothing is left to tell for now: somebody else has to decide. */
  onIdle: (idle: boolean) => void;
  peeking: boolean;
  /** Something else is in front of it. */
  hidden: boolean;
  onPeek: () => void;
  onDisable: () => void;
}

const DIE_MS = 1500;
/** The next die sets off this much later. */
const NEXT_DIE_MS = 260;
const rollMs = (dice: number): number => (dice === 0 ? 0 : DIE_MS + NEXT_DIE_MS * (dice - 1) + 350);

interface WindowProps {
  frame: SceneFrame;
  kicker: string;
  title: string;
  subtitle?: string;
  /** Somebody has to decide before it goes on. Closing the window only shows the map. */
  asks?: boolean;
  stay?: boolean;
  rolling?: boolean;
  autoCloseMs?: number;
  goLabel?: string;
  onGo?: () => void;
  className?: string;
  children: React.ReactNode;
}

const Window: React.FC<WindowProps> = ({ frame, asks, stay, goLabel = 'Go on', onGo, className = '', children, ...rest }) => frame.hidden ? null : (
  <CombatCutsceneModal
    {...rest} accentColor="#d9ae55" className={`wr-scene ${asks ? 'is-asking' : ''} ${className}`} stay={asks || stay}
    peekBoard={frame.peeking} onTogglePeek={frame.onPeek} onDisableCutscenes={frame.onDisable} onClose={asks ? frame.onPeek : onGo ?? frame.close}
    continueLabel={asks ? 'Look at the map' : goLabel} returnLabel={asks ? 'Return to Choice' : 'Return to Cutscene'}
  >
    {children}
  </CombatCutsceneModal>
);

/** Tells the table when this window only waits for somebody. */
function useIdle({ onIdle }: SceneFrame, idle: boolean) {
  useEffect(() => {
    onIdle(idle);
    return () => onIdle(false);
  }, [idle, onIdle]);
}

/** A choice in two steps: tap one, then say yes. */
const Decide: React.FC<{ text?: string; list: readonly Omit<Option, 'run' | 'picked'>[]; yes: (id: string) => string; onYes: (id: string) => void; first?: string; children?: (id: string) => React.ReactNode; ready?: (id: string) => boolean }> = ({ text, list, yes, onYes, first, children, ready = () => true }) => {
  const [pick, setPick] = useState<string | null>(first ?? null);
  const chosen = list.some((o) => o.id === pick && !o.lock) ? pick : null;
  return (
    <div className="wr-decide">
      {text && <p className="wr-decide-ask">{text}</p>}
      <Options list={list.map((o) => ({ ...o, picked: o.id === chosen, run: () => setPick(o.id) }))} />
      {chosen && children?.(chosen)}
      <div className="wr-decide-foot">
        <button type="button" className="wr-btn is-go" disabled={!chosen || !ready(chosen)} onClick={() => chosen && onYes(chosen)}>{chosen ? yes(chosen) : 'Choose one'}</button>
      </div>
    </div>
  );
};

const Waits: React.FC<{ state: WotrState }> = ({ state }) => <p className="wr-waits" aria-live="polite">{doing(state)}</p>;

// ---- A new round ----

const AIMS: Record<Side, string> = {
  fp: 'Bring the Ring to Mount Doom before the Ring-bearers have 12 Corruption. Or take cities and strongholds of the Shadow worth 4 points.',
  shadow: 'Find the Fellowship again and again, until the Ring-bearers have 12 Corruption. Or take cities and strongholds worth 10 points.',
};

export const RoundScene: React.FC<{ state: WotrState; event: EventOf<'round'>; frame: SceneFrame }> = ({ state, event, frame }) => {
  const { reader } = frame;
  const first = event.round === 1;
  const cards = reader ? state.players[reader].drawn ?? [] : [];
  const { fp, shadow } = state.players;
  return (
    <Window
      frame={frame} kicker="War of the Ring" className="is-round" stay={first} goLabel={first ? 'Begin' : 'Go on'}
      title={!first ? `Round ${event.round}` : reader ? `You play the ${SIDE_NAME[reader]}` : `${fp.name} plays the Free Peoples, ${shadow.name} plays the Shadow`}
      subtitle={!first ? (cards.length > 0 ? `You draw ${count(cards.length, 'card')}.` : 'Both sides draw 2 cards.') : reader ? AIMS[reader] : undefined}
    >
      {first && !reader && (['fp', 'shadow'] as const).map((side) => <p key={side} className="wr-aim"><img src={PICTURE.crest[side]} alt="" /><span><b>{state.players[side].name}:</b> {AIMS[side]}</span></p>)}
      {first && reader && <p className="wr-text">These are your first two cards. {reader === 'fp' ? 'You begin.' : `${fp.name} begins.`}</p>}
      {cards.length > 0 && (
        <div className="wr-new-cards">
          {cards.map((id) => (
            <figure key={id}>
              <CardPicture cardId={id} />
              <figcaption><b>{EVENT_CARD_BY_ID[id]!.name}</b><span>{EVENT_CARD_BY_ID[id]!.text}</span></figcaption>
            </figure>
          ))}
        </div>
      )}
    </Window>
  );
};

// ---- The dice of a round ----

const FACES: Record<Side, readonly ActionDieFace[]> = {
  fp: ['character', 'muster', 'event', 'muster_army', 'will_of_the_west'], shadow: ['army', 'character', 'eye', 'muster', 'event', 'muster_army'],
};
const DIE_AFTER_MS = 480;

/** An action die that tumbles and lands. The hub’s own dice need a picture for each side. */
const TumblingDie: React.FC<{ side: Side; face: ActionDieFace; nth: number; lands: boolean }> = ({ side, face, nth, lands }) => {
  const [turn, setTurn] = useState(-1);
  const [down, setDown] = useState(lands);
  useEffect(() => {
    if (lands) return setDown(true);
    let next = window.setTimeout(function roll() {
      setTurn((t) => t + 1);
      next = window.setTimeout(roll, 120);
    }, nth * DIE_AFTER_MS);
    const end = window.setTimeout(() => { window.clearTimeout(next); setDown(true); }, nth * DIE_AFTER_MS + DIE_MS);
    return () => { window.clearTimeout(next); window.clearTimeout(end); };
  }, [lands, nth]);
  const faces = FACES[side];
  return (
    <span className={`wr-tumble hub-rolling-die ${down ? 'is-landed' : turn < 0 ? 'is-waiting' : 'is-rolling'}`} style={{ '--hub-die-duration': `${DIE_MS}ms` } as React.CSSProperties}>
      <DieFace side={side} face={down ? face : faces[(Math.max(0, turn) + nth) % faces.length]!} />
    </span>
  );
};

export const DiceScene: React.FC<{ state: WotrState; event: EventOf<'dice'>; frame: SceneFrame }> = ({ state, event, frame }) => {
  const { fp, shadow, placed, round } = event;
  const longest = Math.max(fp.length, shadow.length);
  const [at] = useSteps('bgh.wotr.dice', `${state.seed}.${event.id}`, [{ ms: DIE_AFTER_MS * (longest - 1) + DIE_MS + 500 }, { ms: 1500 }, { ms: 0 }]);
  const table = useRef<HTMLDivElement>(null);
  useGlide(table, `${state.seed}.${event.id}`);
  const eyes = shadow.flatMap((face, i) => (face === 'eye' ? [i] : []));
  const searching = placed + eyes.length;
  const box = at >= 1 ? eyes : [];
  const row = (side: Side, dice: readonly ActionDieFace[]) => (
    <section className={`is-${side}`}>
      <h3><img src={PICTURE.crest[side]} alt="" />{personIn(state, side, frame.reader).name}</h3>
      <div className="wr-roll-dice">
        {dice.map((face, i) => (side === 'shadow' && box.includes(i) ? null : <span key={i} data-glide={`${side} ${i}`}><TumblingDie side={side} face={face} nth={i} lands={at >= 1} /></span>))}
      </div>
    </section>
  );
  const free = personIn(state, 'fp', frame.reader);
  return (
    <Window frame={frame} kicker={`Round ${round}`} title="Both sides roll their dice" rolling={at < 2} autoCloseMs={3600}>
      <div className="wr-roll" ref={table}>
        {row('fp', fp)}
        {row('shadow', shadow)}
        <section className="wr-huntbox">
          <h3><img src={PICTURE.eyeTile} alt="" />Hunt Box</h3>
          <div className="wr-roll-dice">
            {Array.from({ length: placed }, (_, i) => <span key={`placed ${i}`} data-glide={`placed ${i}`}><DieFace side="shadow" face="eye" /></span>)}
            {box.map((i) => <span key={i} data-glide={`shadow ${i}`}><DieFace side="shadow" face="eye" /></span>)}
            {placed === 0 && box.length === 0 && <i>empty</i>}
          </div>
        </section>
        <p className={`wr-roll-say${at < 2 ? ' is-hidden' : ''}`} aria-live="polite">
          {searching === 0 ? 'Nobody searches for the Fellowship in this round.' : `${count(searching, 'Eye searches', 'Eyes search')} for the Fellowship in this round.`} {free.name} begin{free.s}.
        </p>
      </div>
    </Window>
  );
};

// ---- The hunt ----

const SHADOW_DIE = { color: '#8d1b20', pipColor: '#fff1d6' };
const FP_DIE = { color: '#f3e6c6', pipColor: '#1d3a5f' };

/** Dice that roll one after the other. A hit lights up when it lies still. */
const Dice: React.FC<{ side: Side; dice: readonly number[]; target: number; rollKey: string | null; label?: string; size?: number }> = ({ side, dice, target, rollKey, label, size = 36 }) => {
  const [landed, setLanded] = useState(0);
  const down = rollKey === null ? dice.length : landed;
  return (
    <div className="wr-dice-row">
      {label && <small>{label}</small>}
      <div>
        {dice.map((d, i) => (
          <RollingDie
            key={i} value={d as DieValue} rollKey={rollKey ?? undefined} durationMs={DIE_MS} delayMs={i * NEXT_DIE_MS} size={size} {...(side === 'fp' ? FP_DIE : SHADOW_DIE)}
            selected={i < down && target > 0 && d >= target} used={i < down && target > 0 && d < target} onRollEnd={() => setLanded((n) => Math.max(n, i + 1))}
          />
        ))}
      </div>
    </div>
  );
};

/** The stone tile of the Hunt, with a number in the place of the Eye. */
export const TileFace: React.FC<{ mark: string; eye?: boolean }> = ({ mark, eye }) => (
  <svg className="wr-tile" viewBox="0 0 128 128" aria-hidden="true">
    <image href={PICTURE.eyeTile} width="128" height="128" />
    {!eye && (
      <>
        <rect x="23" y="23" width="82" height="82" rx="6" fill="#b7a07b" />
        <path d="M23 47 L41 41 L52 23 M105 78 L88 86 L82 105 M23 88 L36 92 L44 105 M105 40 L92 36" stroke="#8b7753" strokeWidth="1.6" fill="none" />
        <text x="64" y="66" textAnchor="middle" dominantBaseline="central" fontSize={mark.length > 2 ? 34 : 52}>{mark}</text>
      </>
    )}
  </svg>
);

const tileMark = ({ tile, tileRoll }: HuntRecord): string => (tile!.damage === 'shelob' ? String(tileRoll ?? '?') : tile!.damage === 'eye' ? '' : String(tile!.damage).replace('-', '−'));

/** What lies there, and what it means. */
function tileWords(hunt: HuntRecord, found: boolean): string[] {
  const { tile, damage, why, hits, tileRoll, healed } = hunt;
  if (!tile) return [];
  const worth = tile.damage === 'eye'
    ? (damage === 0 ? 'An Eye. Without a search it does no damage.' : why === 'mordor' ? `An Eye: 1 damage for each die in the Hunt Box, ${count(hits, 'die', 'dice')}.` : `An Eye: as much damage as the search had hits, ${hits}.`)
    : tile.damage === 'shelob' ? `Shelob’s Lair: a die decides, and it shows ${tileRoll}.`
    : healed !== undefined ? 'A blessing from a card.'
    : damage === 0 ? 'No damage.' : `The Hunt tile shows ${damage}.`;
  return [worth, ...(found ? ['The Fellowship is found.'] : []), ...(tile.stop && why === 'mordor' ? ['It does not get any further this time.'] : [])];
}

function shareOption(state: WotrState, { id, companionId, cardId, takes }: HuntChoice): Omit<Option, 'run' | 'picked'> {
  const f = state.fellowship;
  const left = state.pendingHunt!.remainingDamage;
  const who = companionId ? COMPANIONS[companionId] : null;
  const outside = f.mordorStep === null;
  switch (id) {
    case 'ring': return left === 0
      ? { id, label: 'Leave it as it is', sign: <Portrait who="ring_bearers" /> }
      : { id, label: `Frodo bears it: ${left} Corruption`, detail: f.corruption + left >= 12 ? `${f.corruption + left} of 12. That loses the game!` : `Then he has ${f.corruption + left} of 12.`, sign: <Portrait who="ring_bearers" /> };
    case 'guide': {
      const survives = outside && (companionId === 'meriadoc' || companionId === 'peregrin');
      return { id, label: `${who!.name} gives himself up`, detail: `${Math.min(left, takes!)} damage less. ${survives ? 'He leaves the Fellowship, but he lives.' : 'He dies.'}`, sign: <Portrait who={companionId!} /> };
    }
    case 'hobbit': return { id, label: `${who!.name} leads them away`, detail: `1 damage less. He leaves the Fellowship${outside ? ', but he lives' : ' and dies in Mordor'}.`, sign: <Portrait who={companionId!} /> };
    case 'gollum_reveal': return { id, label: 'Gollum shows the way to the Eye', detail: '1 damage less, but the Fellowship is found.', sign: <Portrait who="gollum" /> };
    case 'random_companion': return { id, label: 'One companion, by chance', detail: `He takes as much away as his level. ${count(f.companions.length, 'companion')} with the Ring.`, sign: <span className="wr-face is-chance">?</span> };
    default: return { id, label: EVENT_CARD_BY_ID[cardId!]!.name, detail: takes === 0 ? 'This tile does not count. Another one is drawn.' : `${takes} damage less. The card is used up.`, sign: <span className="wr-face"><CardPicture cardId={cardId!} /></span> };
  }
}

export const HuntScene: React.FC<{ state: WotrState; event: EventOf<'hunt'>; frame: SceneFrame }> = ({ state, event, frame }) => {
  const { hunt } = event;
  const { reader, decides, quick, act } = frame;
  const key = `${state.seed}.${event.id}`;
  const [rolled] = useSteps('bgh.wotr.hunt', quick || hunt.dice.length === 0 ? null : key, [{ ms: rollMs(hunt.dice.length) }, { ms: rollMs(hunt.rerolls.length) }, { ms: 1300 }, { ms: 0 }]);
  const searched = quick || hunt.dice.length === 0 || rolled === 3;
  const { tile } = hunt;
  const [turned] = useSteps('bgh.wotr.tile', !quick && searched && tile ? `${key}.${tile.id}` : null, [{ ms: 1000 }, { ms: 1500 }, { ms: 0 }]);
  const told = searched && (quick || !tile || turned === 2);
  useIdle(frame, told && !hunt.over);

  const { pendingHunt, pendingTile, pendingChoice } = state;
  const asks = told && !hunt.over;
  const mine = asks && decides !== null;
  const { title, lines } = huntWords(hunt);
  const place = state.fellowship.mordorStep !== null ? 'in Mordor' : `near ${placeName(state.fellowship.regionId)}`;
  const from = hunt.cardId ? EVENT_CARD_BY_ID[hunt.cardId]!.name : null;
  const how = hunt.why === 'mordor' ? 'In Mordor every step draws a Hunt tile.'
    : hunt.why === 'stronghold' ? 'The way leads past a stronghold of the Shadow. A Hunt tile is drawn.'
    : hunt.dice.length === 0 ? `${from ?? 'A card'}: a Hunt tile is drawn.`
    : `${count(hunt.dice.length, 'die searches', 'dice search')} ${from ? `for it with “${from}”` : place}. ${hunt.target === 6 ? 'A 6' : `A ${hunt.target} or more`} finds the Fellowship.`;
  const choices = pendingHunt && !pendingChoice ? huntChoices(state) : [];
  return (
    <Window
      frame={frame} kicker="The Hunt" title={told ? (hunt.over ? title : pendingTile ? 'The Eye is close' : title) : 'The Eye searches for the Fellowship'}
      asks={asks} rolling={!told} className="is-hunt"
    >
      <p className="wr-text">{how}</p>
      <div className="wr-hunt">
        {hunt.dice.length > 0 && (
          <div className="wr-hunt-roll">
            <Dice side="shadow" dice={hunt.dice} target={hunt.target} rollKey={quick || rolled > 0 ? null : key} />
            {hunt.rerolls.length > 0 && (quick || rolled >= 1) && <Dice key="again" side="shadow" dice={hunt.rerolls} target={hunt.target} rollKey={quick || rolled > 1 ? null : `${key} again`} label="Second try" />}
            <p className={`wr-hits${quick || rolled >= 2 ? '' : ' is-hidden'}`}>{hunt.hits > 0 ? count(hunt.hits, 'hit') : 'Nothing'}</p>
          </div>
        )}
        {tile && searched && (
          <div className={`wr-tile-card${quick || turned >= 1 ? ' is-turned' : ''}`} key={tile.id}>
            <div className="wr-tile-turn"><TileFace mark="?" /><TileFace mark={tileMark(hunt)} eye={tile.damage === 'eye'} /></div>
            <div className={told ? '' : 'is-hidden'}>{tileWords(hunt, Boolean(hunt.revealed || pendingHunt?.willReveal)).map((line) => <p key={line}>{line}</p>)}</div>
          </div>
        )}
      </div>
      {told && lines.length > 0 && <div className="wr-borne">{lines.map((line) => <p key={line}>{line}</p>)}</div>}
      {told && <Corruption n={Math.min(12, state.fellowship.corruption)} />}
      {asks && !mine && <Waits state={state} />}
      {mine && pendingChoice && (
        <Decide key={pendingChoice.text} text={pendingChoice.text} list={pendingChoice.options.map((o) => ({ id: o.id, label: EVENT_CARD_BY_ID[o.id]?.name ?? o.label, detail: o.note }))} yes={(id) => (id === 'none' ? 'No card' : 'This one')} onYes={(id) => act((s) => answerChoice(s, id))} />
      )}
      {mine && pendingTile && (
        <Decide
          text={reader ? 'Does Gandalf raise his staff?' : `${state.players.fp.name}: does Gandalf raise his staff?`} yes={(id) => (id === 'use' ? 'Raise the staff' : 'Draw the tile')} onYes={(id) => act((s) => useStaff(s, id === 'use'))}
          list={[{ id: 'use', label: 'Use the Wizard’s Staff', detail: 'No tile is drawn. The card is used up.', sign: <Portrait who="gandalf_grey" /> }, { id: 'keep', label: 'Keep it for later', detail: 'A tile is drawn now.' }]}
        />
      )}
      {mine && choices.length > 0 && (
        <Decide
          key={`${tile?.id} ${pendingHunt!.remainingDamage}`} list={choices.map((c) => shareOption(state, c))} first={choices.length === 1 ? choices[0]!.id : undefined}
          text={`${reader ? '' : `${state.players.fp.name}: `}${pendingHunt!.remainingDamage > 0 ? `${hunt.borne.length > 0 ? `${pendingHunt!.remainingDamage} damage left. ` : ''}Who bears it?` : 'Use a card against this tile?'}`}
          yes={() => 'So be it'} onYes={(id) => act((s) => resolveHuntDamageChoice(s, id as HuntChoice['id']))}
        />
      )}
    </Window>
  );
};

// ---- A battle ----

/** Everybody in an army. Fallen units are crossed out; downgraded Elites show a step-down arrow. */
const Ranks: React.FC<{ before: ArmyStack; after: ArmyStack | null | undefined }> = ({ before, after }) => {
  if (after === undefined) {
    return (
      <ul className="wr-ranks">
        {troopsOf(before).map((row) => (
          <li key={row.key}>
            <div>{Array.from({ length: row.n }, (_, i) => <span key={i}>{row.who ? <Portrait who={row.who} /> : <img src={row.picture} alt="" />}</span>)}</div>
            <small>{row.label}</small>
          </li>
        ))}
      </ul>
    );
  }
  const now = new Map(after ? troopsOf(after).map((row) => [row.key, row]) : []);
  const rows = troopsOf(before);
  const fresh = [...now.values()].filter((row) => !rows.some((r) => r.key === row.key));
  const unitCounts = (stack: ArmyStack | null, nation: string) => {
    const group = stack?.units.find((u) => u.nation === nation);
    return { regular: group?.regular ?? 0, elite: group?.elite ?? 0 };
  };
  const stepDowns = new Map<string, number>();
  for (const u of before.units) {
    const afterU = unitCounts(after, u.nation);
    const down = Math.min(Math.max(0, u.elite - afterU.elite), afterU.regular);
    if (down > 0) stepDowns.set(u.nation, down);
  }
  return (
    <ul className="wr-ranks">
      {[...rows, ...fresh].map((row) => {
        const n = rows.includes(row) ? row.n : 0;
        const left = now.get(row.key)?.n ?? 0;
        const [kind, nation] = row.key.split(' ');
        const down = nation ? stepDowns.get(nation) ?? 0 : 0;
        if (kind === 'elite' && down > 0) {
          const killed = Math.max(0, n - left - down);
          const marks = [
            ...Array.from({ length: left }, () => ''),
            ...Array.from({ length: down }, () => 'is-stepped'),
            ...Array.from({ length: killed }, () => 'is-gone'),
          ];
          const parts = [
            ...(left > 0 ? [`${left} left`] : []),
            `${left === 0 && killed === 0 ? '' : `${down} `}became ${down === 1 ? 'a Regular' : 'Regulars'}`,
            ...(killed > 0 ? [`${killed} gone`] : []),
          ];
          return (
            <li key={row.key}>
              <div>{marks.map((cls, i) => <span key={i} className={cls}><img src={row.picture} alt="" /></span>)}</div>
              <small>{row.label}: {parts.join(', ')}</small>
            </li>
          );
        }
        if (kind === 'regular' && down > 0) {
          const kept = Math.max(0, left - down);
          const killed = Math.max(0, n - kept);
          const marks = [
            ...Array.from({ length: kept }, () => ''),
            ...Array.from({ length: killed }, () => 'is-gone'),
            ...Array.from({ length: down }, () => 'is-new'),
          ];
          const note = n === 0
            ? `from ${down === 1 ? 'Elite' : 'Elites'}`
            : killed === 0
              ? `+${down} from ${down === 1 ? 'Elite' : 'Elites'}`
              : `${killed} lost, +${down} from ${down === 1 ? 'Elite' : 'Elites'}`;
          return (
            <li key={row.key}>
              <div>{marks.map((cls, i) => <span key={i} className={cls}><img src={row.picture} alt="" /></span>)}</div>
              <small>{row.label}: {note}</small>
            </li>
          );
        }
        return (
          <li key={row.key}>
            <div>
              {Array.from({ length: Math.max(n, left) }, (_, i) => (
                <span key={i} className={i >= left ? 'is-gone' : i >= n ? 'is-new' : ''}>{row.who ? <Portrait who={row.who} /> : <img src={row.picture} alt="" />}</span>
              ))}
            </div>
            <small>{left === n ? row.label : left === 0 ? `${row.label}: gone` : `${row.label}: ${left} left`}</small>
          </li>
        );
      })}
    </ul>
  );
};

const BEFORE_THE_ROLL = new Set(['Sudden Strike', 'Charge', 'Durin’s Bane']);

/** One side of a round: who stands there, the card, the dice. `step`: 0 cards, 1 first roll, 2 second try, 3 told. */
const Front: React.FC<{ state: WotrState; round: BattleRollSummary; side: Side; attacks: boolean; step: number; rollKey: string; reader: Reader }> = ({ state, round, side, attacks, step, rollKey, reader }) => {
  const [before, after] = attacks ? [round.attackerBefore, round.attackerAfter] : [round.defenderBefore, round.defenderAfter];
  const [dice, again, hits, target, late] = attacks
    ? [round.attackerDice, round.attackerRerolls, round.attackerHits, round.attackerTarget, round.attackerRerollTarget ?? round.attackerTarget]
    : [round.defenderDice, round.defenderRerolls, round.defenderHits, round.defenderTarget, round.defenderRerollTarget ?? round.defenderTarget];
  const card = attacks ? round.attackerCardId : round.defenderCardId;
  const extra = (round.extra ?? []).filter((e) => e.side === side);
  const total = hits + extra.reduce((n, e) => n + e.hits, 0);
  const rolls = (when: number, name: string) => (step === when ? `${rollKey} ${name}` : null);
  const who = personIn(state, side, reader);
  return (
    <section className={`wr-front is-${side}`}>
      <h3><img src={PICTURE.crest[side]} alt="" /><span>{who.name}</span><em>{attacks ? `attack${who.s}` : `defend${who.s}`}</em></h3>
      <Ranks before={before} after={step >= 3 ? after : undefined} />
      {card && <p className="wr-front-card"><b>{COMBAT[EVENT_CARD_BY_ID[card]!.combat].name}</b> {COMBAT[EVENT_CARD_BY_ID[card]!.combat].text}</p>}
      {step >= 1 && extra.filter((e) => BEFORE_THE_ROLL.has(e.name)).map((e) => <Dice key={e.name} side={side} dice={e.dice} target={e.target} rollKey={rolls(1, e.name)} label={e.name} />)}
      {step >= 1 && dice.length > 0 && <Dice side={side} dice={dice} target={target} rollKey={rolls(1, 'first')} label={`${target === 6 ? 'A 6 hits' : `${target} or more hits`}`} />}
      {step >= 2 && again.length > 0 && <Dice key="again" side={side} dice={again} target={late} rollKey={rolls(2, 'again')} label={late === target ? 'Second try' : `Second try: ${late} or more`} />}
      {step >= 2 && extra.filter((e) => !BEFORE_THE_ROLL.has(e.name) && e.dice.length > 0).map((e) => <Dice key={e.name} side={side} dice={e.dice} target={e.target} rollKey={rolls(2, e.name)} label={e.name} />)}
      <p className={`wr-hits${step >= 3 ? '' : ' is-hidden'}`}>{total > 0 ? count(total, 'hit') : 'No hit'}</p>
    </section>
  );
};

const HOW_LOSSES = 'Losses are taken for you, so that as many of your dice as possible stay: Regulars first, or an Elite becomes a Regular.';

/** Which card is used in this round, and what goes with it. */
const CardChoice: React.FC<{ state: WotrState; side: Side; name: string; act: (move: Move) => void }> = ({ state, side, name, act }) => {
  const [more, setMore] = useState<{ card: string; id: string } | null>(null);
  const keyOf = (id: string) => EVENT_CARD_BY_ID[id]!.combat;
  const asked = (id: string) => (id === 'none' ? null : combatChoice(state, side, keyOf(id)));
  return (
    <Decide
      text={`${name}Use a card in this round? It is gone after that. Nobody sees it before both have chosen.`}
      list={[
        { id: 'none', label: 'No card', detail: 'Keep them all.' },
        ...combatHand(state, side).map((id) => ({ id, label: COMBAT[keyOf(id)].name, detail: `${COMBAT[keyOf(id)].text} (${EVENT_CARD_BY_ID[id]!.name})`, lock: combatProblem(state, side, keyOf(id)) })),
      ]}
      first="none" yes={(id) => (id === 'none' ? 'Fight without a card' : `Use ${COMBAT[keyOf(id)].name}`)}
      ready={(id) => !asked(id) || more?.card === id} onYes={(id) => act((s) => submitCombatCard(s, side, id, more?.card === id ? more.id : undefined))}
    >
      {(id) => {
        const question = asked(id);
        return question && <><p className="wr-decide-ask">{question.text}</p><Options list={question.options.map((o) => ({ id: o.id, label: o.label, detail: o.note, picked: more?.card === id && more.id === o.id, run: () => setMore({ card: id, id: o.id }) }))} /></>;
      }}
    </Decide>
  );
};

/** Everything that somebody has to decide in a battle. */
const BattleChoice: React.FC<{ state: WotrState; frame: SceneFrame; onDone: () => void }> = ({ state, frame, onDone }) => {
  const { battle } = state;
  const { decides: side, reader } = frame;
  if (!battle || !side) return <Waits state={state} />;
  const act = (move: Move) => { onDone(); frame.act(move); };
  const name = reader ? '' : `${state.players[side].name}: `;
  if (battle.step === 'choose_cards') return <CardChoice key={battle.round} state={state} side={side} name={name} act={act} />;
  if (battle.step === 'await_continue_or_retreat') {
    const costs = pressCosts(state);
    const canRetreat = !battle.isSiege && retreats(state, battle).length > 0;
    return (
      <Decide
        key={battle.round} text={`${name}Attack again?`} yes={(id) => (id === 'press' ? 'Attack again' : 'Stop')} onYes={(id) => act((s) => continueOrEndBattle(s, id as 'press' | 'cease'))}
        list={[
          { id: 'press', label: battle.isSiege ? 'Storm the walls again' : 'Attack again', detail: costs === 'elite' ? 'It costs strength: one of your Elites becomes a Regular.' : battle.isSiege ? 'This round is free.' : canRetreat ? 'Then the defender can stay and fight, or fall back.' : 'Another round of battle begins.', lock: costs === 'impossible' ? 'You have no Elite for it.' : null },
          { id: 'cease', label: battle.isSiege ? 'Go on with the siege' : 'Stop the attack', detail: battle.isSiege ? 'Your army stays before the walls.' : 'Your army stays where it came from.', lock: battle.noWayBack ? 'You came by ship and cannot stop.' : null },
        ]}
      />
    );
  }
  return (
    <Decide
      key={`${battle.step} ${battle.round}`} text={`${name}${battle.step === 'defender_choice' ? 'Where do you meet them?' : 'They attack again. Stay, or fall back?'}`} yes={(id) => (id === 'field' ? 'Fight' : id === 'walls' ? 'Behind the walls' : `Go to ${placeName(id)}`)}
      list={defenceOptions(state).map((o) => ({ id: o.id, label: o.label, detail: o.note }))} onYes={(id) => act((s) => chooseDefence(s, id))}
    />
  );
};

export const BattleScene: React.FC<{ state: WotrState; event: EventOf<'battle'>; frame: SceneFrame }> = ({ state, event, frame }) => {
  const { battle } = event;
  const { reader, quick, decides } = frame;
  const { rounds, attackerSide } = battle;
  const defenderSide = otherSide(attackerSide);
  const over = battle.outcome !== 'ongoing';
  // How many rounds this screen has shown. -1: not even the two armies.
  const [seen, setSeen] = useMatchMemory('bgh.wotr.battle', state.seed, { id: -1, rounds: -1 });
  const at = quick ? rounds.length : Math.min(seen.id === event.id ? seen.rounds : -1, rounds.length);
  const show = (n: number) => setSeen({ id: event.id, rounds: n });
  const round = at >= 0 ? rounds[at] : undefined;
  const key = `${state.seed}.${event.id}.${round?.round}`;

  const cards = round ? [round.attackerCardId, round.defenderCardId].filter((id) => id !== null) : [];
  const early = Math.max(0, ...(round?.extra ?? []).filter((e) => BEFORE_THE_ROLL.has(e.name)).map((e) => e.dice.length));
  const late = Math.max(0, ...(round?.extra ?? []).filter((e) => !BEFORE_THE_ROLL.has(e.name)).map((e) => e.dice.length));
  const [step] = useSteps('bgh.wotr.round', round ? key : null, [
    { ms: 700 + 3000 * cards.length },
    { ms: rollMs(Math.max(early, round?.attackerDice.length ?? 0, round?.defenderDice.length ?? 0)) },
    { ms: rollMs(Math.max(late, round?.attackerRerolls.length ?? 0, round?.defenderRerolls.length ?? 0)) }, { ms: 0 },
  ]);
  const [met] = useSteps('bgh.wotr.met', at < 0 ? key : null, [{ ms: 2600 }, { ms: 0 }]);
  useIdle(frame, !over && (at === rounds.length || (at < 0 && met === 1 && rounds.length === 0)));

  const title = battleTitle(state, battle, reader);
  const kicker = battle.isSiege ? 'Siege' : 'Battle';
  const end = over ? battleWords(state, battle, reader) : null;
  const waits = !over && rounds.length === Math.max(0, at);
  const armies = (attacker: ArmyStack, defender: ArmyStack) => (
    <div className="wr-fronts">
      {([[attackerSide, attacker], [defenderSide, defender]] as const).map(([side, army]) => {
        const who = personIn(state, side, reader);
        return (
          <section key={side} className={`wr-front is-${side}`}>
            <h3><img src={PICTURE.crest[side]} alt="" /><span>{who.name}</span><em>{side === attackerSide ? `attack${who.s}` : `defend${who.s}`}</em></h3>
            <Ranks before={army} after={undefined} />
          </section>
        );
      })}
    </div>
  );

  if (at < 0) {
    return (
      <Window frame={frame} kicker={kicker} title={title} asks={waits} onGo={() => show(0)} goLabel={rounds.length > 0 ? 'Roll the dice' : 'Go on'} className="is-battle">
        {armies(battle.attacker, battle.defender)}
        {waits && <BattleChoice state={state} frame={frame} onDone={() => show(0)} />}
      </Window>
    );
  }
  if (round) {
    const told = step === 3;
    const last = over && at === rounds.length - 1;
    const next = () => { show(at + 1); if (last) frame.close(); };
    return (
      <Window frame={frame} kicker={`${kicker}, round ${round.round}`} title={title} stay rolling={!told} onGo={next} className="is-battle">
        <div className="wr-round-body">
          <div className="wr-fronts">
            <Front key={`${key} a`} state={state} round={round} side={attackerSide} attacks step={step} rollKey={key} reader={reader} />
            <Front key={`${key} d`} state={state} round={round} side={defenderSide} attacks={false} step={step} rollKey={key} reader={reader} />
          </div>
          <div className={`wr-verdict${told ? '' : ' is-rolling'}`} aria-live="polite">
            {told && last && <strong>{end!.title}</strong>}
            {told ? roundWords(state, battle, round, reader).map((line) => <p key={line}>{line}</p>) : <p>{step === 0 ? 'Cards are revealed…' : step === 2 ? 'Leaders roll misses again…' : 'Rolling the dice…'}</p>}
          </div>
        </div>
      </Window>
    );
  }
  if (end) {
    const lastRound = quick ? rounds.at(-1) : undefined;
    return (
      <Window frame={frame} kicker={`End of the ${kicker.toLowerCase()}`} title={end.title} stay className="is-battle">
        {lastRound ? (
          <div className="wr-round-body">
            <div className="wr-fronts">
              <Front key={`${event.id} end a`} state={state} round={lastRound} side={attackerSide} attacks step={3} rollKey="" reader={reader} />
              <Front key={`${event.id} end d`} state={state} round={lastRound} side={defenderSide} attacks={false} step={3} rollKey="" reader={reader} />
            </div>
            <div className="wr-verdict" aria-live="polite">
              <strong>{end.title}</strong>
              {roundWords(state, battle, lastRound, reader).map((line) => <p key={line}>{line}</p>)}
            </div>
          </div>
        ) : null}
        <p className="wr-text">{end.text}</p>
      </Window>
    );
  }
  const now = rounds.at(-1);
  const stands = (side: Side) => (state.battle && armyIn(state, state.battle, side)) ?? (side === attackerSide ? now?.attackerAfter ?? battle.attacker : now?.defenderAfter ?? battle.defender);
  const barred = decides && state.battle?.step === 'choose_cards' ? cardsForbidden(state, decides) : null;
  return (
    <Window frame={frame} kicker={state.battle ? `${kicker}, round ${state.battle.round}` : kicker} title={title} asks className="is-battle">
      {quick && now ? (
        <div className="wr-round-body">
          <div className="wr-fronts">
            <Front key={`${event.id} r${now.round} a`} state={state} round={now} side={attackerSide} attacks step={3} rollKey="" reader={reader} />
            <Front key={`${event.id} r${now.round} d`} state={state} round={now} side={defenderSide} attacks={false} step={3} rollKey="" reader={reader} />
          </div>
          <div className="wr-verdict" aria-live="polite">{roundWords(state, battle, now, reader).map((line) => <p key={line}>{line}</p>)}</div>
        </div>
      ) : armies(stands(attackerSide), stands(defenderSide))}
      {barred && <p className="wr-text">{barred}</p>}
      <BattleChoice state={state} frame={frame} onDone={() => undefined} />
      {now && state.battle?.step === 'await_continue_or_retreat' && <p className="wr-text is-quiet">{HOW_LOSSES}</p>}
    </Window>
  );
};

// ---- A card ----

export const CardScene: React.FC<{ state: WotrState; event: EventOf<'card'>; frame: SceneFrame }> = ({ state, event, frame }) => {
  const { side, cardId, lines, dice = [] } = event;
  const card = EVENT_CARD_BY_ID[cardId]!;
  const key = `${state.seed}.${event.id}`;
  const rolls = Math.max(0, ...dice.map((d) => d.dice.length));
  const [step] = useSteps('bgh.wotr.card', key, [{ ms: rolls > 0 ? 2200 : 900 }, { ms: rollMs(rolls) }, { ms: 0 }]);
  const told = step === 2;
  const said = useMemo(() => lines.map((line) => say(state, line, frame.reader)), [lines, state, frame.reader]);
  return (
    <Window frame={frame} kicker={`${SIDE_NAME[side]}: a card`} title={`${say(state, `{${side}} [play|plays]`, frame.reader)} “${card.name}”`} rolling={!told} className="is-card">
      <div className="wr-played">
        <CardPicture cardId={cardId} />
        <div>
          <p className="wr-text">{card.text}</p>
          {step >= 1 && dice.map((d, i) => <Dice key={i} side={d.side} dice={d.dice} target={d.target} rollKey={told ? null : `${key} ${i}`} label={d.target > 0 ? `${d.target === 6 ? 'A 6 hits' : `${d.target} or more hits`}` : 'The dice are added up'} />)}
          <div className={`wr-borne${told ? '' : ' is-hidden'}`} aria-live="polite">{told && said.map((line, i) => <p key={i}>{line}</p>)}</div>
        </div>
      </div>
    </Window>
  );
};

/** The window for what is told now. */
export const Scene: React.FC<{ state: WotrState; event: StoryEvent; frame: SceneFrame }> = ({ state, event, frame }) => {
  switch (event.kind) {
    case 'round': return <RoundScene state={state} event={event} frame={frame} />;
    case 'dice': return <DiceScene state={state} event={event} frame={frame} />;
    case 'hunt': return <HuntScene key={event.id} state={state} event={event} frame={frame} />;
    case 'battle': return <BattleScene key={event.id} state={state} event={event} frame={frame} />;
    case 'card': return <CardScene key={event.id} state={state} event={event} frame={frame} />;
    default: return null;
  }
};

