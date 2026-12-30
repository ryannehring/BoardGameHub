import { listNames } from '../../hub/words';
import type {
  AllyType,
  FactionId,
  QuestDef,
  RegionId,
  Reward,
  TeaCard,
  Tier,
  WonderCard,
} from './types';

/** Clockwise from the Red Keep. Pool of Tears meets Witzend, and Witzend meets the Keep. */
export const REGION_ORDER: RegionId[] = ['red-keep', 'tulgey', 'meadow', 'pool', 'witzend'];

export const REGION_NAME: Record<RegionId, string> = {
  'red-keep': 'The Red Keep',
  tulgey: 'Tulgey Wood',
  meadow: 'Meadow of Living Flowers',
  pool: 'Pool of Tears',
  witzend: 'Witzend',
};

/** The same in the middle of a sentence. */
export const REGION_TEXT: Record<RegionId, string> = {
  'red-keep': 'the Red Keep',
  tulgey: 'Tulgey Wood',
  meadow: 'the Meadow',
  pool: 'the Pool of Tears',
  witzend: 'Witzend',
};

/** For the narrow places on the map. */
export const REGION_SHORT: Record<RegionId, string> = {
  'red-keep': 'Red Keep',
  tulgey: 'Tulgey Wood',
  meadow: 'Meadow',
  pool: 'Pool of Tears',
  witzend: 'Witzend',
};

export const FACTION_NAME: Record<FactionId, string> = {
  alice: 'Alice',
  hatter: 'Mad Hatter',
  queen: 'Red Queen',
  jabberwock: 'Jabberwock',
  cheshire: 'Cheshire Cat',
};

export const FACTION_COLOR: Record<FactionId, string> = {
  alice: '#3d7ec7',
  hatter: '#7a5ab5',
  queen: '#b64040',
  jabberwock: '#3f8f62',
  cheshire: '#e48ab4',
};

export const FACTION_RULE: Record<FactionId, string> = {
  alice: 'Walks the other way around the table.',
  hatter: 'Once a round: fills the table again and takes any cup without walking.',
  queen: 'May spread the supporters of one cup over several regions.',
  jabberwock: 'Poisons a cup: a rival who drinks it gets a bad chip.',
  cheshire: 'When rolling 2 or 3 shards, may hand one to somebody else.',
};

export const ALLY_TYPES: AllyType[] = ['soldier', 'flamingo', 'rose', 'rook', 'creature'];

export const ALLY_NAME: Record<AllyType, string> = {
  soldier: 'Card soldier',
  flamingo: 'Flamingo',
  rose: 'Rose',
  rook: 'Red rook',
  creature: 'Creature',
};

/** As printed on the chips. */
export const ALLY_STRENGTH: Record<AllyType, Record<Tier, number>> = {
  soldier: { weak: 1, strong: 2 },
  flamingo: { weak: 1, strong: 3 },
  rose: { weak: 2, strong: 3 },
  rook: { weak: 3, strong: 6 },
  creature: { weak: 1, strong: 5 },
};

export const ALLY_RULE: Record<AllyType, string> = {
  soldier: 'When you draw it: count it double, or put a used chip back into your bag.',
  flamingo: 'The next chip you draw counts double, unless it is a red rook.',
  rose: '1 point at the end of the battle, unless you are out. Forging it brings 2 more points.',
  rook: 'Always counts as printed, nothing doubles it. A forge chip cannot forge it.',
  creature: 'After the battle a weak one turns into a strong one, and a strong one into a weak one.',
};

/** The gold spaces of the battle track. 2 and 5 are in the printed example, the others are this table's own. */
export const FORGE_SPACES = [2, 5, 9, 13, 17, 21];

export const UNLOCKS: { id: string; name: string; detail: string }[] = [
  { id: 'edge', name: 'Sharper service', detail: 'house chips count 1 more' },
  { id: 'banner', name: 'Extra place', detail: 'a cup with supporters brings 1 more of them' },
  { id: 'vault', name: 'Keen forge', detail: '1 extra point for every forged chip' },
  { id: 'poise', name: 'Steady hand', detail: '1 shard goes away for every stop in a battle' },
];

