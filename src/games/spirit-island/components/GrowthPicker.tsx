import { useState } from 'react';
import { CircleDot, Layers, RefreshCw } from 'lucide-react';
import { SPIRITS } from '../engine/spirits';
import type { GameState, GrowthActionDef, PlayerState } from '../engine/types';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { growthStepLabel } from '../tableRules';
import { ownerOf } from '../tableTalk';
import './growth.css';

/** What one way to grow gives, line by line. */
export const GrowthSteps = ({ actions }: { actions: readonly GrowthActionDef[] }) => <>
  {actions.map((action, i) => <span key={i}>
    {action.type === 'gain_energy' ? <img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.energy} alt="" />
      : action.type === 'reclaim_all' || action.type === 'reclaim_one' ? <RefreshCw size={14} />
      : action.type === 'gain_power' || action.type === 'extra_card_play' ? <Layers size={14} /> : <CircleDot size={14} />}
    {growthStepLabel(action)}
  </span>)}
</>;

interface GrowthPickerProps {
  state: GameState;
  player: PlayerState;
  readOnly: boolean;
  onChoose: (id: string) => void;
  title?: string;
  /** One more button in the line of the title. */
  children?: React.ReactNode;
}

/** Growth cannot be taken back, so the first tap only picks, and the green button does it. */
export function GrowthPicker({ state, player, readOnly, onChoose, title, children }: GrowthPickerProps) {
  const [pick, setPick] = useState<string | null>(null);
  const locked = readOnly || state.phase !== 'spirit_phase' || player.growthDone || Boolean(player.chosenGrowthId || state.pending);
  const owner = state.pending ? ownerOf(state) : null;
  const waitingNote = !readOnly && state.phase === 'spirit_phase' && !player.growthDone && !player.chosenGrowthId && state.pending
    ? (owner && owner.id !== player.id ? `Waiting for ${owner.name}.` : 'Finish the open choice first.')
    : null;
  const { growthOptions } = SPIRITS[player.spiritId];
  return (
    <div className="si-grow">
      {title && <strong>{title}</strong>}
      <div className="si-grow-options">
        {growthOptions.map(option => (
          <button type="button" key={option.id} disabled={locked} aria-pressed={option.id === (player.chosenGrowthId ?? pick)} onClick={() => setPick(option.id)}>
            <strong>{option.label}</strong>
            <GrowthSteps actions={option.actions} />
          </button>
        ))}
      </div>
      {!locked && <button type="button" className="is-main" disabled={!pick} onClick={() => pick && onChoose(pick)}>{pick ? 'Grow this way' : 'Pick one'}</button>}
      {waitingNote && <span className="si-grow-wait">{waitingNote}</span>}
      {children}
    </div>
  );
}
