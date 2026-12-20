import {
  ArrowRight, Castle, ChevronDown, CircleDot, FastForward, Footprints,
  MapPin, Play, ScrollText, Shield, Ship, Sprout, Star, Swords, Zap,
} from 'lucide-react';
import { canBuild, canRavage, dahanLossFrom, getEffectiveDefend, invaderHealth, isSacredSite, landMatchesInvaderCard, ravageAttack } from '../engine/coreOps';
import { getPowerAvailability } from '../engine/gameEngine';
import { BLIGHT_CARDS } from '../engine/powers';
import { SPIRITS } from '../engine/spirits';
import type { GameState, InvaderSubPhase, LandState, PendingInteraction } from '../engine/types';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { TERRAIN_META } from './ElementIcon';
import { IslandResources, InvaderTrack } from './IslandTrack';
import './turnHud.css';

interface LandInspectorProps {
  state: GameState;
  controlledPlayerId?: string | null;
  onStepInvader: () => void;
  onAutoRunInvader: () => void;
  onAdvancePowers: () => void;
  onInspectBlightCard?: () => void;
  onInspectLastFearCard?: () => void;
}

const invaderSteps: Record<InvaderSubPhase, { step: number; title: string; action: string }> = {
  blighted_island: { step: 1, title: 'Island effects', action: 'Check island' },
  fear: { step: 2, title: 'Earned Fear', action: 'Resolve Fear' },
  immigration: { step: 3, title: 'Extra Build', action: 'Resolve extra Build' },
  ravage: { step: 3, title: 'Ravage', action: 'Resolve Ravage' },
  build: { step: 4, title: 'Build', action: 'Resolve Build' },
  explore: { step: 5, title: 'Explore', action: 'Reveal & explore' },
  advance: { step: 6, title: 'Advance the cards', action: 'Start Slow powers' },
};

type Guidance = [title: string, instruction: string];

function pendingGuidance(action: PendingInteraction): Guidance {
  switch (action.type) {
    case 'place_presence': return ['Place Presence', action.fromDestroyed ? 'A destroyed Presence returns. Choose a highlighted land.' : 'Choose a track, then a highlighted land on the island.'];
    case 'target_power': return action.targetDef.targetType === 'land'
      ? ['Target a power', action.validLandIds.length ? `Choose a highlighted land for ${action.powerName}.` : 'No land is in range. Cancel targeting to choose another power.']
      : ['Target a spirit', `Choose a spirit for ${action.powerName}.`];
    case 'push_tokens': return ['Push pieces', action.required ? 'Choose a highlighted adjacent destination on the island.' : 'Choose an adjacent destination on the island, or finish the push.'];
    case 'gather_tokens': return ['Gather pieces', action.required ? 'Choose an adjacent source on the island.' : 'Choose an adjacent source on the island, or finish gathering.'];
    case 'blight_cascade': return ['Blight cascade', `Choose an adjacent land to receive Blight from ${action.sourceLandId}.`];
    case 'destroy_presence': return ['Remove Presence', 'Choose a highlighted land with Presence.'];
    case 'prussia_land_rush': return ['Land Rush', `Choose a highlighted land on board ${action.boardId} for the new Town.`];
    case 'choose_fear_land': return ['Resolve Fear', 'Choose a highlighted land for the Fear effect.'];
    case 'choose_effect_land': return [action.title, action.description];
    case 'effect_step': return ['Resolving', 'The effect is finishing.'];
    case 'assign_damage': return ['Assign damage', `Assign the remaining ${action.remainingDamage} damage in land ${action.landId}.`];
    case 'gain_power_deck': return ['Gain a power', 'Choose the Minor or Major Power deck.'];
    case 'gain_power_draft': return ['Choose a power', 'Choose one of the drawn Power cards.'];
    case 'forget_power': return ['Forget a power', 'Choose a Power card to forget.'];
    case 'reclaim_one': return ['Reclaim a power', 'Choose a discarded Power card to return to hand.'];
    case 'choose_elements': return ['Choose elements', 'Select the elements for this power.'];
    case 'repeat_power': return ['Repeat a power', 'Choose a Power card to repeat, or skip the repeat.'];
    case 'choose_option': return [action.title, 'Choose an option to continue.'];
  }
}