/** `feat` happens in a battle, `objective` counts at the end of the match. */
export const QUESTS: QuestDef[] = [
  {
    id: 'quiet-cup',
    title: 'Quiet cup',
    feat: 'End a battle in Tulgey Wood with a 1 as your last chip.',
    objective: 'Own 4 or more ally chips.',
  },
  {
    id: 'brass-halt',
    title: 'Brass halt',
    feat: 'Stop on a gold space in the Red Keep.',
    objective: 'Own 2 or more forge chips.',
  },
  {
    id: 'flower-count',
    title: 'Flower count',
    feat: 'End a battle in the Meadow with 2 or more chips in your row.',
    objective: 'Own 3 or more roses.',
  },
  {
    id: 'pool-win',
    title: 'Pool claim',
    feat: 'Win the battle for the Pool of Tears.',
    objective: 'Have 3 or more castles.',
  },
  {
    id: 'witzend-eight',
    title: 'Even eight',
    feat: 'End a battle in Witzend with exactly 8 strength.',
    objective: 'Have a leader of strength 5 or more.',
  },
  {
    id: 'long-draw',
    title: 'Long draw',
    feat: 'End a battle with 4 or more chips in your row.',
    objective: 'Own 6 or more creatures and red rooks together.',
  },
  {
    id: 'shield-rest',
    title: 'Untouched guard',
    feat: 'End a battle with a whole shield and 3 or more chips in your row.',
    objective: 'Have 1 shard or none at the end.',
  },
  {
    id: 'castle-hold',
    title: 'Held ground',
    feat: 'Fight where you already have a castle, without being out at the end.',
    objective: 'Your castles count 5 points or more each.',
  },
];

export const WONDERS: WonderCard[] = [
  { id: 'walrus', name: 'Walrus', kind: 'figure', strength: 2, blurb: 'If you win where he stands: 3 more points.', end: 'win3' },
  { id: 'gryphon', name: 'Gryphon', kind: 'figure', strength: 2, blurb: 'If you are not out where he stands: 1 more point.', end: 'nobust1' },
  { id: 'hare', name: 'March Hare', kind: 'figure', strength: 1, blurb: 'If you are not out where he stands: 1 more supporter there.', end: 'supporter' },
  { id: 'dodo', name: 'Humpty Dumpty', kind: 'figure', strength: 2, blurb: 'If you stop where he stands: 1 shard goes away.', end: 'halt-shard' },
  { id: 'rabbit', name: 'White Rabbit', kind: 'figure', strength: 1, blurb: 'If you end on a gold space where he stands: 2 more points.', end: 'forge-mark2' },
  { id: 'carpenter', name: 'Carpenter', kind: 'figure', strength: 2, blurb: 'If you win where he stands: a forge chip.', end: 'win-forge' },
  { id: 'dormouse', name: 'Dormouse', kind: 'chips', strength: 1, blurb: 'Two chips of strength 1 for your bag.' },
  { id: 'lizard', name: 'Caterpillar', kind: 'chips', strength: 2, blurb: 'Two chips of strength 2 for your bag.' },
];

export const TILES: [number, number, number][] = [
  [4, 6, 8],
  [5, 5, 7],
  [3, 6, 9],
  [6, 4, 8],
  [4, 7, 6],
  [5, 8, 5],
];

export const PLATE_COUNT = 16;

export const DIE_FACES = [1, 1, 2, 2, 3, 3];

export function wonderById(id: string): WonderCard | undefined {
  return WONDERS.find((w) => w.id === id);
}

/** In a sentence: "the Walrus", "Humpty Dumpty". */
export const wonderText = (id: string): string => (id === 'dodo' ? '' : 'the ') + (wonderById(id)?.name ?? 'Wonderlandian');

export function questById(id: string): QuestDef | undefined {
  return QUESTS.find((q) => q.id === id);
}

/** With a real minus, which can be seen. */
export const num = (n: number): string => String(n).replace('-', '−');
export const count = (n: number, one: string): string => `${num(n)} ${one}${Math.abs(n) === 1 ? '' : 's'}`;

/** What a cup gives: "1 supporter", "a weak rose". */
export function rewardText(reward: Reward): string {
  switch (reward.kind) {
    case 'supporters':
      return count(reward.n, 'supporter');
    case 'shards':
      return 'a roll for shards';
    case 'castle':
      return 'a castle';
    case 'leader':
      return 'a stronger leader (+1)';
    case 'quest':
      return 'a secret quest';
    case 'quest-pick':
      return 'one of two secret quests';
    case 'madness-out':
      return '1 Madness chip less in the bag';
    case 'unlock':
      return 'a new skill';
    case 'wonder':
      return 'a Wonderlandian';
    case 'ally':
      return `a ${reward.tier} ${ALLY_NAME[reward.ally].toLowerCase()}`;
    case 'forge':
      return 'a forge chip';
  }
}

