import type { CountRow } from '../../hub/finalCount';
import { listNames, personOf, type Person } from '../../hub/words';
import { bonusGoalArt, diveTokenArt, journalArt, setbackArt, zoneArt } from './assets';
import {
  ATTR_META,
  BONUS_GOALS,
  COLUMN_LETTERS,
  FIELD_META,
  SETBACKS,
  attributeLevel,
  attributeVp,
  diveTokenById,
  journalById,
  scenarioFor,
  specialistById,
  zoneFor,
} from './data';
import { activeActor, activeGoalScoring, evaluateCoopGoals } from './engine';
import { actionsOf, afterDisc, anyActionLeft, blockedActions, canGoOn, canUseCrew, readyCrew, travelPlan, type SiteOption } from './options';
import type {
  ActionChoice,
  ActionType,
  AttributeId,
  EndeavorState,
  GameEvent,
  GameMode,
  FieldSymbol,
  GoalOptionDef,
  JournalDef,
  OwnedSpecialist,
  PendingPrompt,
  PlacedZone,
  Reward,
  ScenarioGoalDef,
  ScoreBreakdown,
  SpecialistDef,
  TeamGoal,
} from './types';

/*
 * What the table says. Everything that is told about players is told for one reader: `me` is the seat of
 * whoever has this device, and null on a device for all and for somebody who only watches.
 */

export const cap = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
export const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
export const pointsText = (n: number): string => count(n, 'point');
const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/* ==================== Cards and symbols in words ==================== */

export const ACTION_NAME: Record<ActionType, string> = {
  travel: 'Travel',
  sonar: 'Sonar',
  dive: 'Dive',
  conserve: 'Conserve',
  journal: 'Journal',
};

export const depthRange = (from: number, to: number): string =>
  from === to ? `depth ${from}` : to === from + 1 ? `depth ${from} or ${to}` : `depth ${from} to ${to}`;

/** In a list or on a button: "+1 Reputation" */
export function rewardText(r: Reward): string {
  switch (r.kind) {
    case 'attr':
      return `+${r.n ?? 1} ${ATTR_META[r.attr].name}`;
    case 'anyAttr':
      return '+1 on any track';
    case 'lowestAttr':
      return '+1 on the lowest track';
    case 'research':
      return `+${r.n} research`;
    case 'impact':
      return `+${count(r.n ?? 1, 'Impact marker')}`;
    case 'disc':
      return `+${count(r.n ?? 1, 'disc')}`;
    case 'promote':
      return 'a promotion';
    case 'discover':
      return `a new zone at ${depthRange(r.minDepth, r.maxDepth)}`;
    case 'freeAction':
      return `a free ${ACTION_NAME[r.action]}`;
    case 'field':
      return `a symbol for ${FIELD_META[r.field].name}`;
  }
}

/** Equal rewards are added up. */
export function rewardsText(rewards: readonly Reward[]): string {
  const sum = new Map<string, Reward>();
  for (const r of rewards) {
    const key = r.kind === 'attr' ? r.attr : r.kind === 'research' || r.kind === 'impact' || r.kind === 'disc' ? r.kind : `${r.kind} ${sum.size}`;
    const old = sum.get(key);
    sum.set(key, old && 'n' in r ? ({ ...r, n: (r.n ?? 1) + ('n' in old ? old.n ?? 1 : 0) } as Reward) : r);
  }
  return [...sum.values()].map(rewardText).join(', ');
}

/** The same in the middle of a sentence: “2 Inspiration and a promotion” */
export const spoken = (rewards: string): string => rewards.replace(/\+/g, '').replace(/, (?!.*, )/, ' and ');

/** One circle of a card: what one of its actions can be */
function choiceText(c: ActionChoice): string {
  if (c.promoteOnly) return 'promote somebody';
  if (c.copySpecialist) return 'do what somebody else in your crew can do';
  if (c.sonarDiscover) return `discover a zone at ${depthRange(...c.sonarDiscover)}`;
  if (c.options.length === 5) return 'any one action';
  const names = [...c.options.map((o) => ACTION_NAME[o]), ...(c.orPromote ? ['a promotion'] : [])].join(' or ');
  const more = [
    c.extraDive ? 'for 2 tokens' : '',
    c.techBonus ? '1 farther and deeper' : '',
    c.discount ? `${c.discount} research cheaper` : '',
    c.anySameDepth ? 'in any zone as deep as your submarine' : '',
  ].filter(Boolean);
  return [names, ...more].join(', ');
}

export const actionsText = (actions: readonly ActionChoice[]): string => actions.map(choiceText).join(' + ');

export const crewName = (id: string, senior = false): string => {
  const def = specialistById(id);
  return senior ? def.seniorName : def.juniorName;
};

