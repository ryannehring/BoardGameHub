import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../../hub/partyCoach';
import { SeedInputRow } from '../../../hub/SeedControls';
import { GuideButton } from '../../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../../hub/waysToPlay';
import { distinctNames } from '../../../hub/words';
import { COALITION_NAME, COALITIONS, PAMIR_ASSETS } from '../data';
import { PAMIR_GUIDE } from '../guide';
import { PAX_PAMIR_CUTOUT_ASSETS as ART } from '../paxPamirCutoutAssets';
import type { Coalition, CreateOptions, PamirState } from '../types';
import { listed } from '../words';

export const COMPUTER_NAMES = ['Nora', 'Theo', 'Mila', 'Jonas'];
export const WAKHAN_SEAT = { name: 'Wakhan', ai: true, wakhan: true };
export const WAKHAN_WORDS = 'Wakhan is the computer player of the box. She has rules and cards of her own, backs all three sides at once, and plays against one or two others.';

/** Everybody begins with another side as long as there are enough of them. */
export const sideOf = (chosen: unknown, index: number): Coalition => COALITIONS.find((side) => side === chosen) ?? COALITIONS[index % COALITIONS.length]!;

export interface Choices {
  way: Way;
  name: string;
  side: Coalition;
  /** Ordinary computer players, and with them or alone Wakhan. */
  computers: number;
  wakhan: boolean;
  /** Everybody who shares this device. */
  people: { name: string; side: Coalition }[];
  /** Two people on one device can have Wakhan as a third. */
  third: boolean;
  seed: string;
}

export const firstChoices = (): Choices => ({
  way: 'friends', name: savedPlayerName(), side: 'british', computers: 1, wakhan: false, people: [{ name: '', side: 'british' }, { name: '', side: 'russian' }], third: false, seed: '',
});

const nameless = (i: number) => `Player ${i + 1}`;

/** Who sits at the table in a match without a room. Wakhan is always the last one. */
export function localSeats({ way, name, side, computers, wakhan, people, third }: Choices): CreateOptions['players'] {
  if (way === 'device') {
    const names = distinctNames(people.map((person, i) => person.name.trim() || nameless(i)));
    return [...people.map((person, i) => ({ name: names[i]!, ai: false, loyalty: person.side })), ...(third && people.length === 2 ? [WAKHAN_SEAT] : [])];
  }
  const names = distinctNames([name.trim() || 'You', ...COMPUTER_NAMES.slice(0, computers)]);
  const first = COALITIONS.indexOf(side);
  return [...names.map((who, i) => ({ name: who, ai: i > 0, loyalty: COALITIONS[(first + i) % COALITIONS.length]! })), ...(wakhan ? [WAKHAN_SEAT] : [])];
}

/** For another game with the same people. The page may have been reloaded since they typed their names. */
export function choicesOf({ players }: PamirState): Partial<Choices> {
  const people = players.filter((person) => !person.ai || person.standIn);
  const wakhan = players.some((person) => person.wakhan);
  if (people.length > 1) return { way: 'device', third: wakhan, people: people.map(({ name, loyalty }) => ({ name: /^Player \d$/.test(name) ? '' : name, side: loyalty })) };
  return { way: 'computer', wakhan, computers: players.length - people.length - Number(wakhan) };
}

/** Which of the three sides, with its block and its color. */
export const SidePick: React.FC<{ label: string; value: Coalition; onPick: (side: Coalition) => void }> = ({ label, value, onPick }) => (
  <div className="pp-sides" role="group" aria-label={label}>
    {COALITIONS.map((side) => (
      <button key={side} type="button" aria-pressed={side === value} onClick={() => onPick(side)}><img src={ART.blocks[side]} alt="" /><b>{COALITION_NAME[side]}</b></button>
    ))}
  </div>
);

export const FIRST_SIDE = 'Which side do you back first?';
export const SIDE_NOTE = 'Any of them is fine: you can change sides later.';