/** "1 supporter, 2 more supporters and a weak rose": every group goes to a region of its own. */
export const rewardsText = (rewards: readonly Reward[]): string => listNames(rewards.map((reward, i) => (
  reward.kind === 'supporters' && rewards.slice(0, i).some(({ kind }) => kind === 'supporters') ? count(reward.n, 'more supporter') : rewardText(reward)
)));

function card(
  round: number,
  n: number,
  label: string,
  fixed: Reward[],
  rest?: Pick<TeaCard, 'choice' | 'corrupt'>
): TeaCard {
  return { id: `r${round}c${n}`, label, fixed, ...rest };
}

function ally(allyType: AllyType, tier: Tier): Reward {
  return { kind: 'ally', ally: allyType, tier };
}

export function buildRoundDeck(round: 1 | 2 | 3): TeaCard[] {
  const strong: Tier = round === 1 ? 'weak' : 'strong';
  const weak: Tier = 'weak';
  const pour = round === 1 ? 2 : round === 2 ? 2 : 3;
  return [
    card(round, 1, 'Second pouring', [{ kind: 'supporters', n: pour }]),
    card(round, 2, 'Full pot', [{ kind: 'supporters', n: pour + 1 }]),
    card(round, 3, 'Painted guard', [{ kind: 'supporters', n: 1 }, ally('soldier', weak)]),
    card(round, 4, 'Croquet mallet', [{ kind: 'supporters', n: 1 }, ally('flamingo', weak)]),
    card(round, 5, 'Garden cutting', [{ kind: 'supporters', n: 1 }, ally('rose', weak)]),
    card(round, 6, 'Castle rook', [{ kind: 'supporters', n: 1 }, ally('rook', round === 3 ? 'strong' : 'weak')]),
    card(round, 7, 'Odd beast', [{ kind: 'supporters', n: 1 }, ally('creature', weak)]),
    card(round, 8, 'Bitter sip', [{ kind: 'shards' }, { kind: 'supporters', n: 1 }]),
    card(round, 9, 'Stake a claim', [{ kind: 'castle' }]),
    card(round, 10, 'Speak up', [{ kind: 'leader' }]),
    card(round, 11, 'Small errand', [{ kind: 'quest' }]),
    card(round, 12, 'Two errands', [{ kind: 'quest-pick' }]),
    card(round, 13, 'Shake it off', [{ kind: 'madness-out' }, { kind: 'supporters', n: 1 }]),
    card(round, 14, 'House secret', [{ kind: 'unlock' }]),
    card(round, 15, 'Strange guest', [{ kind: 'wonder' }]),
    card(round, 16, 'Split service', [{ kind: 'supporters', n: 1 }], {
      choice: [[ally('soldier', strong)], [{ kind: 'supporters', n: 2 }]],
    }),
    card(round, 17, 'Crooked cup', [{ kind: 'supporters', n: 2 }], {
      corrupt: [ally('flamingo', strong)],
    }),
    card(round, 18, 'Little forge', [{ kind: 'forge' }, { kind: 'supporters', n: 1 }]),
    card(round, 19, 'Second cutting', [{ kind: 'supporters', n: 2 }, ally('rose', round === 1 ? 'weak' : 'strong')]),
    card(round, 20, 'Crowd the lane', [{ kind: 'supporters', n: pour }]),
    card(round, 21, 'Another guard', [ally('soldier', strong), { kind: 'supporters', n: 1 }]),
    card(round, 22, 'Shard and stone', [{ kind: 'shards' }, { kind: 'castle' }]),
    card(round, 23, 'Quiet ally', [ally('creature', round === 3 ? 'strong' : 'weak')]),
    card(round, 24, 'Raise a glass', [{ kind: 'leader' }, { kind: 'supporters', n: 1 }]),
  ];
}

export function emptySupporters(): Record<RegionId, number> {
  return { 'red-keep': 0, tulgey: 0, meadow: 0, pool: 0, witzend: 0 };
}
