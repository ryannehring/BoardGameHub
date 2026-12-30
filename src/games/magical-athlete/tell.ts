import type { CountRow } from '../../hub/finalCount';
import { listNames } from '../../hub/words';
import { getRacerStandeeUrl } from './assets';
import { getGoldPointsForRace, getRacerDef, getSilverPointsForRace, getTrackDef, plural } from './data';
import {
  applyAction,
  getEffectivePowers,
  getPlayer,
  getPlayerTotalPoints,
  getRacer,
  getRacerDisplayName,
  getRequiredSelectCount,
  getStartSpace,
  getTrackProgress,
  hasPower,
  isSittingOutFinale,
  nullBehind,
  ownName,
  racerWithOwner,
} from './engine';
import type { SpotlightRoll } from './RollSpotlight';
import type {
  ActiveRacer,
  LogEntry,
  MagicalAthleteAction,
  MagicalAthleteState,
  PendingPrompt,
  PlayerState,
  RacerId,
  WalkSum,
} from './types';

/*
 * What the table says, in one place: whose turn it is, what happened, and why somebody has won.
 */

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

/** The verbs that the engine writes right after a player's name. */
const YOUR_VERB: Record<string, string> = { is: 'are', goes: 'go', guesses: 'guess', leads: 'lead', plays: 'play', runs: 'run' };

