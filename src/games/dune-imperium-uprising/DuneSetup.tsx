import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { DIU_ASSETS } from './assets';
import { DUNE_GUIDE, DUNE_TEAM_GUIDE } from './guide';
import { EASY, chairsFor, leadersFor, placeOf, type Chair, type Wish } from './seating';
import type { LeaderId } from './six/types';
import { LeaderText } from './table/dialogs';
import { Portrait } from './table/Portrait';
import { SHORT_NAMES, TEAM_NAMES, book, colorOf, type AnyState, type Mode, type Seat } from './table/facts';

export const CONTRACT_TEXT = { off: 'Right for a first game.', on: 'Small tasks with a reward for whoever does them, eight more cards, and Shaddam as a leader.' };
const PLAYERS = [
  { id: 2, label: '2', text: 'A duel. The printed game adds a third player who follows a deck of cards. We leave that one out.' },
  { id: 3, label: '3', text: 'Everybody plays for themselves. Good for a first game.' },
  { id: 4, label: '4', text: 'Everybody plays for themselves, and the board gets crowded.' },
  { id: 6, label: '6 in two teams', text: 'Three against three on a larger board. Two Commanders lead the teams. Better when you know the game.' },
];

interface Sitter { name: string; computer: boolean; leader?: LeaderId }
export interface SetupChoices {
  way: Way;
  name: string;
  players: number;
  leader: LeaderId;
  contracts: boolean;
  /** Everybody who shares this device, by seat. */
  people: Sitter[];
  seed: string;
}

const nobody = (): Sitter => ({ name: '', computer: false });
export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), players: 3, leader: EASY[0]!, contracts: false, people: Array.from({ length: 6 }, nobody), seed: '',
});
export const modeOf = (players: number): Mode => (players === 6 ? 'six' : 'std');

/** Who sits at the table in a match on this device. */
export function localChairs({ way, name, players, leader, contracts, people }: SetupChoices): Chair[] {
  const mode = modeOf(players);
  const wishes: Wish[] = way === 'computer'
    ? [{ name: name.trim() || 'You', human: true, leader, place: placeOf(leader) }, ...Array.from({ length: players - 1 }, () => ({ name: '', human: false }))]
    : people.slice(0, players).map((p, i) => ({ name: p.name, human: !p.computer, leader: p.leader, place: i }));
  return chairsFor(mode, contracts, wishes);
}

/** For another game with the same people. The page may have been reloaded since they typed their names. */
export function choicesOf(s: AnyState): Partial<SetupChoices> {
  const people = s.players.filter((p) => p.human);
  const same = { players: s.players.length, contracts: s.mode === 'std' && s.choam };
  if (people.length === 1) return { ...same, way: 'computer', leader: people[0]!.leader };
  return {
    ...same, way: 'device',
    people: Array.from({ length: 6 }, (_, i) => {
      const p = s.players[i];
      return p ? { name: p.human && !/^Player \d$/.test(p.name) ? p.name : '', computer: !p.human, leader: p.leader } : nobody();
    }),
  };
}

function Choice<T extends string | number>({ label, options, value, onPick }: { label: string; options: readonly { id: T; label: string; text: string }[]; value: T; onPick: (id: T) => void }) {
  return (
    <section className="dsx-choice">
      <h2>{label}</h2>
      <div role="group" aria-label={label}>
        {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.label}</button>)}
      </div>
      <p>{options.find((o) => o.id === value)?.text}</p>
    </section>
  );
}

/** What a place in the game of two teams means. */
export const placeName = (seat: Seat): string => (seat === 0 ? 'Muad’Dib, Commander' : seat === 3 ? 'Shaddam, Commander' : 'Ally');
export const TEAM_PLACES: { team: keyof typeof TEAM_NAMES; seats: Seat[] }[] = [{ team: 'muaddib', seats: [0, 2, 4] }, { team: 'shaddam', seats: [3, 5, 1] }];
export const placeText = (commander: boolean): string => (commander
  ? 'A Commander has no troops. Each of their turns helps one of the two Allies.'
  : 'An Ally has troops and Influence, and is easier in a first game.');

