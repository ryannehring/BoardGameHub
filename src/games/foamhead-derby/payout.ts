import { useMemo } from 'react';
import { useSteps } from '../../hub/useSteps';
import { youFirst } from '../../hub/words';
import { HUNCH_MIN_PLAYERS, HUNCH_PAY, MASCOTS, MASCOT_IDS, cardTitle, tricksToSneak } from './data';
import { getPlayer, isFinal, stakes, standings, waitingFor, winnings } from './engine';
import { announce, liveText } from './commentary';
import { money } from './pieces';
import type { LineupBeat, OpeningBeat, RaceView } from './playback';
import { isDecided } from './race';
import type { DerbyPlayer, DerbyState, MascotId, RaceCard, RaceResult, SneakResult } from './types';

/* Payday, one reveal at a time and in step on every screen. */

export interface PayoutStep {
  /** `ask` shows a secret card and who points at whom, `secret` says whose it was. `unseen`: the ones that never came up. */
  kind: 'podium' | 'shots' | 'ask' | 'secret' | 'unseen' | 'player' | 'done';
  playerId?: string;
  /** The secret card this is about. */
  cardId?: string;
  ms: number;
}

/** Podium, long shots, the cheats one by one, then each player's money, from the worst day to the best. */
export function planPayout(result: RaceResult, players: readonly DerbyPlayer[], brisk = false): PayoutStep[] {
  const crowded = players.length > 5;
  const byDay = [...players].sort((a, b) => winnings(result, a.id) - winnings(result, b.id));
  const anyShots = Object.values(result.slips).some((slips) => slips.some((r) => r.slip.longShot));
  const unseen = result.sneaks.filter((s) => !s.seen).length;
  const steps: PayoutStep[] = [
    { kind: 'podium', ms: 2600 },
    ...(anyShots ? [{ kind: 'shots' as const, ms: 2800 }] : []),
    ...result.sneaks.filter((s) => s.seen).flatMap(({ card }) => [
      ...(players.length >= HUNCH_MIN_PLAYERS ? [{ kind: 'ask' as const, cardId: card.id, ms: crowded ? 1700 : 2000 }] : []),
      { kind: 'secret' as const, cardId: card.id, ms: crowded ? 2100 : 2500 },
    ]),
    ...(unseen ? [{ kind: 'unseen' as const, ms: 1700 + 450 * unseen }] : []),
    ...byDay.map((p) => ({ kind: 'player' as const, playerId: p.id, ms: crowded ? 1500 : 2100 })),
    { kind: 'done', ms: 0 },
  ];
  return brisk ? steps.map((s) => ({ ...s, ms: Math.round(s.ms * 0.6) })) : steps;
}

/** What came of a secret card, once everybody knows whose it was: who saw through it, and who did not. */
export function verdict({ caughtBy, fooled, playerId }: SneakResult, times: number, nameOf: (id: string) => string): { kind: 'knew' | 'fooled'; text: string; pay: string }[] {
  const pay = HUNCH_PAY * times;
  return [
    ...(caughtBy.length ? [{ kind: 'knew' as const, text: `${fooled ? someNames(youFirst(caughtBy.map(nameOf))) : 'Everybody'} knew it`, pay: `+${money(pay)}${caughtBy.length > 1 ? ' each' : ''}` }] : []),
    ...(fooled ? [{ kind: 'fooled' as const, text: caughtBy.length ? `${nameOf(playerId)} fooled ${fooled === 1 ? 'one' : fooled}` : `${nameOf(playerId)} fooled everybody`, pay: `+${money(fooled * pay)}` }] : []),
  ];
}

export interface PayoutView {
  result: RaceResult;
  step: PayoutStep;
  shotsShown: boolean;
  /** Secret cards whose owner has been told. */
  told: ReadonlySet<string>;
  /** Players whose money has been counted out. */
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
      shotsShown: past.some((s) => s.kind !== 'podium'),
      told: new Set([
        ...past.flatMap((s) => (s.kind === 'secret' ? [s.cardId!] : [])),
        ...(past.some((s) => s.kind === 'unseen') ? result.sneaks.filter((s) => !s.seen).map((s) => s.card.id) : []),
      ]),
      paid: new Set(past.flatMap((s) => (s.playerId ? [s.playerId] : []))),
      done: at >= plan.length - 1,
      skip: () => jump(plan.length - 1),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, plan, result, at]);
}