/** Everything one side of a specialist card says */
export function crewText(def: SpecialistDef, senior: boolean): { once: string; can: string } {
  const rewards = senior ? def.seniorRewards : def.juniorRewards;
  const actions = senior ? def.seniorActions : def.juniorActions;
  return {
    once: rewardsText(rewards),
    can: senior && def.seniorScoreText ? `${def.seniorScoreText}, at the end` : actionsText(actions),
  };
}

/** What a journal brings to whoever publishes it, and to the others */
export function journalText(def: JournalDef): { you: string; others: string; slots: string } {
  const slots = def.actionSlots ?? [];
  return {
    you: [def.vp > 0 ? pointsText(def.vp) : '', rewardsText(def.youRewards)].filter(Boolean).join(', '),
    others: rewardsText(def.otherRewards),
    slots: slots.length === 0 ? '' : `${slots.length === 1 ? 'Once' : `${slots.length} times`} in the match, for a disc: ${actionsText(slots.slice(0, 1))}`,
  };
}

/** What a track lets its owner do now */
export function trackText(attr: AttributeId, level: number, who?: Person): string {
  const p = who ?? personOf('', true);
  switch (attr) {
    case 'reputation':
      return `${p.name} can hire specialists ${level === 1 ? 'of level 1' : `up to level ${level}`}.`;
    case 'inspiration':
      return `${p.name} get${p.s} ${count(level, 'new disc')} every round.`;
    case 'coordination':
      return `Every round ${p.low} take${p.s} back ${count(level, 'disc')} from ${p.me ? 'your' : 'the'} crew.`;
    case 'ingenuity':
      return level === 1 ? `${p.name} can sail 1 zone far, at depth 1.` : `${p.name} can sail ${level} zones far, down to depth ${level}.`;
  }
}

/** What one more step on a track brings. After 12 it goes round, from 12 back to 10. */
export function trackStepText(attr: AttributeId, value: number): { to: number; text: string } {
  const to = value >= 12 ? 10 : value + 1;
  const level = attributeLevel(to);
  const marker = to === 10 ? 'You get an Impact marker.' : '';
  if (value >= 12 || level === attributeLevel(value)) {
    const next = [2, 4, 7, 10].find((step) => step > to);
    return { to, text: marker || (next ? `The next big step is at ${next}.` : 'After 12 you get an Impact marker.') };
  }
  const boat = attr === 'ingenuity' && (to === 2 || to === 7) ? 'You get another submarine.' : '';
  return { to, text: [boat, trackText(attr, level), marker].filter(Boolean).join(' ') };
}

/* ==================== Zones, goals ==================== */

/** In the middle of a sentence: "the Sea Star" */
export const theZone = (state: EndeavorState, id: string): string => `the ${zoneFor(state, id).name.replace(/^The /, '')}`;

export interface ZoneLine {
  id: string;
  symbol: ActionType | FieldSymbol;
  title: string;
  text: string;
  /** Who has a disc there, in the order of the spaces */
  owners: number[];
  full: boolean;
}

const spaceRewards = (space: { discover?: [number, number]; rewards?: Reward[] }): string =>
  rewardsText([...(space.discover ? [{ kind: 'discover' as const, minDepth: space.discover[0], maxDepth: space.discover[1] }] : []), ...(space.rewards ?? [])]);

/** Everything there is to do at a zone, one line for each kind of space */
export function zoneLines(state: EndeavorState, placed: Pick<PlacedZone, 'zoneId' | 'discs' | 'diveTokens' | 'diveTokenSites'>): ZoneLine[] {
  const def = zoneFor(state, placed.zoneId);
  const ownersOf = (ids: string[]) => ids.flatMap((id) => placed.discs[id] ?? []);
  const lines: ZoneLine[] = def.sonarTracks.map((track) => {
    const free = track.spaces.filter((space) => placed.discs[space.id] === undefined).map(spaceRewards);
    const later = [...new Set(free)].slice(1);
    return {
      id: track.id, symbol: 'sonar', title: 'Sonar', owners: ownersOf(track.spaces.map((space) => space.id)), full: free.length === 0,
      text: free.length === 0 ? 'No free space.' : `Next: ${free[0]}.${later.length > 0 ? ` Later: ${later.join('; ')}.` : free.length > 1 ? ` ${free.length} spaces like this.` : ''}`,
    };
  });
  const sites = def.diveSites ?? (def.diveCount ? [{ id: 'dive', count: def.diveCount, bonus: def.diveBonus }] : []);
  for (const site of sites) {
    const left = def.diveSites ? (placed.diveTokenSites ?? []).filter((id) => id === site.id).length : placed.diveTokens.length;
    const brings = rewardsText(site.bonus ?? []);
    lines.push({
      id: site.id, symbol: 'dive', title: 'Dive', owners: [], full: left === 0,
      text: left === 0 ? 'No token left.' : `${count(left, 'token')} left.${brings && ` Each dive also brings ${brings}.`}`,
    });
  }
  for (const site of def.conserveSites) {
    const brings = [spaceRewards(site)].filter(Boolean).join(', ');
    lines.push({ id: site.id, symbol: 'conserve', title: 'Conserve', text: `${site.cost === 0 ? 'No research' : `${site.cost} research`}${brings && `: ${brings}`}.`, owners: ownersOf([site.id]), full: placed.discs[site.id] !== undefined });
  }
  for (const site of def.journalSites) {
    const brings = rewardsText(site.rewards ?? []);
    lines.push({ id: site.id, symbol: site.field, title: 'Journal', text: `For a journal with the symbol for ${FIELD_META[site.field].name}${brings && `: ${brings}`}.`, owners: ownersOf([site.id]), full: placed.discs[site.id] !== undefined });
  }
  return lines;
}

