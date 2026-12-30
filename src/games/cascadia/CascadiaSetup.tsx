import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { distinctNames } from '../../hub/words';
import { ALL_ANIMALS, ANIMAL_META, CASCADIA_ASSETS } from './assets';
import { CASCADIA_SEAT_COLORS, getScoringCard } from './data';
import { CASCADIA_GUIDE } from './guide';
import { SCORING_MODES } from './tell';
import type { Animal, CascadiaPlayer, CascadiaScoringConfig, CascadiaSeatConfig, CascadiaState, ScoringVariant } from './types';

/** Not a land or an animal of the game. */
export const AI_NAMES = ['Nora', 'Theo', 'Mila'];

type Level = CascadiaPlayer['aiDifficulty'];
export const LEVELS: readonly { id: Level; label: string; text: string }[] = [
  { id: 'casual', label: 'Easy', text: 'Right for a first game.' },
  { id: 'sharp', label: 'Strong', text: 'It knows what every animal wants.' },
];

export interface SetupChoices {
  way: Way;
  name: string;
  opponents: number;
  level: Level;
  /** Everybody who shares this device. */
  people: string[];
  scoring: CascadiaScoringConfig['mode'];
  /** For goals that somebody has picked one by one. */
  cards: Record<Animal, ScoringVariant>;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), opponents: 1, level: 'casual', people: ['', ''],
  scoring: 'starterA', cards: { bear: 'A', elk: 'A', salmon: 'A', hawk: 'A', fox: 'A' }, seed: '',
});

const nameless = (i: number) => `Player ${i + 1}`;

/** Who sits at the table in a match without a room. */
export function localSeats({ way, name, opponents, level, people }: SetupChoices): CascadiaSeatConfig[] {
  const names = way === 'device'
    ? people.map((p, i) => p.trim() || nameless(i))
    : [name.trim() || 'You', ...(way === 'computer' ? AI_NAMES.slice(0, opponents) : [])];
  return distinctNames(names).map((n, i) => ({ id: `p${i}`, name: n, color: CASCADIA_SEAT_COLORS[i], isAi: way === 'computer' && i > 0, aiDifficulty: level }));
}

/** For another game with the same people. The page may have been reloaded since they typed their names. */
export function choicesOf({ players, scoringConfig: { mode, cards } }: CascadiaState): Partial<SetupChoices> {
  const computers = players.filter((p) => p.isAi);
  return {
    scoring: mode,
    ...(mode === 'custom' && { cards }),
    ...(computers.length ? { way: 'computer', opponents: computers.length, level: computers[0].aiDifficulty }
      : players.length === 1 ? { way: 'alone' }
      : { way: 'device', people: players.map((p, i) => (p.name === nameless(i) ? '' : p.name)) }),
  };
}

function Choice<T extends string | number>({ label, options, value, onPick, children }: {
  label: string; options: readonly { id: T; label: string; text?: string }[]; value: T; onPick: (id: T) => void; children?: React.ReactNode;
}) {
  const text = options.find((o) => o.id === value)?.text;
  return (
    <section className="cas-choice">
      <h2>{label}</h2>
      <div role="group" aria-label={label}>
        {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.label}</button>)}
      </div>
      {text && <p>{text}</p>}
      {children}
    </section>
  );
}

const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ id: from + i, label: String(from + i) }));

interface CascadiaSetupProps {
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

/** The first page: with whom, and with which goals. */
export const CascadiaSetup: React.FC<CascadiaSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, people, scoring, cards } = choices;
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="cas-err" role="alert">{error}</p>;
  return (
    <div className="cas-setup-root" style={{ backgroundImage: `linear-gradient(180deg, rgba(6,16,20,0.68), rgba(6,14,18,0.92)), url(${CASCADIA_ASSETS.tabletop})` }}>
      <div className="cas-setup-card">
        <header className="cas-setup-hero tc-theme" data-theme="forest">
          <img src={getScoringCard('bear', 'A').image} alt="" />
          <div>
            <h1>Cascadia</h1>
            <p>Build a land of forests and rivers, and find the right place for every animal.</p>
          </div>
          <GuideButton guide={CASCADIA_GUIDE} onRules={onRules} />
        </header>

        {!typedCode && problem}
        {unfinished}

        <WaysToPlay
          gameType="cascadia" theme="forest" ways={['friends', 'computer', 'device', 'alone']} way={way} onWay={(next) => { setTypedCode(false); onChoose({ way: next }); }}
          texts={{ alone: 'How many points can you get?' }} name={name} onName={(next) => onChoose({ name: next })}
          onOpen={onOpenRoom} onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' && (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <Choice label="How many computer players?" options={upTo(1, 3)} value={choices.opponents} onPick={(opponents) => onChoose({ opponents })} />
                <Choice label="How good is the computer?" options={LEVELS} value={choices.level} onPick={(level) => onChoose({ level })} />
              </>
            )}
            {way === 'device' && (
              <>
                <Choice label="How many of you?" options={upTo(2, 4)} value={people.length} onPick={(n) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? '') })} />
                <div className="cas-names">
                  {people.map((p, i) => <NameInput key={i} label={nameless(i)} value={p} onChange={(next) => onChoose({ people: people.map((q, j) => (j === i ? next : q)) })} />)}
                </div>
              </>
            )}
            <Choice
              label="What brings points?" options={[...SCORING_MODES, { id: 'custom', label: 'Choose yourself', text: 'Pick a goal card for every animal.' }]}
              value={scoring} onPick={(next) => onChoose({ scoring: next })}
            >
              {scoring === 'custom' && (
                <ul className="cas-own-goals">
                  {ALL_ANIMALS.map((animal) => {
                    const card = getScoringCard(animal, cards[animal]);
                    return (
                      <li key={animal}>
                        <img src={card.image} alt="" />
                        <label>
                          <b>{ANIMAL_META[animal].label}</b>
                          <select value={cards[animal]} onChange={(e) => onChoose({ cards: { ...cards, [animal]: e.target.value as ScoringVariant } })}>
                            {(['A', 'B', 'C', 'D', 'intermediate'] as const).map((v) => <option key={v} value={v}>{v === 'intermediate' ? 'Star card' : `Card ${v}`}</option>)}
                          </select>
                          <small>{card.wish}</small>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Choice>
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <details className="cas-seed">
              <summary>Replay a specific deal</summary>
              <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 8 }} />
            </details>
          </div>
        </WaysToPlay>
        {typedCode && problem}

        <button type="button" className="cas-btn cas-setup-back" onClick={onBackHome}><ArrowLeft size={17} /> All games</button>
      </div>
    </div>
  );
};
