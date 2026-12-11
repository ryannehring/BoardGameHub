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
  alice: 'Move counter-clockwise around the tea table.',
  hatter: 'Once each tea party, refill empty cups, then take any card without moving.',
  queen: 'Supporters from one card may be split across regions.',
  jabberwock:
    'At the start of your tea turn, if no cup is poisoned, poison one. A rival who drinks it adds that chip to their bag.',
  cheshire: 'When your shard die shows 2 or 3, you may hand 1 shard to someone else.',
};

export const ALLY_TYPES: AllyType[] = ['soldier', 'flamingo', 'rose', 'rook', 'creature'];

export const ALLY_NAME: Record<AllyType, string> = {
  soldier: 'Card soldier',
  flamingo: 'Flamingo',
  rose: 'Rose',
  rook: 'Red rook',
  creature: 'Creature',
};

export const ALLY_STRENGTH: Record<AllyType, Record<Tier, number>> = {
  soldier: { weak: 1, strong: 3 },
  flamingo: { weak: 1, strong: 2 },
  rose: { weak: 1, strong: 2 },
  rook: { weak: 2, strong: 3 },
  creature: { weak: 1, strong: 3 },
};

export const ALLY_RULE: Record<AllyType, string> = {
  soldier: 'When played, send an exhausted chip back to your bag or double this chip.',
  flamingo: 'Double the next chip you play. A red rook ignores this.',
  rose: 'If you do not bust, gain 1 VP. Forging this chip also gains 2 VP.',
  rook: 'Your other chips cannot change it. A forge chip cannot forge it.',
  creature: 'When it exhausts, swap it for the other strength of creature.',
};

/** Confirmed forge spaces from the queen example are 2 and 5. Later rings are this table's. */
export const FORGE_SPACES = [2, 5, 9, 13, 17, 21];

export const UNLOCKS: { id: string; name: string; detail: string }[] = [
  { id: 'edge', name: 'Sharper service', detail: 'Your house chips count +1 when drawn.' },
  { id: 'banner', name: 'Extra place', detail: 'The first supporter reward on a card places 1 more.' },
  { id: 'vault', name: 'Keen forge', detail: 'Take 1 extra whenever you forge a chip.' },
  { id: 'poise', name: 'Steady hand', detail: 'When you halt with a unit still standing, discard 1 shard.' },
];

export const QUESTS: QuestDef[] = [
  {
    id: 'quiet-cup',
    title: 'Quiet cup',
    feat: 'End a battle in Tulgey Wood whose last active chip is printed 1.',
    objective: 'Own 4 or more ally chips.',
  },
  {
    id: 'brass-halt',
    title: 'Brass halt',
    feat: 'Halt in the Red Keep while standing on a forge space.',
    objective: 'Own 2 or more forge chips.',
  },
  {
    id: 'flower-count',
    title: 'Flower count',
    feat: 'End a Meadow battle with at least 2 active chips.',
    objective: 'Own 3 or more roses.',
  },
  {
    id: 'pool-win',
    title: 'Pool claim',
    feat: 'Win the battle in the Pool of Tears.',
    objective: 'Hold 3 or more castles.',
  },
  {
    id: 'witzend-eight',
    title: 'Even eight',
    feat: 'End a Witzend battle at exactly 8, still in the fight.',
    objective: 'Reach leader strength 5.',
  },
  {
    id: 'long-draw',
    title: 'Long draw',
    feat: 'End a battle with 4 or more active chips.',
    objective: 'Own 6 or more creatures and red rooks.',
  },
  {
    id: 'shield-rest',
    title: 'Untouched guard',
    feat: 'End a battle unbust, shield unused, with 3 or more active chips.',
    objective: 'Finish with 1 or fewer shards.',
  },
  {
    id: 'castle-hold',
    title: 'Held ground',
    feat: 'End a battle unbust in a region where you already had a castle.',
    objective: 'Raise castle value to 5.',
  },
];

export const WONDERS: WonderCard[] = [
  { id: 'walrus', name: 'Walrus', kind: 'figure', strength: 2, blurb: 'Win this battle: gain 3 extra VP.', end: 'win3' },
  { id: 'gryphon', name: 'Gryphon', kind: 'figure', strength: 2, blurb: 'If you do not bust: gain 1 VP.', end: 'nobust1' },
  {
    id: 'hare',
    name: 'March Hare',
    kind: 'figure',
    strength: 1,
    blurb: 'If you do not bust: place 1 supporter here.',
    end: 'supporter',
  },
  {
    id: 'dodo',
    name: 'Dodo',
    kind: 'figure',
    strength: 2,
    blurb: 'If you halt: discard 1 shard.',
    end: 'halt-shard',
  },
  {
    id: 'rabbit',
    name: 'White Rabbit',
    kind: 'figure',
    strength: 1,
    blurb: 'If you end on a forge space: take 2.',
    end: 'forge-mark2',
  },
  {
    id: 'carpenter',
    name: 'Carpenter',
    kind: 'figure',
    strength: 2,
    blurb: 'If you win: gain a forge chip.',
    end: 'win-forge',
  },
  { id: 'dormouse', name: 'Dormouse', kind: 'chips', strength: 1, blurb: 'Two chips. No extra trick.' },
  { id: 'lizard', name: 'Bill the Lizard', kind: 'chips', strength: 2, blurb: 'Two chips of strength 2.' },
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

export function questById(id: string): QuestDef | undefined {
  return QUESTS.find((q) => q.id === id);
}

export function rewardLabel(reward: Reward): string {
  switch (reward.kind) {
    case 'supporters':
      return `Place ${reward.n} supporter${reward.n === 1 ? '' : 's'}`;
    case 'shards':
      return 'Roll the shard die';
    case 'castle':
      return 'Place a castle';
    case 'leader':
      return 'Leader +1 (or discard a shard at 6)';
    case 'quest':
      return 'Draw a quest';
    case 'quest-pick':
      return 'Draw 2 quests, keep 1';
    case 'madness-out':
      return 'Remove a madness chip from your bag';
    case 'unlock':
      return 'Unlock a table ability';
    case 'wonder':
      return 'Take a face-up wonder';
    case 'ally':
      return `Gain a ${reward.tier} ${ALLY_NAME[reward.ally].toLowerCase()}`;
    case 'forge':
      return 'Gain a forge chip';
    default:
      return 'Reward';
  }
}

export function cardSummary(card: TeaCard): string {
  const parts = card.fixed.map(rewardLabel);
  if (card.choice) {
    parts.push(
      `Choose ${card.choice[0].map(rewardLabel).join(', ') || 'nothing'} / ${card.choice[1].map(rewardLabel).join(', ') || 'nothing'}`
    );
  }
  if (card.corrupt) {
    parts.push(`Optional shards plus ${card.corrupt.map(rewardLabel).join(', ')}`);
  }
  return parts.join(' · ');
}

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