/** One space with a disc */
export function spaceText(state: EndeavorState, zoneId: string, siteId: string): string {
  const def = zoneFor(state, zoneId);
  const conserve = def.conserveSites.find((site) => site.id === siteId);
  if (conserve) return `Your conserve disc, on the space for ${spaceRewards(conserve) || 'nothing more'}.`;
  const journal = def.journalSites.find((site) => site.id === siteId);
  if (journal) return `Your journal disc, on the space for ${FIELD_META[journal.field].name}.`;
  const space = def.sonarTracks.flatMap((track) => track.spaces).find((s) => s.id === siteId);
  return `Your sonar disc, on the space for ${space ? spaceRewards(space) : 'a new zone'}.`;
}

/** What the open lines between two spaces of a zone bring, or nothing */
export function linksText(state: EndeavorState, placed: Pick<PlacedZone, 'zoneId' | 'completedLinks'>): string {
  const open = zoneFor(state, placed.zoneId).links.filter((_, i) => !placed.completedLinks.includes(i)).map((link) => rewardsText(link.rewards));
  return open.length === 0 ? '' : `When both ends of a line are taken, the owners of both get what it shows: ${[...new Set(open)].join('; ')}.`;
}

const seats = (n: number) => Math.min(4, Math.max(1, n)) as 1 | 2 | 3 | 4;

/** How a goal counts. `picked` is the option somebody has chosen for it. */
export function goalText(goal: ScenarioGoalDef, mode: GameMode, players: number, picked?: GoalOptionDef | null): string {
  const scoring = picked ?? goal.scoring;
  if (mode !== 'competitive') {
    const target = (scoring ?? goal).coopThresholds[seats(players)];
    const what = picked?.counts ?? goal.counts ?? goal.description;
    return scoring?.coopCheck === 'by-round' ? `${cap(what)} by round ${target}.` : `${cap(what)}: ${target}.`;
  }
  const what = `${picked?.description ?? goal.description}.`;
  if (scoring?.vpPer === 0 || goal.fieldMajorityBonus || !goal.firstBonus) return what;
  return `${what} The most: ${goal.firstBonus} more${goal.secondBonus ? `. Second: ${goal.secondBonus} more` : ''}.`;
}

export function pickedOption(state: EndeavorState, goal: ScenarioGoalDef): GoalOptionDef | null {
  if (!goal.options) return null;
  const scoring = activeGoalScoring(state, goal);
  return scoring && 'label' in scoring ? scoring : null;
}

/** The goals of the team that are known so far, with what each of them counts */
export function teamGoals(state: EndeavorState): (TeamGoal & { what: string })[] {
  const { goals } = scenarioFor(state);
  return evaluateCoopGoals(state).details.map((detail) => {
    const goal = goals.find((g) => g.title === detail.title);
    return { ...detail, what: detail.what ?? (goal ? pickedOption(state, goal)?.counts ?? goal.counts ?? goal.description : '') };
  });
}

/* ==================== What happened ==================== */

const gotText = (e: GameEvent, seat: number): string => rewardsText((e.got ?? []).filter((g) => g.seat === seat).map((g) => g.reward));
const aOrAn = (name: string): string => `${/^([AEIO]|R\.O)/.test(name) ? 'an' : 'a'} ${name}`;

