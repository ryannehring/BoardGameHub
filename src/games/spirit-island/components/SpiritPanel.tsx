import { useEffect, useState } from 'react';
import {
  Check, CheckCircle2, ChevronDown, CircleDot, Eye, Layers, RefreshCw, Sparkles, Sprout, Zap,
} from 'lucide-react';
import {
  cardPlaysUsed, getMaxCardPlays, getMaxEnergyPerTurn, getTotalSlowAsFastAllowance, hasReclaimOneUnlocked,
} from '../engine/coreOps';
import { getPowerAvailability } from '../engine/gameEngine';
import { SPIRITS } from '../engine/spirits';
import type { GameState, PlayerState } from '../engine/types';
import { PowerHand } from './PowerHand';
import { ActiveElements, GrowthChoices, SpiritBoardDetails, type BoardPage } from './SpiritBoardDetails';
import { SpiritPortrait } from './SpiritPortrait';
import './spiritTableau.css';

interface SpiritPanelProps {
  state: GameState;
  controlledPlayerId: string | null;
  onSelectPlayer: (index: number) => void;
  onChooseGrowth: (playerId: string, growthId: string) => void;
  onSelectPresenceTrack: (track: 'energy' | 'plays') => void;
  onReclaimOne: (playerId: string) => void;
  onTogglePlayCard: (playerId: string, cardId: string) => void;
  onToggleReady: (playerId: string) => void;
  onBeginUsePower: (playerId: string, sourceKind: 'card' | 'innate', powerId: string) => void;
  onZoomCard?: (cardId: string) => void;
}

function seatSummary(state: GameState, player: PlayerState) {
  if (state.phase === 'spirit_phase') {
    if (player.readyForNextPhase) return 'Ready';
    return player.growthDone ? `${cardPlaysUsed(player)}/${getMaxCardPlays(player)} played` : 'Growth';
  }
  if (state.phase === 'fast_powers' || state.phase === 'slow_powers') {
    const usable = player.played.filter(id => getPowerAvailability(state, player, 'card', id).canUse).length
      + Number(getPowerAvailability(state, player, 'innate', SPIRITS[player.spiritId].innate.id).canUse);
    return `${usable} ready`;
  }
  return null;
}

