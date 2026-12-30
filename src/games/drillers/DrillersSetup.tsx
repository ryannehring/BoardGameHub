import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bot, Play, User } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { distinctNames } from '../../hub/words';
import { DRILLERS_ASSETS } from './assets';
import { MECH_BY_ID, MECHS } from './data';
import { DiggerImg } from './DrillerArt';
import type { PlayerSetupConfig } from './engine';
import { DRILLERS_GUIDE } from './guide';
import type { DrillersState, MechId } from './types';

/** Not the name of a digger. */
export const AI_NAMES = ['Otto', 'Pearl', 'Hank'];
export const MAX_PLAYERS = 4;

/** How hard it is to beat MAYDAY: its usual points, and in how many rounds. */
const LEVELS = [
  'MAYDAY gets about 95 points in 12 rounds.',
  'MAYDAY gets about 100 points in 10 rounds.',
  'MAYDAY gets about 145 points in 10 rounds.',
  'MAYDAY gets about 120 points in only 7 rounds.',
];

export interface LocalSeat { name: string; mechId: MechId; isAI: boolean }

export interface SetupChoices {
  way: Way;
  name: string;
  mechId: MechId;
  opponents: number;
  /** Everybody who shares this device, computer players as well. */
  seats: LocalSeat[];
  /** 1 to 4 */
  level: number;
  seed: string;
}

const seatOf = (i: number): LocalSeat => ({ name: '', mechId: MECHS[i].id, isAI: false });
const nameless = (i: number) => `Player ${i + 1}`;

export const firstChoices = (): SetupChoices => ({ way: 'friends', name: savedPlayerName(), mechId: MECHS[0].id, opponents: 1, seats: [seatOf(0), seatOf(1)], level: 1, seed: '' });

/** The diggers that are left, for everybody who has not chosen one. */
export const freeDiggers = (taken: readonly MechId[]): MechId[] => MECHS.map((m) => m.id).filter((id) => !taken.includes(id));

/** Who sits at the table in a match without a room. Whoever plays alone meets MAYDAY. */
export function localPlayers({ way, name, mechId, opponents, seats }: SetupChoices): PlayerSetupConfig[] {
  const free = freeDiggers([mechId]);
  const list = way === 'device' ? seats
    : [{ name, mechId, isAI: false }, ...(way === 'computer' ? AI_NAMES.slice(0, opponents).map((n, i) => ({ name: n, mechId: free[i], isAI: true })) : [])];
  let bots = 0;
  const names = distinctNames(list.map((s, i) => s.name.trim() || (s.isAI ? AI_NAMES[bots++ % AI_NAMES.length] : way === 'device' ? nameless(i) : 'You')));
  return list.map((s, i) => ({ id: `p${i + 1}`, name: names[i], mechId: s.mechId, isAI: s.isAI }));
}

/** For another game with the same people. The page may have been reloaded since they typed their names. */
export function choicesOf({ players, settings }: DrillersState): Partial<SetupChoices> {
  const [me] = players;
  const people = players.filter((p) => !p.isAI);
  if (players.some((p) => p.isCorpBot)) return { way: 'alone', mechId: me.mechId, level: settings.soloDifficulty };
  if (people.length === 1 && people[0] === me) return { way: 'computer', mechId: me.mechId, opponents: players.length - 1 };
  return { way: 'device', seats: players.map((p, i) => ({ name: p.name === nameless(i) ? '' : p.name, mechId: p.mechId, isAI: p.isAI })) };
}

/** Four diggers, and what the chosen one can do. In a room, each of them is there only once. */
export const DiggerPicker: React.FC<{ title: string; value: MechId; taken?: readonly MechId[]; onPick: (id: MechId) => void }> = ({ title, value, taken = [], onPick }) => {
  const { name, ability } = MECH_BY_ID[value];
  return (
    <section className="pl-picks dr-picks">
      <h2>{title}</h2>
      <div role="group" aria-label={title}>
        {MECHS.map((m) => (
          <button key={m.id} type="button" aria-pressed={m.id === value} aria-label={`${m.name}: ${m.ability.text}`} disabled={taken.includes(m.id)} onClick={() => onPick(m.id)}>
            <DiggerImg mechId={m.id} size={46} />
            <span>{m.name}</span>
          </button>
        ))}
      </div>
      <p><b>{name}:</b> {ability.text}</p>
    </section>
  );
};