/** One sentence about an event */
export function eventText(state: EndeavorState, e: GameEvent, me: number | null): string {
  const p = personOf(state.players[e.seat ?? 0]?.name ?? '', e.seat != null && e.seat === me);
  const whose = cap(p.whose);
  const zone = e.zone ? theZone(state, e.zone) : '';
  const token = e.card?.startsWith('dive-') ? diveTokenById(e.card) : null;
  const own = e.seat == null ? '' : gotText(e, e.seat);
  const brings = own && `: ${own}`;
  switch (e.kind) {
    case 'start':
      return own ? `The match began. Everybody got ${spoken(own)}.` : 'The match began.';
    case 'round':
      return `Round ${e.n} began. ${p.name} start${p.s}.`;
    case 'bonus':
      return `New goal for the team: ${BONUS_GOALS.find((b) => b.id === e.card)?.title}.`;
    case 'setback': {
      const card = SETBACKS.find((s) => s.id === e.card);
      return `Setback “${card?.title}”: ${lower(card?.description ?? '')}`;
    }
    case 'hire':
      return `${p.name} hired ${aOrAn(crewName(e.card!))}${brings}.`;
    case 'no-hire':
      return `There was nobody left for ${p.low} to hire.`;
    case 'discs':
      return `${p.name} got ${count(e.n ?? 0, 'new disc')}${e.freed ? `, and ${e.freed} came back from ${p.name === 'You' ? 'your' : 'the'} crew` : ''}.`;
    case 'take-back':
      return `${p.name} took the disc back from the ${crewName(e.card!, e.senior)}.`;
    case 'crew':
      return `${p.name} put a disc on the ${crewName(e.card!, e.senior)}.`;
    case 'use-journal':
      return `${p.name} used the journal “${journalById(e.card!).title}”.`;
    case 'travel':
      return `${p.name} sailed to ${zone}${brings}.`;
    case 'launch':
      return e.n === 1 ? `${whose} submarine started at ${zone}${brings}.` : `${p.name} got another submarine, at ${zone}${brings}.`;
    case 'sonar':
      return `${p.name} used sonar at ${zone}${brings}.`;
    case 'dive':
      return `${p.name} dived at ${zone} and found ${e.n === 1 ? 'a token' : `${e.n} tokens`}${brings}.`;
    case 'keep-token':
      return `${p.name} kept the token “${token?.name}” and put the other one away.`;
    case 'token-research':
      return own ? `${p.name} traded the token “${token?.name}” for ${spoken(own)}.` : `${p.name} traded a token, but 12 research is the most.`;
    case 'token-effect':
      return `${p.name} used the token “${token?.name}”: ${own || lower(token?.effectLabel ?? '')}.`;
    case 'store':
      return `${p.name} kept the token “${token?.name}” for later.`;
    case 'conserve':
      return `${p.name} protected a space at ${zone}${brings}.`;
    case 'cleanup':
      return `${whose} Cleanup is at ${e.n} now.`;
    case 'journal':
      return `${p.name} published “${journalById(e.card!).title}”${brings}.`;
    case 'link':
      return `${p.name} completed a link at ${zone}${brings}.`;
    case 'discover':
      return `${p.name} discovered ${zone} at ${COLUMN_LETTERS[e.col ?? 0]}${zoneFor(state, e.zone!).depth}${brings}.`;
    case 'move-zone':
      return `${p.name} moved ${zone} to column ${COLUMN_LETTERS[e.col ?? 0]}.`;
    case 'ocean-full':
      return `There was no room for a new zone${own ? `. ${p.name} got ${own}` : ''}.`;
    case 'oil-rig':
      return `All of ${zone} is protected. Everybody with a disc there may promote somebody.`;
    case 'promote':
      return `${p.name} promoted the ${crewName(e.card!)} to ${crewName(e.card!, true)}${brings}.`;
    case 'impact': {
      const all = [own, e.n ? pointsText(e.n) : ''].filter(Boolean).join(', ');
      return `${p.name} ${e.from ? 'moved' : 'put'} a marker on the Impact board${all && `: ${all}`}.`;
    }
    case 'skip-impact':
      return `${p.name} left out an Impact marker.`;
    case 'lost-impact':
      return `There was no free space for ${p.whose} Impact marker.`;
    case 'track':
      return `${p.name} went up on the ${ATTR_META[e.attr!].name} track${brings}.`;
    case 'goal': {
      const goal = scenarioFor(state).goals.find((g) => g.id === e.card);
      return `${p.name} decided for everybody. ${goal?.title}: ${goal?.options?.find((o) => o.id === e.name)?.label}.`;
    }
    case 'pass':
      return `${p.name} passed${e.round < state.maxRounds ? ' until the next round' : ''}.`;
    case 'drift':
      return `${whose} submarine was pushed from ${theZone(state, e.from!)} to ${zone}.`;
    case 'close-zone':
      return zone ? `${cap(theZone(state, e.from!))} was closed, and ${zone} took its place.` : `All discs left ${theZone(state, e.from!)}.`;
    case 'disc-back':
      return e.n ? `${p.name} took a disc back from ${zone}.` : `${p.name} gave up a disc at ${zone}.`;
    case 'track-down':
      return `${whose} ${ATTR_META[e.attr!].name} went down by ${e.n}.`;
    case 'demote':
      return `${whose} ${crewName(e.card!, true)} is ${aOrAn(crewName(e.card!))} again.`;
    case 'away':
      return `The computer plays for ${p.low} now.`;
    case 'back':
      return `${p.name} play${p.s} again.`;
    case 'take-over':
      return `${p.name} play${p.s} for ${e.name} now.`;
    case 'over':
      return 'The match is over.';
  }
}

