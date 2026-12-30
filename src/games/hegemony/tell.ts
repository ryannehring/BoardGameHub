/** What the screens say about the match, in plain words. */
import type { CountRow } from '../../hub/finalCount';
import { listNames } from '../../hub/words';
import { HEGEMONY_CUTOUT_ASSETS } from './cutoutAssets';
import { POLICY_DEFS, ROLE_META } from './data';
import { canTakeFreeAction, getActiveRole } from './engine';
import type {
  ClassLedger,
  ClassScore,
  ElectionState,
  FinalPoints,
  HegemonyCutsceneEvent,
  HegemonyState,
  LogEntry,
  RoleId,
  VoteResult,
} from './types';
import { CLASS_NAME, fillNames, GOOD_WORD, lawChange, listed, logText, money, plural, points, signed, upper } from './words';

export const ROUNDS = 5;
export const TURNS = 5;

/** The computer leads this class for good, not only while somebody is away. */
export const isComputer = (state: HegemonyState, role: RoleId): boolean => state.players[role].isAi && !state.players[role].standIn;

export const meFirst = (roles: readonly RoleId[], me: RoleId | null): RoleId[] =>
  [...roles].sort((a, b) => Number(b === me) - Number(a === me));

/** "Rose", "you", or "the State" for a computer. */
export const personIn = (state: HegemonyState, role: RoleId, me: RoleId | null): string => fillNames(` {${role}}`, state.players, me).slice(1);

/** At the start of a line or on its own: "Rose", "You", "The State". */
export const personAt = (state: HegemonyState, role: RoleId, me: RoleId | null): string => upper(personIn(state, role, me));

/** "you want", "the Capitalists want", "Sam wants". */
export const does = (state: HegemonyState, role: RoleId, me: RoleId | null, verb: string): string =>
  role === me || state.players[role].name === 'The Capitalists' ? verb : `${verb}s`;

const everybodyIn = (state: HegemonyState, roles: readonly RoleId[], me: RoleId | null): string =>
  listNames(meFirst(roles, me).map((r) => personIn(state, r, me)));

/** "Sam (Working Class)", "The computer (the State)", or only the class of somebody who gave no name. */
export function whoPlays(state: HegemonyState, role: RoleId): string {
  const p = state.players[role];
  if (p.standIn) return `The computer (for ${p.name})`;
  if (isComputer(state, role)) return `The computer (${CLASS_NAME[role]})`;
  return p.name === upper(CLASS_NAME[role]) ? p.name : `${p.name} (${ROLE_META[role].name})`;
}

/** The people who still have to vote. Computers have voted as soon as a vote begins. */
export const stillToVote = (state: HegemonyState, el: ElectionState): RoleId[] =>
  state.turnOrder.filter((r) => !el.confirmedRoles.includes(r));

function leaders(state: HegemonyState): RoleId[] {
  const best = Math.max(...state.turnOrder.map((r) => state.players[r].vp));
  return state.turnOrder.filter((r) => state.players[r].vp === best);
}

/** "Rose leads with 18." */
export function leadText(state: HegemonyState, me: RoleId | null): string {
  const first = leaders(state);
  const names = everybodyIn(state, first, me);
  return `${upper(names)} ${first.length > 1 ? 'lead' : does(state, first[0], me, 'lead')} with ${state.players[first[0]].vp}.`;
}

export interface Eyes {
  /** The class that is led from this screen; null for somebody who only watches. */
  me: RoleId | null;
  /** Several people share this device, so "your turn" needs a name. */
  shared?: boolean;
  /** False while the final count is still revealing row by row. */
  counted?: boolean;
}

