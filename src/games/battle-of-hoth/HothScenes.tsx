import React, { useEffect, useMemo, useState } from 'react';
import { CombatCutsceneModal, type CombatantPanelData } from '../../hub/CombatCutsceneShell';
import { RollingCustomDie } from '../../hub/animations';
import { diceClock, firstRow, readDice, targetUnit, TUMBLE_MS, type DiceClock } from './dice';
import { getHothCardImage, getHothUnitMiniImage, HOTH_DIE_FACE_IMG, HOTH_EMBLEM_IMG, HOTH_MEDAL_IMG, HOTH_STRUCT_IMG } from './hothAssets';
import { SIDE_COLOR } from './HothBoard';
import { cardDef, fullFigures, UNIT_STATS, type DieFace, type HothState, type RollRecord, type Side, type TableNews } from './hothEngine';
import { count, newsStory, outcome, rollStory, type Reader } from './story';
import { tellMs } from './useShow';
import type { Play } from './usePlay';

const FACES: readonly DieFace[] = ['infantry', 'vehicle', 'blast', 'retreat', 'miss'];

/** Ms since these dice were thrown, in the steps that matter for them. */
export function useDiceTime(clock: DiceClock | undefined, key: string): number {
  const [at, setAt] = useState({ key, ms: 0 });
  useEffect(() => {
    if (!clock) return;
    const steps = [...new Set([...clock.told, clock.end])].filter((ms) => ms > 0);
    const timers = steps.map((ms) => window.setTimeout(() => setAt({ key, ms }), ms));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [clock, key]);
  return at.key === key ? at.ms : 0;
}

interface DiceTrayProps {
  roll: RollRecord;
  /** Without a clock the dice lie on the table, and everything is told. */
  clock?: DiceClock;
  time?: number;
  size?: number;
  picked?: ReadonlySet<number>;
  onPick?: (die: number) => void;
  /** They still fall, so nobody can pick one yet. */
  locked?: boolean;
}

/** The dice of an attack, each with what it did. */
export const DiceTray: React.FC<DiceTrayProps> = ({ roll, clock, time = Infinity, size = 58, picked, onPick, locked }) => {
  const words = readDice(roll);
  const first = firstRow(roll);
  const row = (from: number, to: number) => (
    <div className="hoth-dice" style={{ '--die': `${size}px` } as React.CSSProperties}>
      {words.slice(from, to).map((word, k) => {
        const i = from + k;
        const told = !clock || time >= clock.told[i]!;
        const falls = clock?.falls[i] ?? null;
        const die = (
          <RollingCustomDie
            value={word.face} allFaces={FACES} faceImages={HOTH_DIE_FACE_IMG} size={size} durationMs={TUMBLE_MS} delayMs={falls ?? 0}
            rollKey={falls === null ? null : `${roll.rollId} ${i}`} outcome={told ? word.outcome : 'pending'} outcomeLabel={told ? word.text : null}
            spotlight={Boolean(clock) && told && time === clock?.told[i]} dimmed={told && word.outcome === 'miss'}
          />
        );
        // The room for the word is there from the start, so that no die moves when its neighbor is told.
        const box = { className: 'hoth-die', 'data-word': word.text };
        return onPick
          ? <button key={i} type="button" {...box} aria-pressed={picked?.has(i) ?? false} aria-disabled={locked} onClick={() => { if (!locked) onPick(i); }}>{die}</button>
          : <span key={i} {...box}>{die}</span>;
      })}
    </div>
  );
  if (first >= roll.faces.length) return row(0, first);
  const second = !clock || time >= clock.told[first - 1]!;
  return (
    <>
      {row(0, first)}
      <p className="hoth-dice-note" data-on={second || undefined}>Dice that hit an AT-AT are rolled once more. Now only a blast counts.</p>
      {second ? row(first, roll.faces.length) : <div style={{ height: size + 26 }} />}
    </>
  );
};

/** The attacker picks the dice that are rolled again, or keeps them all. The room for the buttons is there from the start. */
export const RollAgain: React.FC<{ roll: RollRecord; dice: Play['dice']; clock?: DiceClock; time?: number; size?: number }> = ({ roll, dice, clock, time, size }) => {
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const ready = !clock || (time ?? 0) >= clock.end;
  const toggle = (die: number) => setPicked(new Set(picked.has(die) ? [...picked].filter((i) => i !== die) : [...picked, die]));
  return (
    <div className="hoth-again" data-ready={ready || undefined}>
      <DiceTray roll={roll} clock={clock} time={time} size={size} picked={picked} onPick={toggle} locked={!ready} />
      <p>Tap dice you do not like. <b>Let’s Finish This!</b> rolls them again, once per battle.</p>
      <div>
        <button type="button" className="hoth-btn is-main" disabled={!ready || picked.size === 0} onClick={() => dice.again([...picked])}>
          {picked.size === 0 ? 'Roll again' : `Roll ${count(picked.size, 'die', 'dice')} again`}
        </button>
        <button type="button" className="hoth-btn" disabled={!ready} onClick={() => dice.keep(false)}>Keep these dice</button>
        <button type="button" className="hoth-btn" disabled={!ready} onClick={() => dice.keep(true)}>Do not ask again this turn</button>
      </div>
    </div>
  );
};

interface SceneProps {
  /** The table after what is told here. */
  state: HothState;
  reader: Reader;
  peeking: boolean;
  onPeek: () => void;
  onDisable: () => void;
  onClose: () => void;
}

function panels(state: HothState, roll: RollRecord, reader: Reader, told: boolean): { left: CombatantPanelData; right: CombatantPanelData } {
  const by: 0 | 1 = roll.side ? (roll.side === 'rebel' ? 0 : 1) : state.active;
  const [mine, theirs] = [state.players[by], state.players[by === 0 ? 1 : 0]];
  const who = (seat: 0 | 1) => (seat === reader ? 'You' : state.players[seat].name);
  const attacker = state.units.find((u) => u.id === roll.attackerId);
  const kind = targetUnit(roll);
  const card = roll.card ? cardDef(roll.card) : null;
  const before = roll.before ?? 1;
  const after = roll.after ?? before;
  const target = state.units.find((u) => u.id === roll.targetId);
  const full = target ? fullFigures(target) : Math.max(before, kind ? UNIT_STATS[kind].figures : 1);
  return {
    left: {
      roleLabel: who(by), name: roll.attackerName, accentColor: SIDE_COLOR[mine.side], badgeText: count(firstRow(roll), 'die', 'dice'),
      imageUrl: card ? getHothCardImage(mine.side, card.id) : roll.attackerKind ? getHothUnitMiniImage(roll.attackerKind, attacker?.figures ?? UNIT_STATS[roll.attackerKind].figures) : HOTH_EMBLEM_IMG[mine.side],
    },
    right: {
      roleLabel: who(by === 0 ? 1 : 0), name: kind ? roll.targetName : roll.targetName.replace(/^the /, '').replace(/^./, (c) => c.toUpperCase()), accentColor: SIDE_COLOR[theirs.side],
      imageUrl: kind ? getHothUnitMiniImage(kind, told ? after : before) : HOTH_STRUCT_IMG[roll.targetKind === 'ion' || roll.targetName.includes('ion') ? 'ion' : 'shield'],
      hpBar: kind ? { before, after, max: Math.max(full, before), label: 'Figures' } : undefined,
      stamp: rollStory(state, roll, reader).stamp ?? undefined,
    },
  };
}

/** Dice fall, one after the other is told, and only then everybody learns what came of it. */
export const RollScene: React.FC<SceneProps & { roll: RollRecord; dice: Play['dice'] | null }> = ({ state, roll, reader, dice, peeking, onPeek, onDisable, onClose }) => {
  const clock = useMemo(() => diceClock(roll), [roll]);
  const time = useDiceTime(clock, String(roll.rollId));
  const told = time >= clock.end;
  const { kicker, title, text } = rollStory(state, roll, reader);
  const { left, right } = panels(state, roll, reader, told);
  const { hits, retreats } = roll;
  const lost = roll.lostToRetreat ?? 0;
  const by = roll.side ?? 'rebel';
  const open = Boolean(roll.open);
  const decidedHere = Boolean(dice);
  const soFar = readDice(roll).filter((die) => die.outcome === 'hit').length;
  const openText = `${soFar === 0 ? 'No hit' : count(soFar, 'hit')} so far. ${decidedHere ? 'You can roll dice again' : 'Dice may still be rolled again'}.`;
  const centerBadge = open ? undefined
    : hits > 0 ? { primary: String(hits), secondary: hits === 1 ? 'hit' : 'hits', tone: 'danger' as const }
    : lost > 0 ? { primary: String(lost), secondary: lost === 1 ? 'figure lost' : 'figures lost', tone: 'danger' as const }
    : retreats > 0 ? { primary: String(retreats), secondary: retreats === 1 ? 'hex back' : 'hexes back', tone: 'gold' as const }
    : { primary: '0', secondary: 'hits', tone: 'info' as const };
  return (
    <CombatCutsceneModal
      kicker={kicker} title={title} subtitle={open ? openText : text} accentColor={SIDE_COLOR[by]} className={`hoth-scene${!open ? '' : decidedHere ? ' is-choice' : ' is-open'}`}
      leftSide={left} rightSide={open ? { ...right, stamp: undefined, hpBar: undefined } : right} rolling={!told} stay={open && decidedHere} autoCloseMs={tellMs(open ? openText : text)}
      centerBadge={centerBadge}
      continueLabel={!open || !decidedHere ? 'Go on' : 'Look at the map'}
      peekBoard={peeking} onTogglePeek={onPeek} onDisableCutscenes={onDisable} onClose={open && decidedHere ? () => dice!.keep(false) : onClose}
    >
      {open && dice ? <RollAgain roll={roll} dice={dice} clock={clock} time={time} /> : <DiceTray roll={roll} clock={clock} time={time} />}
    </CombatCutsceneModal>
  );
};

/** Somebody has played a card, fired the ion cannon or passed: large, for everybody. */
export const NewsScene: React.FC<SceneProps & { news: TableNews }> = ({ state, news, reader, peeking, onPeek, onDisable, onClose }) => {
  const { kicker, title, text } = newsStory(state, news, reader);
  const picture = news.kind === 'ion' ? HOTH_STRUCT_IMG.ion : news.kind === 'air' ? getHothUnitMiniImage('speeder', 3) : news.card ? getHothCardImage(news.side, cardDef(news.card).id) : HOTH_EMBLEM_IMG[news.side];
  return (
    <CombatCutsceneModal
      kicker={kicker} title={title} accentColor={SIDE_COLOR[news.side]} className="hoth-scene" autoCloseMs={tellMs(`${title} ${text}`)} continueLabel="Go on"
      peekBoard={peeking} onTogglePeek={onPeek} onDisableCutscenes={onDisable} onClose={onClose}
    >
      <div className={`hoth-news is-${news.kind}`}>
        <img src={picture} alt="" />
        {text && <p>{text}</p>}
      </div>
    </CombatCutsceneModal>
  );
};

/** The medals are laid down one after the other. */
const MEDAL_MS = 480;

/** Who won, why, and what the medals were for. The map stays behind it, one tap away. */
export const HothResult: React.FC<{
  state: HothState;
  reader: Reader;
  /** It has just happened: count the medals. */
  fresh: boolean;
  onLook: () => void;
  children: React.ReactNode;
}> = ({ state, reader, fresh, onLook, children }) => {
  const end = outcome(state, reader);
  const most = Math.max(...state.players.map((p) => p.medals));
  const [shown, setShown] = useState(fresh ? 0 : most + 1);
  const told = shown > most;
  useEffect(() => {
    if (told) return;
    const timer = window.setTimeout(() => setShown(shown + 1), shown === 0 ? 700 : MEDAL_MS);
    return () => window.clearTimeout(timer);
  }, [shown, told]);
  if (!end) return null;
  return (
    <div className="hoth-result" role="dialog" aria-modal="true" aria-label={told ? end.title : 'The battle is over'} data-told={told || undefined}>
      <div>
        <h2>{told ? end.title : 'The battle is over'}</h2>
        <p className="hoth-result-why">{told ? end.reason : ' '}</p>
        <ul aria-label="Medals">
          {state.players.map((p, i) => (
            <li key={p.id} className={`is-${p.side as Side}`} data-winner={(told && state.winner === i) || undefined}>
              <img src={HOTH_EMBLEM_IMG[p.side]} alt="" />
              <b>{i === reader ? 'You' : p.name}</b>
              <div role="img" aria-label={count(p.medals, 'medal')}>
                {Array.from({ length: Math.min(shown, p.medals) }, (_, n) => <img key={n} src={HOTH_MEDAL_IMG} alt="" />)}
                {p.medals === 0 && told && <span>No medals</span>}
              </div>
              <small>{told ? end.medals[i as 0 | 1].map((g) => `${g.amount} for ${g.why}`).join(', ') : ' '}</small>
            </li>
          ))}
        </ul>
        {told && children}
        {told && <button type="button" className="hoth-link" onClick={onLook}>Look at the map</button>}
      </div>
    </div>
  );
};