function invaderGuidance(state: GameState, step: InvaderSubPhase): string {
  switch (step) {
    case 'blighted_island': {
      const card = state.isBlightedIsland && state.blightCardId && BLIGHT_CARDS[state.blightCardId];
      return card ? card.name + '. ' + card.ongoingText : 'The island is healthy. Continue to earned Fear.';
    }
    case 'fear': {
      const count = state.earnedFearCards.length;
      return count ? `Resolve ${count} earned Fear ${count === 1 ? 'card' : 'cards'} at the current Terror level.` : 'No earned Fear cards to resolve.';
    }
    case 'immigration': return state.immigrationCard ? `Invaders build once more in lands matching ${state.immigrationCard.label}.` : 'No card is waiting for an extra Build.';
    case 'ravage': return state.ravageCard ? `Invaders attack in lands matching ${state.ravageCard.label}.` : 'The Ravage space is empty this turn.';
    case 'build': return state.buildCard ? `Invaders build in occupied lands matching ${state.buildCard.label}.` : 'The Build space is empty this turn.';
    case 'explore': return state.invaderDeck.length ? 'Reveal the next card to find where Explorers arrive.' : 'The Invader deck is empty.';
    case 'advance': return 'Slide Build to Ravage and Explore to Build.';
  }
}

function phaseGuidance(state: GameState, controlledPlayerId?: string | null): Guidance {
  if (state.pending) {
    const action = state.pending;
    if (controlledPlayerId && 'playerId' in action && action.playerId !== controlledPlayerId) {
      const owner = state.players.find(player => player.id === action.playerId);
      return ['Waiting for a spirit', `${owner?.name ?? 'Another player'} is resolving a choice.`];
    }
    return pendingGuidance(action);
  }
  if (state.phase === 'spirit_phase') {
    const active = state.players[state.activePlayerIndex];
    const player = controlledPlayerId ? state.players.find(p => p.id === controlledPlayerId) : active;
    if (!player) return ['Choose your seat', 'Select a spirit seat to join this game.'];
    if (player.readyForNextPhase) {
      const others = state.players.filter(p => !p.readyForNextPhase).map(p => p.name);
      return ['Spirit ready', others.length
        ? controlledPlayerId ? `Waiting for ${others.join(', ')} to finish planning.` : `Select ${others[0]} in the spirit panel to continue planning.`
        : 'All spirits are ready for Fast powers.'];
    }
    if (active?.id !== player.id) return ['Plan your turn', `Select ${player.name} in the spirit panel to continue.`];
    if (!player.growthDone) return ['Choose growth', 'Choose a Growth option on your spirit panel.'];
    return ['Play powers', 'Choose cards from your hand, then mark your spirit ready.'];
  }
  if (state.phase === 'invader_phase' && state.invaderSubPhase) {
    return [invaderSteps[state.invaderSubPhase].title, invaderGuidance(state, state.invaderSubPhase)];
  }
  if (state.phase === 'fast_powers' || state.phase === 'slow_powers') {
    const speed = state.phase === 'fast_powers' ? 'Fast' : 'Slow';
    const available = state.players.some(p => p.played.some(id => getPowerAvailability(state, p, 'card', id).canUse)
      || getPowerAvailability(state, p, 'innate', SPIRITS[p.spiritId].innate.id).canUse);
    return [speed + ' powers', available ? 'Use available cards and innates on the spirit panel, or pass.' : `No more powers are available in the ${speed} phase.`];
  }
  if (state.phase === 'game_over') return [state.winner === 'spirits' ? 'Spirit victory' : 'Invader victory', state.winLossReason ?? 'The game has ended.'];
  return ['Setup', 'Prepare the island and choose your spirits.'];
}

