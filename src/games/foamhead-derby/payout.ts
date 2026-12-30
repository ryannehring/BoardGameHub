import { useMemo } from 'react';
import { useSteps } from '../../hub/useSteps';
import { MASCOTS, SIDE_BETS, sneakCountFor } from './data';
import { getPlayer, isFinal, needsDoublePick, standings, waitingFor } from './engine';
import { announce, liveText } from './commentary';
import type { LineupBeat, OpeningBeat, RaceView } from './playback';
import type { DerbyPlayer, DerbyState, RaceResult } from './types';

/* Payday steps & live status prompts for Hot Streak. */

export interface PayoutStep {
  kind: 'podium' | 'sidebet' | 'player' | 'done';
  playerId?: string;
  ms: number;
}

export function planPayout(result: RaceResult, players: readonly DerbyPlayer[], brisk = false): PayoutStep[] {
  const crowded = players.length > 5;
  const perPlayerMs = players.length > 8 ? 650 : crowded ? 1300 : 1800;
  const byCash = [...players].sort((a, b) => (result.cashAfter[a.id] ?? 0) - (result.cashAfter[b.id] ?? 0));
  const steps: PayoutStep[] = [
    { kind: 'podium', ms: 2600 },
    { kind: 'sidebet', ms: 2500 },
    ...byCash.map((p) => ({ kind: 'player' as const, playerId: p.id, ms: perPlayerMs })),
    { kind: 'done', ms: 0 },
  ];
  return brisk ? steps.map((s) => ({ ...s, ms: Math.round(s.ms * 0.6) })) : steps;
}

export interface PayoutView {
  result: RaceResult;
  step: PayoutStep;
  paid: ReadonlySet<string>;
  done: boolean;
  skip: () => void;
}

export function usePayoutShow(state: DerbyState | null, active: boolean): PayoutView | null {
  const result = state?.history[state.history.length - 1] ?? null;
  const key = active && result ? `${state!.seed}-${result.race}` : null;
  const plan = useMemo(() => (result && state ? planPayout(result, state.players, state.brisk) : null), [result, state]);
  const [at, jump] = useSteps('bgh.derby.payday', key, plan ?? []);

  return useMemo(() => {
    if (!key || !plan || !result) return null;
    const past = plan.slice(0, at + 1);
    return {
      result,
      step: plan[Math.min(at, plan.length - 1)],
      paid: new Set(past.flatMap((s) => (s.playerId ? [s.playerId] : []))),
      done: at >= plan.length - 1,
      skip: () => jump(plan.length - 1),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, plan, result, at]);
}

export const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.abs(n)}`;
export const signedMoney = (n: number) => `${n > 0 ? '+' : ''}${money(n)}`;

export function shownCash(state: DerbyState, player: DerbyPlayer, view: RaceView | null, payout: PayoutView | null): number {
  const last = state.history[state.history.length - 1];
  if (!last || last.race !== state.race) return player.cash;
  if (view?.busy || (payout && !payout.paid.has(player.id))) return last.cashBefore[player.id];
  return player.cash;
}

export function cashText(state: DerbyState, player: DerbyPlayer, view: RaceView | null, payout: PayoutView | null, crowned: boolean): string {
  const counted = state.phase === 'game_over' || Boolean(payout?.paid.has(player.id));
  return isFinal(state) && counted && !crowned ? '$?' : money(shownCash(state, player, view, payout));
}

export interface Crowning {
  shown: number;
  finalists: readonly string[] | null;
  crowned: boolean;
}

export function finalistsOf(state: DerbyState): string[] {
  const rows = standings(state);
  const least = rows[Math.min(rows.length, Math.max(2, state.winners.length)) - 1].cash;
  return state.players.filter((p) => p.cash >= least).map((p) => p.id);
}

export const crowningPlan = (players: number, finalists: number): number[] =>
  [1400, ...Array<number>(players - finalists).fill(players > 5 ? 1100 : 1500), 3600];

export function useCrowning(state: DerbyState | null): Crowning {
  const over = state?.phase === 'game_over' ? state : null;
  const finalists = over ? finalistsOf(over) : [];
  const plan = over ? crowningPlan(over.players.length, finalists.length) : [];
  const [beat] = useSteps('bgh.derby.crowning', over && String(over.seed), [...plan, 0].map((ms) => ({ ms })));
  if (!over) return { shown: 0, finalists: null, crowned: false };
  const read = plan.length - 2;
  return { shown: Math.min(read, beat), finalists: beat > read ? finalists : null, crowned: beat >= plan.length };
}

export const orNames = (names: readonly string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;

export const someNames = (names: readonly string[]) =>
  names.length < 2
    ? names.join('')
    : names.length > 3
    ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} others`
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

