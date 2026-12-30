import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../hub/partyCoach';
import { SeedInputRow } from '../../hub/SeedControls';
import { GuideButton } from '../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../hub/waysToPlay';
import { distinctNames } from '../../hub/words';
import { FOTF_ASSETS } from './assets';
import { CHARACTERS, DIFFICULTY_CONFIG, HERO_PAIRS } from './data';
import { FATE_GUIDE } from './guide';
import { dealPairs, freePairs, hasFrodo, type HeroPair } from './pairs';
import { andList, heroInText } from './tell';
import type { DifficultyId, FateGameState, SetupConfig } from './types';

export const COMPUTER_NAMES = ['Nora', 'Theo', 'Mila'];
export const DIFFICULTIES = Object.keys(DIFFICULTY_CONFIG) as DifficultyId[];
export const NO_FRODO = 'Somebody has to lead Frodo and Sam';

export interface SetupChoices {
  way: Way;
  name: string;
  /** Computer players at your side. */
  partners: number;
  /** Everybody who shares this device. */
  people: string[];
  /** The pairs of heroes that were picked, seat by seat. */
  pairs: (string | undefined)[];
  difficulty: DifficultyId;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), partners: 1, people: ['', ''], pairs: [], difficulty: 'introductory', seed: '',
});

const nameless = (i: number) => `Player ${i + 1}`;

/** The pairs of heroes in a match without a room. Whoever plays alone leads two of them. */
function localPairs({ way, partners, people, pairs }: SetupChoices): HeroPair[] {
  const own = way === 'alone' ? 2 : way === 'device' ? people.length : 1;
  return dealPairs(Array.from({ length: own }, (_, i) => pairs[i]), way === 'computer' ? partners : 0);
}

export function localConfig(choices: SetupChoices, seed: number): SetupConfig {
  const { way, name, partners, people, difficulty } = choices;
  const pairs = localPairs(choices);
  const names = way === 'device' ? people.map((p, i) => p.trim() || nameless(i)) : [name.trim() || 'You', ...(way === 'computer' ? COMPUTER_NAMES.slice(0, partners) : [])];
  const seats = distinctNames(names).map((n, i) => ({
    name: n, isAi: way === 'computer' && i > 0, characterIds: way === 'alone' ? pairs.flatMap((p) => p.heroes) : [...pairs[i].heroes],
  }));
  return { seed, mode: way === 'alone' ? 'solo' : 'coop', difficulty, playerCount: seats.length, seats };
}

/** For another game with the same people. The page may have been reloaded since they typed their names. */
export function choicesOf({ players, difficulty }: FateGameState): Partial<SetupChoices> {
  const computers = players.filter((p) => p.isAi);
  const pairOf = (heroes: readonly string[]) => HERO_PAIRS.find((p) => p.heroes.every((h) => heroes.includes(h)))?.id;
  const alone = players.length === 1;
  return {
    difficulty,
    pairs: alone ? [pairOf(players[0].characterIds.slice(0, 2)), pairOf(players[0].characterIds.slice(2))] : players.map((p) => pairOf(p.characterIds)),
    ...(alone ? { way: 'alone' } : computers.length ? { way: 'computer', partners: computers.length }
      : { way: 'device', people: players.map((p, i) => (p.name === nameless(i) ? '' : p.name)) }),
  };
}

const pairName = (pair: HeroPair) => pair.heroes.map((h) => CHARACTERS[h].name).join(', ');

/** Everybody leads two heroes: their faces, and what they can do. */
export const PairPicker: React.FC<{ value: HeroPair; open: readonly HeroPair[]; /** Who has the others. */ takenBy?: (pair: HeroPair) => string | undefined; onPick: (id: string) => void }> = ({ value, open, takenBy, onPick }) => (
  <section className="fotf-pairs">
    <h2>Choose your two heroes</h2>
    <div role="group" aria-label="Choose your two heroes">
      {HERO_PAIRS.map((pair) => {
        const off = pair !== value && !open.includes(pair);
        return (
          <button key={pair.id} type="button" aria-pressed={pair === value} disabled={off} onClick={() => onPick(pair.id)}>
            {pair.heroes.map((h) => <img key={h} src={FOTF_ASSETS.portraits[h]} alt="" />)}
            <span>
              {pair.heroes.map((h) => <b key={h}>{CHARACTERS[h].name}</b>)}
              {off && <small className="fotf-taken">{takenBy?.(pair) ?? 'Taken'}</small>}
            </span>
          </button>
        );
      })}
    </div>
    {value.heroes.map((h) => <p key={h}><b>{CHARACTERS[h].name}</b> {CHARACTERS[h].abilitySummary}</p>)}
  </section>
);