const leads = (id: LeaderId) => id === 'muaddib' || id === 'shaddam';
const easy = (mode: Mode, id: LeaderId) => EASY.includes(id) && !(mode === 'six' && leads(id));

/** The chosen leader and what they can do. The others come on request, so that nobody has to compare eight of them first. */
export const LeaderPicker: React.FC<{ mode: Mode; leaders: readonly LeaderId[]; value: LeaderId; taken?: Partial<Record<LeaderId, string>>; note?: string; onPick: (id: LeaderId) => void }> = ({
  mode, leaders, value, taken = {}, note, onPick,
}) => {
  const [open, setOpen] = useState(false);
  const { name, house } = book(mode).LEADERS[value];
  const choice = leaders.length > 1;
  if (open && choice) {
    return (
      <section className="dsx-pick">
        <h2>Choose your leader</h2>
        <div role="group" aria-label="Choose your leader">
          {leaders.map((id) => (
            <button key={id} type="button" aria-pressed={id === value} disabled={Boolean(taken[id])} onClick={() => { onPick(id); setOpen(false); }}>
              <Portrait id={id} ratio={1.2} />
              <b>{SHORT_NAMES[id]}</b>
              {taken[id] ? <small>{taken[id]}</small> : easy(mode, id) && <small>Easy to play</small>}
            </button>
          ))}
        </div>
      </section>
    );
  }
  return (
    <section className="dsx-pick">
      <h2>Your leader</h2>
      <div className="dsx-pick-text">
        <Portrait id={value} ratio={0.9} />
        <div>
          <h3>{name}<small>{choice && easy(mode, value) ? 'Easy to play' : house}</small></h3>
          {note && <p>{note}</p>}
          <LeaderText mode={mode} id={value} />
        </div>
        {choice && <button type="button" className="dsx-btn" onClick={() => setOpen(true)}>Choose another leader</button>}
      </div>
    </section>
  );
};

/** Several people at one device: a name, a leader, or the computer for every seat. */
const Sitters: React.FC<{ choices: SetupChoices; onChoose: (patch: Partial<SetupChoices>) => void }> = ({ choices, onChoose }) => {
  const { players, people, contracts } = choices;
  const mode = modeOf(players);
  const chairs = localChairs(choices);
  const change = (seat: Seat, patch: Partial<Sitter>) => onChoose({ people: people.map((p, i) => (i === seat ? { ...p, ...patch } : p)) });
  const pick = (seat: Seat, leader: LeaderId) => {
    const before = chairs[seat]!.leader;
    // Whoever had this leader gets the other one.
    onChoose({ people: people.map((p, i) => (i === seat ? { ...p, leader } : chairs[i]?.leader === leader ? { ...p, leader: before } : p)) });
  };
  const row = (seat: Seat) => {
    const p = people[seat]!;
    const { leader } = chairs[seat]!;
    const options = leadersFor(mode, contracts, seat);
    const title = mode === 'six' ? placeName(seat) : `Player ${seat + 1}`;
    return (
      <li key={seat} style={{ ['--seat' as string]: colorOf(mode, seat) }}>
        <Portrait id={leader} ratio={0.8} />
        <div>
          <span><b>{title}</b><button type="button" aria-pressed={p.computer} onClick={() => change(seat, { computer: !p.computer })}>Computer</button></span>
          {!p.computer && <input type="text" maxLength={14} autoComplete="off" enterKeyHint="done" aria-label={`Name of ${title}`} placeholder={`Player ${seat + 1}`} value={p.name} onChange={(e) => change(seat, { name: e.target.value })} />}
          {options.length > 1 && (
            <select aria-label={`Leader of ${title}`} value={leader} onChange={(e) => pick(seat, e.target.value as LeaderId)}>
              {options.map((l) => <option key={l} value={l}>{book(mode).LEADERS[l].name}{easy(mode, l) ? ' (easy)' : ''}</option>)}
            </select>
          )}
        </div>
      </li>
    );
  };
  return mode === 'six'
    ? <>{TEAM_PLACES.map(({ team, seats }) => <section key={team} className="dsx-sitters"><h2>{TEAM_NAMES[team]}</h2><ul>{seats.map(row)}</ul></section>)}<p className="dsx-hint">{placeText(true)} {placeText(false)}</p></>
    : <section className="dsx-sitters"><h2>Who plays?</h2><ul>{chairs.map((_, seat) => row(seat))}</ul></section>;
};

