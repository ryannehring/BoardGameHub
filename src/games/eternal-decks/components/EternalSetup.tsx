import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { savedPlayerName, savePlayerName } from '../../../hub/partyCoach';
import { SeedInputRow } from '../../../hub/SeedControls';
import { GuideButton, type GameGuide } from '../../../hub/tableCoach';
import { NameInput, WaysToPlay, type Way } from '../../../hub/waysToPlay';
import { distinctNames } from '../../../hub/words';
import { ED_ASSETS, MODES, modesFor, modeText, STAGE_PRESETS, STAGES } from '../data';
import { ED_CUTOUT_ASSETS } from '../edCutoutAssets';
import type { CreateOptions, EternalState, ModeId, StageId, StagePresetId } from '../types';
import { GAME_ID, THEME } from '../viewHelpers';

/** Not a name of the game. */
export const COMPUTER_NAMES = ['Nora', 'Theo', 'Mila'];

/** What lies on the table: one of the stages, or the first one with other lanes. */
type TableId = StageId | StagePresetId;
const OTHER_LANES = STAGE_PRESETS.filter((preset) => preset.id !== 'beginner');
const isStage = (table: TableId): table is StageId => STAGES.some((stage) => stage.id === table);

/** From the settings of a room, where anything may be missing. */
export const tableOf = (value: unknown): TableId => [...STAGES, ...OTHER_LANES].find(({ id }) => id === value)?.id ?? 'A';
export const modeOf = (value: unknown): ModeId => MODES.find(({ id }) => id === value)?.id ?? 'beginner';

export const tableText = (table: TableId, mode?: ModeId): { name: string; text: string } => {
  const stage = STAGES.find(({ id }) => id === table);
  if (stage) {
    const validMode = mode && modesFor(stage.id).includes(mode) ? mode : modesFor(stage.id)[0]!;
    const modeLabel = modesFor(stage.id).length > 1 ? MODES.find(({ id }) => id === validMode)?.name : null;
    const extra = modesFor(stage.id).length > 1 ? modeText(stage.id, validMode) : '';
    return {
      name: modeLabel ? `${stage.name} · ${modeLabel}` : stage.name,
      text: extra ? `${stage.goal} ${extra}` : stage.goal,
    };
  }
  const preset = OTHER_LANES.find(({ id }) => id === table)!;
  return { name: preset.name, text: preset.description };
};

export const tableOptions = (table: TableId, mode: ModeId): Pick<CreateOptions, 'stage' | 'mode' | 'preset'> =>
  isStage(table) ? { stage: table, mode: modesFor(table).includes(mode) ? mode : modesFor(table)[0]! } : { preset: table };