function PhaseController({ state, controlledPlayerId, onStepInvader, onAutoRunInvader, onAdvancePowers }: LandInspectorProps) {
  const [title, text] = phaseGuidance(state, controlledPlayerId);
  const Icon = state.phase === 'fast_powers' ? Zap : state.phase === 'slow_powers' ? Footprints : state.phase === 'invader_phase' ? Ship : Sprout;
  const invaderStep = state.phase === 'invader_phase' && state.invaderSubPhase ? invaderSteps[state.invaderSubPhase] : null;
  const powers = state.phase === 'fast_powers' || state.phase === 'slow_powers';
  return (
    <section className="si-phase-controller" aria-label="Phase action">
      <div className="si-guide-heading">
        <span className="si-guide-icon"><Icon size={16} aria-hidden="true" /></span>
        <h2>{title}</h2>
        {invaderStep && !state.pending && <span className="si-step-count" aria-label={`Invader step ${invaderStep.step} of 6`}>{invaderStep.step} / 6</span>}
      </div>
      <p aria-live="polite">{text}</p>
      {powers && (
        <button type="button" className="si-advance-action" disabled={!!state.pending} onClick={onAdvancePowers}>
          {state.phase === 'fast_powers' ? 'Start Invader phase' : `Finish turn ${state.turn}`} <ArrowRight size={15} />
        </button>
      )}
      {invaderStep && (
        <div className="si-invader-actions">
          <button type="button" className="si-advance-action" disabled={!!state.pending} onClick={onStepInvader}>
            <Play size={13} /> {invaderStep.action}
          </button>
          <button type="button" className="si-auto-action" disabled={!!state.pending} onClick={onAutoRunInvader}
            title="Resolve the remaining Invader steps. Pauses for choices." aria-label="Auto-run Invader steps">
            <FastForward size={13} /> Auto
          </button>
        </div>
      )}
    </section>
  );
}

/** Branch & Claw effects on a land that last until the end of the turn. */
export function landEffects(land: LandState): string[] {
  return [
    land.skipRavage && 'No Ravage this turn',
    land.skipBuild && 'No Build this turn',
    land.skipExplore && 'No Explore this turn',
    land.ravageBecomesBuild && 'Ravage becomes a Build',
    land.ravageTurnedBy && 'Ravage hits adjacent Invaders',
    land.mistsBy && 'New Invaders may be Pushed',
    land.dread && 'Fear from Powers here also adds Defend',
    land.portents && `Next destroyed Invader: +${land.portents} Fear`,
    land.dahanHealthBonus && `Dahan +${land.dahanHealthBonus} Health`,
  ].filter((label): label is string => Boolean(label));
}

function LandContent({ land, state }: { land: LandState; state: GameState }) {
  const { terrain, invaders } = land;
  const defend = getEffectiveDefend(state, land);
  const attack = ravageAttack(state, land);
  const damage = Math.max(0, attack - defend);
  const survivors = land.dahan - dahanLossFrom(land, damage).lost;
  const counter = 2 * (land.dahanStrikeSimultaneous ? land.dahan : survivors);
  const nextStep = state.phase === 'invader_phase' && state.invaderSubPhase ? invaderSteps[state.invaderSubPhase].step : 0;
  const nextTurn = state.phase === 'slow_powers';
  const invadersAct = invaders.length > 0 && (nextTurn || !land.skipInvaderActions) && !state.winner;
  const ravaging = invadersAct && (nextTurn || canRavage(land)) && nextStep <= invaderSteps.ravage.step && landMatchesInvaderCard(land, state.ravageCard);
  const building = invadersAct && (nextTurn || canBuild(state, land)) && nextStep <= invaderSteps.build.step && landMatchesInvaderCard(land, state.buildCard);
  const presences = state.players.filter(player => (land.presence[player.id] ?? 0) > 0);
  return (
    <div className="si-land-content">
      <div className="si-land-facts">
        <span>{land.isCoastal ? 'Coastal' : 'Inland'} {TERRAIN_META[terrain].label}</span>
        <span><img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.dahan} alt="" width="14" height="14" style={{ objectFit: 'contain', verticalAlign: '-2px', marginRight: 3 }} />{land.dahan} Dahan{land.dahan > 0 && land.dahanDamage > 0 && ` (${land.dahanDamage} damage)`}</span>
        <span><img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens.blight} alt="" width="14" height="14" style={{ objectFit: 'contain', verticalAlign: '-2px', marginRight: 3 }} />{land.blight} Blight</span>
        {defend > 0 && <span><Shield size={12} /> Defend {defend}</span>}
        {(land.wilds ?? 0) > 0 && <span className="si-wilds" title="Remove one Wilds to prevent the next Explore here.">Wilds ×{land.wilds}</span>}
        {(land.disease ?? 0) > 0 && <span className="si-disease" title="Remove one Disease to prevent the next Build here.">Disease ×{land.disease}</span>}
        {(land.beasts ?? 0) > 0 && <span className="si-beasts" title="Beasts strengthen some powers and Fear cards.">Beasts ×{land.beasts}</span>}
        {landEffects(land).map(effect => <span key={effect}>{effect}</span>)}
        {land.skipInvaderActions && <span>Skip Invader actions</span>}
        {land.dahanInvulnerable && <span>Dahan protected</span>}
        {land.dahanStrikeSimultaneous && <span>Dahan strike simultaneously</span>}
        {land.preventBlight && <span>Blight prevented</span>}
      </div>
      {ravaging && (
        <div className="si-land-forecast">
          <strong><Swords size={13} /> {nextTurn ? `Turn ${state.turn + 1} Ravage` : 'Ravage forecast'}</strong>
          {nextTurn
            ? <p>Current Invaders have {attack} attack. Temporary defenses expire when Time Passes.</p>
            : <>
              <p>{attack} attack − {defend} Defend = {damage} damage. {damage >= 2 && !land.preventBlight ? 'Adds Blight.' : 'Land avoids Blight.'}</p>
              {land.dahan > 0 && <p>{survivors} Dahan survive. {counter} damage in return.</p>}
            </>}
        </div>
      )}
      {building && <p className="si-land-build"><Castle size={13} /> {(land.disease ?? 0) > 0 ? 'Disease will prevent this Build.' : `Invaders will Build here${nextTurn ? ' next turn' : ''}.`}</p>}
      <h3>Invaders <span>{invaders.length}</span></h3>
      {invaders.length > 0 && (
        <ul className="si-land-units">
          {invaders.map(unit => (
            <li key={unit.id}><span><img src={SPIRIT_ISLAND_DELUXE_ASSETS.tokens[unit.type]} alt="" width="14" height="14" style={{ objectFit: 'contain', verticalAlign: '-2px', marginRight: 4 }} />{unit.type}</span><span className={unit.damage ? 'damaged' : ''}>{unit.strife ? `${unit.strife} Strife · ` : ''}{invaderHealth(state, unit) - unit.damage}/{invaderHealth(state, unit)} HP</span></li>
          ))}
        </ul>
      )}
      <h3>Presence <span>{presences.reduce((sum, player) => sum + land.presence[player.id], 0)}</span></h3>
      {presences.map(player => (
        <div className="si-land-presence" key={player.id}>
          <CircleDot size={12} color={player.color} aria-hidden="true" /> <span>{player.name}</span>
          {isSacredSite(player, land) && <span className="si-sacred"><Star size={11} /> Sacred site</span>}
          <b>{land.presence[player.id]}</b>
        </div>
      ))}
      <p className="si-land-neighbors"><strong>Adjacent lands</strong> {land.adjacentLandIds.join(', ')}</p>
    </div>
  );
}

