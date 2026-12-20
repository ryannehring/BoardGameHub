import { useId } from 'react';
import { ADVERSARY_LIST, adversaryInPlay, readAdversary, type AdversaryId } from '../engine/adversaries';
import { readPrussiaLevel } from '../engine/prussia';
import { readScenario, SCENARIO_LIST, SCENARIOS } from '../engine/scenarios';
import type { AdversaryChoice, PrussiaLevel, ScenarioId } from '../engine/types';

export interface SpiritMatchOptions {
  /** Prussia keeps its own setting, so rooms and saves from before England still read. */
  prussiaLevel: PrussiaLevel | null;
  adversary: AdversaryChoice | null;
  scenario: ScenarioId | null;
  useBranchAndClawPowers: boolean;
  seed?: number;
}

export function readMatchOptions(settings?: Record<string, unknown>): SpiritMatchOptions {
  const prussiaLevel = readPrussiaLevel(settings?.prussiaLevel);
  return {
    prussiaLevel,
    adversary: prussiaLevel === null ? readAdversary(settings?.adversary) : null,
    scenario: readScenario(settings?.scenario),
    useBranchAndClawPowers: settings?.useBranchAndClawPowers === true,
    seed: typeof settings?.seed === 'number' && Number.isFinite(settings.seed) ? settings.seed : undefined,
  };
}

/** Both Adversary settings together, so choosing one always clears the other. */
export function chooseAdversary(value: string): Pick<SpiritMatchOptions, 'prussiaLevel' | 'adversary'> {
  const [id, level] = value.split(':');
  const prussiaLevel = id === 'prussia' ? readPrussiaLevel(Number(level)) : null;
  return { prussiaLevel, adversary: readAdversary({ id: id as AdversaryId, level: Number(level) }) };
}

interface Props {
  value: SpiritMatchOptions;
  onChange?: (patch: Partial<SpiritMatchOptions>) => void;
}

export function MatchOptions({ value, onChange }: Props) {
  const id = useId();
  const foe = adversaryInPlay(value);
  const scenario = value.scenario && SCENARIOS[value.scenario];
  const difficulty = (foe ? foe.def.levels[foe.level].difficulty : 0) + (scenario ? scenario.difficulty : 0);
  return (
    <div className="si-match-options">
      <div>
        <label htmlFor={id}>Adversary</label>
        <select id={id} value={foe ? `${foe.def.id}:${foe.level}` : ''} disabled={!onChange}
          onChange={event => onChange?.(chooseAdversary(event.target.value))}>
          <option value="">No adversary</option>
          {ADVERSARY_LIST.map(def => <optgroup key={def.id} label={def.name}>
            {def.levels.map((level, n) => <option key={n} value={`${def.id}:${n}`}>{def.shortName} · Level {n} (difficulty {level.difficulty})</option>)}
          </optgroup>)}
        </select>
        {foe && <details className="si-adversary-rules">
          <summary>Difficulty {foe.def.levels[foe.level].difficulty} · Rules in play</summary>
          <ul>
            {foe.def.loss && <li>{foe.def.loss}</li>}
            <li>Escalation. {foe.def.escalation}</li>
            {foe.def.levels.slice(1, foe.level + 1).map(level => <li key={level.rule}>{level.rule}</li>)}
          </ul>
        </details>}
      </div>
      <div>
        <label htmlFor={id + '-scenario'}>Scenario</label>
        <select id={id + '-scenario'} value={value.scenario ?? ''} disabled={!onChange}
          onChange={event => onChange?.({ scenario: readScenario(event.target.value) })}>
          <option value="">No scenario</option>
          {SCENARIO_LIST.map(def => <option key={def.id} value={def.id}>{def.name}{def.difficulty ? ` (difficulty +${def.difficulty})` : ''}</option>)}
        </select>
        {scenario && <>
          <p className="si-scenario-summary">{scenario.summary}</p>
          <details className="si-adversary-rules">
            <summary>{foe ? `Total difficulty ${difficulty}` : `Difficulty ${difficulty}`} · Rules in play</summary>
            <ul>{scenario.rules.map(rule => <li key={rule}>{rule}</li>)}</ul>
          </details>
        </>}
      </div>
      <label className="si-token-option">
        <input type="checkbox" checked={value.useBranchAndClawPowers} disabled={!onChange}
          onChange={event => onChange?.({ useBranchAndClawPowers: event.target.checked })}/>
        <span>Branch &amp; Claw<small>Adds 31 Minor and 21 Major Powers, 13 Fear cards, 7 Blight cards, and the Beasts, Disease, Strife and Wilds tokens.</small></span>
      </label>
    </div>
  );
}