/** Cash as this screen may show it: a race's winnings stay hidden until they have been counted out. */
export function shownCash(state: DerbyState, player: DerbyPlayer, view: RaceView | null, payout: PayoutView | null): number {
  const last = state.history[state.history.length - 1];
  if (!last || last.race !== state.race) return player.cash;
  if (view?.busy || (payout && !payout.paid.has(player.id))) return last.cashBefore[player.id];
  return player.cash;
}

/** The same, as text. In the Final all totals stay a secret, even your own, until the champion is named. */
export function cashText(state: DerbyState, player: DerbyPlayer, view: RaceView | null, payout: PayoutView | null, crowned: boolean): string {
  const counted = state.phase === 'game_over' || Boolean(payout?.paid.has(player.id));
  return isFinal(state) && counted && !crowned ? '$?' : money(shownCash(state, player, view, payout));
}

export interface Crowning {
  /** How many places have been read out, starting from last. */
  shown: number;
  /** Everybody else has been read out, and it is between these. In the order they sit, which gives nothing away. */
  finalists: readonly string[] | null;
  crowned: boolean;
}

/** Whose places stay a secret until the very end: the winner and whoever is second, or all who share the win. */
export function finalistsOf(state: DerbyState): string[] {
  const rows = standings(state);
  const least = rows[Math.min(rows.length, Math.max(2, state.winners.length)) - 1].cash;
  return state.players.filter((p) => p.cash >= least).map((p) => p.id);
}

/** How long each beat of the ceremony takes: a silence, one place after the other, and a long drumroll for the last ones left. */
export const crowningPlan = (players: number, finalists: number): number[] =>
  [1500, ...Array<number>(players - finalists).fill(players > 5 ? 1150 : 1600), 4300];

/** The final standings, read out from last place up, until it is between two. */
export function useCrowning(state: DerbyState | null): Crowning {
  const over = state?.phase === 'game_over' ? state : null;
  const finalists = over ? finalistsOf(over) : [];
  const plan = over ? crowningPlan(over.players.length, finalists.length) : [];
  const [beat] = useSteps('bgh.derby.crowning', over && String(over.seed), [...plan, 0].map((ms) => ({ ms })));
  if (!over) return { shown: 0, finalists: null, crowned: false };
  const read = plan.length - 2;
  return { shown: Math.min(read, beat), finalists: beat > read ? finalists : null, crowned: beat >= plan.length };
}

