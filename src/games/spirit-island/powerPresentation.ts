import { cardCost, cardPlaysUsed, getMaxCardPlays, getPlayerElements, meetsElementThreshold } from './engine/coreOps';
import { getPowerAvailability } from './engine/gameEngine';
import type { GameState, InnatePowerDef, LandFilterType, PlayerState, PowerCardDef, PowerTargetDef, SpiritId } from './engine/types';
import { ownerOf } from './tableTalk';

const landLabels: Record<LandFilterType, string> = {
  any: 'Any land', coastal: 'Coastal land', inland: 'Inland land',
  has_invaders: 'With Invaders', no_invaders: 'No Invaders', has_town_or_city: 'Town or City',
  has_dahan: 'With Dahan', has_blight: 'With Blight', no_blight: 'No Blight',
  jungle_or_sands: 'Jungle or Sands', jungle_or_wetlands: 'Jungle or Wetlands',
  mountain_or_wetlands: 'Mountain or Wetlands', wetlands_or_sands: 'Wetlands or Sands',
  mountain_or_jungle: 'Mountain or Jungle', mountain: 'Mountain',
  coastal_or_wetlands: 'Coastal or Wetlands', has_city: 'With a City', dahan_or_invaders: 'With Dahan or Invaders',
};

export function powerRangeLabel(target: PowerTargetDef): string {
  return target.targetType === 'land' && target.range >= 0 ? String(target.range) : '—';
}

export function powerTargetLabel(target: PowerTargetDef): string {
  switch (target.targetType) {
    case 'self': return 'Yourself';
    case 'spirit': return 'Any Spirit';
    case 'another_spirit': return 'Another Spirit';
    case 'land': return landLabels[target.landFilter ?? 'any'];
  }
}

/** Where the range is counted from, when not every land with your Presence will do. */
export function rangeOrigin(target: PowerTargetDef, spiritId?: SpiritId): string | null {
  if (target.fromSacredSite) return `${target.targetDescription.startsWith('Two lands') ? 'Two lands: one at range 1 and one at range 2. ' : ''}Count from a Sacred Site: a land with 2 or more of your Presence${spiritId === 'river' ? ', or Wetlands with any of it' : ''}.`;
  return target.fromTerrain ? `Count from your Presence in ${{ jungle: 'a Jungle', mountain: 'a Mountain', sands: 'Sands', wetlands: 'Wetlands' }[target.fromTerrain]}.` : null;
}

export type CardZone = 'hand' | 'played' | 'discard';

export function cardZone(player: PlayerState, id: string): CardZone | undefined {
  if (player.hand.includes(id)) return 'hand';
  if (player.played.includes(id)) return 'played';
  if (player.discard.includes(id)) return 'discard';
}

export type HandCardAction = 'play' | 'return' | 'resolve';
interface HandCardCommand {
  kind: HandCardAction | null;
  label: string;
  isRepeat: boolean;
  usesSlowAsFast: boolean;
}

/** One choice at a time for the whole table. */
function openChoiceLabel(state: GameState, player: PlayerState): string {
  const owner = ownerOf(state);
  return owner && owner.id !== player.id ? `Wait for ${owner.name}` : 'Finish the open choice first';
}

function afterInvaders(state: GameState, player: PlayerState, kind: 'card' | 'innate', id: string): string {
  return getPowerAvailability({ ...state, phase: 'slow_powers' }, player, kind, id).canUse ? 'After the Invaders' : 'Too late this turn';
}

export function innateCommand(state: GameState, player: PlayerState, innate: InnatePowerDef, isReadOnly: boolean): { canUse: boolean; label: string; speed: 'fast' | 'slow' } {
  const available = getPowerAvailability(state, player, 'innate', innate.id);
  const speed = available.usesSlowAsFast || state.scenario === 'blitz' ? 'fast' : innate.speed;
  const command = (label: string, canUse = false) => ({ canUse, label, speed });
  if (state.winner) return command('The game is over');
  if (isReadOnly) return command(`${player.name}’s power`);
  if (!innate.tiers.some(tier => meetsElementThreshold(getPlayerElements(player), tier.elements))) return command('Needs more elements');
  if (player.resolvedPowers.includes(innate.id)) return command('Used');
  if (state.pending) return command(openChoiceLabel(state, player));
  if (available.canUse) return command(available.usesSlowAsFast ? 'Use now' : 'Use', true);
  if (state.phase === 'spirit_phase') return command(`Ready for the ${speed} powers`);
  return command(state.phase === 'invader_phase' ? afterInvaders(state, player, 'innate', innate.id) : available.reason ?? 'Not now');
}

export function handCardCommand(state: GameState, player: PlayerState, card: PowerCardDef, isReadOnly: boolean): HandCardCommand {
  const command = (label: string, kind: HandCardAction | null = null): HandCardCommand =>
    ({ kind, label, isRepeat: false, usesSlowAsFast: false });
  const zone = cardZone(player, card.id);
  if (!zone) return command('');
  if (state.winner) return command('The game is over');
  if (isReadOnly) return command(`${player.name}’s card`);
  if (zone === 'discard') return command('Used earlier');
  if (state.pending) {
    const madeFast = Boolean(player.madeFast?.includes(card.id)) ||
      (!player.resolvedPowers.includes(card.id) && getPowerAvailability({ ...state, pending: null }, player, 'card', card.id).usesSlowAsFast);
    return { ...command(player.resolvedPowers.includes(card.id) ? 'Used' : openChoiceLabel(state, player)), usesSlowAsFast: madeFast };
  }
  if (state.phase === 'spirit_phase') {
    if (!player.growthDone) return command('Grow first');
    if (player.readyForNextPhase) return command('Cancel Ready first');
    if (card.id === player.aidCard) return command('In play every turn');
    if (zone === 'played') return command('Take back', 'return');
    if (cardPlaysUsed(player) >= getMaxCardPlays(player)) return command('No plays left');
    const cost = cardCost(state, card.id);
    if (player.energy < cost) return command(`Need ${cost - player.energy} more Energy`);
    return command('Play', 'play');
  }
  if (zone === 'hand') return command('Not played this turn');
  const availability = getPowerAvailability(state, player, 'card', card.id);
  if (availability.canUse) return {
    kind: 'resolve',
    label: availability.isRepeat ? 'Use again' : availability.usesSlowAsFast ? 'Use now' : 'Use',
    isRepeat: availability.isRepeat, usesSlowAsFast: availability.usesSlowAsFast,
  };
  if (player.resolvedPowers.includes(card.id)) return command('Used');
  if (state.phase === 'invader_phase') return command(afterInvaders(state, player, 'card', card.id));
  return command(availability.reason ?? 'Played');
}
