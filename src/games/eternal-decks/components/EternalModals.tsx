import React from 'react';
import { Check, X } from 'lucide-react';
import { TableDialog } from '../../../hub/TableDialog';
import { COLOR_HEX, curseShort, ED_ASSETS, ETERNAL_BY_ID, PLAYER_COLORS, ROW_IDS } from '../data';
import { discProblem, revivedSlots, stageOf, type RevivedSlot } from '../engine';
import { stageRules } from '../EternalHelpCard';
import { eternalName } from '../StagePanels';
import { goalCount, goalRows, goalText, laneName, logText } from '../tell';
import type { EternalId, EternalState, Signal } from '../types';
import { THEME } from '../viewHelpers';
import { WoodblockCard } from './EternalCardVisuals';

/** A page over the table. */
export const Sheet = ({ title, close = 'Back to the table', onClose, children }: { title: string; close?: string; onClose: () => void; children: React.ReactNode }) => (
  <div className="tc-theme" data-theme={THEME}>
    <TableDialog label={title} onDismiss={onClose} maxWidth={620} className="bgh-dialog tc-dialog ed-sheet">
      <header>
        <h2>{title}</h2>
        <button type="button" className="tc-close" aria-label={`Close: ${title}`} onClick={onClose}><X size={22} /></button>
      </header>
      <div className="ed-help">{children}</div>
      <footer><button type="button" className="is-go" onClick={onClose}>{close}</button></footer>
    </TableDialog>
  </div>
);

/** `stage` is what the later stages add to the table. */
export function GoalSheet({ state, stage, onClose }: { state: EternalState; stage: React.ReactNode; onClose: () => void }) {
  const rows = goalRows(state);
  const { what, now } = goalCount(state);
  const stars = what === 'Stars';
  return (
    <Sheet title={!stars ? 'Your goal: 4 Keys' : rows.length > 4 ? `Your goal: light 4 of these ${rows.length}` : 'Your goal: light these 4 Stars'} onClose={onClose}>
      {!stars && (
        <>
          <p className="ed-help-lead">{goalText(state)}</p>
          <div className="ed-goal-keys" role="img" aria-label={`${now} of 4 Keys`}>
            {PLAYER_COLORS.map((color, i) => <img key={color} src={ED_ASSETS.tokens.key(color)} alt="" data-done={i < now || undefined} />)}
          </div>
          {stage}
          <ul className="ed-rules">{stageRules(stageOf(state), state.mode === 'advanced').map((line) => <li key={line}>{line}</li>)}</ul>
          <h4>Stars help you on the way</h4>
        </>
      )}
      <ul className="ed-goal">
        {rows.map((row) => (
          <li key={row.id} data-done={row.done || undefined}>
            <img src={ED_ASSETS.tokens.star} alt="" />
            <span>{row.text}</span>
            <b>{row.progress}{row.done && <Check size={17} aria-hidden="true" />}</b>
          </li>
        ))}
      </ul>
      {stars && <img className="ed-goal-board" src={ED_ASSETS.board} alt="The board of the game, with a place for each Star" />}
    </Sheet>
  );
}

export function DiscSheet({ state, seat, onDisc, onClose }: { state: EternalState; seat: number; onDisc: (slot: 0 | 1, at: Signal) => void; onClose: () => void }) {
  const player = state.players[seat]!;
  const places: [Signal, string][] = [...ROW_IDS.filter((row) => !state.rows[row].closed).map((row): [Signal, string] => [row, laneName(state, row)]), ['river', 'River'], [null, 'Nowhere']];
  return (
    <Sheet title="Point with a disc" close="Done" onClose={onClose}>
      <p className="ed-help-lead"><b>Never say your numbers. Point instead.</b> Put a disc where you have something good, and everybody sees it. It stays there until you move it.</p>
      {([0, 1] as const).map((slot) => {
        const name = slot ? 'Second disc' : 'First disc';
        const problem = discProblem(state, slot);
        return (
          <div key={slot} className="ed-disc-row" role="group" aria-label={name}>
            <span><img src={ED_ASSETS.tokens.disc[player.color]} alt="" /> {name}</span>
            {problem ? <p>{problem}.</p> : places.map(([at, label]) => (
              <button key={label} type="button" aria-pressed={player.discs[slot] === at} onClick={() => onDisc(slot, at)}>{label}</button>
            ))}
          </div>
        );
      })}
    </Sheet>
  );
}

export const LogSheet = ({ state, me, onClose }: { state: EternalState; me: number | null; onClose: () => void }) => (
  <Sheet title="What happened so far" onClose={onClose}>
    <ol className="ed-log">
      {state.log.map((line, i) => (
        <li key={i} style={typeof line === 'string' || line.seat === null ? undefined : { borderColor: COLOR_HEX[state.players[line.seat]!.color] }}>{logText(line, me)}</li>
      ))}
    </ol>
  </Sheet>
);

export const PileSheet = ({ state, onClose }: { state: EternalState; onClose: () => void }) => (
  <Sheet title="Used cards" onClose={onClose}>
    <p className="ed-help-lead">{state.discard.length ? 'They are out of the match, unless a power card brings one back. The newest one comes first.' : 'No card is used up yet.'}</p>
    <div className="ed-help-deck">{[...state.discard].reverse().map((card) => <WoodblockCard key={card.id} card={card} />)}</div>
  </Sheet>
);

/** Every Eternal that is awake: first the curses that work for this seat, then help, then the sealed ones. */
export function AwakeList({ state, seat, onOpen }: { state: EternalState; seat: number; onOpen: (id: EternalId) => void }) {
  const works = ({ slot, owner }: RevivedSlot) => !slot.jewel && (owner === null || owner === seat);
  const rank = (entry: RevivedSlot) => (!works(entry) ? 2 : ETERNAL_BY_ID[entry.slot.eternal].power ? 1 : 0);
  const slots = revivedSlots(state).sort((a, b) => rank(a) - rank(b));
  if (!slots.length) return <p className="ed-awake-none">Nobody is awake yet. A full lane wakes an Eternal.</p>;
  return (
    <div className="ed-awake" data-many={slots.filter(works).length > 3 || undefined}>
      {slots.map((entry) => {
        const et = ETERNAL_BY_ID[entry.slot.eternal];
        const on = works(entry);
        return (
          <button key={entry.ref} type="button" data-tone={!on ? undefined : et.power ? 'help' : 'curse'} onClick={() => onOpen(et.id)}>
            <img src={ED_ASSETS.eternal(et.id)} alt="" />
            {on
              ? <span><b>{et.power ? eternalName(state, entry) : curseShort(et)}</b><small>{et.power ? et.curse : <>{eternalName(state, entry)}<i>: {et.curse[0]!.toLowerCase()}{et.curse.slice(1)}</i></>}<i>.</i></small></span>
              : <span>{eternalName(state, entry)}{entry.slot.jewel && <img src={ED_ASSETS.tokens.jewel} alt="sealed" />}</span>}
          </button>
        );
      })}
    </div>
  );
}
