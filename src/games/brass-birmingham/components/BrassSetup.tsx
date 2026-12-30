import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../../hub/partyCoach';
import { SeedInputRow } from '../../../hub/SeedControls';
import { GuideButton } from '../../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../../hub/waysToPlay';
import { distinctNames } from '../../../hub/words';
import { BRASS_ASSETS } from '../assets';
import { BRASS_GUIDE } from '../guide';
import type { BrassState, PlayerSetupConfig } from '../types';

/** Makers of steam engines and iron in those days. Short names, so that phones have room for them. */
export const COMPUTER_NAMES = ['Watt', 'Darby', 'Cort'];

export interface SetupChoices {
  way: Way;
  name: string;
  /** Computer players in a game against the computer. */
  opponents: number;
  /** Everybody who shares this device, and computer players on top of them. */
  people: string[];
  computers: number;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({ way: 'friends', name: savedPlayerName(), opponents: 1, people: ['', ''], computers: 0, seed: '' });

const nameless = (i: number) => `Player ${i + 1}`;

/** Who sits at the table in a match without a room. */
export function localSeats({ way, name, opponents, people, computers }: SetupChoices): PlayerSetupConfig[] {
  const names = way === 'device' ? people.map((p, i) => p.trim() || nameless(i)) : [name.trim() || 'You'];
  const others = COMPUTER_NAMES.slice(0, way === 'device' ? Math.min(computers, 4 - people.length) : opponents);
  return distinctNames([...names, ...others]).map((n, i) => ({ id: `p${i + 1}`, name: n, ai: i >= names.length }));
}

/** For another game with the same people. The page may have been reloaded since they typed their names. */
export function choicesOf({ players }: BrassState): Partial<SetupChoices> {
  const computers = players.filter((p) => p.ai).length;
  return players.length - computers === 1
    ? { way: 'computer', opponents: computers }
    : { way: 'device', people: players.filter((p) => !p.ai).map((p, i) => (p.name === nameless(i) ? '' : p.name)), computers };
}

/** How long it takes, for whoever plays it for the first time. */
export function lengthText(players: number): string {
  const rounds = players <= 2 ? 10 : players === 3 ? 9 : 8;
  return `${players} players: ${rounds} rounds with canals and ${rounds} with railways, about ${players <= 2 ? 'an hour' : players === 3 ? 'an hour and a half' : 'two hours'}.`;
}

const Choice: React.FC<{ label: string; from: number; to: number; value: number; onPick: (n: number) => void }> = ({ label, from, to, value, onPick }) => (
  <section className="bb-choice">
    <h2>{label}</h2>
    <div role="group" aria-label={label}>
      {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => <button key={n} type="button" aria-pressed={n === value} onClick={() => onPick(n)}>{n}</button>)}
    </div>
  </section>
);

interface BrassSetupProps {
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

/** The first page: with whom. */
export const BrassSetup: React.FC<BrassSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, people } = choices;
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="bb-error" role="alert">{error}</p>;
  const computers = Math.min(choices.computers, 4 - people.length);
  return (
    <div className="bb-setup" style={{ backgroundImage: `linear-gradient(180deg, rgba(14, 10, 7, 0.6), rgba(14, 10, 7, 0.9)), url(${BRASS_ASSETS.playmat})` }}>
      <div className="bb-setup-card">
        <header className="tc-theme" data-theme="industrial">
          <img src={BRASS_ASSETS.cover} alt="" />
          <div>
            <h1>Brass: Birmingham</h1>
            <p>Build factories around Birmingham, and join them with canals and railways.</p>
          </div>
          <GuideButton guide={BRASS_GUIDE} onRules={onRules} />
        </header>

        {!(way === 'friends' && typedCode) && problem}
        {unfinished}

        <WaysToPlay
          gameType="brass-birmingham" theme="industrial" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => { setTypedCode(false); onChoose({ way: next }); }}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' ? (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <Choice label="How many computer players?" from={1} to={3} value={choices.opponents} onPick={(opponents) => onChoose({ opponents })} />
              </>
            ) : (
              <>
                <Choice label="How many of you?" from={2} to={4} value={people.length} onPick={(n) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? '') })} />
                <div className="bb-names">
                  {people.map((p, i) => <NameInput key={i} label={nameless(i)} value={p} onChange={(next) => onChoose({ people: people.map((q, j) => (j === i ? next : q)) })} />)}
                </div>
                {people.length < 4 && <Choice label="Computer players as well?" from={0} to={4 - people.length} value={computers} onPick={(n) => onChoose({ computers: n })} />}
              </>
            )}
            <p className="bb-length">{lengthText(way === 'computer' ? choices.opponents + 1 : people.length + computers)}</p>
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>
        {way === 'friends' && typedCode && problem}

        <button type="button" className="bb-back bb-setup-back" onClick={onBackHome}><ArrowLeft size={17} aria-hidden="true" /> All games</button>
      </div>
    </div>
  );
};