/** Which stage, and how hard. The same on the first page and in a waiting room. */
export const StageChoice: React.FC<{ table: TableId; mode: ModeId; onChange: (patch: { table?: TableId; mode?: ModeId }) => void }> = ({ table, mode, onChange }) => {
  const modes = isStage(table) ? modesFor(table) : [];
  return (
    <>
      <div>
        <span>What do you play?</span>
        <select aria-label="What do you play?" value={table} onChange={(e) => onChange({ table: tableOf(e.target.value) })}>
          <option value="A">First game: {STAGES[0]!.name}</option>
          <optgroup label="The same goal, other lanes">
            {OTHER_LANES.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
          </optgroup>
          <optgroup label="More stages, for players who know the game">
            {STAGES.slice(1).map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
          </optgroup>
        </select>
        <small>{isStage(table) ? STAGES.find(({ id }) => id === table)!.goal : tableText(table).text}</small>
      </div>
      {modes.length > 1 && isStage(table) && (
        <div>
          <span>How hard?</span>
          <select aria-label="How hard?" value={mode} onChange={(e) => onChange({ mode: modeOf(e.target.value) })}>
            {MODES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
          <small>{modeText(table, mode)}</small>
        </div>
      )}
    </>
  );
};

export interface SetupChoices {
  way: Way;
  name: string;
  opponents: number;
  /** Everybody who shares this device, and the computer players beside them. */
  people: string[];
  helpers: number;
  table: TableId;
  mode: ModeId;
  /** Two players: who gets which second color. */
  swapSecond: boolean;
  seed: string;
}

export const firstChoices = (): SetupChoices => ({
  way: 'friends', name: savedPlayerName(), opponents: 2, people: ['', ''], helpers: 0, table: 'A', mode: 'beginner', swapSecond: false, seed: '',
});

const nameless = (i: number) => `Player ${i + 1}`;

function localSeats({ way, name, opponents, people, helpers }: SetupChoices): { name: string; ai: boolean }[] {
  const humans = way === 'device' ? people.map((p, i) => p.trim() || nameless(i)) : [name.trim() || 'You'];
  const names = distinctNames([...humans, ...COMPUTER_NAMES.slice(0, way === 'device' ? helpers : opponents)]);
  return names.map((n, i) => ({ name: n, ai: i >= humans.length }));
}

export const localMatch = (choices: SetupChoices, seed: number): CreateOptions => ({
  players: localSeats(choices), seed, solo: choices.way === 'alone', swapSecond: choices.swapSecond, ...tableOptions(choices.table, choices.mode),
});

/** The same people, stage and Golems once more. The page may have been reloaded since they were chosen. */
export const sameMatch = ({ players, preset, stage, mode, solo }: EternalState, seed: number): CreateOptions => ({
  players: players.map(({ name, ai }) => ({ name, ai })), seed, preset, stage, mode, solo, swapSecond: players[0]!.second === 'yellow',
});

export function choicesOf({ players, preset, stage, mode, solo }: EternalState): Partial<SetupChoices> {
  const people = players.filter((p) => !p.ai);
  const computers = players.length - people.length;
  return {
    table: stage ?? tableOf(preset), mode: mode ?? 'beginner', swapSecond: players[0]!.second === 'yellow',
    ...(solo ? { way: 'alone' }
      : people.length === 1 ? { way: 'computer', opponents: computers }
      : { way: 'device', people: people.map((p, i) => (p.name === nameless(i) ? '' : p.name)), helpers: computers }),
  };
}

function Choice({ label, options, value, onPick, text }: { label: string; options: readonly number[]; value: number; onPick: (n: number) => void; text?: string }) {
  return (
    <section className="ed-choice">
      <h2>{label}</h2>
      <div role="group" aria-label={label}>
        {options.map((n) => <button key={n} type="button" aria-pressed={n === value} onClick={() => onPick(n)}>{n}</button>)}
      </div>
      {text && <p>{text}</p>}
    </section>
  );
}

interface EternalSetupProps {
  guide: GameGuide;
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

/** The first page: with whom, and which stage. */
export const EternalSetup: React.FC<EternalSetupProps> = ({ guide, choices, onChoose, error, unfinished, onOpenRoom, onJoin, onStart, onRules, onBackHome }) => {
  const { way, name, people, helpers, opponents } = choices;
  // Whoever has typed a code looks at it. On a phone the top of the page is out of sight then.
  const [typedCode, setTypedCode] = useState(false);
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { note.current?.scrollIntoView({ block: 'nearest' }); }, [error]);
  const problem = error && <p ref={note} className="ed-setup-error" role="alert">{error}</p>;
  const seats = way === 'device' ? people.length + helpers : 1 + opponents;
  return (
    <div className="ed ed-setup" style={{ backgroundImage: `linear-gradient(180deg, rgba(8,11,17,.66), rgba(8,11,17,.93)), url(${ED_CUTOUT_ASSETS.tabletopBg})` }}>
      <div className="ed-setup-card">
        <header className="tc-theme" data-theme={THEME}>
          <img src={ED_ASSETS.cover} alt="" />
          <div>
            <h1>Eternal Decks</h1>
            <p>Fill three lanes together, wake the Eternals, and end their curses before somebody runs out of cards.</p>
          </div>
          <GuideButton guide={guide} onRules={onRules} />
        </header>

        {!typedCode && problem}
        {unfinished}

        <WaysToPlay
          gameType={GAME_ID} theme={THEME} ways={['friends', 'computer', 'device', 'alone']} way={way} onWay={(next) => onChoose({ way: next })}
          texts={{ computer: 'You and it, on one team', alone: 'You lead three Golems' }} name={name} onName={(next) => onChoose({ name: next })}
          onOpen={onOpenRoom} onJoin={(code) => { setTypedCode(true); return onJoin(code); }} computersInRooms
        >
          <div className="wp-card">
            {way === 'computer' && (
              <>
                <NameInput label="Your name" value={name} onChange={(next) => { onChoose({ name: next }); savePlayerName(next); }} />
                <Choice label="How many computer partners?" options={[1, 2, 3]} value={opponents} onPick={(n) => onChoose({ opponents: n })} text="You play on one team, against the game." />
              </>
            )}
            {way === 'device' && (
              <>
                <Choice
                  label="How many of you?" options={[2, 3, 4]} value={people.length}
                  onPick={(n) => onChoose({ people: Array.from({ length: n }, (_, i) => people[i] ?? ''), helpers: Math.min(helpers, 4 - n) })}
                />
                <div className="ed-names">
                  {people.map((p, i) => <NameInput key={i} label={nameless(i)} value={p} onChange={(next) => onChoose({ people: people.map((q, j) => (j === i ? next : q)) })} />)}
                </div>
                {people.length < 4 && (
                  <Choice label="Computer partners" options={Array.from({ length: 5 - people.length }, (_, n) => n)} value={helpers} onPick={(n) => onChoose({ helpers: n })} />
                )}
              </>
            )}
            {way === 'alone' && <p>You play all three Golems, and you see all their cards. Each Golem has two discs, and a disc draws one card for it.</p>}
            <div className="ed-options">
              <StageChoice table={choices.table} mode={choices.mode} onChange={onChoose} />
              {seats === 2 && way !== 'alone' && choices.table !== 'F' && (
                <div>
                  <span>Your two colors</span>
                  <select aria-label="Your two colors" value={String(choices.swapSecond)} onChange={(e) => onChoose({ swapSecond: e.target.value === 'true' })}>
                    <option value="false">Red with green, blue with yellow</option>
                    <option value="true">Red with yellow, blue with green</option>
                  </select>
                </div>
              )}
            </div>
            <button type="button" className="wp-go" onClick={onStart}><Play size={19} aria-hidden="true" /> Start the game</button>
            <SeedInputRow value={choices.seed} onChange={(seed) => onChoose({ seed })} style={{ marginTop: 0 }} />
          </div>
        </WaysToPlay>
        {typedCode && problem}

        <button type="button" className="ed-btn ed-setup-back" onClick={onBackHome}><ArrowLeft size={17} /> All games</button>
      </div>
    </div>
  );
};