export function SpiritPanel({
  state, controlledPlayerId, onSelectPlayer, onChooseGrowth, onSelectPresenceTrack,
  onReclaimOne, onTogglePlayCard, onToggleReady, onBeginUsePower, onZoomCard,
}: SpiritPanelProps) {
  const [boardPage, setBoardPage] = useState<BoardPage | null>(null);
  const player = state.players[state.activePlayerIndex];
  useEffect(() => { setBoardPage(null); }, [player?.id]);
  if (!player) return null;

  const readOnly = controlledPlayerId !== null && controlledPlayerId !== player.id;
  const ownSeat = controlledPlayerId ? state.players.findIndex(p => p.id === controlledPlayerId) : -1;
  const spirit = SPIRITS[player.spiritId];
  const spiritPhase = state.phase === 'spirit_phase';
  const powersPhase = state.phase === 'fast_powers' || state.phase === 'slow_powers';
  const income = getMaxEnergyPerTurn(player);
  const plays = getMaxCardPlays(player);
  const innate = getPowerAvailability(state, player, 'innate', spirit.innate.id);
  const innateReady = !readOnly && innate.canUse;
  const slowAsFast = Math.max(0, getTotalSlowAsFastAllowance(player) - player.slowAsFastUsed);
  const chosenGrowth = spirit.growthOptions.find(opt => opt.id === player.chosenGrowthId);
  const placement = state.pending?.type === 'place_presence' && state.pending.playerId === player.id ? state.pending : null;
  const canReclaim = !readOnly && spiritPhase && !state.pending && hasReclaimOneUnlocked(player)
    && !player.reclaimOneUsedThisTurn && player.discard.length > 0;
  const resolveInnate = () => onBeginUsePower(player.id, 'innate', spirit.innate.id);

  return (
    <section className="spirit-dock si-spirit-tableau" aria-label="Spirit hand and board">
      <div className="si-tableau-command" data-extended={readOnly || Boolean(placement)}>
        <header className="si-tableau-identity">
          <SpiritPortrait id={spirit.id} />
          <div className="si-tableau-player">
            {state.players.length > 1 ? (
              <label className="si-seat-picker">
                <span className="si-seat-visible" aria-hidden="true">
                  <i style={{ background: player.color }} />{player.name}{controlledPlayerId === player.id && ' · You'}<ChevronDown size={12} />
                </span>
                <select aria-label="View player spirit" value={state.activePlayerIndex}
                  onChange={event => onSelectPlayer(Number(event.target.value))}>
                  {state.players.map((p, index) => {
                    const summary = seatSummary(state, p);
                    return <option key={p.id} value={index}>
                      {p.name}{p.id === controlledPlayerId && ' (You)'} · {SPIRITS[p.spiritId].name} · {p.energy} Energy{summary && ` · ${summary}`}
                    </option>;
                  })}
                </select>
              </label>
            ) : <span className="si-seat-visible"><i style={{ background: player.color }} />{player.name}</span>}
            <h2>{spirit.name}</h2>
          </div>
        </header>
        <div className="si-tableau-resources">
          <span title={`${player.energy} Energy available, ${income} Energy income per turn`}>
            <Zap size={15} className="si-tableau-energy" /><strong>{player.energy}</strong> Energy
          </span>
          <span title={`${cardPlaysUsed(player)} of ${plays} card plays used this turn`}>
            <Layers size={15} /><strong>{cardPlaysUsed(player)}/{plays}</strong> Plays
          </span>
          {canReclaim && <button type="button" onClick={() => onReclaimOne(player.id)}><RefreshCw size={12} />Reclaim 1</button>}
        </div>

        <div className="si-tableau-context">
          {readOnly ? (
            <>
              <div className="si-context-heading"><Eye size={15} />Viewing {player.name}</div>
              <div className="si-tableau-muted">This spirit is read-only.</div>
              {ownSeat >= 0 && <button type="button" className="si-tableau-button" onClick={() => onSelectPlayer(ownSeat)}>Back to my spirit</button>}
            </>
          ) : placement ? (
            <>
              <div className="si-context-heading"><CircleDot size={15} />Place Presence</div>
              <p className="si-tableau-muted si-desktop-context">Choose a track, then select a highlighted land.</p>
              <div className="si-presence-choice">
                {(['energy', 'plays'] as const).map(track => (
                  <button type="button" key={track} className="si-tableau-button"
                    aria-pressed={placement.selectedTrack === track}
                    disabled={track === 'energy' ? player.energyTrackRevealed >= spirit.energyTrack.length : player.playsTrackRevealed >= spirit.playsTrack.length}
                    onClick={() => onSelectPresenceTrack(track)}>
                    {placement.selectedTrack === track && <Check size={13} />}{track === 'energy' ? 'Energy' : 'Card plays'}
                  </button>
                ))}
              </div>
            </>
          ) : spiritPhase && !player.growthDone ? (
            <>
              <div className="si-desktop-context">
                <div className="si-context-heading"><Sprout size={15} />{chosenGrowth ? chosenGrowth.label : 'Choose Growth'}</div>
                {chosenGrowth
                  ? <p className="si-tableau-muted">Complete the current Growth action.</p>
                  : <GrowthChoices state={state} player={player} readOnly={readOnly} compact onChoose={id => onChooseGrowth(player.id, id)} />}
              </div>
              <button type="button" className="si-tableau-button si-tableau-primary si-mobile-context" onClick={() => setBoardPage('growth')}>
                <Sprout size={15} />{chosenGrowth ? 'View Growth' : 'Choose Growth'}
              </button>
            </>
          ) : spiritPhase ? (
            <>
              <div className="si-desktop-context">
                <div className="si-context-heading"><CheckCircle2 size={15} />Growth complete</div>
                {chosenGrowth && <p className="si-tableau-muted">{chosenGrowth.label}</p>}
                <ActiveElements player={player} compact />
              </div>
              <button type="button" className="si-tableau-button si-tableau-primary" disabled={Boolean(state.pending)}
                onClick={() => onToggleReady(player.id)}>
                <CheckCircle2 size={15} />
                {player.readyForNextPhase ? 'Unready' : state.players.length > 1 ? 'Mark ready' : 'Proceed to Fast Powers'}
              </button>
            </>
          ) : (
            <>
              <div className="si-desktop-context">
                <div className="si-context-heading"><Sparkles size={15} />Active elements</div>
                <ActiveElements player={player} compact />
              </div>
              {powersPhase && (innateReady ? (
                <button type="button" className="si-tableau-button si-tableau-primary" onClick={resolveInnate}>
                  <Sparkles size={15} />{innate.usesSlowAsFast ? 'Resolve innate as Fast' : 'Resolve innate power'}
                </button>
              ) : (
                <button type="button" className="si-tableau-button" title={innate.reason} onClick={() => setBoardPage('innate')}>
                  <Sparkles size={15} />View innate power
                </button>
              ))}
            </>
          )}
          {(player.bonusRange > 0 || (state.phase === 'fast_powers' && slowAsFast > 0)) && (
            <div className="si-tableau-modifiers">
              {player.bonusRange > 0 && <span>+{player.bonusRange} Range</span>}
              {state.phase === 'fast_powers' && slowAsFast > 0 && <span>{slowAsFast} Slow as Fast</span>}
            </div>
          )}
        </div>
      </div>
      <PowerHand state={state} player={player} readOnly={readOnly} innateReady={innateReady} onOpenBoard={setBoardPage}
        onToggle={id => onTogglePlayCard(player.id, id)} onResolve={id => onBeginUsePower(player.id, 'card', id)} onZoomCard={onZoomCard} />
      {boardPage && (
        <SpiritBoardDetails page={boardPage} state={state} player={player} readOnly={readOnly}
          onPage={setBoardPage} onClose={() => setBoardPage(null)} onSelectTrack={onSelectPresenceTrack}
          onChoose={id => onChooseGrowth(player.id, id)} onUseInnate={resolveInnate} />
      )}
    </section>
  );
}
