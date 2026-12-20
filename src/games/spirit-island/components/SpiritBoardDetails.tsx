import { useId, type CSSProperties } from 'react';
import {
  Check, CircleDot, Layers, Leaf, MoveHorizontal, RefreshCw, Sparkles, Sprout, X, Zap,
} from 'lucide-react';
import { getMaxCardPlays, getMaxEnergyPerTurn, getPlayerElements, meetsElementThreshold } from '../engine/coreOps';
import { getPowerAvailability } from '../engine/gameEngine';
import { spiritInnates, SPIRITS } from '../engine/spirits';
import { ALL_ELEMENTS, type ElementType, type GameState, type PlayerState, type TrackSpace } from '../engine/types';
import { growthStepLabel } from '../tableRules';
import { ElementIcon } from './ElementIcon';
import { SpiritPortrait } from './SpiritPortrait';
import { TableDialog } from './TableDialog';

export type BoardPage = 'growth' | 'tracks' | 'innate' | 'rules';
type Track = 'energy' | 'plays';

const boardSections: Record<BoardPage, string> = {
  growth: 'Growth',
  tracks: 'Presence tracks',
  innate: 'Innate power',
  rules: 'Special rule',
};

interface GrowthChoicesProps {
  state: GameState;
  player: PlayerState;
  readOnly: boolean;
  onChoose: (id: string) => void;
  compact?: boolean;
}

export function GrowthChoices({ state, player, readOnly, onChoose, compact = false }: GrowthChoicesProps) {
  const spirit = SPIRITS[player.spiritId];
  const locked = readOnly || state.phase !== 'spirit_phase' || player.growthDone || Boolean(player.chosenGrowthId || state.pending);
  return (
    <div className="si-growth-choices" data-compact={compact}>
      {spirit.growthOptions.map(option => (
        <button type="button" className="si-growth-option" key={option.id} disabled={locked}
          data-chosen={player.chosenGrowthId === option.id} onClick={() => onChoose(option.id)}
          aria-label={`${option.label}. ${option.description}`} title={option.description}>
          <span className="si-growth-name">
            {option.label}{player.chosenGrowthId === option.id && <Check size={14} aria-label="Chosen" />}
          </span>
          {compact ? (
            <span className="si-growth-symbols" aria-hidden="true">
              {option.actions.map((action, index) => {
                if (action.type === 'reclaim_all') return <span key={index}><RefreshCw />Reclaim</span>;
                if (action.type === 'gain_power') return <span key={index}><Layers />Power</span>;
                if (action.type === 'gain_energy') return <span key={index}><Zap />+{action.amount} Energy</span>;
                if (action.type !== 'add_presence' || action.into) return <span key={index}><CircleDot />{growthStepLabel(action)}</span>;
                return (
                  <span key={index}>
                    <CircleDot />Presence <MoveHorizontal />{action.range}
                    {action.terrainFilter && <em>{action.terrainFilter.join('/')}</em>}
                  </span>
                );
              })}
            </span>
          ) : <span className="si-growth-description">{option.description}</span>}
        </button>
      ))}
    </div>
  );
}

export function ActiveElements({ player, compact = false }: { player: PlayerState; compact?: boolean }) {
  const elements = getPlayerElements(player);
  const shown = compact ? ALL_ELEMENTS.filter(el => elements[el] > 0) : ALL_ELEMENTS;
  return (
    <div className="si-board-elements" aria-label="Active elements">
      {shown.length ? shown.map(el => (
        <span key={el} data-inactive={elements[el] === 0} aria-label={`${elements[el]} ${el}`}>
          <ElementIcon element={el} count={elements[el]} size={compact ? 14 : 18} />
        </span>
      )) : <span className="si-tableau-muted">No active elements</span>}
    </div>
  );
}

export function trackBenefit(space: TrackSpace, track: Track) {
  const value = track === 'energy'
    ? `${space.value} Energy per turn`
    : `${space.value} card ${space.value === 1 ? 'play' : 'plays'}`;
  return value + (space.element ? ` + ${space.element}` : '') + (space.anyElement ? ' + any Element' : '') + (space.reclaimOne ? ' + Reclaim 1' : '');
}

