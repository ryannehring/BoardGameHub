/** Plain words for the things of the game, for the story lines of the engine and for the screens. */
import {
  computeTaxMultiplier,
  getBusinessDealSlots,
  getForeignImportPrice,
  getPublicSectorLimit,
  getPublicServicePrice,
  getStateLoanLimit,
  INCOME_TAX_TABLE,
  POLICY_DEFS,
} from './data';
import type {
  ClassLedger,
  CompanyInstance,
  GoodType,
  HegemonyPlayer,
  HegemonyState,
  LogEntry,
  PolicyId,
  PolicySection,
  RoleId,
  WageLevel,
  WorkerSkill,
} from './types';

export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
export const money = (n: number): string => `${n} money`;
export const points = (n: number): string => plural(n, 'point');

/** "food and luxury", "food, luxury and education". */
export const listed = (parts: readonly string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;

export const CLASS_NAME: Record<RoleId, string> = {
  working: 'the Working Class',
  middle: 'the Middle Class',
  capitalist: 'the Capitalists',
  state: 'the State',
};

export const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export const GOOD_WORD: Record<GoodType, string> = {
  food: 'food',
  luxury: 'luxury',
  health: 'health care',
  education: 'education',
  influence: 'Influence',
};

export const WAGE_WORD: Record<WageLevel, string> = { 1: 'low', 2: 'medium', 3: 'high' };

export const SKILL_WORD: Record<WorkerSkill, string> = {
  agriculture: 'farm worker',
  luxury: 'luxury worker',
  healthcare: 'health worker',
  education: 'teacher',
  media: 'media worker',
  unskilled: 'unskilled worker',
};

/** "a farm worker and 2 others", "3 workers of any kind". */
export function staffWords(slots: readonly WorkerSkill[]): string {
  const skilled = slots.filter((s) => s !== 'unskilled').map((s) => `a ${SKILL_WORD[s]}`);
  const others = slots.length - skilled.length;
  if (!skilled.length) return others === 1 ? '1 worker of any kind' : `${others} workers of any kind`;
  return listed([...skilled, ...(others ? [plural(others, 'other')] : [])]);
}

export const outputOf = (co: Pick<CompanyInstance, 'baseOutput' | 'machinery' | 'machineryBonus' | 'bonusWorker' | 'middleBonusOutput'>): number =>
  co.baseOutput + (co.machinery ? co.machineryBonus : 0) + (co.bonusWorker ? co.middleBonusOutput ?? 0 : 0);

// ---------------------------------------------------------------- Laws

type Laws = Pick<HegemonyState, 'policies' | 'playerCount'>;

/** What a law means while it is in force, in one or two sentences. */
export function lawText({ policies, playerCount }: Laws, pid: PolicyId, sec: PolicySection): string {
  const then = { ...policies, [pid]: sec };
  const perCompany = `For each company that runs, its owner pays ${computeTaxMultiplier(then)} in taxes.`;
  const incomeTax = `The Working Class pays ${INCOME_TAX_TABLE[then.labor][then.taxation]} income tax for each step of its population${
    playerCount >= 3 ? ', and the Middle Class pays it for each running outside company with its workers' : ''
  }.`;
  const deals = getBusinessDealSlots(then);
  switch (pid) {
    case 'fiscal':
      return `The State runs ${getPublicSectorLimit(then)} companies.${
        playerCount === 4 ? ` With ${plural(getStateLoanLimit(then), 'loan')} it is broke, and six laws are set back.` : ''
      }`;
    case 'labor':
      return `${
        sec === 'A' ? 'Every company must pay high wages.' : sec === 'B' ? 'Companies pay at least medium wages.' : 'Companies may pay low wages.'
      } ${incomeTax}`;
    case 'taxation':
      return `The Capitalists pay ${sec === 'A' ? 'high' : sec === 'B' ? 'medium' : 'low'} taxes on their income. ${perCompany}`;
    case 'healthcare':
    case 'education': {
      const price = getPublicServicePrice(then, pid === 'healthcare' ? 'health' : 'education');
      const what = pid === 'healthcare' ? 'health care' : 'education';
      return `${price ? `The State sells ${what} for ${price} each.` : `The State gives ${what} away for nothing.`} ${perCompany}`;
    }
    case 'foreignTrade':
      return `From abroad, food costs ${getForeignImportPrice(then, 'food').total} and luxury ${
        getForeignImportPrice(then, 'luxury').total
      }. ${deals ? `The Capitalists can choose from ${plural(deals, 'business deal')}.` : 'There are no business deals.'}`;
    case 'immigration':
      return sec === 'A'
        ? 'No new workers come from abroad.'
        : `Each round ${sec === 'B' ? '1 new worker comes' : '2 new workers come'} from abroad for ${
            playerCount === 2 ? 'the Working Class' : 'the Working Class and the Middle Class each'
          }.`;
  }
}

const towardsA = (from: PolicySection, to: PolicySection) => to < from;

/** What a proposal would do, in a few words: "lower taxes". */
export function lawChange(pid: PolicyId, from: PolicySection, to: PolicySection): string {
  const left = towardsA(from, to);
  switch (pid) {
    case 'fiscal':
      return `${left ? 'more' : 'fewer'} public companies`;
    case 'labor':
      return `${left ? 'higher' : 'lower'} minimum wages`;
    case 'taxation':
      return `${left ? 'higher' : 'lower'} taxes`;
    case 'healthcare':
      return `${left ? 'cheaper' : 'more expensive'} health care`;
    case 'education':
      return `${left ? 'cheaper' : 'more expensive'} education`;
    case 'foreignTrade':
      return `${left ? 'more expensive' : 'cheaper'} goods from abroad`;
    case 'immigration':
      return `${left ? 'fewer' : 'more'} workers from abroad`;
  }
}

export const lawQuestion = (pid: PolicyId, from: PolicySection, to: PolicySection): string =>
  `Do you want ${lawChange(pid, from, to)}?`;

/** The first five laws count at the end of the game: whom this version helps. */
export function goodFor(pid: PolicyId, sec: PolicySection): RoleId | null {
  if (pid === 'foreignTrade' || pid === 'immigration') return null;
  return sec === 'A' ? 'working' : sec === 'B' ? 'middle' : 'capitalist';
}

export const lawName = (pid: PolicyId, sec: PolicySection): string => `${POLICY_DEFS[pid].name} ${sec}`;

/** What changed the money of a class at the end of a round, in the order it happened. */
export function ledgerParts(role: RoleId, l: ClassLedger): Array<{ label: string; amount: number }> {
  const paysAndGets = l.wagesIn > 0 && l.wagesOut > 0;
  return [
    { label: paysAndGets ? 'wages earned' : 'wages', amount: l.wagesIn },
    { label: paysAndGets ? 'wages paid' : 'wages', amount: -l.wagesOut },
    { label: 'food sold', amount: l.foodSold },
    { label: 'food', amount: -l.foodBought },
    { label: role === 'state' ? 'taxes from everybody' : 'taxes', amount: role === 'state' ? l.taxes : -l.taxes },
    { label: l.loans > 1 ? `${l.loans} loans` : 'a loan', amount: l.loans * 50 },
  ].filter((part) => part.amount !== 0);
}

export const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);

// ---------------------------------------------------------------- "You" instead of a name

/** Fills `{working}` and `{working's}` in: "You bought", "Sam's money". */
export function fillNames(text: string, players: Record<RoleId, Pick<HegemonyPlayer, 'name'>>, me: RoleId | null): string {
  return text.replace(/\{(\w+)('s)?\}/g, (_, role: RoleId, own: string | undefined, at: number) => {
    const name = players[role].name.replace(/^The /, 'the ');
    const word = role === me ? (own ? 'your' : 'you') : own ? `${name}${name.endsWith('s') ? "'" : "'s"}` : name;
    return at === 0 || /[.!?:]\s$/.test(text.slice(0, at)) ? upper(word) : word;
  });
}

/** A line of the story for this device. Old matches kept plain strings. */
export const logText = (line: string | LogEntry, players: HegemonyState['players'], me: RoleId | null): string =>
  typeof line === 'string' ? line : fillNames(line.text, players, me);