/** The same, but what it brought to the reader comes first */
export function eventLine(state: EndeavorState, e: GameEvent, me: number | null): string {
  const mine = me !== null && e.seat !== me && e.kind !== 'start' ? gotText(e, me) : '';
  const text = eventText(state, e, me);
  if (mine) return `You got ${spoken(mine)}! ${text}`;
  if (me !== null || e.kind === 'start') return text;
  const others = [...new Set((e.got ?? []).map((g) => g.seat))].filter((seat) => seat !== e.seat);
  return [text, ...others.map((seat) => `${state.players[seat].name}: ${gotText(e, seat)}.`)].join(' ');
}

const TURN_STARTS: readonly GameEvent['kind'][] = ['hire', 'no-hire', 'crew', 'use-journal', 'pass'];
const MOST_NEWS = 40;

const TABLE_EVENTS: readonly GameEvent['kind'][] = ['start', 'round', 'bonus', 'setback'];

/**
 * Everything others did since the last turn of `seat`, newest first. Own in-progress moves never inflate the
 * count; while nobody else has moved yet, it summarizes the player's own latest or current turn instead.
 */
export function newsFor(state: EndeavorState, seat: number | null, me: number | null): string[] {
  // Everybody gets new discs after hiring: that is no news about somebody else.
  const events = (state.events ?? []).filter((e) => e.kind !== 'discs' || seat === null);
  const isOwnTurn = (e: GameEvent) => e.seat === seat && TURN_STARTS.includes(e.kind);
  const isOwnMove = (e: GameEvent) => e.seat === seat && !TABLE_EVENTS.includes(e.kind);
  let from = -1;
  if (seat !== null) {
    const acting = activeActor(state) === seat;
    let curStart = -1;
    let turnsBack = acting && state.turnActivated ? 2 : 1;
    for (let i = events.length - 1; i >= 0 && turnsBack > 0; i--) {
      if (isOwnTurn(events[i])) {
        if (acting && state.turnActivated && curStart < 0) curStart = i;
        if (--turnsBack === 0) from = i;
      }
    }
    // What came of that turn belongs to it, stopping before any round/team event.
    const began = from;
    while (from >= 0 && events[from + 1] && isOwnMove(events[from + 1])) from++;
    if (!acting && from >= 0 && from === events.length - 1) return [events.slice(began).map((e) => eventLine(state, e, me)).join(' ')];
    const others = events.slice(from + 1).filter((e) => !isOwnMove(e));
    if (others.length === 0 && acting && curStart >= 0) {
      const own = events.slice(curStart).filter((e) => isOwnMove(e));
      if (own.length > 0) return [own.map((e) => eventLine(state, e, me)).join(' ')];
    }
    return others.slice(-MOST_NEWS).reverse().map((e) => eventLine(state, e, me));
  }
  return events.slice(-MOST_NEWS).reverse().map((e) => eventLine(state, e, me));
}

/* ==================== What can be done ==================== */

/** A button for something that can be done at a zone */
export function optionText(o: SiteOption): { title: string; note: string } {
  const brings = rewardsText(o.rewards);
  const costs = [o.research > 0 ? `${o.research} research` : '', o.discs > 0 ? '1 disc' : ''].filter(Boolean).join(' and ');
  const price = costs ? `Costs ${costs}.` : 'Free.';
  switch (o.kind) {
    case 'dive':
      return { title: `Dive${brings && `: a token, ${brings}`}`, note: `${o.tokens === 2 ? 'You see 2 tokens.' : 'You get a token.'} Free, ${o.left} left here.` };
    case 'sonar':
      return { title: `Sonar: ${brings}`, note: price };
    case 'conserve':
      return { title: `Conserve: ${brings || 'a protected space'}`, note: `${price}${o.cleanup ? ' 1 step on the Cleanup track.' : ''}` };
    case 'journal': {
      const { you } = journalText(journalById(o.journalId!));
      return { title: `Journal: ${journalById(o.journalId!).title}`, note: `${price} You get ${[you, brings].filter(Boolean).join(', ')}.` };
    }
  }
}

/** Why the other actions of a card do not work now */
export function whyNotTexts(state: EndeavorState, seat: number, steps: readonly ActionChoice[]): string[] {
  const have = state.players[seat].research;
  // Another step of the same card can bring the submarine somewhere else first
  const later = steps.length > 1 && travelPlan(state, seat, steps) !== null;
  return blockedActions(state, seat, steps).map(({ kind, why, research }) => {
    const name = ACTION_NAME[kind];
    switch (why) {
      case 'far':
        return `${name}: no other zone is in reach.`;
      case 'none':
        return `${name}: ${kind === 'dive' ? 'no token' : 'no free space'} where you are.${later ? ' Travel first.' : ''}`;
      case 'disc':
        return `${name}: needs one more disc.`;
      case 'fit':
        return `${name}: no open journal fits the spaces where you are.`;
      case 'research':
        return `${name}: needs ${research} research, you have ${have}.`;
    }
  });
}