function voteText(state: HegemonyState, el: ElectionState, me: RoleId | null, shared?: boolean): string {
  const what = lawChange(el.policyId, el.fromSection, el.targetSection);
  const waiting = `Waiting for ${everybodyIn(state, stillToVote(state, el), me)}.`;
  if (me === null) return `The table votes about ${what}. ${waiting}`;
  const bid = shared ? 0 : el.influenceBids[me] ?? 0;
  if (el.confirmedRoles.includes(me)) {
    return `You voted ${el.stances[me] === 'favor' ? 'for it' : 'against it'}${bid ? ` with ${bid} Influence` : ''}. ${waiting}`;
  }
  if (el.proposer === me) return 'Your own proposal, so you vote for it. Do you want to add Influence?';
  return el.immediate
    ? `${personAt(state, el.proposer, me)} ${does(state, el.proposer, me, 'want')} a vote right now: ${what}. For or against?`
    : `The table votes about ${what}. For or against?`;
}

function turnText(state: HegemonyState, { me, shared }: Eyes): string {
  const role = getActiveRole(state);
  const p = state.players[role];
  if (role !== me || p.isAi) {
    const order = state.turnOrder;
    const next = order[(state.activeRoleIndex + 1) % order.length] === me && (state.activeRoleIndex + 1 < order.length || state.actionTurn < TURNS);
    const who = whoPlays(state, role);
    return `${who} ${state.mainDone ? 'can still take a free action' : `${who === 'The Capitalists' ? 'are' : 'is'} choosing a card`}.${next ? ' You are next.' : ''}`;
  }
  if (state.mainDone) return 'You still have a free action. Take it, or end your turn.';
  if (state.actionTurn >= TURNS) {
    return state.round >= ROUNDS ? 'Your very last turn of the game!' : 'Your last turn this round. Then come wages, food and taxes.';
  }
  if (p.usedFreeActionThisTurn) return 'Free action done. Now use a card, or give one away.';
  return `${shared ? `${p.name}, it is your turn` : 'Your turn'}: use a card, or give one away for a basic action.${
    canTakeFreeAction(state, role) ? ' You also have a free action.' : ''
  }`;
}

/** The one line that is always in sight: what is happening, and what this player does now. */
export function nowText(state: HegemonyState, eyes: Eyes): string {
  const { me, shared, counted } = eyes;
  const say = (text: string) => (me === null && !shared ? `You are watching. ${text}` : text);
  if (state.activeElection) return say(voteText(state, state.activeElection, me, shared));
  switch (state.phase) {
    case 'production':
      return say(`Round ${state.round} is over. ${me === null ? 'Everybody reads what came in and what went out.' : 'This is what you got and what you paid.'}`);
    case 'scoring':
      return say(state.round >= ROUNDS ? 'The last round is over. Now comes the final count.' : `The points of round ${state.round}. ${leadText(state, me)}`);
    case 'game_over': {
      if (counted === false) return say('Counting the final points…');
      const won = state.winnerRole ?? state.turnOrder[0];
      return `The game is over. ${personAt(state, won, me)} won with ${points(state.players[won].vp)}.`;
    }
    default:
      return say(turnText(state, eyes));
  }
}

const isBy = (line: string | LogEntry, role: RoleId | null) => typeof line === 'object' && line.role === role;

/**
 * Everything that happened since this player's last own move, newest first. Right after that move it is the move
 * itself, so that whoever made it reads what came of it as well.
 */
export function newsFor(state: HegemonyState, { me, shared }: Eyes): string[] {
  const own = me ? state.log.findIndex((line) => isBy(line, me)) : -1;
  const lines = own === 0 ? state.log.slice(0, 1) : state.log.slice(0, own > 0 ? own : me ? undefined : 6);
  return lines.map((line) => logText(line, state.players, shared ? null : me));
}

// ---------------------------------------------------------------- Scenes

const SCENE_NAMES: Partial<Record<HegemonyCutsceneEvent['kind'], { kicker: string; title: string }>> = {
  strike: { kicker: 'The workers stand up', title: 'A strike!' },
  demonstration: { kicker: 'The workers stand up', title: 'A demonstration!' },
  union: { kicker: 'The workers stand together', title: 'A new union' },
  crisis: { kicker: 'Too many loans', title: 'The State is broke' },
};