/** Speaks to the player whom a text is about: "Rose’s Blimp" is "your Blimp" on Rose's screen. */
export function toYou(text: string, name: string | undefined): string {
  if (!name || name === 'You') return text;
  const plain = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // "Rose 2" is another player, and "Ben’s Coach" is a racer also when somebody is called Coach.
  const own = new RegExp(`(?<![\\p{L}\\p{N}]|’s |your )${plain}(?![\\p{L}\\p{N}]| \\d)(’s)?(?: (${Object.keys(YOUR_VERB).join('|')})\\b)?`, 'gu');
  return text.replace(own, (all: string, whose: string | undefined, verb: string | undefined, at: number) => {
    const before = text.slice(0, at);
    // A card text after a colon may begin with "May", and May is a name.
    if (!whose && before.endsWith(': ')) {
      if (name === 'May' && /^ [a-z]/.test(text.slice(at + all.length))) return all;
      return `You${verb ? ` ${YOUR_VERB[verb]}` : ''}`;
    }
    const starts = /(^[^\p{L}\p{N}]*|[.!?][”"]?\s+|→\s+)$/u.test(before);
    return `${starts ? 'You' : 'you'}${whose ? 'r' : ''}${verb ? ` ${whose ? verb : YOUR_VERB[verb]}` : ''}`;
  });
}

/** Nobody has to look around the table for Moxie. */
export const who = (p: PlayerState | undefined): string => (!p ? 'Somebody' : p.isAi ? `${p.name} (computer)` : p.name);

const nameTo = (s: MagicalAthleteState, playerId: string | null | undefined, viewerId: string | null): string =>
  playerId && playerId === viewerId ? 'You' : getPlayer(s, playerId)?.name ?? '';

/** "Your Blimp" or "Rose’s Blimp". */
const whoseRacer = (s: MagicalAthleteState, ownerId: string | null, racerId: RacerId, viewerId: string | null): string => {
  const owner = nameTo(s, ownerId, viewerId);
  return ownName(`${owner === 'You' ? 'Your' : `${owner}’s`} ${getRacerDef(racerId).name}`);
};

// ---------------------------------------------------------------------------
// What happened
// ---------------------------------------------------------------------------

/** A log entry as this player should read it. */
export const sayTo = (s: MagicalAthleteState, entry: LogEntry, viewerId: string | null): string =>
  (viewerId && entry.you?.[viewerId]) || toYou(entry.text, getPlayer(s, viewerId)?.name);

/** Everything since this player's last tap, newest first. Their own rolls and draft/pick actions are no news to them. */
export const newsFor = (s: MagicalAthleteState, viewerId: string | null, since: number): string[] =>
  s.log
    .filter((e) => e.id > since)
    .map((e) => ({ roll: e.kind === 'roll', text: sayTo(s, e, viewerId) }))
    .filter(({ roll, text }) => !(roll && text.startsWith('You')) && !/^You (took |chose |are back\b|play for )/.test(text))
    .map(({ text }) => text)
    .reverse();

export const latestNews = (s: MagicalAthleteState, viewerId: string | null): string =>
  s.log.length > 0 ? sayTo(s, s.log[s.log.length - 1], viewerId) : 'The racers are moving…';

/** What happened to this player's own racers since then, the latest last. */
export const hitsFor = (s: MagicalAthleteState, viewerId: string | null, since: number): string[] =>
  viewerId ? s.log.filter((e) => e.id > since && e.race === s.raceNumber && e.you?.[viewerId]).slice(-3).map((e) => e.you![viewerId]) : [];

export const lastEventId = (s: MagicalAthleteState): number => s.log[s.log.length - 1]?.id ?? 0;

// ---------------------------------------------------------------------------
// Racers
// ---------------------------------------------------------------------------

/** Where a racer is and how it is doing, in a few words. */
export function statusOf(s: MagicalAthleteState, r: ActiveRacer): string {
  if (r.finishedPlace) return r.finishedPlace === 1 ? '1st place' : '2nd place';
  if (isSittingOutFinale(s, r)) return 'Watches';
  if (r.eliminated) return 'Out';
  const at = r.space === getStartSpace(s) ? 'Start' : `Space ${r.space}`;
  return r.tripped ? `${at}, tripped` : at;
}

/** How far it still has to go, while it runs. */
export const toGo = (s: MagicalAthleteState, r: ActiveRacer): string | null =>
  s.phase !== 'racing' || r.finishedPlace || r.eliminated ? null : `${30 - getTrackProgress(s, r.space)} to go`;

export interface PowerNow {
  id: RacerId;
  /** Whose power it is, when it is not the racer's own. */
  from: string | null;
  text: string;
  short: string;
}

/** What a racer can do right now, and what a player should remember about it. */
export function powersNow(s: MagicalAthleteState, r: ActiveRacer): { powers: PowerNow[]; notes: string[]; off: boolean } {
  const power = (id: RacerId, from: string | null): PowerNow => {
    const def = getRacerDef(id);
    return { id, from, text: def.fullText, short: def.shortText };
  };
  const powers = [
    ...(r.replacedOwnPower ? [] : [power(r.racerId, null)]),
    ...r.copiedPowerIds.map((id) => power(id, getRacerDef(id).name)),
  ];
  const running = !r.eliminated && r.finishedPlace === null;
  const now = getEffectivePowers(s, r);
  const choosing = s.promptQueue.some((p) => p.kind === 'copy_cat_pick' && p.racerInstanceId === r.instanceId);
  if (now.has('copy_cat') && !choosing) {
    const own = new Set([r.racerId, ...r.copiedPowerIds]);
    for (const id of now) if (!own.has(id)) powers.push(power(id, getRacerDef(id).name));
  }
  const rides = s.hogHolderInstanceId === r.instanceId || s.secondHogHolderId === r.instanceId;
  const partner = getRacer(s, r.soulmateTargetId);
  const guess = getRacer(s, r.mastermindPickId);
  return {
    powers,
    off: running && Boolean(nullBehind(s, r)),
    notes: running
      ? [
          r.isWeremouth && 'It is a monster now and eats everybody it runs past.',
          rides && 'It rides the Hog: 2 more spaces on every main move.',
          partner && `Its partner: ${racerWithOwner(s, partner)}.`,
          guess && `Its guess for the win: ${racerWithOwner(s, guess)}.`,
          r.krakenUsed && 'It has used its power in this race.',
          r.fixedDieRoll !== null && `It rolls a ${r.fixedDieRoll} every time.`,
        ].filter((note): note is string => Boolean(note))
      : [],
  };
}

/** Whose racer runs after this turn, as far as anybody can know. */
export function nextUp(s: MagicalAthleteState): ActiveRacer | undefined {
  if (s.phase !== 'racing' || !s.turn || s.activeTwists.includes('curse_wands')) return undefined;
  if (s.turn.extraTurnGranted) return getRacer(s, s.turn.activeRacerId);
  if (s.turn.skipperNextInstanceId) return getRacer(s, s.turn.skipperNextInstanceId);
  const order = s.turnOrderIds;
  for (let i = 1; i <= order.length; i++) {
    const r = getRacer(s, order[(s.turnCursor + i) % order.length]);
    if (r && !r.eliminated && r.finishedPlace === null) return r;
  }
  return undefined;
}

/** The racers that a player sends into the race with one more tap. The last ones left need no choice. */
export function racersToRun(s: MagicalAthleteState, p: PlayerState): RacerId[] {
  return p.handRacerIds.length <= getRequiredSelectCount(s) ? p.handRacerIds : p.selectedRacerIds;
}

export const maySend = (s: MagicalAthleteState, p: PlayerState): boolean =>
  !p.selectionLocked && racersToRun(s, p).length === Math.min(getRequiredSelectCount(s), p.handRacerIds.length);

// ---------------------------------------------------------------------------
// What happens if I say yes
// ---------------------------------------------------------------------------

/** The walk this choice leads to, with everything that changes the roll. Null when it is not a walk, or not known yet. */
export function walkFor(s: MagicalAthleteState, action: MagicalAthleteAction): WalkSum | null {
  const top = s.promptQueue[0];
  if (!top || top.kind === 'racer_order') return null;
  const racer = getRacer(s, 'racerInstanceId' in top ? top.racerInstanceId : null);
  // Mush turns over a card with a 1 or a 2, and that card must stay a surprise.
  if (!racer || (top.kind === 'post_roll' && top.roll <= 2 && hasPower(s, racer, 'mush'))) return null;
  const walk = applyAction(s, action).lastWalk;
  return walk && walk.id !== s.lastWalk?.id && walk.instanceId === racer.instanceId ? walk : null;
}

/** With a 6, Icarus and Sisyphus do not walk. */
const sixHurts = (s: MagicalAthleteState, racer: ActiveRacer, roll: number): string | undefined =>
  roll !== 6 ? undefined
    : hasPower(s, racer, 'icarus') ? 'Careful: with a 6 it is out of the race!'
    : hasPower(s, racer, 'sisyphus') ? 'Careful: a 6 sends it back to the start!'
    : undefined;

/** Why somebody should think twice about this choice. */
export function careful(s: MagicalAthleteState, action: MagicalAthleteAction, walk: WalkSum | null): string | undefined {
  if (walk && walk.total >= 6 && s.activeTwists.includes('scrying_pool')) return 'Careful: by the Scrying Pool, 6 or more is out!';
  const top = s.promptQueue[0];
  const racer = top?.kind === 'post_roll' && action.type === 'CONFIRM_MAIN_MOVE' && getRacer(s, top.racerInstanceId);
  return racer ? sixHurts(s, racer, top.roll) : undefined;
}

/** "Walk 8", for the button. */
export const walkWords = (total: number): string => (total === 0 ? 'Stay here' : `Walk ${Math.abs(total)}${total < 0 ? ' back' : ''}`);

// ---------------------------------------------------------------------------
// The one line that is always in sight
// ---------------------------------------------------------------------------

export interface Line {
  /** This player has to do something. */
  mine: boolean;
  text: string;
}

type PreRoll = Extract<PendingPrompt, { kind: 'pre_roll' }>;
type Can = { [K in keyof PreRoll]-?: K extends `can${string}` ? K : never }[keyof PreRoll];

const BEFORE_ROLL: readonly [Can, string][] = [
  ['canCheerleader', 'cheer for whoever is last'],
  ['canHypnotist', 'pull a racer to your space'],
  ['canThirdWheel', 'jump to two racers'],
  ['canGenius', 'guess your number'],
  ['canKingtripper', 'trip the leader'],
  ['canKraken', 'pull everybody to you'],
  ['canTail', 'jump behind the next racer'],
];
const INSTEAD_OF_ROLL: readonly [Can, string][] = [
  ['canLegs', 'walk exactly 5'],
  ['canMole', 'dig 6 ahead'],
  ['canFlipFlop', 'change places with a racer'],
  ['canCheatah', 'set the die in secret'],
];

/** "walk, or roll again", "walk, turn it into a 4, or roll again". */
const orList = (all: readonly string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')}, or ${all[all.length - 1]}`);

/** Where a Suckerfish ends up if it goes along. */
export const rideTo = (s: MagicalAthleteState, from: number, delta: number): number => Math.max(0, Math.min(30, from + delta * s.raceDirection));

/** What this player decides now. */
function question(s: MagicalAthleteState, top: PendingPrompt): string {
  const racer = 'racerInstanceId' in top ? getRacer(s, top.racerInstanceId) : undefined;
  const name = racer ? getRacerDisplayName(s, racer) : 'your racer';
  switch (top.kind) {
    case 'racer_order':
      return top.chosenInstanceIds.length > 0
        ? 'And which of your racers moves next?'
        : `You run ${top.optionInstanceIds.length === 2 ? 'two' : top.optionInstanceIds.length} racers. Which one moves first?`;
    case 'egg_pick':
      return `${name} hatches: choose whose power it gets for this race.`;
    case 'twin_pick':
      return `Choose an earlier winner: ${name} runs with its power.`;
    case 'soulmate_pick':
      return `Choose a partner for ${name}. It jumps to its partner when it is at most 5 spaces away.`;
    case 'understudy_pick':
      return `Choose a rival: ${name} has its power in this race.`;
    case 'copy_cat_pick':
      return `Several racers lead together: choose whose power ${name} has.`;
    case 'mastermind_pick':
      return `Guess who wins this race. If you are right, it ends at once and ${name} is 2nd.`;
    case 'pre_roll': {
      if (top.rollBlocked === 'diva') return `Several racers are level: choose the one ${name} changes places with.`;
      if (top.rollBlocked === 'cheatah') return `Your turn: set the die for ${name} in secret.`;
      if (top.standUp) return `${name} has tripped. Use its power if you like, then tap “Stand up”.`;
      const words = (list: readonly [Can, string][]) => list.filter(([can]) => top[can]).map(([, text]) => text);
      const first = words(BEFORE_ROLL);
      const instead = words(INSTEAD_OF_ROLL);
      // The panel names the racer as well: a long line leaves less room for it on a phone.
      const roll = instead.length > 0 ? `roll the die, or ${instead.join(', or ')} instead` : first.length > 0 ? 'roll the die' : `roll the die for ${name}`;
      const again = top.geniusPrediction !== null ? ` With a ${top.geniusPrediction} you go again.` : '';
      const off = racer && nullBehind(s, racer) ? ' ⟨NULL⟩ is behind you, so its power is off.' : '';
      return `Your turn: ${first.length > 0 ? `first ${first.join(', or ')} if you like, then ` : ''}${roll}.${again}${off}`;
    }
    case 'post_roll': {
      if (top.mrDiceChoices) return 'Choose a number that came up more than once: you walk that far.';
      if (top.canShowOff) return `You have ${top.showOffRunningTotal} so far. Walk, or roll again: only a number above ${top.showOffLastRoll} counts.`;
      const again = top.rerollsLeft > 0 || top.dicemongerAvailable;
      return `You rolled a ${top.roll}: ${orList([racer && sixHurts(s, racer, top.roll) ? 'keep it' : 'walk', ...(top.canAlchemist ? ['turn it into a 4'] : []), ...(top.canRocketDouble ? ['double it and fall over'] : []), ...(again ? ['roll again'] : [])])}.`;
    }
    case 'critic_interrupt': {
      const target = getRacer(s, top.targetRacerInstanceId);
      const own = target?.ownerId === top.actorPlayerId;
      const roller = getPlayer(s, target?.ownerId)?.name ?? 'Somebody';
      return `${own ? 'You' : roller} rolled a ${top.roll}${target ? ` for ${getRacerDisplayName(s, target)}` : ''}. Let it count, or ${own ? '' : `make ${roller} `}roll again.`;
    }
    case 'reaction_choice': {
      const mine = getRacer(s, top.sourceInstanceId);
      const own = mine ? getRacerDisplayName(s, mine) : 'your racer';
      const options = (top.targetOptions ?? [top.targetInstanceId]).map((id) => getRacer(s, id)).filter((r): r is ActiveRacer => Boolean(r));
      const other = options[0] ? racerWithOwner(s, options[0]) : 'Another racer';
      if (top.reactionKind === 'nemesis') {
        const roller = getPlayer(s, getRacer(s, s.turn?.activeRacerId)?.ownerId);
        return `${roller?.id === top.actorPlayerId ? 'You' : roller?.name ?? 'Somebody'} rolled a ${top.matchedRoll}. If you roll the same for ${own}, it walks ${top.matchedRoll}.`;
      }
      if (top.reactionKind === 'suckerfish') return `${other} leaves your space. ${own} may go along to space ${rideTo(s, mine?.space ?? 0, top.moveDelta ?? 0)}.`;
      if (top.reactionKind === 'duelist') return options.length > 1 ? `Choose a racer for a duel with ${own}, or let it be.` : `${other} is on the space of ${own}. Do you want a duel?`;
      return options.length > 1 ? `${own} may trade itself for a racer right beside it.` : `${own} stopped next to ${other}. Trade the two, or keep your own.`;
    }
    case 'magical_athlete_target':
      return 'You rolled a 3: choose a racer. You jump there and trip everybody on that space.';
    case 'swap_meet_pick':
      return `You may change into ${getRacerDef(top.offeredRacerId).name} for the rest of this race.`;
    case 'hose_spray':
      return `Roll for the spray of ${name}: everybody that close ahead trips.`;
    case 'cheatah_secret':
      return `Set the die for ${name} in secret. It walks that far, unless ${getPlayer(s, top.guesserPlayerId)?.name} guesses the number.`;
    case 'cheatah_guess':
      return `Which number has ${racer ? racerWithOwner(s, racer) : 'Cheatah'} set? If you are right, it does not move.`;
  }
}

/** What everybody waits for while somebody else decides. */
function waiting(s: MagicalAthleteState, top: PendingPrompt, viewerId: string | null): string {
  const racer = getRacer(s, 'racerInstanceId' in top ? top.racerInstanceId : top.kind === 'reaction_choice' ? top.sourceInstanceId : null);
  const name = racer ? getRacerDisplayName(s, racer) : 'their racer';
  const p = who(getPlayer(s, top.actorPlayerId));
  switch (top.kind) {
    case 'racer_order':
      return `${p} decides which racer moves first.`;
    case 'egg_pick':
    case 'twin_pick':
    case 'understudy_pick':
      return `${p} chooses a power for ${name}.`;
    case 'soulmate_pick':
      return `${p} chooses a partner for ${name}.`;
    case 'copy_cat_pick':
      return `${p} chooses whose power ${name} has.`;
    case 'mastermind_pick':
      return `${p} guesses who will win.`;
    case 'pre_roll':
      if (top.rollBlocked === 'diva') return `${p} chooses whom ${name} changes places with.`;
      if (top.rollBlocked === 'cheatah') return `${p} sets the die for ${name} in secret.`;
      return top.standUp ? `${name} has tripped. ${p} stands it up.` : `${p} rolls for ${name}.`;
    case 'post_roll':
      return top.mrDiceChoices ? `${p} chooses one of the numbers.` : `${p} decides what to do with the ${top.canShowOff ? top.showOffRunningTotal : top.roll}.`;
    case 'critic_interrupt': {
      const owner = getRacer(s, top.targetRacerInstanceId)?.ownerId;
      return `${p} decides whether ${owner === viewerId ? 'you have' : `${getPlayer(s, owner)?.name ?? 'somebody'} has`} to roll again.`;
    }
    case 'reaction_choice': {
      const mine = (top.targetOptions ?? [top.targetInstanceId]).map((id) => getRacer(s, id)).find((r) => r?.ownerId === viewerId && viewerId);
      if (top.reactionKind === 'nemesis') return `${p} decides whether ${name} rolls as well.`;
      if (top.reactionKind === 'suckerfish') return `${p} decides whether ${name} goes along.`;
      if (top.reactionKind === 'duelist') return ownName(`${p} decides about a duel${mine ? ` with your ${getRacerDisplayName(s, mine)}` : ''}.`);
      return `${p} decides whether to trade racers${mine ? ' with you' : ''}.`;
    }
    case 'magical_athlete_target':
      return `${p} chooses where ${name} jumps.`;
    case 'swap_meet_pick':
      return `${p} may change into a new racer.`;
    case 'hose_spray':
      return `${p} rolls for the spray of ${name}.`;
    case 'cheatah_secret':
      return `${p} sets the die for ${name} in secret.`;
    case 'cheatah_guess':
      return `${p} guesses which number ${name} has.`;
  }
}

/** Whose turn it is, and what this player does now. */
export function turnLine(
  s: MagicalAthleteState,
  viewerId: string | null,
  { tv = false, picked = null }: { /** The shared screen, where nobody taps. */ tv?: boolean; /** The racer that is marked in the draft. */ picked?: RacerId | null } = {}
): Line {
  const viewer = getPlayer(s, viewerId);
  const me = viewer && !viewer.isAi ? viewer : undefined;
  const mine = (text: string): Line => ({ mine: true, text });
  const wait = (text: string): Line => ({ mine: false, text: viewer || tv ? text : `You are watching. ${text}` });

  if (s.phase === 'draft') {
    const up = getPlayer(s, s.draftOrder[s.draftCursor]);
    if (up && up === me) {
      if (picked) return mine(`Take ${getRacerDef(picked).name}, or tap another one.`);
      return mine(s.draftCursor > 0 && s.draftOrder[s.draftCursor - 1] === me.id ? 'Your turn again: choose one more.' : 'Your turn: choose a racer.');
    }
    return wait(`${who(up)} is choosing.${me && s.draftOrder[s.draftCursor + 1] === me.id ? ' You are next.' : ''}`);
  }

  if (s.phase === 'race_select') {
    const count = getRequiredSelectCount(s) === 1 ? 'one' : 'two';
    const open = `Still choosing: ${listNames(s.players.filter((p) => !p.selectionLocked && p !== me).map(who))}.`;
    if (me) {
      const names = listNames((me.selectionLocked ? me.selectedRacerIds : racersToRun(s, me)).map((id) => getRacerDef(id).name));
      if (me.selectionLocked) return wait(`You race with ${names}. ${open}`);
      if (!maySend(s, me)) return mine(me.selectedRacerIds.length > 0 ? `Choose one more racer for race ${s.raceNumber}.` : `Choose ${count} of your racers for race ${s.raceNumber}, in secret.`);
      return mine(`Tap “Race with ${names}”${me.handRacerIds.length > getRequiredSelectCount(s) ? ', or choose another one' : ''}.`);
    }
    return wait(`Everybody chooses ${count === 'one' ? 'a racer' : 'two racers'} in secret${tv ? ' on their phone' : ''}. ${open}`);
  }

  if (s.phase === 'race_summary') {
    const text = s.seasonFinale?.stage === 'next' ? 'Not over yet: the first two race once more.' : `Race ${s.raceNumber} is over.`;
    return me ? mine(`${text} Go on when everybody is ready.`) : wait(`${text}${tv ? ' Go on with a tap on a phone.' : ''}`);
  }
  if (s.phase === 'game_over') return { mine: false, text: 'The tournament is over.' };

  const top = s.promptQueue[0];
  if (!top) return wait('The racers are moving…');
  if (me && top.actorPlayerId === me.id) return mine(toYou(question(s, top), me.name).replace(/^[a-z]/, (start) => start.toUpperCase()));
  const soon = me && (top.kind === 'pre_roll' || top.kind === 'post_roll') && nextUp(s)?.ownerId === me.id ? ' You are next.' : '';
  return wait(`${waiting(s, top, viewerId)}${soon}`);
}

/**
 * The line while something still moves: who rolls, and then what came of it. Not a word about the number while the
 * die is in the air. `since`: the last event this device has shown before. `movers`: who walks.
 */
export function movingLine(s: MagicalAthleteState, { roll, tumbling, since, movers }: {
  roll: SpotlightRoll | null; tumbling: boolean; since: number; movers: readonly string[];
}, viewerId: string | null): string {
  if (roll?.ownerName) {
    const mine = roll.ownerId === viewerId;
    if (tumbling) return `${mine ? 'You roll' : `${roll.ownerName} rolls`} for ${roll.rollerName}…`;
    const racer = ownName(`${mine ? 'Your' : `${roll.ownerName}’s`} ${roll.rollerName}`);
    const [, again, n] = /^(Rer|R)olled (\d)$/.exec(roll.label) ?? [];
    if (roll.sum || !n) return `${racer}: ${roll.sum ?? roll.label}`;
    return `${racer} rolled a ${n}${again === 'Rer' ? ' this time' : ''}.`;
  }
  const fresh = s.log.filter((e) => e.id > since);
  const names = movers.map((id) => getRacer(s, id)).filter((r): r is ActiveRacer => Boolean(r)).map((r) => racerWithOwner(s, r));
  const why = fresh.find((e) => names.some((name) => e.text.includes(name))) ?? fresh[0];
  return why ? sayTo(s, why, viewerId) : 'The racers are moving…';
}

/** The line while the escaped monster walks. */
export const monsterLine = (s: MagicalAthleteState): string =>
  [...s.log].reverse().find((e) => e.kind === 'twist' && /W\.E\.R\.E\.M\.O\.U\.T\.H\./.test(e.text))?.text ?? 'The racers are moving…';

// ---------------------------------------------------------------------------
// The big moments
// ---------------------------------------------------------------------------

/** What a line across the table announces: new cards in the draft, a new race, the first racer at home. */
export function momentOf(s: MagicalAthleteState, viewerId: string | null): { id: string; title: string; text: string } | null {
  if (s.phase === 'draft' && s.draftWave === 2) {
    return { id: 'wave-2', title: 'New racers!', text: `Everybody takes ${s.doubleRacerMode ? 'four' : 'two'} more.` };
  }
  if (s.phase === 'race_select') {
    return {
      id: `race-${s.raceNumber}`,
      title: s.raceNumber === s.totalRaces ? 'The last race!' : `Race ${s.raceNumber} of ${s.totalRaces}`,
      text: `${getTrackDef(s.trackId).name}. ${plural(getGoldPointsForRace(s.raceNumber), 'point')} for the 1st, ${getSilverPointsForRace(s.raceNumber)} for the 2nd.`,
    };
  }
  const home = getRacer(s, s.firstPlaceId);
  if (s.phase === 'racing' && home && !s.secondPlaceId) {
    return { id: `home-${s.raceNumber}`, title: `${whoseRacer(s, home.ownerId, home.racerId, viewerId)} is home!`, text: 'The race goes on until a second racer is home.' };
  }
  return null;
}

/** The points of each race, for the final count. */
export function raceRows(s: MagicalAthleteState, viewerId: string | null): CountRow[] {
  return s.raceSummaries.map((race) => {
    const first = race.firstPlaceRacerId && whoseRacer(s, race.firstPlaceOwnerId, race.firstPlaceRacerId, viewerId);
    const second = race.secondPlaceRacerId && whoseRacer(s, race.secondPlaceOwnerId, race.secondPlaceRacerId, viewerId);
    const base = !first ? 'Nobody won this race' : !second ? `${first} won` : second === first ? `${first} came 1st and 2nd` : `${first} won, ${second.replace(/^Your/, 'your')} came 2nd`;
    const bonus = s.players
      .map((p) => ({ name: p.id === viewerId ? 'you' : p.name, pts: race.bronzeDeltaByPlayer?.[p.id] ?? 0 }))
      .filter((b) => b.pts !== 0)
      .map((b) => `${b.name} ${b.pts > 0 ? '+' : '−'}${Math.abs(b.pts)}`);
    return {
      label: `Race ${race.raceNumber}`,
      note: bonus.length > 0 ? `${base} (bonus: ${bonus.join(', ')})` : base,
      image: race.firstPlaceRacerId ? getRacerStandeeUrl(race.firstPlaceRacerId) : undefined,
      points: Object.fromEntries(s.players.map((p) => [
        p.id,
        p.trophies.filter((t) => t.race === race.raceNumber).reduce((n, t) => n + t.points, race.bronzeDeltaByPlayer?.[p.id] ?? 0),
      ])),
    };
  });
}

/** Why somebody won, when another player has as many points. */
export function tieText(s: MagicalAthleteState, viewerId: string | null): string | undefined {
  const won = s.players.filter((p) => s.winnerIds.includes(p.id));
  const best = won[0] && getPlayerTotalPoints(won[0]);
  const golds = (p: PlayerState) => p.trophies.filter((t) => t.place === 1).length;
  const biggest = (p: PlayerState) => Math.max(0, ...p.trophies.map((t) => t.points));
  const [rival] = s.players
    .filter((p) => !s.winnerIds.includes(p.id) && getPlayerTotalPoints(p) === best)
    .sort((a, b) => golds(b) - golds(a) || biggest(b) - biggest(a));
  if (!rival) return undefined;
  const names = won.map((p) => nameTo(s, p.id, viewerId));
  const have = names.length > 1 || names[0] === 'You' ? 'have' : 'has';
  const other = nameTo(s, rival.id, viewerId);
  const more = golds(won[0]) > golds(rival)
    ? `more gold trophies: ${golds(won[0])} to ${golds(rival)}`
    : `the bigger trophy: ${biggest(won[0])} points to ${biggest(rival)}`;
  return `${other} ${other === 'You' ? 'have' : 'has'} ${best} as well, but ${listNames(names).replace(/^You/, 'you')} ${have} ${more}`;
}