/** Why somebody who is free can do nothing now */
export function idleText(state: EndeavorState, seat: number, sp: OwnedSpecialist): string {
  const actions = actionsOf(sp);
  if (actions.some((a) => a.copySpecialist)) return 'There is nobody to copy.';
  if (actions.every((a) => a.promoteOnly)) return 'Everybody in your crew is promoted.';
  return whyNotTexts(afterDisc(state, seat), seat, actions.filter((a) => !a.promoteOnly)).join(' ');
}

/* ==================== What to do now ==================== */

type StepPrompt = Extract<PendingPrompt, { kind: 'action-step' }>;

/** Whose actions these are. What a token or a zone gives away has no name of its own. */
export const stepLabel = ({ remaining, sourceLabel }: StepPrompt): string =>
  sourceLabel === 'Bonus' && remaining.length === 1 && remaining[0].options.length === 1 ? `Free ${ACTION_NAME[remaining[0].options[0]]}` : sourceLabel;

function stepText(state: EndeavorState, seat: number, prompt: StepPrompt): string {
  const { remaining } = prompt;
  const sourceLabel = stepLabel(prompt);
  if (!anyActionLeft(state, seat, remaining)) return `${sourceLabel}: nothing fits here right now. Go on.`;
  if (remaining.length > 1) return `${sourceLabel}: ${remaining.length} actions, in any order.`;
  const [step] = remaining;
  if (step.options.length > 1 || step.orPromote) return `${sourceLabel}: choose one action.`;
  const research = state.players[seat].research;
  switch (step.options[0]) {
    case 'travel':
      return `${sourceLabel}: tap a glowing zone to sail there${step.fromZone ? ` from ${theZone(state, step.fromZone)}` : ''}.`;
    case 'sonar':
      return `${sourceLabel}: search for new zones. This costs one more disc.`;
    case 'dive':
      return `${sourceLabel}: dive for a token. It is free.`;
    case 'conserve':
      return `${sourceLabel}: protect a space${step.onlyZone ? ` at ${theZone(state, step.onlyZone)}` : ''}. You have ${research} research.`;
    default:
      return `${sourceLabel}: publish a journal. You have ${research} research.`;
  }
}

/** What the reader decides now, without a capital: a name may come before it. */
function questionText(state: EndeavorState, seat: number, prompt: PendingPrompt): string {
  switch (prompt.kind) {
    case 'any-attr':
      return 'one of your tracks goes 1 step up. Which one?';
    case 'lowest-attr':
      return 'one of your lowest tracks goes 1 step up. Which one?';
    case 'promote':
      return 'promote one of your crew. The card turns over and can do more.';
    case 'impact':
      return scenarioFor(state).printed?.movingMarkers && Object.values(state.impactOccupancy).some((owners) => owners.includes(seat))
        ? 'move a marker on the Impact board to a space next to it. You get what is there.'
        : 'put a marker on the Impact board. You get what the space shows.';
    case 'discover-draw':
      return 'you found something! From which depth do you draw two zones?';
    case 'discover-place':
      return prompt.drawnIds.length > 1 ? 'choose one of the two zones, and where it lies.' : 'choose where the new zone lies.';
    case 'move-zone':
      return `${theZone(state, prompt.zoneId)} makes room for ${theZone(state, prompt.placing)}. Where does it go?`;
    case 'dive-keep':
      return 'you found two tokens. Which one do you keep?';
    case 'dive-resolve':
      return prompt.spend ? 'you keep the new token, so you use this one now.' : 'you found a Dive token. Take research for it, use it, or keep it for later.';
    case 'goal-option':
      return 'you decide how this goal counts, for everybody.';
    case 'reassign':
      return `take back ${prompt.remaining} ${prompt.remaining === 1 ? 'disc' : 'discs'} from your crew. Whoever is free can work again.`;
    case 'copy-specialist':
      return 'whose actions do you copy?';
    case 'pick-launch':
      return state.players[seat].vessels.length === 0 ? 'tap a glowing zone. Your submarine starts there.' : 'you have another submarine! Tap a glowing zone. It starts there.';
    case 'return-disc':
      return prompt.from === 'conserve' ? 'you take back one of your discs from a protected space. Which one?' : 'you give up one of your discs at depth 1 or 2. Which one?';
    case 'funding':
      return 'money is short. What do you give up?';
    case 'close-zone':
      return 'these zones have the most discs. Which one is closed?';
    case 'action-step':
      return stepText(state, seat, prompt);
  }
}

