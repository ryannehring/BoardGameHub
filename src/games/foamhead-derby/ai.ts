import { createSeededRng } from '../../hub/random';
import { MASCOT_IDS, PARTY_POTS, sneakCountFor } from './data';
import { getPlayer, isFinal, needsDoublePick, openStacks, settleTicket } from './engine';
import { samplePublicEnds, type RaceEnd } from './odds';
import { freshRunners } from './race';
import type { DerbyAction, DerbyState, RaceCard, Ticket, TicketRisk } from './types';

/* Computer players for Hot Streak. They only see public cards and their own hand. */

function seedFor(state: DerbyState, playerId: string): number {
  let h = (state.rng ^ Math.imul(state.nextId, 0x9e3779b1)) >>> 0;
  for (const ch of playerId) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h || 1;
}

function ticketValue(ticket: Ticket, ends: readonly RaceEnd[]): number {
  if (!ends.length) return 0;
  const dummy = freshRunners();
  let total = 0;
  for (const end of ends) {
    for (const key of ['mum', 'dangle', 'hurley', 'gobbler'] as const) {
      dummy[key].payoutPlace = end.payoutPlaces[key];
    }
    total += settleTicket(ticket, dummy, end.sideBetYes).amount;
  }
  return total / ends.length;
}

function pickSets(hand: RaceCard[], size: number): RaceCard[][] {
  if (size <= 1) return hand.map((c) => [c]);
  const out: RaceCard[][] = [];
  for (let i = 0; i < hand.length; i++) {
    for (let j = i + 1; j < hand.length; j++) out.push([hand[i], hand[j]]);
  }
  return out;
}

export function chooseDerbyAction(state: DerbyState, playerId: string): DerbyAction | null {
  const player = getPlayer(state, playerId);
  if (!player) return null;
  const seed = seedFor(state, playerId);
  const { next } = createSeededRng(seed);

  if (state.phase === 'betting') {
    if (state.partyMode) {
      if (player.ready) return null;
      const ends = samplePublicEnds(state, 50, seed);
      const mascotScores = MASCOT_IDS.map((m) => {
        const p1 = ends.filter((e) => e.payoutPlaces[m] === 1).length / ends.length;
        const p2 = ends.filter((e) => e.payoutPlaces[m] === 2).length / ends.length;
        const p3 = ends.filter((e) => e.payoutPlaces[m] === 3).length / ends.length;
        const ev = PARTY_POTS[1] * p1 + PARTY_POTS[2] * p2 + PARTY_POTS[3] * p3;
        return { m, ev, score: ev + (next() - 0.5) * 1.8 };
      }).sort((a, b) => b.score - a.score);
      const mascot = mascotScores[0].m;
      const yesProb = ends.filter((e) => e.sideBetYes).length / ends.length;
      const side: 'yes' | 'no' = yesProb >= 0.5 ? 'yes' : 'no';
      const sideEv = PARTY_POTS.side * Math.max(yesProb, 1 - yesProb);
      const doubled: 'mascot' | 'side' = mascotScores[0].ev >= sideEv ? 'mascot' : 'side';
      return {
        type: 'SUBMIT_PARTY_BET',
        playerId,
        mascot,
        side,
        ...(isFinal(state) ? { doubled } : {}),
      };
    }
    if (state.draft[0] !== playerId) return null;
    if (needsDoublePick(state, playerId)) {
      const ends = samplePublicEnds(state, 60, seed, [], player.hand);
      const ranked = player.tickets
        .map((t) => ({ t, ev: ticketValue({ ...t, doubled: true }, ends) - ticketValue(t, ends) }))
        .sort((a, b) => b.ev - a.ev);
      return ranked.length ? { type: 'PICK_DOUBLE', playerId, ticketId: ranked[0].t.id } : null;
    }
    const ends = samplePublicEnds(state, 60, seed, [], player.hand);
    const options: Array<{ stack: Ticket['stack']; risk: TicketRisk; score: number }> = [];
    for (const { stack, tier } of openStacks(state)) {
      for (const risk of ['safe', 'risky'] as const) {
        const candidate: Ticket = { id: 'tmp', stack, tier, risk };
        const handBonus =
          stack !== 'yes' && stack !== 'no'
            ? player.hand.reduce(
                (sum, c) =>
                  c.who !== stack
                    ? sum
                    : sum + (c.kind === 'fall' ? -0.4 : c.kind === 'turn' ? -0.25 : c.steps > 0 ? c.steps * 0.2 : -0.3),
                0
              )
            : 0;
        options.push({
          stack,
          risk,
          score: ticketValue(candidate, ends) + handBonus + (next() - 0.5) * 0.9,
        });
      }
    }
    if (!options.length) return null;
    options.sort((a, b) => b.score - a.score);
    return { type: 'TAKE_TICKET', playerId, stack: options[0].stack, risk: options[0].risk };
  }

  if (state.phase === 'doubling') {
    if (player.ready) return null;
    const ends = samplePublicEnds(state, 60, seed, [], player.hand);
    const ranked = player.tickets
      .map((t) => ({ t, ev: ticketValue({ ...t, doubled: true }, ends) - ticketValue(t, ends) }))
      .sort((a, b) => b.ev - a.ev);
    return ranked.length ? { type: 'PICK_DOUBLE', playerId, ticketId: ranked[0].t.id } : null;
  }

  if (state.phase === 'fixing') {
    if (player.sneaked !== null) return null;
    const sets = pickSets(player.hand, sneakCountFor(state.players.length));
    const scored = sets.map((cards) => {
      const ends = samplePublicEnds(state, 45, seed, cards, player.hand);
      const ev = player.tickets.reduce((sum, t) => sum + ticketValue(t, ends), 0);
      return { cards, score: ev + next() * 0.15 };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.length ? { type: 'SNEAK', playerId, cardIds: scored[0].cards.map((c) => c.id) } : null;
  }

  if (state.phase === 'racing') {
    if (state.autoFlip || state.flipper !== playerId) return null;
    return { type: 'FLIP', playerId };
  }

  if (state.phase === 'payout' && !player.ready) {
    return { type: 'READY', playerId };
  }

  return null;
}
