import { useId, type CSSProperties } from 'react';
import { Check, CircleDot, Layers, Leaf, RefreshCw, Sparkles, Sprout, X, Zap } from 'lucide-react';
import { getMaxCardPlays, getMaxEnergyPerTurn, getPlayerElements, meetsElementThreshold } from '../engine/coreOps';
import { spiritInnates, SPIRITS } from '../engine/spirits';
import { ALL_ELEMENTS, type ElementType, type GameState, type PlayerState, type TrackSpace } from '../engine/types';
import { innateCommand } from '../powerPresentation';
import { ElementIcon } from './ElementIcon';
import { GrowthPicker } from './GrowthPicker';
import { SpiritPortrait } from './SpiritPortrait';
import { TableDialog } from './TableDialog';

export type BoardPage = 'growth' | 'tracks' | 'innate' | 'rules';
type Track = 'energy' | 'plays';

const boardSections: Record<BoardPage, string> = {
  growth: 'How to grow',
  tracks: 'Your Presence',
  innate: 'Innate power',
  rules: 'Special rule',
};

function ActiveElements({ player }: { player: PlayerState }) {
  const elements = getPlayerElements(player);
  return (
    <div className="si-board-elements">
      {ALL_ELEMENTS.map(el => (
        <span key={el} data-inactive={elements[el] === 0} aria-label={`${elements[el]} ${el}`}>
          <ElementIcon element={el} count={elements[el]} size={20} />
        </span>
      ))}
    </div>
  );
}

export function trackBenefit(space: TrackSpace, track: Track) {
  const value = track === 'energy'
    ? `${space.value} Energy each turn`
    : `${space.value} ${space.value === 1 ? 'card' : 'cards'} each turn`;
  return value + (space.element ? ` + ${space.element}` : '') + (space.anyElement ? ' + any element' : '') + (space.reclaimOne ? ' + take back 1 card' : '');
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
            <h4>{energy ? <Zap size={16} /> : <Layers size={16} />}{energy ? 'Energy each turn' : 'Cards each turn'}
              <strong>{energy ? getMaxEnergyPerTurn(player) : getMaxCardPlays(player)}</strong>
            </h4>
            <ol>
              {spaces.map((space, index) => (
                <li key={index} data-covered={index >= revealed}
                  style={{ '--presence-color': player.color } as CSSProperties}
                  aria-label={`${trackBenefit(space, track)}${index < revealed ? '' : ', still covered'}`}>
                  {index >= revealed && <i className="si-presence-disc" aria-hidden="true" />}
                  <span>{space.value}{space.element && <ElementIcon element={space.element} size={12} />}{space.anyElement && <Sparkles size={12} />}
                    {space.reclaimOne && <RefreshCw size={12} />}</span>
                </li>
              ))}
            </ol>
            <div className="si-track-next">{spaces[revealed] ? `Next: ${trackBenefit(spaces[revealed], track)}` : 'Every number is uncovered.'}</div>
            {placement && (
              <button type="button" className="si-tableau-button" aria-pressed={selected}
                disabled={readOnly || !spaces[revealed]} onClick={() => onSelect(track)}>
                {selected && <Check size={14} />}{selected ? 'It comes from this row' : 'Take it from this row'}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}

interface SpiritBoardDetailsProps {
  state: GameState;
  player: PlayerState;
  readOnly: boolean;
  onChoose: (id: string) => void;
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
              <h3><Sprout />How to grow</h3>
              <p>{readOnly ? `Only ${player.name} chooses here.` : state.phase !== 'spirit_phase' || player.growthDone ? 'You pick one of these at the start of every turn.'
                : state.pending ? 'Finish the open choice first.' : 'Pick one. You get everything that stands on it.'}</p>
              <GrowthPicker state={state} player={player} readOnly={readOnly} onChoose={id => closeAnd(() => onChoose(id))} />
            </>
          )}
          {page === 'tracks' && (
            <>
              <h3><CircleDot />{readOnly ? `Presence of ${player.name}` : 'Your Presence'}</h3>
              <p>Each piece that goes to the island uncovers the next number of its row. The last uncovered number counts.</p>
              <PresenceTracks state={state} player={player} readOnly={readOnly} onSelect={track => closeAnd(() => onSelectTrack(track))} />
            </>
          )}
          {page === 'innate' && spiritInnates(player.spiritId).map(innate => {
            const { canUse, label, speed } = innateCommand(state, player, innate, readOnly);
            return <section key={innate.id} className="si-board-innate">
              <h3><Sparkles />{innate.name}</h3>
              <p className="si-board-target">{speed === 'fast' ? 'Fast' : 'Slow'}. {innate.target.targetDescription}</p>
              <h4>{readOnly ? `Elements of ${player.name}` : 'Your elements'} this turn</h4>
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
                      {met && <Check size={16} aria-label="Works with these elements" />}
                    </li>
                  );
                })}
              </ol>
              <button type="button" className="si-tableau-button si-tableau-primary" disabled={!canUse}
                onClick={() => closeAnd(() => onUseInnate(innate.id))}>
                <Sparkles size={15} />{label}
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
