import React from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../../hub/partyCoach';
import { SeedInputRow } from '../../../hub/SeedControls';
import { GuideButton } from '../../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../../hub/waysToPlay';
import { distinctNames } from '../../../hub/words';
import { PUERTO_RICO_GUIDE } from '../guide';

export const AI_NAMES = ['Carmen', 'Diego', 'Luisa', 'Pablo'];

export interface SetupChoices {
  way: Way;
  name: string;
  /** Computer players in a match against the computer. */
  opponents: number;
  /** Everybody who shares this device, and computer players who join them. */
  people: string[];
  helpers: number;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({ way: 'friends', name: savedPlayerName(), opponents: 2, people: ['', '', ''], helpers: 0, seed: '' });

/** Who sits at the table in a match without a room. */
export function localSeats({ way, name, opponents, people, helpers }: SetupChoices): { name: string; isAi: boolean }[] {
  const persons = way === 'device' ? people.map((p, i) => p.trim() || `Player ${i + 1}`) : [name.trim() || 'You'];
  const computers = AI_NAMES.slice(0, way === 'device' ? Math.min(helpers, 5 - people.length) : opponents);
  return distinctNames([...persons, ...computers]).map((n, i) => ({ name: n, isAi: i >= persons.length }));
}

const HowMany: React.FC<{ label: string; from: number; to: number; value: number; onPick: (n: number) => void }> = ({ label, from, to, value, onPick }) => (
  <section className="pr-choice">
    <h2>{label}</h2>
    <div role="group" aria-label={label}>
      {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => <button key={n} type="button" aria-pressed={n === value} onClick={() => onPick(n)}>{n}</button>)}
    </div>
  </section>
);

interface PrSetupProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown> | void;
  onJoin: (code: string) => Promise<unknown> | void;
  onStart: () => void;
  onRules: () => void;
  onBackHome: () => void;
}

/** The first page: with whom, and on what. */
export const PrSetup: React.FC<PrSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, opponents, people, helpers, seed } = choices;
  const seatsLeft = 5 - people.length;
  return (
    <div className="pr-setup">
      <div className="pr-setup-card">
        <header className="pr-setup-hero tc-theme" data-theme="maritime">
          <img src="/assets/hub/cover-puerto-rico.webp" alt="" />
          <div>
            <h1>Puerto Rico</h1>
            <p>Plant fields, bring in the harvest, ship your barrels, and build a city.</p>
          </div>
          <GuideButton guide={PUERTO_RICO_GUIDE} onRules={onRules} />
        </header>

        {error && <p className="pr-error" role="alert">{error}</p>}
        {unfinished}

        <WaysToPlay
          gameType="puerto-rico" theme="maritime" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={onJoin} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' && (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <HowMany label="How many computer players?" from={1} to={4} value={opponents} onPick={(n) => onChoose({ opponents: n })} />
              </>
            )}
            {way === 'device' && (
              <>
                <HowMany label="How many of you?" from={2} to={5} value={people.length} onPick={(n) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? '') })} />
                <div className="pr-names">
                  {people.map((p, i) => <NameInput key={i} label={`Player ${i + 1}`} value={p} onChange={(next) => onChoose({ people: people.map((q, j) => (j === i ? next : q)) })} />)}
                </div>
                {seatsLeft > 0 && <HowMany label="Computer players as well?" from={0} to={seatsLeft} value={Math.min(helpers, seatsLeft)} onPick={(n) => onChoose({ helpers: n })} />}
              </>
            )}
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={seed} onChange={(next) => onChoose({ seed: next })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>

        <button type="button" className="pr-btn pr-setup-back" onClick={onBackHome}><ArrowLeft size={17} /> All games</button>
      </div>
    </div>
  );
};