function PresenceTracks({ state, player, readOnly, onSelect }: {
  state: GameState; player: PlayerState; readOnly: boolean; onSelect: (track: Track) => void;
}) {
  const spirit = SPIRITS[player.spiritId];
  const placement = state.pending?.type === 'place_presence' && state.pending.playerId === player.id
    ? state.pending : null;
  return (
    <div className="si-board-tracks">
      {(['energy', 'plays'] as const).map(track => {
        const energy = track === 'energy';
        const spaces = energy ? spirit.energyTrack : spirit.playsTrack;
        const revealed = energy ? player.energyTrackRevealed : player.playsTrackRevealed;
        const selected = placement?.selectedTrack === track;
        return (
          <section key={track} className="si-board-track">
            <h4>{energy ? <Zap size={16} /> : <Layers size={16} />}{energy ? 'Energy per turn' : 'Card plays'}
              <strong>{energy ? getMaxEnergyPerTurn(player) : getMaxCardPlays(player)}</strong>
            </h4>
            <ol>
              {spaces.map((space, index) => (
                <li key={index} data-covered={index >= revealed}
                  style={{ '--presence-color': player.color } as CSSProperties}
                  title={`${index < revealed ? 'Revealed' : 'Covered'} · ${trackBenefit(space, track)}`}
                  aria-label={`${index < revealed ? 'Revealed' : 'Covered'}, ${trackBenefit(space, track)}`}>
                  {index >= revealed && <i className="si-presence-disc" aria-hidden="true" />}
                  <span>{space.value}{space.element && <ElementIcon element={space.element} size={12} />}{space.anyElement && <Sparkles size={12} aria-label="Any Element" />}
                    {space.reclaimOne && <RefreshCw size={12} aria-label="Reclaim one" />}</span>
                </li>
              ))}
            </ol>
            <div className="si-track-next">{spaces[revealed] ? `Next space · ${trackBenefit(spaces[revealed], track)}` : 'All spaces revealed'}</div>
            {placement && (
              <button type="button" className="si-tableau-button" aria-pressed={selected}
                disabled={readOnly || !spaces[revealed]} onClick={() => onSelect(track)}>
                {selected && <Check size={14} />}{selected ? 'Selected for placement' : `Place from ${energy ? 'Energy' : 'Card Plays'}`}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}

interface SpiritBoardDetailsProps extends GrowthChoicesProps {
  page: BoardPage;
  onPage: (page: BoardPage) => void;
  onSelectTrack: (track: Track) => void;
  onUseInnate: (innateId: string) => void;
  onClose: () => void;
}

export function SpiritBoardDetails({
  state, player, readOnly, page, onPage, onChoose, onSelectTrack, onUseInnate, onClose,
}: SpiritBoardDetailsProps) {
  const titleId = useId();
  const spirit = SPIRITS[player.spiritId];
  const elements = getPlayerElements(player);

  function closeAnd(action: () => void) {
    onClose();
    action();
  }

  return (
    <TableDialog className="si-board-dialog" labelledBy={titleId} onDismiss={onClose}>
      <div className="si-board-inner">
        <header className="si-board-heading">
          <SpiritPortrait id={spirit.id} />
          <div><span>Spirit board</span><h2 id={titleId}>{spirit.name}</h2></div>
          <button type="button" className="si-tableau-icon-button" onClick={onClose} aria-label="Close spirit board"><X size={20} /></button>
        </header>
        <nav className="si-board-nav" aria-label="Spirit board sections">
          {(Object.keys(boardSections) as BoardPage[]).map(key => (
            <button key={key} type="button" aria-pressed={page === key} onClick={() => onPage(key)}>{boardSections[key]}</button>
          ))}
        </nav>
        <div className="si-board-content">
          {page === 'growth' && (
            <>
              <h3><Sprout />{player.growthDone ? 'Growth complete' : 'Growth options'}</h3>
              {readOnly && <p>{player.name} controls this spirit.</p>}
              {!readOnly && state.phase !== 'spirit_phase' && <p>Choose Growth during the Spirit Phase.</p>}
              {!readOnly && state.phase === 'spirit_phase' && state.pending && !player.growthDone && <p>Finish the current action to continue Growth.</p>}
              <GrowthChoices state={state} player={player} readOnly={readOnly} onChoose={id => closeAnd(() => onChoose(id))} />
            </>
          )}
          {page === 'tracks' && (
            <>
              <h3><CircleDot />Presence tracks</h3>
              <PresenceTracks state={state} player={player} readOnly={readOnly} onSelect={track => closeAnd(() => onSelectTrack(track))} />
            </>
          )}
          {page === 'innate' && spiritInnates(player.spiritId).map(innate => {
            const availability = getPowerAvailability(state, player, 'innate', innate.id);
            const canResolve = !readOnly && availability.canUse;
            return <section key={innate.id} className="si-board-innate">
              <h3><Sparkles />{innate.name}</h3>
              <p className="si-board-target">{availability.usesSlowAsFast ? 'Slow as Fast' : innate.speed === 'fast' || state.scenario === 'blitz' ? 'Fast' : 'Slow'} · {innate.target.targetDescription}</p>
              <h4>Your elements</h4>
              <ActiveElements player={player} />
              <ol className="si-innate-tiers">
                {innate.tiers.map(tier => {
                  const met = meetsElementThreshold(elements, tier.elements);
                  return (
                    <li key={tier.tierIndex} data-met={met}>
                      <span className="si-innate-cost">
                        {Object.entries(tier.elements).map(([element, count]) => (
                          <ElementIcon key={element} element={element as ElementType} size={15} count={count} />
                        ))}
                      </span>
                      <span>{tier.description}</span>
                      {met && <Check size={16} aria-label="Threshold met" />}
                    </li>
                  );
                })}
              </ol>
              <button type="button" className="si-tableau-button si-tableau-primary" disabled={!canResolve}
                onClick={() => closeAnd(() => onUseInnate(innate.id))}>
                <Sparkles size={15} />
                {readOnly ? `Controlled by ${player.name}` : canResolve
                  ? (availability.usesSlowAsFast ? 'Resolve innate as Fast' : 'Resolve innate power')
                  : availability.reason}
              </button>
            </section>;
          })}
          {page === 'rules' && (
            <>
              <h3><Leaf />{spirit.specialRuleName}</h3>
              <p className="si-board-rule">{spirit.specialRuleText}</p>
            </>
          )}
        </div>
      </div>
    </TableDialog>
  );
}