function turnText(state: EndeavorState, seat: number): string {
  const player = state.players[seat];
  if (state.phase === 'recruit') {
    const level = attributeLevel(player.attributes.reputation);
    return `hire a specialist${level > 1 ? `, up to level ${level}` : ''}.`;
  }
  const works = canUseCrew(state, seat);
  const token = player.storedDiveToken !== null;
  if (state.turnActivated) return token ? 'use the token you kept as well, or end your turn.' : 'end your turn.';
  if (state.tokenUsed) return works ? 'put a disc on somebody as well, or end your turn.' : 'end your turn.';
  const next = state.round < state.maxRounds ? 'Pass, and you get new ones in the next round.' : 'Pass. This was the last round.';
  if (!canGoOn(state, seat)) {
    return player.stagingDiscs === 0 ? `no discs left. ${next}` : `your whole crew is busy. ${state.round < state.maxRounds ? 'Pass until the next round.' : next}`;
  }
  if (!works) return 'use the token you kept, or pass.';
  const others = state.players.filter((p) => p.id !== seat);
  if (others.length > 0 && others.every((p) => p.passed)) return 'only you are left. Go on as long as you like, or pass.';
  if (readyCrew(state, seat).people.length === 0) return 'your crew is busy. Use your journal, or pass.';
  return 'put a disc on somebody in your crew, or pass.';
}

/** Somebody else is busy: one verb for each kind of decision */
function othersText(state: EndeavorState, seat: number): string {
  const { name, ai, standIn } = state.players[seat];
  const who = ai && !standIn ? `${name} (computer)` : name;
  const prompt = state.pending[0];
  if (!prompt) {
    if (state.phase === 'recruit') return `${who} is hiring a specialist.`;
    return `${who} is playing.`;
  }
  switch (prompt.kind) {
    case 'pick-launch':
      return `${who} is choosing where a submarine starts.`;
    case 'reassign':
      return `${who} is taking discs back from the crew.`;
    case 'discover-draw':
    case 'discover-place':
    case 'move-zone':
      return `${who} is placing a new zone.`;
    case 'dive-keep':
    case 'dive-resolve':
      return `${who} is looking at a Dive token.`;
    case 'promote':
      return `${who} is promoting somebody.`;
    case 'impact':
      return `${who} is putting a marker on the Impact board.`;
    case 'any-attr':
    case 'lowest-attr':
      return `${who} is choosing a track.`;
    case 'goal-option':
      return `${who} is deciding how a goal counts.`;
    case 'return-disc':
    case 'funding':
    case 'close-zone':
      return `${who} is dealing with the setback.`;
    case 'copy-specialist':
      return `${who} is choosing whom to copy.`;
    case 'action-step':
      return `${who} is playing: ${stepLabel(prompt)}.`;
  }
}

/** The line that is always in sight. `seat` is at this device, `shared` when several people use it. */
export function nowText(state: EndeavorState, seat: number | null, shared: boolean): string {
  const actor = activeActor(state);
  if (actor === null) return 'The match is over.';
  const player = state.players[actor];
  if (seat === null) return `You are watching. ${othersText(state, actor)}`;
  if (actor !== seat || player.ai) {
    if (shared && !player.ai) return `Now it is ${player.name}’s turn.`;
    const out = !shared && state.phase === 'activation' && state.players[seat].passed && state.round < state.maxRounds;
    return `${out ? `You are out until round ${state.round + 1}. ` : ''}${othersText(state, actor)}`;
  }
  const prompt = state.pending[0];
  const text = prompt ? questionText(state, seat, prompt) : turnText(state, seat);
  if (shared) return `${player.name}: ${text}`;
  return prompt ? cap(text) : `Your turn: ${text}`;
}

/** The first seconds of a round */
export function roundText(state: EndeavorState, me: number | null): { title: string; text: string } {
  const starter = personOf(state.players[state.wavePlayer].name, state.wavePlayer === me);
  const starts = state.players.length > 1 ? `${starter.name} start${starter.s}. ` : '';
  if (state.round === state.maxRounds) return { title: 'The last round!', text: `${starts}After this, ${state.mode === 'competitive' ? 'the points are counted' : 'you see how many goals you have reached'}.` };
  return { title: `Round ${state.round} of ${state.maxRounds}`, text: `${starts}Hire a specialist, then you get new discs.` };
}

/* ==================== Pop-ups ==================== */

export interface Scene {
  id: number;
  seat: number | null;
  kicker: string;
  title: string;
  text: string;
  image: string;
  imageName: string;
}

