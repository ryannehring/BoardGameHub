import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { distinctNames } from '../../hub/words';
import { FS_ASSETS, FS_SEAT_COLORS } from './assets';
import { FOREST_GUIDE } from './guide';
import type { ForestExpansions, ForestPlayer, ForestSeatConfig, ForestShuffleState } from './types';

export const AI_NAMES = ['Otto', 'Ida', 'Paul', 'Emma'];

type Level = ForestPlayer['aiDifficulty'];
export const LEVELS: readonly { id: Level; label: string; text: string }[] = [
  { id: 'casual', label: 'Easy', text: 'Right for a first game.' },
  { id: 'sharp', label: 'Strong', text: 'It knows every card, and plans ahead.' },
];

export type MoreCards = 'none' | 'alpine' | 'woodland' | 'both';
export const MORE_CARDS: readonly { id: MoreCards; label: string; text: string }[] = [
  { id: 'none', label: 'None', text: 'The game as it is. Right for a first game.' },
  { id: 'alpine', label: 'The Alps', text: '36 more cards: animals from the mountains, and two new trees.' },
  { id: 'woodland', label: 'Woodland edge', text: '36 more cards: shrubs that bring you cards, and new animals around them.' },
  { id: 'both', label: 'Both', text: 'All 72 more cards, for people who know the game well.' },
];

export type Caves = 'same' | 'special';
export const CAVES: readonly { id: Caves; label: string; text: string }[] = [
  { id: 'same', label: 'All the same', text: 'Every card in your cave is 1 point.' },
  { id: 'special', label: 'Special caves', text: 'Everybody gets a cave with a rule of its own.' },
];

export const expansionsOf = (more: MoreCards, caves: Caves): ForestExpansions => ({
  alpine: more === 'alpine' || more === 'both', woodland: more === 'woodland' || more === 'both', collectorsCaves: caves === 'special',
});

export interface SetupChoices {
  way: Way;
  name: string;
  opponents: number;
  level: Level;
  /** Everybody who shares this device. */
  people: string[];
  more: MoreCards;
  caves: Caves;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), opponents: 1, level: 'casual', people: ['', ''], more: 'none', caves: 'same', seed: '',
});

const nameless = (i: number) => `Player ${i + 1}`;

/** Who sits at the table in a match without a room. */
export function localSeats({ way, name, opponents, level, people }: SetupChoices): ForestSeatConfig[] {
  const names = way === 'device' ? people.map((p, i) => p.trim() || nameless(i)) : [name.trim() || 'You', ...AI_NAMES.slice(0, opponents)];
  return distinctNames(names).map((n, i) => ({ id: `p${i}`, name: n, color: FS_SEAT_COLORS[i], isAi: way !== 'device' && i > 0, aiDifficulty: level }));
}

/** For another game with the same people. The page may have been reloaded since they typed their names. */
export function choicesOf({ players, expansions: { alpine, woodland, collectorsCaves } }: ForestShuffleState): Partial<SetupChoices> {
  const computers = players.filter((p) => p.isAi);
  return {
    more: alpine && woodland ? 'both' : alpine ? 'alpine' : woodland ? 'woodland' : 'none',
    caves: collectorsCaves ? 'special' : 'same',
    ...(computers.length > 0 ? { way: 'computer', opponents: computers.length, level: computers[0].aiDifficulty }
      : { way: 'device', people: players.map((p, i) => (p.name === nameless(i) ? '' : p.name)) }),
  };
}

function Choice<T extends string | number>({ label, options, value, onPick }: {
  label: string; options: readonly { id: T; label: string; text?: string }[]; value: T; onPick: (id: T) => void;
}) {
  const text = options.find((o) => o.id === value)?.text;
  return (
    <section className="fs-choice">
      <h2>{label}</h2>
      <div role="group" aria-label={label}>
        {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.label}</button>)}
      </div>
      {text && <p>{text}</p>}
    </section>
  );
}

const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ id: from + i, label: String(from + i) }));

interface ForestShuffleSetupProps {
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

/** The first page: with whom, and with which cards. */
export const ForestShuffleSetup: React.FC<ForestShuffleSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, people } = choices;
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="fs-problem" role="alert">{error}</p>;
  return (
    <div className="fs-setup" style={{ backgroundImage: `linear-gradient(180deg, rgba(8, 18, 10, .5), rgba(8, 16, 10, .85)), url(${FS_ASSETS.tabletop})` }}>
      <div>
        <header className="fs-hero tc-theme" data-theme="forest">
          <img src={FS_ASSETS.cover} alt="" />
          <div>
            <h1>Forest Shuffle</h1>
            <p>Plant trees, and make them a home for deer, owls, butterflies and mushrooms.</p>
          </div>
          <GuideButton guide={FOREST_GUIDE} onRules={onRules} />
        </header>

        {!typedCode && problem}
        {unfinished}

        <WaysToPlay
          gameType="forest-shuffle" theme="forest" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' && (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <Choice label="How many computer players?" options={upTo(1, 4)} value={choices.opponents} onPick={(opponents) => onChoose({ opponents })} />
                <Choice label="How good is the computer?" options={LEVELS} value={choices.level} onPick={(level) => onChoose({ level })} />
              </>
            )}
            {way === 'device' && (
              <>
                <Choice label="How many of you?" options={upTo(2, 5)} value={people.length} onPick={(n) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? '') })} />
                <div className="fs-names">
                  {people.map((p, i) => <NameInput key={i} label={nameless(i)} value={p} onChange={(next) => onChoose({ people: people.map((q, j) => (j === i ? next : q)) })} />)}
                </div>
              </>
            )}
            <Choice label="More cards?" options={MORE_CARDS} value={choices.more} onPick={(more) => onChoose({ more })} />
            <Choice label="Which caves?" options={CAVES} value={choices.caves} onPick={(caves) => onChoose({ caves })} />
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>
        {typedCode && problem}

        <button type="button" className="fs-btn" onClick={onBackHome}><ArrowLeft size={17} /> All games</button>
      </div>
    </div>
  );
};
