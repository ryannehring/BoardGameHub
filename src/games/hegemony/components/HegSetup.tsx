import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../../hub/partyCoach';
import { SeedInputRow } from '../../../hub/SeedControls';
import { GuideButton } from '../../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../../hub/waysToPlay';
import { CLASSES_IN_PLAY, HEGEMONY_ASSETS, ROLE_META } from '../data';
import { createHegemonyGame, type CreateHegemonyOptions } from '../engine';
import { HEGEMONY_GUIDE } from '../guide';
import { isComputer } from '../tell';
import type { HegemonyState, RoleId } from '../types';
import { colorVar, ROLE_PICTURE } from './HegParts';

type Count = CreateHegemonyOptions['playerCount'];

const COUNTS: ReadonlyArray<{ n: Count; text: string }> = [
  { n: 2, text: 'The Working Class and the Capitalists. The quickest way to learn the game.' },
  { n: 3, text: 'The Middle Class with its small shops joins them.' },
  { n: 4, text: 'The whole country, with the State and its events.' },
];

export interface SetupChoices {
  way: Way;
  name: string;
  /** Against the computer: how many classes there are, and which one is yours. */
  count: Count;
  role: RoleId;
  /** On one device: how many people, and who leads which class. */
  sharing: Count;
  names: Partial<Record<RoleId, string>>;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({ way: 'friends', name: savedPlayerName(), count: 2, role: 'working', sharing: 2, names: {}, seed: '' });

export function localGame({ way, name, count, role, sharing, names }: SetupChoices, seed: number): HegemonyState {
  const playerCount = way === 'device' ? sharing : count;
  const seats: CreateHegemonyOptions['seats'] = Object.fromEntries(CLASSES_IN_PLAY[playerCount].map((r) => [
    r, way === 'device' ? { name: names[r] ?? '', isAi: false } : { name: r === role ? name.trim() || 'You' : '', isAi: r !== role },
  ]));
  return createHegemonyGame({ playerCount, seats, seed });
}

/** For another game with the same people. The page may have been reloaded since they typed their names. */
export function choicesOf(state: HegemonyState): Partial<SetupChoices> {
  const people = state.turnOrder.filter((r) => !isComputer(state, r));
  const { playerCount, players } = state;
  return people.length === playerCount
    ? { way: 'device', sharing: playerCount, names: Object.fromEntries(people.map((r) => [r, players[r].name === `The ${ROLE_META[r].name.replace(/^The /, '')}` ? '' : players[r].name])) }
    : { way: 'computer', count: playerCount, role: people[0] ?? 'working' };
}

/** The four classes, with what each of them wants. */
export const ClassCards: React.FC<{
  /** How many classes are in the game. */
  count: number;
  value: RoleId | null;
  /** Who has taken a class already. */
  owner?: (role: RoleId) => string | undefined;
  onPick: (role: RoleId) => void;
}> = ({ count, value, owner, onPick }) => (
  <div className="heg-classes" role="group" aria-label="Which class do you lead?">
    {CLASSES_IN_PLAY[4].map((role, i) => {
      const { name, about, color } = ROLE_META[role];
      const taken = owner?.(role);
      const from = COUNTS.find(({ n }) => CLASSES_IN_PLAY[n].includes(role))!.n;
      return (
        <button key={role} type="button" aria-pressed={role === value} disabled={Boolean(taken) || count < from} style={colorVar(color)} onClick={() => onPick(role)}>
          <img src={ROLE_PICTURE[role]} alt="" />
          <span>
            <strong>{name}</strong>
            <small>{about}</small>
            {taken ? <em>{taken} has it</em> : count < from ? <em>Only with {from === 4 ? 'four' : 'three or four'} classes</em> : i === 0 && <em>Good for a first game</em>}
          </span>
        </button>
      );
    })}
  </div>
);

const HowMany: React.FC<{ label: string; value: Count; onPick: (n: Count) => void }> = ({ label, value, onPick }) => (
  <section className="heg-choice">
    <h2>{label}</h2>
    <div role="group" aria-label={label}>
      {COUNTS.map(({ n }) => <button key={n} type="button" aria-pressed={n === value} onClick={() => onPick(n)}>{n}</button>)}
    </div>
    <p>{COUNTS.find(({ n }) => n === value)!.text}</p>
  </section>
);

interface HegSetupProps {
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

/** The first page: with whom, and who leads which class. */
export const HegSetup: React.FC<HegSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, count, role, sharing, names } = choices;
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="heg-err" role="alert">{error}</p>;
  const pickCount = (n: Count) => onChoose({ count: n, ...(!CLASSES_IN_PLAY[n].includes(role) && { role: 'working' }) });
  return (
    <div className="heg-setup">
      <div>
        <header className="heg-setup-top tc-theme">
          <img src={HEGEMONY_ASSETS.cover} alt="" />
          <div>
            <h1>Hegemony</h1>
            <p>One country, four classes. Work, trade and vote on the laws, and lead your class to victory.</p>
          </div>
          <GuideButton guide={HEGEMONY_GUIDE} onRules={onRules} />
        </header>

        {!typedCode && problem}
        {unfinished}

        <WaysToPlay
          gameType="hegemony" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })} name={name} onName={(next) => onChoose({ name: next })}
          onOpen={onOpenRoom} onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' ? (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <HowMany label="How many classes?" value={count} onPick={pickCount} />
                <section className="heg-choice"><h2>Which one do you lead?</h2><ClassCards count={count} value={role} onPick={(next) => onChoose({ role: next })} /></section>
              </>
            ) : (
              <>
                <HowMany label="How many of you?" value={sharing} onPick={(n) => onChoose({ sharing: n })} />
                <section className="heg-choice">
                  <h2>Who leads which class?</h2>
                  {CLASSES_IN_PLAY[sharing].map((r) => (
                    <div key={r} className="heg-who" style={colorVar(ROLE_META[r].color)}>
                      <img src={ROLE_PICTURE[r]} alt="" />
                      <div>
                        <NameInput label={ROLE_META[r].name} value={names[r] ?? ''} onChange={(next) => onChoose({ names: { ...names, [r]: next } })} />
                        <small>{ROLE_META[r].about}</small>
                      </div>
                    </div>
                  ))}
                </section>
              </>
            )}
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>
        {typedCode && problem}

        <button type="button" className="heg-btn" onClick={onBackHome}><ArrowLeft size={17} aria-hidden="true" /> All games</button>
      </div>
    </div>
  );
};