function Choice<T extends string | number>({ label, options, value, onPick, text }: { label: string; options: readonly { id: T; label: string }[]; value: T; onPick: (id: T) => void; text?: string }) {
  return (
    <section className="fotf-choice">
      <h2>{label}</h2>
      <div role="group" aria-label={label}>
        {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.label}</button>)}
      </div>
      {text && <p>{text}</p>}
    </section>
  );
}

const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ id: from + i, label: String(from + i) }));

interface FateSetupProps {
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

/** The first page: with whom, with which heroes, and how hard. */
export const FateSetup: React.FC<FateSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, people } = choices;
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="fotf-err" role="alert">{error}</p>;

  const pairs = localPairs(choices);
  const pick = (at: number, id: string) => onChoose({ pairs: pairs.map((p, i) => (i === at ? id : p.id)) });
  /** One line for each person who shares the device, or for each pair of somebody who plays alone. */
  const pairSelect = (at: number, label: string) => {
    const others = pairs.filter((_, i) => i !== at);
    return (
      <label className="fotf-pair-select">
        <span>{label}</span>
        <select value={pairs[at].id} onChange={(e) => pick(at, e.target.value)}>
          {freePairs(others).map((p) => <option key={p.id} value={p.id}>{pairName(p)}</option>)}
        </select>
        <small>{pairs[at].heroes.map((h) => CHARACTERS[h].abilitySummary.replace(/^Once a turn, (he|she|they)\b/, `${heroInText(h)}: once a turn, $1`)).join(' ')}</small>
      </label>
    );
  };
  const blocked = hasFrodo(pairs) ? null : NO_FRODO;

  return (
    <div className="fotf-setup" style={{ backgroundImage: `linear-gradient(180deg, rgba(14,10,7,0.62), rgba(10,7,5,0.9)), url(${FOTF_ASSETS.playmat})` }}>
      <div className="fotf-setup-card">
        <header className="fotf-setup-hero tc-theme" data-theme="burgundy">
          <img src={FOTF_ASSETS.hubCover} alt="" />
          <div>
            <h1>Fate of the Fellowship</h1>
            <p>Bring Frodo and Sam to Mount Doom, together and before all Hope is gone.</p>
          </div>
          <GuideButton guide={FATE_GUIDE} onRules={onRules} />
        </header>

        {!typedCode && problem}
        {unfinished}

        <WaysToPlay
          gameType="fate-of-the-fellowship" theme="burgundy" ways={['friends', 'computer', 'device', 'alone']} way={way} onWay={(next) => onChoose({ way: next })}
          texts={{ computer: 'It plays at your side', alone: 'You lead four heroes', device: 'You plan every turn together' }}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'device' ? (
              <>
                <Choice label="How many of you?" options={upTo(2, 4)} value={people.length} onPick={(n) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? '') })} />
                <div className="fotf-people">
                  {people.map((p, i) => (
                    <div key={i}>
                      <NameInput label={nameless(i)} value={p} onChange={(next) => onChoose({ people: people.map((q, j) => (j === i ? next : q)) })} />
                      {pairSelect(i, 'Heroes')}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                {way === 'computer' && (
                  <>
                    <Choice
                      label="How many computer players?" options={upTo(1, 3)} value={choices.partners} onPick={(partners) => onChoose({ partners })}
                      text={`${choices.partners === 1 ? 'It leads' : 'They lead'} ${andList(pairs.slice(1).flatMap((p) => p.heroes).map(heroInText))}.`}
                    />
                    <PairPicker value={pairs[0]} open={HERO_PAIRS} onPick={(id) => onChoose({ pairs: [id] })} />
                  </>
                )}
                {way === 'alone' && <div className="fotf-people">{pairSelect(0, 'Your first two heroes')}{pairSelect(1, 'Your other two heroes')}</div>}
              </>
            )}
            <Choice
              label="How hard?" options={DIFFICULTIES.map((id) => ({ id, label: DIFFICULTY_CONFIG[id].label }))} value={choices.difficulty} onPick={(difficulty) => onChoose({ difficulty })}
              text={DIFFICULTY_CONFIG[choices.difficulty].subtitle}
            />
            <button type="button" className="wp-go" disabled={blocked !== null} onClick={onStart}><Play size={19} aria-hidden="true" /> {blocked ?? 'Start the game'}</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>
        {typedCode && problem}

        <button type="button" className="fotf-btn fotf-setup-back" onClick={onBackHome}><ArrowLeft size={17} /> All games</button>
      </div>
    </div>
  );
};
