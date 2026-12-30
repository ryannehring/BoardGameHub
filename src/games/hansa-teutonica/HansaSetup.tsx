import React from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { distinctNames } from '../../hub/words';
import { HANSA_ASSETS } from './assets';
import { PLAYER_COLOR_ORDER } from './data';
import { HANSA_GUIDE } from './guide';
import type { HansaSeatConfig, MapVariant } from './types';

/** Merchants of the computer. Nobody in the game has these names. */
export const COMPUTER_NAMES = ['Greta', 'Jost', 'Hedda', 'Till'];

export type MapChoice = 'auto' | MapVariant;
export const MAP_CHOICES: readonly { id: MapChoice; label: string; text: string }[] = [
  { id: 'auto', label: 'The right one', text: 'The small map for three players, the large one for four or five.' },
  { id: 'tight-3', label: 'Small', text: 'Some cities have fewer offices, so they are full sooner.' },
  { id: 'standard-4-5', label: 'Large', text: 'More offices, and more room for everybody.' },
];
export const mapFor = (choice: MapChoice): MapVariant | undefined => (choice === 'auto' ? undefined : choice);

const LEAST = 3;
const MOST = 5;

export interface SetupChoices {
  way: Way;
  name: string;
  opponents: number;
  /** Everybody who shares this device. */
  people: string[];
  map: MapChoice;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({ way: 'friends', name: savedPlayerName(), opponents: 2, people: ['', '', ''], map: 'auto', seed: '' });

/** Who sits at the table in a match without a room. The computer fills it up to three. */
export function localSeats({ way, name, opponents, people }: SetupChoices): HansaSeatConfig[] {
  const own = way === 'device' ? people.map((p, i) => p.trim() || `Player ${i + 1}`) : [name.trim() || 'You'];
  const computers = way === 'device' ? Math.max(0, LEAST - own.length) : opponents;
  return distinctNames([...own, ...COMPUTER_NAMES.slice(0, computers)]).map((n, i) => ({ name: n, ai: i >= own.length, colorId: PLAYER_COLOR_ORDER[i] }));
}

function Choice<T extends string | number>({ label, options, value, onPick }: {
  label: string; options: readonly { id: T; label: string; text?: string }[]; value: T; onPick: (id: T) => void;
}) {
  const text = options.find((o) => o.id === value)?.text;
  return (
    <section className="ht-setup-choice">
      <h2>{label}</h2>
      <div role="group" aria-label={label}>
        {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.label}</button>)}
      </div>
      {text && <p>{text}</p>}
    </section>
  );
}

const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ id: from + i, label: String(from + i) }));

interface HansaSetupProps {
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

/** The first page: with whom, and on which map. */
export const HansaSetup: React.FC<HansaSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, people } = choices;
  return (
    <div className="ht-setup" style={{ backgroundImage: `linear-gradient(180deg, rgba(20,11,8,0.7), rgba(14,8,6,0.92)), url(${HANSA_ASSETS.playmat})` }}>
      <div className="ht-setup-card">
        <header className="ht-setup-hero tc-theme" data-theme="burgundy">
          <img src={HANSA_ASSETS.cover} alt="" />
          <div>
            <h1>Hansa Teutonica</h1>
            <p>Merchants fill roads, open offices in the cities, and push each other out of the way.</p>
          </div>
          <GuideButton guide={HANSA_GUIDE} onRules={onRules} />
        </header>

        {error && <p className="ht-err" role="alert">{error}</p>}
        {unfinished}

        <WaysToPlay
          gameType="hansa-teutonica" theme="burgundy" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={onJoin} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' && (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <Choice label="How many computer players?" options={upTo(LEAST - 1, MOST - 1)} value={choices.opponents} onPick={(opponents) => onChoose({ opponents })} />
              </>
            )}
            {way === 'device' && (
              <>
                <Choice label="How many of you?" options={upTo(2, MOST)} value={people.length} onPick={(n) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? '') })} />
                {people.length < LEAST && <p>The game needs three players, so the computer plays as well.</p>}
                <div className="ht-setup-names">
                  {people.map((p, i) => <NameInput key={i} label={`Player ${i + 1}`} value={p} onChange={(next) => onChoose({ people: people.map((q, j) => (j === i ? next : q)) })} />)}
                </div>
              </>
            )}
            <Choice label="Which map?" options={MAP_CHOICES} value={choices.map} onPick={(map) => onChoose({ map })} />
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>

        <button type="button" className="ht-btn ht-setup-back" onClick={onBackHome}><ArrowLeft size={17} /> All games</button>
      </div>
    </div>
  );
};