/** A pop-up for a big moment, or null. Not before the thing lies on the table. */
export function sceneFor(state: EndeavorState, e: GameEvent, me: number | null): Scene | null {
  const base = { id: e.id, seat: e.seat ?? null };
  const p = personOf(state.players[e.seat ?? 0]?.name ?? '', e.seat != null && e.seat === me);
  const forMe = me !== null && e.seat !== me ? gotText(e, me) : '';
  switch (e.kind) {
    case 'bonus': {
      const card = BONUS_GOALS.find((b) => b.id === e.card);
      if (!card) return null;
      return { ...base, kicker: 'A new goal for the team', title: card.title, text: `${card.description}: ${card.thresholds[seats(state.players.length)]}.`, image: bonusGoalArt(card.id), imageName: card.title };
    }
    case 'setback': {
      const card = SETBACKS.find((s) => s.id === e.card);
      return card ? { ...base, kicker: 'A setback for the team', title: card.title, text: card.description, image: setbackArt(card.id), imageName: card.title } : null;
    }
    case 'discover': {
      const def = zoneFor(state, e.zone!);
      const brings = gotText(e, e.seat!);
      return {
        ...base, kicker: 'A new zone', title: `${p.name} discovered ${theZone(state, e.zone!)}!`,
        text: [`It lies at depth ${def.depth}.`, brings && `${p.name} got ${spoken(brings)}.`, def.specialRule].filter(Boolean).join(' '),
        image: zoneArt(def.id), imageName: def.name,
      };
    }
    case 'journal': {
      const brings = gotText(e, e.seat!);
      return {
        ...base, kicker: 'A journal', title: `${p.name} published a journal!`,
        text: [forMe && `You got ${spoken(forMe)}!`, brings && `${p.name} got ${spoken(brings)}.`].filter(Boolean).join(' '),
        image: journalArt(e.card!), imageName: journalById(e.card!).title,
      };
    }
    case 'token-research':
    case 'token-effect':
    case 'store': {
      // Only right after the dive: a token that was kept has had its pop-up before
      const before = (state.events ?? []).filter((x) => x.id < e.id && x.id >= e.id - 3 && x.seat === e.seat);
      const dive = before.find((x) => x.kind === 'dive');
      if (!dive) return null;
      const token = diveTokenById(e.card!);
      return { ...base, kicker: `A dive at ${theZone(state, dive.zone!)}`, title: `${p.name} found “${token.name}”!`, text: eventText(state, e, me), image: diveTokenArt(token.id), imageName: token.name };
    }
    default:
      return null;
  }
}

/* ==================== The end ==================== */

const bySeat = (scores: readonly ScoreBreakdown[], value: (s: ScoreBreakdown) => number): Record<string, number> =>
  Object.fromEntries(scores.map((s) => [String(s.seat), value(s)]));

export function finalRows(state: EndeavorState): CountRow[] {
  const { scores } = state;
  const { goals } = scenarioFor(state);
  return [
    { label: 'The four tracks', note: `Up to ${attributeVp(12)} points for each track`, points: bySeat(scores, (s) => s.attributes) },
    { label: 'Impact board', note: 'What the markers there are worth', points: bySeat(scores, (s) => s.impact) },
    { label: 'Journals', note: 'The points on published journals', points: bySeat(scores, (s) => s.journals) },
    { label: 'Top specialists', note: 'Promoted people of level 5', points: bySeat(scores, (s) => s.tier5) },
    { label: 'Left over', note: '1 point for every 3 discs and research', points: bySeat(scores, (s) => s.leftovers) },
    ...goals.map((goal, i) => ({ label: goal.title, note: goalText(goal, 'competitive', state.players.length, pickedOption(state, goal)), points: bySeat(scores, (s) => s.goals[i] ?? 0) })),
  ];
}

const markersOf = (state: EndeavorState, seat: number): number =>
  Object.values(state.impactOccupancy).reduce((n, owners) => n + owners.filter((s) => s === seat).length, 0);

/** Equal points: more markers on the Impact board win, and if those are equal as well, they share it. */
export function winnersOf(state: EndeavorState, me: number | null): { seats: number[]; reason?: string } {
  const best = state.scores[0]?.total ?? 0;
  const tied = state.scores.filter((s) => s.total === best).map((s) => s.seat);
  const most = Math.max(...tied.map((seat) => markersOf(state, seat)));
  const winners = tied.filter((seat) => markersOf(state, seat) === most);
  const names = listNames(winners.map((seat) => (seat === me ? 'you' : state.players[seat].name)));
  if (winners.length >= tied.length) return { seats: winners };
  const others = tied.filter((seat) => !winners.includes(seat)).map((seat) => markersOf(state, seat)).sort((a, b) => b - a);
  const counts = [...new Set([most, ...others])];
  return {
    seats: winners,
    reason: `Equal points, but ${names} ${winners.length > 1 || winners[0] === me ? 'have' : 'has'} more markers on the Impact board (${counts.join(' to ')})`,
  };
}

export const teamResultText = ({ won, achieved, needed }: NonNullable<EndeavorState['coopResult']>, alone: boolean): { title: string; text: string } =>
  won
    ? { title: alone ? 'You did it!' : 'You did it together!', text: `You reached ${achieved} of 7 goals. You needed ${needed}.` }
    : { title: 'Not this time', text: `You reached ${count(achieved, 'goal')}, and needed ${needed}.` };