/** "Ann or Bo", "Ann, Bo or Max". */
export const orNames = (names: readonly string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;

export interface Now {
  mine: boolean;
  title: string;
  text?: string;
  /** Something is on the TV that nobody should miss. */
  look?: boolean;
}

/** What a mascot brings this player for coming in first or second. */
export const bringsHome = (me: Pick<DerbyPlayer, 'slips'> | null | undefined, id: MascotId, place: number, times: number): number =>
  (me?.slips ?? []).filter((s) => s.mascot === id).reduce((sum, s) => sum + (place === 1 ? s.first : place === 2 ? s.second : 0) * times, 0);

const fullTitle = (card: Pick<RaceCard, 'move' | 'who' | 'steps'>) => `${card.who ? `${MASCOTS[card.who].name}: ` : ''}${cardTitle(card)}`;

/** "Ann", "Ann and Bo", "Ann, Bo and 3 others". */
export const someNames = (names: readonly string[]) =>
  names.length < 2 ? names.join('') : names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} others` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

const PLACES = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];

/** The one thing a player needs to know right now, in words a first-timer understands. */
export function nowFor(options: {
  state: DerbyState; view: RaceView; meId: string | null; payout: PayoutView | null; lineup: LineupBeat | null; crowning: Crowning;
  /** The show before the first bet. */
  opening?: OpeningBeat | null;
  /** The last bet has just been made, and everybody may see it for a moment. */
  closing?: boolean;
  /** A slip is ready for this player's turn. */
  chosen?: boolean;
  /** This device sits next to a TV that shows the race. */
  beside: boolean;
}): Now {
  const { state, view, meId, payout, lineup, crowning: { crowned, finalists }, opening, closing, chosen, beside } = options;
  const me = getPlayer(state, meId);
  const nameOf = (id: string) => getPlayer(state, id)?.name ?? 'Someone';

  if (view.busy && view.flip) {
    const { flip, step, stage } = view;
    const mine = flip.card.by !== null && flip.card.by === meId;
    if (stage === 'act' && step?.beat) {
      const { beat } = step;
      const place = beat.kind === 'finish' ? beat.after[beat.who[0]]!.place! : 0;
      const won = place && bringsHome(me, beat.who[0], place, stakes(state));
      const text = won ? `That is ${money(won)} for you!`
        : place === 1 && !isDecided(state.runners) ? 'The race goes on for second place.'
        : mine ? 'Your secret card did that. Say nothing.' : undefined;
      return { mine: false, title: announce(flip, step).text, text };
    }
    if (stage === 'settle' && step) return { mine: false, title: announce(flip, { ...step, beat: flip.beats[flip.beats.length - 1] }).text };
    if (stage === 'read') {
      const { card } = flip;
      const title = fullTitle(card);
      if (mine) return { mine: false, title: 'That one is yours!', text: 'Keep a straight face.' };
      return { mine: false, title, text: card.by ? 'A secret card! Who sneaked that in?' : beside ? 'Look at the TV!' : undefined };
    }
    return { mine: false, title: flip.by === meId ? 'You flipped it…' : `${nameOf(flip.by)} flips…`, text: beside ? 'Look at the TV!' : undefined };
  }
  if (closing) return { mine: false, look: beside, title: 'All bets are in!', text: 'And now everybody cheats.' };

  switch (state.phase) {
    case 'betting': {
      const turn = me ? state.draft.indexOf(me.id) : -1;
      if (opening && turn !== 0) {
        const title = opening === 'final' ? 'The Final!' : opening === 'mascots' ? 'Meet the mascots' : 'Hot off the press';
        const text = beside ? 'Look at the TV!' : `${nameOf(state.draft[0])} bets first.`;
        return { mine: false, look: beside, title, text: opening === 'final' ? `Everything counts double. ${text}` : text };
      }
      if (turn === 0) {
        return { mine: true, title: 'Your pick!', text: chosen ? 'Take it below, or choose another.' : 'Tap a mascot you like, then take the bet.' };
      }
      // One short line each, so that the bets below never move.
      const next = turn < 0
        ? me ? 'You have all your bets.' : undefined
        : turn === 1 ? (chosen ? 'You are next, and ready to bet.' : 'You are next. Get one ready!') : `You pick in ${turn} turns.`;
      return { mine: false, title: `${nameOf(state.draft[0])} is betting`, text: next };
    }
    case 'fixing': {
      const waiting = waitingFor(state);
      if (me && me.sneaked === null) {
        return { mine: true, title: 'Time to cheat', text: `Pick ${tricksToSneak(state.players.length) === 1 ? 'one secret card' : 'two secret cards'} for the deck.` };
      }
      return { mine: false, title: me ? 'Your envelope is sealed' : 'Secret cards are going in', text: `Waiting for ${someNames(waiting.map(nameOf))}.` };
    }
    case 'racing': {
      const flips = state.flipper === meId ? 'You flip' : `${nameOf(state.flipper)} flips`;
      if (lineup !== null) {
        if (lineup === 'title') {
          const secrets = state.deck.filter((c) => c.by).length;
          return {
            mine: false, title: isFinal(state) && state.totalRaces > 1 ? 'The Final!' : 'On your marks…',
            text: `${secrets} secret ${secrets === 1 ? 'card is' : 'cards are'} hiding in the deck.`,
          };
        }
        if (lineup === 'go') return { mine: false, title: 'And they’re off!', text: `${flips} the first card.` };
        const { name, title, blurb } = MASCOTS[lineup];
        return { mine: false, title: `${name}, ${title}`, text: me?.slips.some((s) => s.mascot === lineup) ? 'Your bet! Make some noise.' : blurb };
      }
      const won = MASCOT_IDS.find((id) => state.runners[id].place === 1);
      if (state.flipper === meId) {
        if (state.peeking) return { mine: true, title: fullTitle(state.deck[0]), text: `${liveText(state.deck[0], state.runners, state.facts.overtime)} Flip it, or bury it?` };
        return { mine: true, title: state.buried ? 'Buried! Now flip the next one' : 'Your flip!', text: 'Hold the card for a drumroll, then let go.' };
      }
      const seats = state.players.map((p) => p.id);
      const away = me ? (seats.indexOf(me.id) - seats.indexOf(state.flipper) + seats.length) % seats.length : 0;
      if (state.peeking) return { mine: false, title: `${nameOf(state.flipper)} is peeking…`, text: 'Nobody else knows what is next.' };
      if (state.buried) return { mine: false, title: `${nameOf(state.flipper)} buried a card!`, text: 'What was it? Now comes the one after it.' };
      const wait = !me ? undefined : away === 1 ? 'You flip after that.' : `You flip in ${away} turns.`;
      return { mine: false, title: `${flips} next`, text: won ? `Who comes second? ${wait ?? ''}`.trim() : wait };
    }
    case 'accusing': {
      if (me && !me.ready) return { mine: true, title: 'Point the finger!', text: 'Whose secret card was that?' };
      if (!me) return { mine: false, title: 'Point the finger!', text: 'Who sneaked in which card? Answer on your phone.' };
      return { mine: false, title: 'Your fingers have pointed', text: `Waiting for ${someNames(waitingFor(state).map(nameOf))}.` };
    }
    case 'payout': {
      const winner = payout?.result.first;
      if (!payout?.done && !(me && payout?.paid.has(me.id))) {
        const step = payout?.step;
        const owner = step?.kind === 'secret' ? payout!.result.sneaks.find((s) => s.card.id === step.cardId)?.playerId : undefined;
        const title = step?.kind === 'ask' ? 'Whose card was that?'
          : owner ? (owner === meId ? 'That one was yours!' : `It was ${nameOf(owner)}!`)
          : step?.kind === 'unseen' ? (payout!.result.sneaks.filter((s) => !s.seen).length === 1 ? 'And this one never came up' : 'And these never came up')
          : step?.kind === 'shots' ? 'And the long shots?'
          : step?.kind === 'podium' && winner ? `${MASCOTS[winner].name} wins the race!` : 'Payday!';
        return { mine: false, look: beside, title, text: beside ? 'Look at the TV!' : step?.kind === 'player' ? 'Counting the money…' : undefined };
      }
      const slow = `Waiting for ${someNames(waitingFor(state).map(nameOf)) || 'the host'}.`;
      if (isFinal(state)) return me && !me.ready ? { mine: true, title: 'Ready for the champion?', text: 'All totals stay secret until then.' } : { mine: false, title: 'Who has won it all?', text: slow };
      if (me && !me.ready) return { mine: true, title: `Ready for race ${state.race + 1}?` };
      return { mine: false, title: 'Payday', text: slow };
    }
    case 'game_over': {
      if (!crowned && me && finalists?.includes(me.id)) return { mine: false, look: beside, title: 'It could be you!', text: `${orNames(['You', ...finalists.filter((id) => id !== me.id).map(nameOf)])}?${beside ? ' Look at the TV!' : ''}` };
      if (!crowned) return { mine: false, look: beside, title: 'And the champion is…', text: beside ? 'Look at the TV!' : undefined };
      const won = me && state.winners.includes(me.id);
      return won
        ? { mine: true, title: `${someNames(['You', ...state.winners.filter((id) => id !== me.id).map(nameOf)])} win!`, text: `${money(me.cash)} and all the glory.` }
        : {
          mine: false, title: `${someNames(state.winners.map(nameOf))} ${state.winners.length > 1 ? 'share the win' : 'wins'}!`,
          text: me ? `You came ${PLACES[state.players.filter((p) => p.cash > me.cash).length]} with ${money(me.cash)}.` : undefined,
        };
    }
  }
}