export function sceneWords(scene: HegemonyCutsceneEvent, state: HegemonyState, me: RoleId | null): { kicker: string; title: string; subtitle: string } {
  if (!scene.vote) {
    const means = scene.kind === 'union' ? ' It brings the same again every round.'
      : scene.kind === 'strike' ? ` ${(scene.companies?.length ?? 1) > 1 ? 'They make' : 'It makes'} nothing this round, unless a high wage or a bonus ends the strike.`
      : '';
    return { ...SCENE_NAMES[scene.kind]!, subtitle: fillNames(scene.summary, state.players, me) + means };
  }
  const { policyId, from, to } = scene.vote;
  // The scene itself tells how the vote ended, after the count
  return { kicker: `Proposed by ${personIn(state, scene.role, me)}`, title: `${upper(lawChange(policyId, from, to))}?`, subtitle: '' };
}

export const resultText = ({ passed, favor, against }: VoteResult): string =>
  passed ? `Passed, ${favor} to ${against}!` : `Rejected, ${favor} to ${against}. ${favor === against ? 'After a tie nothing' : 'Nothing'} changes.`;

/** What a vote cost and brought besides the law itself. */
export function voteNotes(vote: VoteResult, role: RoleId, state: HegemonyState, me: RoleId | null): string[] {
  const notes: string[] = [];
  if (vote.tie === 'won') notes.push(`A tie. ${personAt(state, role, me)} paid 1 Influence to win it.`);
  if (vote.tie === 'lost') notes.push(`A tie. ${personAt(state, role, me)} had no Influence left to win it.`);
  const got = meFirst(Object.keys(vote.points) as RoleId[], me);
  if (got.length) notes.push(`Points: ${got.map((r) => `${personIn(state, r, me)} ${signed(vote.points[r]!)}`).join(', ')}.`);
  return notes;
}

/** Each step of a count: a cube, or the Influence of one class. */
export type VotePart = { key: string; role: RoleId; favor: boolean; votes: number; cube: boolean };

export function voteParts(vote: VoteResult, playerCount: number): VotePart[] {
  const cubes = vote.cubes.map((role, i): VotePart => ({
    key: `cube${i}`, role, favor: vote.stances[role] === 'favor', votes: role === 'middle' && playerCount === 2 ? 0 : 1, cube: true,
  }));
  const paid = (Object.entries(vote.influence) as Array<[RoleId, number]>).filter(([, n]) => n > 0);
  return [...cubes, ...paid.map(([role, votes]): VotePart => ({ key: role, role, favor: vote.stances[role] === 'favor', votes, cube: false }))];
}

// ---------------------------------------------------------------- The end of a round

/** What happened to a class at the end of a round, besides its money. */
export function ledgerNotes(role: RoleId, l: ClassLedger, mine: boolean): string[] {
  const notes: string[] = [];
  const whose = mine ? 'Your' : 'The';
  const made = l.goods.filter((g) => g.made > 0);
  if (made.length) notes.push(`${whose} ${role === 'state' ? 'public services' : role === 'middle' ? 'shops' : 'companies'} made ${listed(made.map((g) => `${g.made} ${GOOD_WORD[g.good]}`))}.`);
  const lost = l.goods.filter((g) => g.lost > 0);
  if (lost.length) notes.push(`There was no room for ${listed(lost.map((g) => `${g.lost} ${GOOD_WORD[g.good]}`))}, so ${lost.length === 1 && lost[0].lost === 1 ? 'it is' : 'they are'} lost.`);
  if (l.eaten) {
    const bought = l.eaten - l.fromStore;
    notes.push(`${whose} families ate ${l.eaten} food: ${bought === 0 ? 'all of it from the store' : l.fromStore === 0 ? 'all of it bought' : `${l.fromStore} from the store, ${bought} bought`}.`);
  }
  if (l.unions) notes.push(`${plural(l.unions, 'union')} brought ${l.unions} Influence.`);
  if (l.onStrike.length) notes.push(`On strike, so nothing was made: ${listed(l.onStrike)}.`);
  if (l.noWorkers.length) notes.push(`Not enough workers, so nothing was made: ${listed(l.noWorkers)}.`);
  if (l.loans) notes.push(`There was too little money, so there ${l.loans === 1 ? 'is a new loan' : `are ${l.loans} new loans`} of 50. ${l.loans === 1 ? 'It costs' : 'Each costs'} 5 every round, and maybe points at the end.`);
  return notes;
}

