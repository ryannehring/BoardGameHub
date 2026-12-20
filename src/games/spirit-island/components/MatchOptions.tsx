import { useId } from 'react';
import { PRUSSIA, readPrussiaLevel } from '../engine/prussia';
import type { PrussiaLevel } from '../engine/types';

export interface SpiritMatchOptions {
  prussiaLevel: PrussiaLevel | null;
  useBranchAndClawPowers: boolean;
  seed?: number;
}

export function readMatchOptions(settings?: Record<string, unknown>): SpiritMatchOptions {
  return {
    prussiaLevel: readPrussiaLevel(settings?.prussiaLevel),
    useBranchAndClawPowers: settings?.useBranchAndClawPowers === true,
    seed: typeof settings?.seed === 'number' && Number.isFinite(settings.seed) ? settings.seed : undefined,
  };
}

interface Props {
  value: SpiritMatchOptions;
  onChange?: (patch: Partial<SpiritMatchOptions>) => void;
}

export function MatchOptions({ value, onChange }: Props) {
  const id = useId();
  const level = value.prussiaLevel;
  return (
    <div className="si-match-options">
      <div>
        <label htmlFor={id}>Adversary</label>
        <select id={id} value={level ?? ''} disabled={!onChange}
          onChange={event => onChange?.({ prussiaLevel: event.target.value === '' ? null : readPrussiaLevel(Number(event.target.value)) })}>
          <option value="">No adversary</option>
          {PRUSSIA.map((_, n) => <option key={n} value={n}>Brandenburg-Prussia · Level {n}</option>)}
        </select>
        {level !== null && <details className="si-adversary-rules">
          <summary>Difficulty {PRUSSIA[level].difficulty} · Rules in play</summary>
          <ul>{PRUSSIA.slice(0, level + 1).map(rule => <li key={rule.difficulty}>{rule.rule}</li>)}</ul>
        </details>}
      </div>
      <label className="si-token-option">
        <input type="checkbox" checked={value.useBranchAndClawPowers} disabled={!onChange}
          onChange={event => onChange?.({ useBranchAndClawPowers: event.target.checked })}/>
        <span>Branch &amp; Claw<small>Adds 31 Minor and 21 Major Powers, 13 Fear cards, 7 Blight cards, and the Beasts, Disease, Strife and Wilds tokens.</small></span>
      </label>
    </div>
  );
}