export interface Now {
  mine: boolean;
  title: string;
  text?: string;
  look?: boolean;
}

const PLACES = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];

export function nowFor(options: {
  state: DerbyState;
  view: RaceView;
  meId: string | null;
  payout: PayoutView | null;
  lineup: LineupBeat | null;
  crowning: Crowning;
  opening?: OpeningBeat | null;
  closing?: boolean;
  beside: boolean;
}): Now {
  const { state, view, meId, payout, lineup, crowning: { crowned, finalists }, opening, closing, beside } = options;
  const me = getPlayer(state, meId);
  const nameOf = (id: string) => getPlayer(state, id)?.name ?? 'Someone';

  if (view.busy && view.flip) {
    const { flip, step, stage } = view;
    if (stage === 'act' && step?.beat) {
      return { mine: false, title: announce(flip, step).text };
    }
    if (stage === 'settle' && step) {
      return { mine: false, title: announce(flip, { ...step, beat: flip.beats[flip.beats.length - 1] }).text };
    }
    if (stage === 'read') {
      return { mine: false, title: liveText(flip.card, flip.before), text: beside ? 'Look at the TV!' : undefined };
    }
    return {
      mine: false,
      title: flip.by === 'dealer' ? 'Dealer flips…' : flip.by === meId ? 'You flipped it…' : `${nameOf(flip.by)} flips…`,
      text: beside ? 'Look at the TV!' : undefined,
    };
  }
  if (closing) return { mine: false, look: beside, title: 'All bets are in!', text: 'Now sneak a card into the deck.' };

  switch (state.phase) {
    case 'betting': {
      if (state.partyMode) {
        const waiting = waitingFor(state);
        const locked = state.players.length - waiting.length;
        if (me && !me.ready) {
          return {
            mine: true,
            title: isFinal(state) ? 'Pick your bets + ×2!' : 'Place your bets!',
            text: 'Choose 1 Mascot + YES or NO — everyone bets at once.',
          };
        }
        return {
          mine: false,
          title: `${locked} of ${state.players.length} locked in`,
          text: waiting.length ? `Waiting for ${someNames(waiting.map(nameOf))}.` : 'Starting the race…',
        };
      }
      const turn = me ? state.draft.indexOf(me.id) : -1;
      const doublingNow = needsDoublePick(state, state.draft[0]);
      if (opening && turn !== 0) {
        const title = opening === 'final' ? 'The Final!' : opening === 'mascots' ? 'Meet the mascots' : SIDE_BETS[state.activeSideBet].short;
        return { mine: false, look: beside, title, text: beside ? 'Look at the TV!' : `${nameOf(state.draft[0])} drafts first.` };
      }
      if (turn === 0 && doublingNow) {
        return { mine: true, title: 'Double one ticket!', text: 'Final Race twist: pick 1 of your tickets for ×2 payout (losses double too).' };
      }
      if (turn === 0) {
        return { mine: true, title: 'Your pick!', text: 'Choose a mascot or YES/NO ticket, then pick Safe or Risky.' };
      }
      const next = turn < 0 ? (me ? 'You have all your tickets.' : undefined) : turn === 1 ? 'You are next!' : `You pick in ${turn} turns.`;
      if (doublingNow) {
        return { mine: false, title: `${nameOf(state.draft[0])} is picking a ×2 ticket`, text: next };
      }
      return { mine: false, title: `${nameOf(state.draft[0])} is betting`, text: next };
    }
    case 'doubling': {
      if (me && !me.ready) {
        return { mine: true, title: 'Double one ticket!', text: 'Tap one ticket for ×2 payout (negative amounts double too!).' };
      }
      return { mine: false, title: 'Final Race Twist', text: `Waiting for ${someNames(waitingFor(state).map(nameOf))}.` };
    }
    case 'fixing': {
      const waiting = waitingFor(state);
      const n = sneakCountFor(state.players.length);
      if (me && me.sneaked === null) {
        return { mine: true, title: 'Sneak a card!', text: `Secretly add ${n === 1 ? '1 card' : `${n} cards`} from your hand into the deck.` };
      }
      return { mine: false, title: me ? 'Your card is in!' : 'Secret cards going in', text: `Waiting for ${someNames(waiting.map(nameOf))}.` };
    }
    case 'racing': {
      if (lineup !== null) {
        if (lineup === 'title') return { mine: false, title: isFinal(state) ? 'The Final!' : `Race ${state.race}`, text: '18 cards in the deck — burn 3!' };
        if (lineup === 'burn3') return { mine: false, title: '3…', text: 'Burn card #1' };
        if (lineup === 'burn2') return { mine: false, title: '2…', text: 'Burn card #2' };
        if (lineup === 'burn1') return { mine: false, title: '1…', text: 'Burn card #3' };
        return { mine: false, title: 'GO!', text: state.autoFlip ? 'Auto dealer is flipping!' : `${nameOf(state.flipper)} flips first.` };
      }
      if (state.autoFlip) {
        return { mine: false, title: 'Auto Dealer is racing!', text: `${state.deck.length} cards left — cheer on your mascot!` };
      }
      if (state.flipper === meId) {
        return { mine: true, title: 'Your flip!', text: 'Hold the card for a drumroll, then let go.' };
      }
      return { mine: false, title: `${nameOf(state.flipper)} flips next`, text: `${state.deck.length} cards left in deck` };
    }
    case 'payout': {
      const winner = payout?.result.order[0];
      if (!payout?.done && !(me && payout?.paid.has(me.id))) {
        const step = payout?.step;
        const title =
          step?.kind === 'sidebet'
            ? `Side Bet: ${payout!.result.sideBetYes ? 'YES!' : 'NO!'}`
            : step?.kind === 'podium' && winner
            ? payout!.result.runners[winner].status === 'dq' ? 'All mascots DQed!' : `${MASCOTS[winner].name} wins!`
            : 'Payday!';
        return { mine: false, look: beside, title, text: beside ? 'Look at the TV!' : step?.kind === 'player' ? 'Paying out tickets…' : undefined };
      }
      const slow = `Waiting for ${someNames(waitingFor(state).map(nameOf)) || 'the host'}.`;
      if (isFinal(state)) return me && !me.ready ? { mine: true, title: 'Ready for the champion?', text: 'And your official Life Outcome!' } : { mine: false, title: 'Who won it all?', text: slow };
      if (me && !me.ready) return { mine: true, title: `Ready for race ${state.race + 1}?` };
      return { mine: false, title: 'Payday', text: slow };
    }
    case 'game_over': {
      if (!crowned && me && finalists?.includes(me.id)) {
        return { mine: false, look: beside, title: 'It could be you!', text: `${orNames(['You', ...finalists.filter((id) => id !== me.id).map(nameOf)])}?` };
      }
      if (!crowned) return { mine: false, look: beside, title: 'And the champion is…', text: beside ? 'Look at the TV!' : undefined };
      const won = me && state.winners.includes(me.id);
      return won
        ? { mine: true, title: `${someNames(['You', ...state.winners.filter((id) => id !== me.id).map(nameOf)])} win!`, text: `${money(me.cash)} and your life outcome!` }
        : {
            mine: false,
            title: `${someNames(state.winners.map(nameOf))} ${state.winners.length > 1 ? 'share the win' : 'wins'}!`,
            text: me ? `You came ${PLACES[state.players.filter((p) => p.cash > me.cash).length]} with ${money(me.cash)}.` : undefined,
          };
    }
  }
}
