import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../../hub/partyCoach';
import { SeedInputRow } from '../../../hub/SeedControls';
import { GuideButton } from '../../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../../hub/waysToPlay';
import { distinctNames } from '../../../hub/words';
import { ASSET_BASE, FACTION_LIST, FACTIONS } from '../data';
import { OKC_GUIDE } from '../guide';
import type { FactionId, OkcConfig, OkcState } from '../types';

export const AI_NAMES = ['Marta', 'Oswin', 'Linnea'];

type Level = 'normal' | 'veteran';
export const LEVELS: readonly { id: Level; label: string; text: string }[] = [
  { id: 'normal', label: 'Easy', text: 'Right for a first game.' },
  { id: 'veteran', label: 'Strong', text: 'It plans ahead and rarely wastes a card.' },
];
export const YEARS: readonly { id: OkcConfig['maxRounds']; label: string; text: string }[] = [
  { id: 4, label: '4 years', text: 'The shortest. A year takes 10 to 15 minutes.' },
  { id: 5, label: '5 years', text: 'The usual length. A year takes 10 to 15 minutes.' },
  { id: 6, label: '6 years', text: 'For a long evening. A year takes 10 to 15 minutes.' },
];
export const WILD: readonly { id: 0 | 5 | 10 | 15; label: string; text: string }[] = [
  { id: 0, label: 'None', text: 'Only the usual Kingdom cards. Right for a first game.' },
  { id: 5, label: '5', text: 'Wild cards are Kingdom cards with bigger and stranger effects. A few of them are in the deck.' },
  { id: 10, label: '10', text: 'Every third Kingdom card is a Wild card, with a bigger and stranger effect.' },
  { id: 15, label: 'All 15', text: 'Half of the Kingdom cards are Wild cards. For people who know the game.' },
];

export interface SetupChoices {
  way: Way;
  name: string;
  opponents: number;
  level: Level;
  /** Everybody who shares this device. */
  people: string[];
  /** The people of each seat; the computer players take what is left. */
  factions: FactionId[];
  years: OkcConfig['maxRounds'];
  wild: 0 | 5 | 10 | 15;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), opponents: 1, level: 'normal', people: ['', ''], factions: [...FACTION_LIST], years: 5, wild: 0, seed: '',
});

const nameless = (i: number) => `Player ${i + 1}`;

/** Who sits at the table in a match without a room. */
export function localSeats({ way, name, opponents, level, people, factions }: SetupChoices): OkcConfig['players'] {
  const persons = way === 'device' ? people.map((p, i) => p.trim() || nameless(i)) : [name.trim() || 'You'];
  const names = [...persons, ...AI_NAMES.slice(0, way === 'device' ? 0 : opponents)];
  return distinctNames(names).map((n, i) => ({
    id: `p${i + 1}`, name: n, faction: factions[i], isAi: i >= persons.length, aiDifficulty: level,
  }));
}

/** For another game with the same people. The page may have been reloaded since they typed their names. */
export function choicesOf({ players, maxRounds, wildKingdomCount }: OkcState): Partial<SetupChoices> {
  const computers = players.filter((p) => p.isAi && !p.standIn);
  const taken = players.map((p) => p.faction);
  return {
    years: maxRounds, wild: wildKingdomCount, factions: [...taken, ...FACTION_LIST.filter((f) => !taken.includes(f))],
    ...(computers.length
      ? { way: 'computer', opponents: computers.length, level: computers[0].aiDifficulty ?? 'normal' }
      : { way: 'device', people: players.map((p, i) => (p.name === nameless(i) ? '' : p.name)) }),
  };
}

/** Whoever takes the people of somebody else gives them the old one. */
const swapTo = (factions: FactionId[], seat: number, to: FactionId) =>
  factions.map((f, i) => (i === seat ? to : f === to ? factions[seat] : f));

