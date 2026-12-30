import React from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../../hub/partyCoach';
import { SeedInputRow } from '../../../hub/SeedControls';
import { GuideButton } from '../../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../../hub/waysToPlay';
import { ExpansionPicker } from '../CobExpansions';
import { MiniEstateSvg } from '../CobIcons';
import { ESTATE_LIST, ESTATE_MAPS } from '../data';
import { COB_GUIDE } from '../guide';
import type { CobConfig, CobExpansions, CobGameState } from '../types';
import { BOT_NAMES, FIRST_ESTATE, GAME_ID } from '../viewHelpers';

export interface SetupChoices {
  way: Way;
  name: string;
  opponents: number;
  estateId: string;
  /** Everybody who shares this device. */
  people: { name: string; estateId: string }[];
  totalPhases: 3 | 5;
  expansions: CobExpansions;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), opponents: 1, estateId: FIRST_ESTATE,
  people: [{ name: '', estateId: FIRST_ESTATE }, { name: '', estateId: FIRST_ESTATE }], totalPhases: 5, expansions: {}, seed: '',
});

const nameless = (index: number) => `Player ${index + 1}`;

/** For another match with the same people. The page may have been reloaded since they chose. */
export function choicesOf({ players, totalPhases, expansions = {} }: CobGameState): Partial<SetupChoices> {
  const [first] = players;
  const opponents = players.filter((p) => p.isAi).length;
  return {
    totalPhases, expansions,
    ...(opponents ? { way: 'computer', opponents, name: first.name === 'You' ? '' : first.name, estateId: first.estateId }
      : { way: 'device', people: players.map((p, i) => ({ name: p.name === nameless(i) ? '' : p.name, estateId: p.estateId })) }),
  };
}

/** The computer players have a map each. */
export const botEstate = (index: number): string => ESTATE_LIST[index % 4].id;

/** Who sits at the table in a match without a room. */
export const localPlayers = ({ way, name, opponents, estateId, people }: SetupChoices): CobConfig['players'] =>
  way === 'device'
    ? people.map((p, i) => ({ name: p.name.trim() || nameless(i), estateId: p.estateId }))
    : [{ name: name.trim() || 'You', estateId }, ...BOT_NAMES.slice(0, opponents).map((bot, i) => ({ name: bot, estateId: botEstate(i), isAi: true }))];

export const LENGTHS = [
  { id: 5, label: 'Full match', text: '5 phases, 25 rounds. With two players about an hour.' },
  { id: 3, label: 'Short match', text: '3 phases, 15 rounds. Good for a first match.' },
] as const;

/** The estate a player builds on. Folded away, because the first one is right for beginners. */
export const MapPicker: React.FC<{ value: string; onPick: (estateId: string) => void; label?: string }> = ({ value, onPick, label = 'Your map' }) => {
  const map = ESTATE_MAPS[value] ?? ESTATE_MAPS[FIRST_ESTATE];
  return (
    <details className="cob-maps">
      <summary>
        <MiniEstateSvg estateId={map.id} size={58} />
        <span><b>{label}: {map.name}</b><small>{map.subtitle}</small></span>
        <em>Change</em>
      </summary>
      <div role="group" aria-label={label}>
        {ESTATE_LIST.map((e) => (
          <button key={e.id} type="button" aria-pressed={e.id === map.id} onClick={() => onPick(e.id)}>
            <MiniEstateSvg estateId={e.id} size={72} />
            <span><b>{e.name}</b><small>{e.subtitle}</small></span>
          </button>
        ))}
      </div>
    </details>
  );
};

function Choice<T extends number>({ label, options, value, onPick }: { label: string; options: readonly { id: T; label: string; text?: string }[]; value: T; onPick: (id: T) => void }) {
  const text = options.find((o) => o.id === value)?.text;
  return (
    <section className="cob-choice">
      <h2>{label}</h2>
      <div role="group" aria-label={label}>
        {options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.label}</button>)}
      </div>
      {text && <p>{text}</p>}
    </section>
  );
}

const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ id: from + i, label: String(from + i) }));

interface CobSetupProps {
  choices: SetupChoices;
  onChoose: (patch: Partial<SetupChoices>) => void;
  error: string | null;
  /** A match on this device that can go on. */
  unfinished: React.ReactNode;
  onOpenRoom: () => Promise<unknown>;
  onJoin: (code: string) => Promise<unknown>;
  onTv: () => void;
  onStart: () => void;
  onRules: () => void;
  onBackHome: () => void;
}

/** The first page: with whom, and on which map. */
export const CobSetup: React.FC<CobSetupProps> = ({ choices, onChoose, error, unfinished, onOpenRoom, onJoin, onTv, onStart, onRules, onBackHome }) => {
  const { way, name, people } = choices;
  const setPerson = (index: number, patch: Partial<SetupChoices['people'][number]>) => onChoose({ people: people.map((p, i) => (i === index ? { ...p, ...patch } : p)) });
  return (
    <div className="cob-shell cob-setup">
      <div>
        <header className="cob-hero tc-theme" data-theme="burgundy">
          <img src="/assets/hub/cover_cob.webp" alt="" />
          <div>
            <h1 className="font-display">The Castles of Burgundy</h1>
            <p>Two dice, two actions: collect tiles and fill your estate with castles, animals and ships.</p>
          </div>
          <GuideButton guide={COB_GUIDE} onRules={onRules} />
        </header>

        {error && <p className="cob-error" role="alert">{error}</p>}
        {unfinished}

        <WaysToPlay
          gameType={GAME_ID} theme="burgundy" ways={['friends', 'tv', 'computer', 'device']} way={way} onWay={(next) => onChoose({ way: next })}
          name={name} onName={(next) => onChoose({ name: next })} onOpen={onOpenRoom} onJoin={onJoin} onTv={onTv} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' ? (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <Choice label="How many computer players?" options={upTo(1, 3)} value={choices.opponents} onPick={(opponents) => onChoose({ opponents })} />
                <MapPicker value={choices.estateId} onPick={(estateId) => onChoose({ estateId })} />
              </>
            ) : (
              <>
                <Choice
                  label="How many of you?" options={upTo(2, 4)} value={people.length}
                  onPick={(n) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? { name: '', estateId: FIRST_ESTATE }) })}
                />
                {people.map((p, i) => (
                  <div key={i} className="cob-person">
                    <NameInput label={nameless(i)} value={p.name} onChange={(next) => setPerson(i, { name: next })} />
                    <MapPicker value={p.estateId} onPick={(estateId) => setPerson(i, { estateId })} label="Map" />
                  </div>
                ))}
              </>
            )}
            <Choice label="How long?" options={LENGTHS} value={choices.totalPhases} onPick={(totalPhases) => onChoose({ totalPhases })} />
            <ExpansionPicker value={choices.expansions} onChange={(expansions) => onChoose({ expansions })} />
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the match</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>

        <button type="button" className="cob-btn-parchment cob-setup-back" onClick={onBackHome}><ArrowLeft size={17} aria-hidden="true" /> All games</button>
      </div>
    </div>
  );
};