function Choice<T extends number>({ label, options, value, text, onPick }: { label: string; options: readonly T[]; value: T; text?: string; onPick: (n: T) => void }) {
  return (
    <section className="dr-choice">
      <h2>{label}</h2>
      <div role="group" aria-label={label}>{options.map((n) => <button key={n} type="button" aria-pressed={n === value} onClick={() => onPick(n)}>{n}</button>)}</div>
      {text && <p>{text}</p>}
    </section>
  );
}

interface DrillersSetupProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onJoin: (code: string) => Promise<unknown>;
  onStart: () => void;
  onRules: () => void;
  onBackHome: () => void;
}

/** The first page: with whom, and with which diggers. */
export const DrillersSetup: React.FC<DrillersSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, mechId, opponents, seats, level } = choices;
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="dr-error" role="alert">{error}</p>;

  const setSeat = (i: number, patch: Partial<LocalSeat>) => onChoose({ seats: seats.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  /** Whoever has this digger takes the other one instead. */
  const swap = (i: number, to: MechId) => onChoose({ seats: seats.map((s, j) => (j === i ? { ...s, mechId: to } : s.mechId === to ? { ...s, mechId: seats[i].mechId } : s)) });
  const setCount = (n: number) => onChoose({
    seats: Array.from({ length: n }, (_, i) => seats[i] ?? { ...seatOf(i), mechId: freeDiggers(seats.map((s) => s.mechId))[i - seats.length] }),
  });
  const people = seats.filter((s) => !s.isAI).length;

  return (
    <div className="dr-setup" style={{ backgroundImage: `linear-gradient(180deg, rgba(18,14,10,0.72), rgba(14,11,9,0.94)), url(${DRILLERS_ASSETS.tabletopBg})` }}>
      <div>
        <header className="tc-theme" data-theme="industrial">
          <img src={DRILLERS_ASSETS.hubCover} alt="" />
          <div>
            <h1>Drillers</h1>
            <p>Drive down the mine, dig out ore and tunnels, and get back up before your tank is empty.</p>
          </div>
          <GuideButton guide={DRILLERS_GUIDE} onRules={onRules} />
        </header>

        {!typedCode && problem}
        {unfinished}

        <WaysToPlay
          gameType="drillers" theme="industrial" ways={['friends', 'computer', 'device', 'alone']} way={way} onWay={(next) => onChoose({ way: next })}
          texts={{ alone: 'You against MAYDAY, a robot digger' }} name={name} onName={(next) => onChoose({ name: next })}
          onOpen={onOpenRoom} onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'device' ? (
              <>
                <Choice label="How many diggers?" options={[2, 3, 4]} value={seats.length} onPick={setCount} />
                <ul className="dr-seats">
                  {seats.map((s, i) => (
                    <li key={i}>
                      <div role="group" aria-label={`Who plays digger ${i + 1}?`}>
                        <button type="button" aria-pressed={!s.isAI} onClick={() => setSeat(i, { isAI: false })}><User size={17} aria-hidden="true" /> A person</button>
                        <button type="button" aria-pressed={s.isAI} disabled={!s.isAI && people === 1} onClick={() => setSeat(i, { isAI: true, name: '' })}><Bot size={17} aria-hidden="true" /> The computer</button>
                      </div>
                      {!s.isAI && <NameInput label={nameless(i)} value={s.name} onChange={(next) => setSeat(i, { name: next })} />}
                      <DiggerPicker title={s.isAI ? 'Its digger' : s.name.trim() ? `The digger of ${s.name.trim()}` : 'Your digger'} value={s.mechId} onPick={(id) => swap(i, id)} />
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <DiggerPicker title="Your digger" value={mechId} onPick={(id) => onChoose({ mechId: id })} />
                {way === 'computer' && <Choice label="How many computer players?" options={[1, 2, 3]} value={opponents} onPick={(n) => onChoose({ opponents: n })} />}
                {way === 'alone' && (
                  <>
                    <p>MAYDAY digs by rules of its own: it needs no fuel and buys nothing. After a tie, it wins.</p>
                    <Choice label="How hard?" options={[1, 2, 3, 4]} value={level} text={LEVELS[level - 1]} onPick={(n) => onChoose({ level: n })} />
                  </>
                )}
              </>
            )}
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>
        {typedCode && problem}

        <button type="button" className="dr-back" onClick={onBackHome}><ArrowLeft size={17} aria-hidden="true" /> All games</button>
      </div>
    </div>
  );
};