function LandDetails({ state }: { state: GameState }) {
  const land = state.selectedLandId ? state.lands[state.selectedLandId] : null;
  return (
    <details className="si-rail-fold" id="si-land-details" key={land?.id ?? 'none'} open={Boolean(land)}>
      <summary>
        <MapPin size={15} aria-hidden="true" />
        <strong>{land ? `Land ${land.id}` : 'Land inspector'}</strong>
        {land && <small>{TERRAIN_META[land.terrain].label}</small>}
        <ChevronDown size={13} className="si-fold-chevron" aria-hidden="true" />
      </summary>
      {land
        ? <LandContent land={land} state={state} />
        : <p className="si-empty-land">Select a land on the island to see its pieces, neighbors and Invader forecast.</p>}
    </details>
  );
}

function Chronicle({ state }: { state: GameState }) {
  return (
    <details className="si-rail-fold si-chronicle">
      <summary><ScrollText size={15} aria-hidden="true" /><strong>Chronicle</strong><small>{state.log.length} {state.log.length === 1 ? 'event' : 'events'}</small><ChevronDown size={13} className="si-fold-chevron" aria-hidden="true" /></summary>
      <ol className="si-turn-log">
        {state.log.map((entry, index) => (
          <li key={entry.id + '-' + index} className={`si-log-${entry.category}`}><span>Turn {entry.turn}</span> {entry.message}</li>
        ))}
      </ol>
    </details>
  );
}

export function LandInspector(props: LandInspectorProps) {
  const { state, onInspectBlightCard, onInspectLastFearCard } = props;
  return (
    <aside className="right-sidebar si-island-rail" aria-label="Island controls">
      <IslandResources state={state} onInspectBlightCard={onInspectBlightCard} onInspectLastFearCard={onInspectLastFearCard} />
      <InvaderTrack state={state} />
      <PhaseController {...props} />
      <div className="si-rail-details"><LandDetails state={state} /><Chronicle state={state} /></div>
    </aside>
  );
}