interface DuneSetupProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onJoin: (code: string) => Promise<unknown>;
  onStart: () => void;
  onRules: () => void;
  onLegacy: () => void;
  onBackHome: () => void;
}

/** The first page: with whom, how many, and which leader. */
export const DuneSetup: React.FC<DuneSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onLegacy, onBackHome }) => {
  const { way, name, players, leader, contracts, people } = choices;
  const mode = modeOf(players);
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="dsx-err" role="alert">{error}</p>;
  // In the game of two teams everybody can be chosen, and the leader says which place it is.
  const leaders = leadersFor('std', mode === 'six' || contracts, 0);
  const mine = leaders.includes(leader) ? leader : EASY[0]!;
  const everybodyIsComputer = way === 'device' && people.slice(0, players).every((p) => p.computer);
  return (
    <div className="dsx-setup" style={{ backgroundImage: `linear-gradient(#0c0805b3, #0c0805e6), url(${DIU_ASSETS.tabletopBg})` }}>
      <div className="dsx-setup-box">
        <header className="tc-theme" data-theme="industrial">
          <img src={DIU_ASSETS.hubCover} alt="" />
          <div>
            <h1>Dune: Imperium – Uprising</h1>
            <p>Send your Agents, win the fight for the prize of the round, and be the first with 10 points.</p>
          </div>
          <GuideButton guide={mode === 'six' && way !== 'friends' ? DUNE_TEAM_GUIDE : DUNE_GUIDE} onRules={onRules} />
        </header>

        {!typedCode && problem}
        {unfinished}

        <WaysToPlay
          gameType="dune-imperium-uprising" theme="industrial" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' && <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />}
            <div className="dsx-choices">
              <Choice label={way === 'computer' ? 'How many players, with you?' : 'How many players?'} options={PLAYERS} value={players} onPick={(n) => onChoose({ players: n })} />
              {mode === 'std' && (
                <Choice
                  label="With contracts?" options={[{ id: 'off', label: 'No', text: CONTRACT_TEXT.off }, { id: 'on', label: 'Yes', text: CONTRACT_TEXT.on }]}
                  value={contracts ? 'on' : 'off'} onPick={(id) => onChoose({ contracts: id === 'on' })}
                />
              )}
            </div>
            {way === 'computer'
              ? <LeaderPicker mode={mode} leaders={leaders} value={mine} note={mode === 'six' ? placeText(leads(mine)) : undefined} onPick={(id) => onChoose({ leader: id })} />
              : <Sitters choices={choices} onChoose={onChoose} />}
            <button type="button" className="wp-go" disabled={everybodyIsComputer} onClick={onStart}><Play size={19} aria-hidden="true" /> {everybodyIsComputer ? 'Somebody has to play' : 'Start the game'}</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
            <button type="button" className="dsx-legacy" onClick={onLegacy}>Play the earlier version of this game</button>
          </div>
        </WaysToPlay>
        {typedCode && problem}

        <button type="button" className="dsx-btn dsx-back" onClick={onBackHome}><ArrowLeft size={17} /> All games</button>
      </div>
    </div>
  );
};
