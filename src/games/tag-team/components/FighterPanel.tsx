import React from 'react';
import { AnimatedBattleTarget, type TargetVfxState } from '../../../hub/animations';
import { FEY_FOLK, FIGHTERS } from '../fighters';
import { faceName, SignIcon, tokensOf } from '../signs';
import { capital, feyInRing } from '../tagTeamEngine';
import type { HelpTarget } from '../TagTeamHelpCard';
import type { FighterRuntimeState, TagTeamPlayerState } from '../types';
import { TT_CUTOUT_ASSETS } from '../ttCutoutAssets';

/** The health that counts now. The Fey Folk have three tracks, and only the one in the ring can lose health. */
export function inRing(f: FighterRuntimeState, shown: number): { hp: number; max: number } {
  const i = f.fighterId === 'the-fey-folk' ? feyInRing(f) : null;
  if (i === null || !f.feySprites) return { hp: shown, max: f.maxHp };
  const resting = f.feySprites.reduce((sum, hp, k) => sum + (k === i ? 0 : hp), 0);
  return { hp: Math.max(0, shown - resting), max: FEY_FOLK[i].health };
}

const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);

export const HealthLine: React.FC<{ hp: number; max: number; change?: number; changeKey?: string; out?: boolean }> = ({ hp, max, change = 0, changeKey, out }) => {
  const part = Math.max(0, Math.min(1, hp / Math.max(1, max)));
  return (
    <span className="tt-health" data-level={part > 0.5 ? 'high' : part > 0.25 ? 'mid' : 'low'}>
      <span className="tt-bar" aria-hidden="true"><i style={{ width: `${part * 100}%` }} /></span>
      <span className="tt-health-num"><i className="tt-gem" aria-hidden="true" /> <b>{hp}</b><small aria-hidden="true">/{max}</small><span className="tt-sr"> of {max} health</span></span>
      {change !== 0 && <em key={changeKey} className="tt-change" data-good={change > 0 || undefined}>{signed(change)}</em>}
      {out && <strong className="tt-out">Knocked out</strong>}
    </span>
  );
};

const CUBES = 8;

export const PowerLine: React.FC<{ power: number; change?: number; changeKey?: string; short?: boolean }> = ({ power, change = 0, changeKey, short }) => (
  <span className="tt-power">
    {!short && <span>Power</span>}
    <span className="tt-cubes" aria-hidden="true">
      {Array.from({ length: short ? 1 : Math.min(CUBES, power) }, (_, i) => <img key={i} src={TT_CUTOUT_ASSETS.tokens.powerCube} alt="" />)}
    </span>
    <b>{power}</b>{short && <span className="tt-sr"> Power</span>}
    {change !== 0 && <em key={changeKey} className="tt-change is-power">{signed(change)}</em>}
  </span>
);

interface FighterPanelProps {
  fighter: FighterRuntimeState;
  player: TagTeamPlayerState;
  /** Cards turned over in this round. */
  turn: number;
  hp: number;
  power: number;
  hpChange: number;
  powerChange: number;
  changeKey?: string;
  hit?: TargetVfxState;
  /** Whose card is turned over, or comes next. */
  mark?: string;
  out: boolean;
  className?: string;
  style?: React.CSSProperties;
  onHelp: (target: HelpTarget) => void;
}

export const FighterPanel: React.FC<FighterPanelProps> = ({ fighter: f, player, turn, hp, power, hpChange, powerChange, changeKey, hit = 'idle', mark, out, className = '', style, onHelp }) => {
  const def = FIGHTERS[f.fighterId];
  const ring = f.fighterId === 'the-fey-folk' ? feyInRing(f) : null;
  return (
    <AnimatedBattleTarget
      effect={hit} effectKey={changeKey} className={`tt-fighter${mark ? ' is-active' : ''}${out ? ' is-out' : ''} ${className}`.trim()}
      style={{ '--tt-fighter-color': def.color, ...style } as React.CSSProperties}
    >
      <button type="button" className="tt-fighter-face" onClick={() => onHelp({ kind: 'fighter', id: f.fighterId, now: f, back: f.isBear || f.isBroken })} aria-label={`${faceName(f)}: board and cards`}>
        <img src={def.portraitUrl} alt="" />
        <span><b>{faceName(f)}</b><small>{mark ?? def.nickname}</small></span>
      </button>
      <HealthLine {...inRing(f, hp)} change={hpChange} changeKey={changeKey} out={out} />
      {f.feySprites && (
        <span className="tt-fey">
          {FEY_FOLK.map(({ name, health }, i) => (
            <span key={name} data-now={i === ring || undefined} data-gone={f.feySprites![i] <= 0 || undefined}>
              {capital(name.replace('the ', ''))} {f.feySprites![i] <= 0 ? '👻' : i === ring ? '' : health}
            </span>
          ))}
        </span>
      )}
      <PowerLine power={power} change={powerChange} changeKey={changeKey} />
      <span className="tt-tokens">
        {tokensOf(f, player, turn, hp).map(({ id, label }) => (
          <button key={id} type="button" data-token={id} onClick={() => (id === 'tree' ? onHelp({ kind: 'fighter', id: 'merlin', now: f, back: true }) : onHelp({ kind: 'sign', id }))}>
            <SignIcon id={id} /> {label}
          </button>
        ))}
      </span>
    </AnimatedBattleTarget>
  );
};
