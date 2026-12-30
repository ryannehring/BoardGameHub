import React from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { MA_ASSETS } from './assets';
import { EDITION_META } from './data';
import { MAGICAL_ATHLETE_GUIDE } from './guide';
import { rollFreshSeed } from './twistMemory';
import type { EditionMode } from './types';

export const EDITIONS = Object.values(EDITION_META).map(({ id, name, description }) => ({ id, label: name, text: description }));

export interface SetupChoices {
  way: Way;
  name: string;
  opponents: number;
  edition: EditionMode;
  /** Who chooses a racer first. */
  order: 'random' | 'me' | 'computer';
  seed: string;
}

export const firstChoices = (): SetupChoices => ({ way: 'friends', name: savedPlayerName(), opponents: 3, edition: 'combined', order: 'random', seed: '' });

function Choice<T extends string | number>({ label, options, value, onPick }: {
  label: string; options: readonly { id: T; label: string; text?: string }[]; value: T; onPick: (id: T) => void;
}) {
  const text = options.find((o) => o.id === value)?.text;
  return (
    <section className="ma-setting">
      <h2>{label}</h2>
      <div role="group" aria-label={label}>
        {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.label}</button>)}
      </div>
      {text && <p>{text}</p>}
    </section>
  );
}

interface MagicalAthleteSetupProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onTv: () => void;
  onJoin: (code: string) => Promise<unknown>;
  onStart: () => void;
  onRules: () => void;
  onBackHome: () => void;
}

/** The first page: with whom, and on what. */
export const MagicalAthleteSetup: React.FC<MagicalAthleteSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onTv, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name } = choices;
  return (
    <div className="ma-root ma-setup">
      <div className="ma-setup-page">
        <header className="ma-setup-hero tc-theme" data-theme="arcade">
          <img src={MA_ASSETS.cover} alt="" />
          <div>
            <h1>Magical Athlete</h1>
            <p>Four races full of silly racers, and every one of them breaks the rules in its own way. For 2 to 6 players.</p>
          </div>
          <GuideButton guide={MAGICAL_ATHLETE_GUIDE} onRules={onRules} rulesLabel="All rules and racers" />
        </header>

        {error && <p className="ma-error" role="alert">{error}</p>}
        {unfinished}

        <WaysToPlay
          gameType="magical-athlete" theme="arcade" ways={['friends', 'tv', 'computer']} way={way} onWay={(next) => onChoose({ way: next })}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={onJoin} onTv={onTv} computersInRooms
        >
          <div className="wp-card">
            <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
            <Choice
              label="How many computer players?" value={choices.opponents} onPick={(opponents) => onChoose({ opponents })}
              options={[1, 2, 3, 4, 5].map((n) => ({ id: n, label: String(n), text: n === 1 ? 'With two players, each of you runs two racers in every race.' : undefined }))}
            />
            <Choice label="Which racers?" options={EDITIONS} value={choices.edition} onPick={(edition) => onChoose({ edition })} />
            <Choice
              label="Who chooses a racer first?" value={choices.order} onPick={(order) => onChoose({ order })}
              options={[
                { id: 'random', label: 'Random', text: 'Seats and draft order are shuffled for each game.' },
                { id: 'me', label: 'You' },
                { id: 'computer', label: 'The computer' },
              ]}
            />
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} roll={rollFreshSeed} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>

        <button type="button" className="ma-btn ma-setup-back" onClick={onBackHome}><ArrowLeft size={17} aria-hidden="true" /> All games</button>
      </div>
    </div>
  );
};