/** The four peoples, with what each one does. `takenBy`: who has it already. */
export const PeoplePicker: React.FC<{ value: FactionId; takenBy?: Partial<Record<FactionId, string>>; onPick: (people: FactionId) => void }> = ({ value, takenBy = {}, onPick }) => {
  const people = FACTIONS[value];
  return (
    <section className="okc-peoples">
      <h2>Your people</h2>
      <div role="group" aria-label="Your people">
        {FACTION_LIST.map((id) => (
          <button key={id} type="button" aria-pressed={id === value} disabled={Boolean(takenBy[id])} style={{ '--c': FACTIONS[id].color } as React.CSSProperties} onClick={() => onPick(id)}>
            <img src={`${ASSET_BASE}/sliced/${id}_cards/13.webp`} alt="" />
            <b>{FACTIONS[id].shortName}</b>
            {takenBy[id] && <small>{takenBy[id]}</small>}
          </button>
        ))}
      </div>
      <p><b>{people.forNewcomers}</b> {people.tagline}</p>
    </section>
  );
};

export function Choice<T extends string | number>({ label, options, value, onPick }: {
  label: string; options: readonly { id: T; label: string; text?: string }[]; value: T; onPick: (id: T) => void;
}) {
  const text = options.find((o) => o.id === value)?.text;
  return (
    <section className="okc-choice">
      <h2>{label}</h2>
      <div role="group" aria-label={label}>
        {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.label}</button>)}
      </div>
      {text && <p>{text}</p>}
    </section>
  );
}

const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ id: from + i, label: String(from + i) }));

interface OkcSetupProps {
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

/** The first page: with whom, and how long. */
export const OkcSetup: React.FC<OkcSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, people, factions } = choices;
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="okc-err" role="alert">{error}</p>;
  return (
    <div className="okc-setup">
      <div>
        <header className="okc-hero tc-theme" data-theme="temple">
          <img src={`${ASSET_BASE}/cover.webp`} alt="" />
          <div>
            <h1>The Old King’s Crown</h1>
            <p>The king is dead. Bid, bluff and fight for his crown.</p>
          </div>
          <GuideButton guide={OKC_GUIDE} onRules={onRules} rulesLabel="Rules and all cards" />
        </header>

        {!typedCode && problem}
        {unfinished}

        <WaysToPlay
          gameType="old-kings-crown" theme="temple" ways={['friends', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' && (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <PeoplePicker value={factions[0]} onPick={(to) => onChoose({ factions: swapTo(factions, 0, to) })} />
                <Choice label="How many computer players?" options={upTo(1, 3)} value={choices.opponents} onPick={(opponents) => onChoose({ opponents })} />
                <Choice label="How good is the computer?" options={LEVELS} value={choices.level} onPick={(level) => onChoose({ level })} />
              </>
            )}
            {way === 'device' && (
              <>
                <Choice label="How many of you?" options={upTo(2, 4)} value={people.length} onPick={(n) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? '') })} />
                <div className="okc-seats">
                  {people.map((p, i) => (
                    <div key={i} style={{ '--c': FACTIONS[factions[i]].color } as React.CSSProperties}>
                      <NameInput label={nameless(i)} value={p} onChange={(next) => onChoose({ people: people.map((q, j) => (j === i ? next : q)) })} />
                      <label>
                        <span>People</span>
                        <select value={factions[i]} onChange={(e) => onChoose({ factions: swapTo(factions, i, e.target.value as FactionId) })}>
                          {FACTION_LIST.map((f) => <option key={f} value={f}>{FACTIONS[f].name}</option>)}
                        </select>
                        <small>{FACTIONS[factions[i]].forNewcomers}</small>
                      </label>
                    </div>
                  ))}
                </div>
              </>
            )}
            <Choice label="How long?" options={YEARS} value={choices.years} onPick={(years) => onChoose({ years })} />
            <Choice label="Wild cards" options={WILD} value={choices.wild} onPick={(wild) => onChoose({ wild })} />
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>
        {typedCode && problem}

        <button type="button" className="okc-btn" onClick={onBackHome}><ArrowLeft size={17} aria-hidden="true" /> All games</button>
      </div>
    </div>
  );
};