/** Who plays against somebody alone at this device. */
const RIVALS = [
  ...[1, 2, 3, 4].map((n) => ({ computers: n, wakhan: false, label: n === 1 ? '1 computer' : String(n) })),
  { computers: 0, wakhan: true, label: 'Wakhan' },
  { computers: 1, wakhan: true, label: 'Wakhan and 1 more' },
];

interface FirstPageProps {
  choices: Choices;
  onChoose: (patch: Partial<Choices>) => void;
  error: string | null;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onJoin: (code: string) => Promise<unknown>;
  onStart: () => void;
  onRules: () => void;
  onBackHome: () => void;
}

/** The first page: with whom, and for which side. */
export const FirstPage: React.FC<FirstPageProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, side, computers, wakhan, people, third } = choices;
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="pp-problem" role="alert">{error}</p>;
  const setPerson = (i: number, patch: Partial<Choices['people'][number]>) => onChoose({ people: people.map((person, j) => (j === i ? { ...person, ...patch } : person)) });
  const setMany = (n: number) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? { name: '', side: sideOf(null, i) }) });
  return (
    <div className="pp-first">
      <div>
        <header className="tc-theme" data-theme="burgundy">
          <img src={PAMIR_ASSETS.cover} alt="" />
          <div>
            <h1>Pax Pamir</h1>
            <p>Afghanistan, 200 years ago. Back the right side at the right time, and change it before it falls.</p>
          </div>
          <GuideButton guide={PAMIR_GUIDE} onRules={onRules} />
        </header>

        {!typedCode && problem}
        {unfinished}

        <WaysToPlay
          gameType="pax-pamir" theme="burgundy" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' ? (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <section className="pp-choice">
                  <h2>Who plays against you?</h2>
                  <div role="group" aria-label="Who plays against you?">
                    {RIVALS.map((rival) => (
                      <button key={rival.label} type="button" aria-pressed={rival.computers === computers && rival.wakhan === wakhan} onClick={() => onChoose({ computers: rival.computers, wakhan: rival.wakhan })}>{rival.label}</button>
                    ))}
                  </div>
                  <p>{wakhan ? WAKHAN_WORDS : `${listed(COMPUTER_NAMES.slice(0, computers))} ${computers === 1 ? 'is an ordinary player with the same rules as you.' : 'are ordinary players with the same rules as you.'}`}</p>
                </section>
                <section className="pp-choice">
                  <h2>{FIRST_SIDE}</h2>
                  <SidePick label={FIRST_SIDE} value={side} onPick={(next) => onChoose({ side: next })} />
                  <p>{SIDE_NOTE}</p>
                </section>
              </>
            ) : (
              <>
                <section className="pp-choice">
                  <h2>How many of you?</h2>
                  <div role="group" aria-label="How many of you?">
                    {[2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={n === people.length} onClick={() => setMany(n)}>{n}</button>)}
                  </div>
                </section>
                <section className="pp-choice">
                  <h2>Names, and the side each of you backs first</h2>
                  {people.map((person, i) => (
                    <div key={i} className="pp-person">
                      <NameInput label={nameless(i)} value={person.name} onChange={(next) => setPerson(i, { name: next })} />
                      <SidePick label={`The side of ${person.name || nameless(i)}`} value={person.side} onPick={(next) => setPerson(i, { side: next })} />
                    </div>
                  ))}
                  <p>{SIDE_NOTE} Two of you can also back the same one.</p>
                </section>
                {people.length === 2 && (
                  <section className="pp-choice">
                    <h2>Does Wakhan play as a third?</h2>
                    <div role="group" aria-label="Does Wakhan play as a third?">
                      {[false, true].map((yes) => <button key={String(yes)} type="button" aria-pressed={third === yes} onClick={() => onChoose({ third: yes })}>{yes ? 'Yes' : 'No'}</button>)}
                    </div>
                    <p>{WAKHAN_WORDS}</p>
                  </section>
                )}
              </>
            )}
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>
        {typedCode && problem}

        <button type="button" className="pp-btn pp-home" onClick={onBackHome}><ArrowLeft size={17} /> All games</button>
      </div>
    </div>
  );
};
