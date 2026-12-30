import { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { SeedInputRow } from '../../../hub/SeedControls';
import { ADVERSARY_LIST, adversaryInPlay, readAdversary, type AdversaryId } from '../engine/adversaries';
import { readPrussiaLevel } from '../engine/prussia';
import { readScenario, SCENARIO_LIST, SCENARIOS } from '../engine/scenarios';
import type { AdversaryChoice, PrussiaLevel, ScenarioId } from '../engine/types';
import './spiritPick.css';

export interface SpiritMatchOptions {
  /** Prussia keeps its own setting, so rooms and saves from before England still read. */
  prussiaLevel: PrussiaLevel | null;
  adversary: AdversaryChoice | null;
  scenario: ScenarioId | null;
  useBranchAndClawPowers: boolean;
}

export function readMatchOptions(settings?: Record<string, unknown>): SpiritMatchOptions {
  const prussiaLevel = readPrussiaLevel(settings?.prussiaLevel);
  return {
    prussiaLevel,
    adversary: prussiaLevel === null ? readAdversary(settings?.adversary) : null,
    scenario: readScenario(settings?.scenario),
    useBranchAndClawPowers: settings?.useBranchAndClawPowers === true,
  };
}

/** Both Adversary settings together, so choosing one always clears the other. */
export function chooseAdversary(value: string): Pick<SpiritMatchOptions, 'prussiaLevel' | 'adversary'> {
  const [id, level] = value.split(':');
  const prussiaLevel = id === 'prussia' ? readPrussiaLevel(Number(level)) : null;
  return { prussiaLevel, adversary: readAdversary({ id: id as AdversaryId, level: Number(level) }) };
}

/** What differs from the plain game, for the people who did not set it up. */
export function optionsText(value: SpiritMatchOptions, blighted: boolean): string | null {
  const foe = adversaryInPlay(value);
  return [
    foe && `${foe.def.name}, level ${foe.level}`,
    value.scenario && SCENARIOS[value.scenario].name,
    value.useBranchAndClawPowers && 'Branch & Claw',
    !blighted && 'no Blighted Island card',
  ].filter(Boolean).join(' · ') || null;
}

interface MatchOptionsProps {
  value: SpiritMatchOptions;
  blighted: boolean;
  seed: string;
  onChange: (patch: Partial<SpiritMatchOptions>) => void;
  onBlighted: (on: boolean) => void;
  onSeed: (text: string) => void;
}

/** Everything a host can change about the game. Folded away: a first game needs none of it. */
export function MatchOptions({ value, blighted, seed, onChange, onBlighted, onSeed }: MatchOptionsProps) {
  const id = useId();
  const foe = adversaryInPlay(value);
  const scenario = value.scenario && SCENARIOS[value.scenario];
  return <details className="si-options">
    <summary><span><b>Change the game</b><small>{optionsText(value, blighted) ?? 'Leave it as it is for a first game'}</small></span><ChevronDown size={20} aria-hidden="true" /></summary>
    <div>
      <label>
        Blighted Island card
        <input type="checkbox" checked={blighted} onChange={event => onBlighted(event.target.checked)} />
        <small>When the first Blight is used up, a card brings more of it, at a price. Without the card there is only one supply, of 5 for each player.</small>
      </label>
      <label>
        Branch &amp; Claw
        <input type="checkbox" checked={value.useBranchAndClawPowers} onChange={event => onChange({ useBranchAndClawPowers: event.target.checked })} />
        <small>More cards from the first expansion, with Beasts, Disease, Strife and Wilds. For people who know the game.</small>
      </label>
      <div>
        <label htmlFor={id}>Adversary</label>
        <select id={id} value={foe ? `${foe.def.id}:${foe.level}` : ''} onChange={event => onChange(chooseAdversary(event.target.value))}>
          <option value="">None</option>
          {ADVERSARY_LIST.map(def => <optgroup key={def.id} label={def.name}>
            {def.levels.map((level, n) => <option key={n} value={`${def.id}:${n}`}>{def.shortName}, level {n} (difficulty {level.difficulty})</option>)}
          </optgroup>)}
        </select>
        <small>A nation with rules of its own that make the game harder.</small>
        {foe && <details><summary>What changes</summary><ul>
          {foe.def.loss && <li>{foe.def.loss}</li>}
          <li>{foe.def.escalation}</li>
          {foe.def.levels.slice(1, foe.level + 1).map(level => <li key={level.rule}>{level.rule}</li>)}
        </ul></details>}
      </div>
      <div>
        <label htmlFor={id + '-scenario'}>Scenario</label>
        <select id={id + '-scenario'} value={value.scenario ?? ''} onChange={event => onChange({ scenario: readScenario(event.target.value) })}>
          <option value="">None</option>
          {SCENARIO_LIST.map(def => <option key={def.id} value={def.id}>{def.name}{def.difficulty ? ` (difficulty +${def.difficulty})` : ''}</option>)}
        </select>
        <small>{scenario ? scenario.summary : 'Another way to win or lose.'}</small>
        {scenario && <details><summary>What changes</summary><ul>{scenario.rules.map(rule => <li key={rule}>{rule}</li>)}</ul></details>}
      </div>
      <SeedInputRow value={seed} onChange={onSeed} style={{ marginTop: 0 }} />
    </div>
  </details>;
}
