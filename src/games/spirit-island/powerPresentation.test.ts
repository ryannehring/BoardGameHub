import { describe, expect, it } from 'vitest';
import { createGame, togglePlayCard } from './engine/gameEngine';
import { ALL_POWERS } from './engine/powers';
import { handCardCommand, powerRangeLabel, powerTargetLabel } from './powerPresentation';

function setup() {
  return createGame({ players: [{ name: 'River', spiritId: 'river', boardId: 'A' }], useBlightedIslandCard: true }, () => 0.4);
}

describe('hand and card reader controls', () => {
  it('offers the same reversible play as the rules engine, including energy and ownership', () => {
    let state = setup();
    const player = state.players[0];
    const card = ALL_POWERS.flash_floods;
    expect(handCardCommand(state, player, card, false).kind).toBeNull();
    player.growthDone = true;
    player.energy = card.cost - 1;
    expect(handCardCommand(state, player, card, false).label).toContain('Energy');
    player.energy = card.cost;
    expect(handCardCommand(state, player, card, true).kind).toBeNull();
    expect(handCardCommand(state, player, card, false).kind).toBe('play');
    state = togglePlayCard(state, player.id, card.id);
    expect(handCardCommand(state, state.players[0], card, false).kind).toBe('return');
    state.players[0].readyForNextPhase = true;
    expect(handCardCommand(state, state.players[0], card, false).kind).toBeNull();
  });

  it('only offers resolution for a played card and preserves repeats and Slow-as-Fast', () => {
    const state = setup();
    const player = state.players[0];
    const card = ALL_POWERS.wash_away;
    state.phase = 'fast_powers';
    expect(handCardCommand(state, player, card, false).kind).toBeNull();
    player.hand = player.hand.filter(id => id !== card.id);
    player.played = [card.id];
    expect(handCardCommand(state, player, card, false).kind).toBeNull();
    player.slowAsFastAllowed = 1;
    expect(handCardCommand(state, player, card, false)).toMatchObject({kind: 'resolve', usesSlowAsFast: true});
    state.phase = 'slow_powers';
    player.resolvedPowers = [card.id];
    expect(handCardCommand(state, player, card, false).kind).toBeNull();
    player.repeatableCards.push({cardId: card.id});
    expect(handCardCommand(state, player, card, false)).toMatchObject({kind: 'resolve', isRepeat: true});
  });

  it('prints a zero separately from a power that targets a Spirit at any range', () => {
    expect(powerRangeLabel(ALL_POWERS.rivers_bounty.target)).toBe('0');
    expect(powerRangeLabel(ALL_POWERS.boon_of_vigor.target)).toBe('—');
    expect(powerTargetLabel(ALL_POWERS.boon_of_vigor.target)).toBe('Any Spirit');
  });
});