/** Where the points of a round came from. */
export function scoreNotes(s: ClassScore): string[] {
  const notes: string[] = [];
  if (s.unions !== undefined) notes.push(s.unions ? `${plural(s.unions, 'union')}: ${points(s.unions * 2)}` : 'No union yet. Each one brings 2 points every round');
  if (s.shops !== undefined) {
    const run = `${plural(s.shops, 'shop')} ${s.shops === 1 ? 'is' : 'are'} running`;
    notes.push(s.prosperityUp ? `${run}: Prosperity ${s.prosperity}, ${points(s.gained)}` : `${run}. More than ${s.prosperity} would raise the Prosperity`);
  }
  if (s.step !== undefined) {
    notes.push(`${money(s.saved ?? 0)} saved: ${points(s.step)} for step ${s.step}${s.newSteps ? `, and ${s.newSteps * 3} for ${s.newSteps === 1 ? 'a new step' : `${s.newSteps} new steps`}` : ''}`);
  }
  if (s.trust) {
    if (s.missedEvents?.length) notes.push(`Not solved, which cost trust: ${listed(s.missedEvents)}`);
    const [a, b] = Object.values(s.trust).sort((x, y) => x - y);
    notes.push(`The two classes with the least trust count: ${a} + ${b} = ${points(a + b)}. Then all three drop by half`);
    if (s.agendaPoints) notes.push(`${plural(s.agendaPoints, 'law is', 'laws are')} as the State wants: ${points(s.agendaPoints)}`);
  }
  return notes.map((n) => `${n}.`);
}

/** A new round, told across the table. */
export function roundMoment(state: HegemonyState, me: RoleId | null): { title: string; text: string } {
  const loans = me ? state.players[me].loans : 0;
  const news = [
    me ? 'You got 5 new cards.' : 'Everybody got 5 new cards.',
    state.policies.immigration === 'A' ? '' : 'New workers have arrived.',
    loans ? `Your ${loans === 1 ? 'loan' : 'loans'} cost ${loans * 5}.` : '',
  ];
  return state.round >= ROUNDS
    ? { title: 'The last round', text: `${news.filter(Boolean).join(' ')} At the end laws, goods and money count too.` }
    : { title: `Round ${state.round} of ${ROUNDS}`, text: news.filter(Boolean).join(' ') };
}

// ---------------------------------------------------------------- The end of the game

const ROWS: ReadonlyArray<Omit<CountRow, 'points'> & { of: (f: FinalPoints) => number }> = [
  { label: 'During the five rounds', of: (f) => f.baseVp },
  {
    label: 'Laws',
    note: `${POLICY_DEFS.fiscal.name} to ${POLICY_DEFS.education.name}: A counts for the Working Class, B for the Middle Class, C for the Capitalists`,
    image: HEGEMONY_CUTOUT_ASSETS.workers.votingCubes,
    of: (f) => f.policyVp,
  },
  { label: 'Goods left over', note: 'What is still in the store', image: HEGEMONY_CUTOUT_ASSETS.resources.food, of: (f) => f.goodsVp ?? f.assetVp },
  { label: 'Money left over', note: 'The savings of the Capitalists have counted already', image: HEGEMONY_CUTOUT_ASSETS.resources.money, of: (f) => f.moneyVp ?? 0 },
  { label: 'Loans', note: 'What could not be paid back', image: HEGEMONY_CUTOUT_ASSETS.resources.money, of: (f) => f.total - f.baseVp - f.policyVp - f.assetVp },
];

export const finalRows = (state: HegemonyState): CountRow[] =>
  ROWS.map(({ of, ...row }) => ({
    ...row,
    points: Object.fromEntries(state.turnOrder.map((r) => [r, state.finalBreakdown ? of(state.finalBreakdown[r]) : 0])),
  }));

export function tieReason(state: HegemonyState): string | undefined {
  const won = state.winnerRole;
  return won && leaders(state).length > 1 ? `A tie, and ${CLASS_NAME[won]} comes first in turn order` : undefined;
}
