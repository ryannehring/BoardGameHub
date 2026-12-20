import { cardCost, cardPlaysUsed, getMaxCardPlays } from './engine/coreOps';
import { getPowerAvailability } from './engine/gameEngine';
import type { GameState, LandFilterType, PlayerState, PowerCardDef, PowerTargetDef } from './engine/types';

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

export function handCardCommand(state: GameState, player: PlayerState, card: PowerCardDef, isReadOnly: boolean): HandCardCommand {
  const command = (label: string, kind: HandCardAction | null = null): HandCardCommand =>
    ({ kind, label, isRepeat: false, usesSlowAsFast: false });
  const zone = cardZone(player, card.id);
  if (!zone || state.winner) return command('View card');
  if (isReadOnly) return command(`Controlled by ${player.name}`);
  if (zone === 'discard') return command('In discard');
  if (state.pending) return command('Finish current action');
  if (state.phase === 'spirit_phase') {
    if (!player.growthDone) return command('Choose growth first');
    if (player.readyForNextPhase) return command('Unready to change cards');
    if (card.id === player.aidCard) return command('In play every turn');
    if (zone === 'played') return command('Return to hand', 'return');
    if (cardPlaysUsed(player) >= getMaxCardPlays(player)) return command('No card plays left');
    const cost = cardCost(state, card.id);
    if (player.energy < cost) return command(`Need ${cost - player.energy} more Energy`);
    return command('Play card', 'play');
  }
  if (zone === 'hand') return command('In hand');
  const availability = getPowerAvailability(state, player, 'card', card.id);
  if (availability.canUse) return {
    kind: 'resolve',
    label: availability.isRepeat ? 'Repeat power' : availability.usesSlowAsFast ? (card.speed === 'fast' ? 'Resolve as Slow' : 'Resolve as Fast') : 'Resolve power',
    isRepeat: availability.isRepeat, usesSlowAsFast: availability.usesSlowAsFast,
  };
  if (player.resolvedPowers.includes(card.id)) return command('Resolved');
  if (state.phase === 'invader_phase') return command('Invaders acting');
  return command(availability.reason ?? 'In play');
}
