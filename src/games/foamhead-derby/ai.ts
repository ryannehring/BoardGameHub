import { createSeededRng, shuffleArray } from '../../hub/random';
import { HUNCH_MIN_PLAYERS, HUNCH_PAY, tricksToSneak } from './data';
import { getPlayer, openSlips, secretsSeen, settleSlip } from './engine';
import { playOut, samplePublicEnds, type Face, type RaceEnd } from './odds';
import type { DerbyAction, DerbyPlayer, DerbyState, RaceCard, Slip } from './types';

/* Computer players. They see their own cards and what is on the table, never anyone else's secrets. */

function seedFor(state: DerbyState, playerId: string): number {
  let h = (state.rng ^ Math.imul(state.nextId, 0x9e3779b1)) >>> 0;
  for (const ch of playerId) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h || 1;
}

const worth = (slips: readonly Slip[], ends: readonly RaceEnd[]) =>
  ends.reduce((sum, e) => sum + slips.reduce((s, slip) => s + settleSlip(slip, e.first, e.second, e.hits, 1).amount, 0), 0) / ends.length;

function pickSets(hand: RaceCard[], size: number): RaceCard[][] {
  if (size === 1) return hand.map((c) => [c]);
  return hand.flatMap((a, i) => hand.slice(i + 1).map((b) => [a, b]));
}

/** How much a player's slips had to gain from a card. This is all a detective has to go on. */
function motive(suspect: DerbyPlayer, card: RaceCard): number {
  if (!card.who) return 0;
  const help = card.move === 'run' ? card.steps * 0.6 : card.move === 'shove' ? 1.6 : -2;
  return suspect.slips.reduce((sum, s) => sum + (s.mascot === card.who ? help : s.mascot ? -help * 0.35 : 0), 0);
}

/** How many of the others a card is likely to fool, if they all look for whoever had the best reason to sneak it in. */
function cover(state: DerbyState, player: DerbyPlayer, card: RaceCard): number {
  if (state.players.length < HUNCH_MIN_PLAYERS) return 0;
  const pull = (p: DerbyPlayer) => Math.exp(motive(p, card) * 0.8);
  const total = state.players.reduce((sum, p) => sum + pull(p), 0);
  return state.players.filter((p) => p.id !== player.id).reduce((n, rival) => n + 1 - pull(player) / (total - pull(rival)), 0);
}

/** Returns the move this computer player makes now, or null when it isn't its turn. */
export function chooseDerbyAction(state: DerbyState, playerId: string): DerbyAction | null {
  const player = getPlayer(state, playerId);
  if (!player) return null;
  const seed = seedFor(state, playerId);
  const { next } = createSeededRng(seed);

  if (state.phase === 'betting') {
    if (state.draft[0] !== playerId) return null;
    const ends = samplePublicEnds(state, 90, seed);
    // A run card in hand is a reason to back that mascot; a slip is a reason not to.
    const hunch = (slip: Slip) => player.hand.reduce((sum, card) => {
      if (!slip.mascot || card.who !== slip.mascot) return sum;
      return sum + (card.move === 'run' ? card.steps * 0.35 : card.move === 'shove' ? 0.7 : -0.4);
    }, 0);
    const scored = openSlips(state).map((slip) => ({ slip, value: worth([slip], ends) + hunch(slip) + (next() - 0.5) * 1.6 }));
    scored.sort((a, b) => b.value - a.value);
    return scored.length ? { type: 'TAKE_SLIP', playerId, slipId: scored[0].slip.id } : null;
  }

  if (state.phase === 'fixing') {
    if (player.sneaked !== null) return null;
    const sets = pickSets(player.hand, tricksToSneak(state.players.length));
    // Some days they play for the bets, on others they would rather look innocent.
    const nerve = (0.2 + next()) * HUNCH_PAY;
    const scored = sets.map((cards) => ({
      cards,
      value: worth(player.slips, samplePublicEnds(state, 70, seed, cards)) + nerve * cards.reduce((sum, c) => sum + cover(state, player, c), 0) + next() * 0.3,
    }));
    scored.sort((a, b) => b.value - a.value);
    return { type: 'SNEAK', playerId, cardIds: scored[0].cards.map((c) => c.id) };
  }

  if (state.phase === 'racing') {
    if (state.flipper !== playerId) return null;
    if (state.peeking) {
      const top = state.deck[0];
      const rest: Face[] = state.deck.slice(1);
      const start = { runners: state.runners, facts: state.facts, flips: state.flipsThisRace };
      const value = (order: (random: () => number) => Face[]) => {
        const dice = createSeededRng(seed);
        const ends = Array.from({ length: 50 }, () => playOut(start, order(dice.next), state.flipped, dice.next));
        return worth(player.slips, ends);
      };
      const ride = value((random) => [top, ...shuffleArray(rest, random)]);
      const bury = value((random) => [...shuffleArray(rest, random), top]);
      return state.deck.length > 1 && bury > ride + 0.3 ? { type: 'BURY', playerId } : { type: 'FLIP', playerId };
    }
    const close = Math.max(...Object.values(state.runners).filter((r) => r.place === null).map((r) => r.space)) >= 5;
    if (player.peeksLeft > 0 && close && next() < 0.3) return { type: 'PEEK', playerId };
    return { type: 'FLIP', playerId };
  }

  if (state.phase === 'accusing' && !player.ready) {
    const pairs = secretsSeen(state).filter((s) => s.owner !== playerId).flatMap(({ card }) =>
      state.players.filter((p) => p.id !== playerId).map((p) => ({ cardId: card.id, suspect: p.id, value: motive(p, card) + next() * 2.4 })));
    // The surest ones first. Nobody can be behind more cards than they sneaked in.
    const hunches: Record<string, string> = {};
    for (const { cardId, suspect } of pairs.sort((a, b) => b.value - a.value)) {
      const pinned = Object.values(hunches).filter((id) => id === suspect).length;
      if (!hunches[cardId] && pinned < tricksToSneak(state.players.length)) hunches[cardId] = suspect;
    }
    return { type: 'ACCUSE', playerId, hunches, done: true };
  }

  if (state.phase === 'payout' && !player.ready) return { type: 'READY', playerId };
  return null;
}
