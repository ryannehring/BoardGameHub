import type { LongShotId, MascotId, MoveKind, RaceCard, Rumor } from './types';

export const GAME_ID = 'foamhead-derby';
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const TOTAL_RACES = 3;
export const START_CASH = 10;
export const FINISH = 10;

export const MASCOT_IDS: readonly MascotId[] = ['lefty', 'conrad', 'dolores', 'fern'];

export interface MascotDef {
  id: MascotId;
  name: string;
  /** "the Lost Sock" */
  title: string;
  color: string;
  /** Text on `color`. */
  ink: string;
  /** What a newcomer needs to know before betting. */
  form: string;
  blurb: string;
  /** Vibration pattern for a phone that has money on this mascot. */
  buzz: number[];
}

export const MASCOTS: Record<MascotId, MascotDef> = {
  lefty: {
    id: 'lefty',
    name: 'Lefty',
    title: 'the Lost Sock',
    color: '#3b82f6',
    ink: '#ffffff',
    form: 'Fast, but trips.',
    blurb: 'Lost in a dryer in 1994. Has been running ever since.',
    buzz: [40, 40, 40],
  },
  conrad: {
    id: 'conrad',
    name: 'Conrad',
    title: 'the Cone',
    color: '#f97316',
    ink: '#1f1300',
    form: 'Steady. Barges others over.',
    blurb: 'Thinks the whole track is a no-parking zone.',
    buzz: [90],
  },
  dolores: {
    id: 'dolores',
    name: 'Dolores',
    title: 'the Donut',
    color: '#ec4899',
    ink: '#ffffff',
    form: 'Quick, but gets dizzy.',
    blurb: 'Rolls when she should run. Screams either way.',
    buzz: [30, 50, 30, 50, 30],
  },
  fern: {
    id: 'fern',
    name: 'Fern',
    title: 'the Cactus',
    color: '#22c55e',
    ink: '#052e12',
    form: 'Slow, with one huge sprint.',
    blurb: 'Nobody hugs her at the finish line.',
    buzz: [140],
  },
};

type CardSpec = readonly [move: MoveKind, steps: number];

/** The cards everybody knows are in the deck, race after race. */
export const HOUSE_DECK: Record<MascotId, readonly CardSpec[]> = {
  lefty: [['run', 5], ['run', 4], ['run', 4], ['run', 3], ['slip', 0], ['slip', 0]],
  conrad: [['run', 3], ['run', 3], ['run', 2], ['run', 2], ['run', 2], ['shove', 2]],
  dolores: [['run', 5], ['run', 4], ['run', 3], ['run', 2], ['shove', 2], ['spin', 0]],
  fern: [['run', 1], ['run', 2], ['run', 2], ['run', 3], ['run', 7], ['slip', 0]],
};

export const HOUSE_CROWD: readonly MoveKind[] = ['wave', 'spill'];

/** Two rumors a race, so the best bet is never the same one twice. */
export const RUMORS: Record<MascotId, { good: readonly string[]; bad: readonly string[] }> = {
  lefty: {
    good: ['Lefty thinks his twin is at the finish line.', 'Lefty found a gym sock to train with.'],
    bad: ['Lefty is straight out of the wash and slippery.', 'Lefty has a hole in his heel.'],
  },
  conrad: {
    good: ['Conrad has a fresh coat of paint.', 'Conrad heard there is a parking space at the finish.'],
    bad: ['Conrad stepped in chewing gum.', 'Conrad was directing traffic until 4 a.m.'],
  },
  dolores: {
    good: ['Dolores had double sprinkles for breakfast.', 'Dolores saw a coffee cup behind the finish line.'],
    bad: ['Dolores ate her own glaze and feels funny.', 'Somebody took a bite out of Dolores.'],
  },
  fern: {
    good: ['Fern was watered this morning.', 'Fern slept in the sun and is full of energy.'],
    bad: ['Somebody hugged Fern. Nobody is happy about it.', 'Fern is growing roots.'],
  },
};
export const rumorText = (rumor: Rumor) => {
  const lines = RUMORS[rumor.mascot][rumor.good ? 'good' : 'bad'];
  return lines[rumor.line % lines.length];
};
/** The extra card behind a rumor. */
export const rumorSpec = (rumor: Pick<Rumor, 'good'>): readonly [move: MoveKind, steps: number] => (rumor.good ? ['run', 4] : ['slip', 0]);

/**
 * How often each mascot wins, in percent and in the order of MASCOT_IDS: first the one with the good news, then the
 * one with the bad news. From 30,000 simulated races each; `engine.test.ts` holds the table to it.
 */
const OPENING_ODDS: Record<MascotId, Partial<Record<MascotId, readonly number[]>>> = {
  lefty: { conrad: [32, 18, 23, 27], dolores: [31, 24, 18, 27], fern: [31, 24, 22, 23] },
  conrad: { lefty: [16, 38, 21, 25], dolores: [18, 40, 17, 25], fern: [18, 39, 21, 22] },
  dolores: { lefty: [17, 23, 35, 25], conrad: [20, 18, 36, 26], fern: [19, 23, 35, 23] },
  fern: { lefty: [17, 23, 22, 38], conrad: [20, 18, 23, 39], dolores: [19, 24, 18, 39] },
};
/** The chance of winning, for bets: what the known cards are worth, before anybody has cheated. */
export function openingOdds(news: readonly Pick<Rumor, 'mascot' | 'good'>[]): Partial<Record<MascotId, number>> {
  const [good, bad] = [true, false].map((kind) => news.find((r) => r.good === kind)?.mascot);
  const row = good && bad ? OPENING_ODDS[good][bad] : undefined;
  return row ? Object.fromEntries(MASCOT_IDS.map((id, i) => [id, row[i]])) : {};
}

/** What the secret trick cards are drawn from: one of each per mascot, then crowd cards. */
export const TRICKS_PER_MASCOT: readonly CardSpec[] = [['run', 4], ['run', 3], ['slip', 0], ['spin', 0], ['shove', 2]];
export const TRICK_CROWD: readonly MoveKind[] = ['wave', 'wave', 'spill', 'spill', 'pep', 'pep', 'swap', 'swap'];

export const slipsPerPlayer = (players: number) => (players <= 3 ? 3 : 2);
export const trickHandSize = (players: number) => (players <= 3 ? 4 : 3);
export const tricksToSneak = (players: number) => (players <= 3 ? 2 : 1);
export const longShotsPerRace = (players: number) => (players > 5 ? 3 : 2);

/** Mascot slips, best first: what first and second place pay. Anything else loses SLIP_LOSS. */
export const SLIP_TIERS: readonly (readonly [first: number, second: number])[] = [[10, 5], [8, 4], [6, 3], [4, 2]];
export const SLIP_LOSS = 2;

/** Every secret card that comes up is worth this much per rival: to each one who pins it on the right player, and to its owner for each one who does not. */
export const HUNCH_PAY = 1;
/** With two players there is only one suspect. */
export const HUNCH_MIN_PLAYERS = 3;

export interface LongShotDef {
  id: LongShotId;
  name: string;
  /** Finishes the sentence "You win if ..." */
  when: string;
  pays: number;
  /** How often it comes in, in percent. */
  chance: number;
}

/** Payouts and odds follow how often each one happens over thousands of simulated races; `engine.test.ts` holds them to it. */
export const LONG_SHOTS: Record<LongShotId, LongShotDef> = {
  bonk: { id: 'bonk', name: 'Bonk!', when: 'a mascot runs the wrong way into the back wall', pays: 10, chance: 33 },
  photo: { id: 'photo', name: 'Photo Finish', when: 'the winner beats the next mascot by 1 space or less', pays: 16, chance: 20 },
  muddy: { id: 'muddy', name: 'Dirty Win', when: 'the winner falls over at least once', pays: 7, chance: 43 },
  clean: { id: 'clean', name: 'Clean Win', when: 'the winner never falls over', pays: 5, chance: 57 },
  pileup: { id: 'pileup', name: 'Pile-Up', when: 'three mascots are on the ground at once', pays: 11, chance: 32 },
  domino: { id: 'domino', name: 'Dominoes', when: 'one card knocks over two or more mascots', pays: 15, chance: 20 },
  blowout: { id: 'blowout', name: 'Blowout', when: 'the winner is 6 or more spaces clear', pays: 15, chance: 21 },
  stuck: { id: 'stuck', name: 'Going Nowhere', when: 'someone ends the race on space 1 or in the start box', pays: 15, chance: 23 },
  alldown: { id: 'alldown', name: 'Everybody Down', when: 'all four mascots fall over at least once', pays: 14, chance: 26 },
  quick: { id: 'quick', name: 'Quick One', when: 'the race is over within 13 cards', pays: 18, chance: 16 },
  marathon: { id: 'marathon', name: 'Marathon', when: 'the race takes 25 cards or more', pays: 17, chance: 21 },
};

/** Never offer two of these together: one of them would be nearly sure to miss. */
export const LONG_SHOT_RIVALS: readonly (readonly LongShotId[])[] = [
  ['muddy', 'clean'], ['quick', 'marathon'], ['photo', 'blowout'],
];

export const LONG_SHOT_IDS = Object.keys(LONG_SHOTS) as LongShotId[];

export const PLAYER_COLORS = [
  '#f87171', '#2dd4bf', '#c084fc', '#facc15', '#7dd3fc', '#a3e635', '#fda4af', '#e2e8f0',
] as const;

export const BOT_NAMES = [
  'Aunt Barb', 'Nacho Dan', 'Coach Lou', 'Big Tina', 'Halftime Hal', 'Popcorn Pete', 'Referee Rae', 'Loud Linda',
] as const;

/** Short title in big letters on the card. */
export function cardTitle(card: Pick<RaceCard, 'move' | 'steps'>): string {
  switch (card.move) {
    case 'run': return `Run ${card.steps}`;
    case 'slip': return 'Trip';
    case 'spin': return 'Dizzy';
    case 'shove': return `Barge ${card.steps}`;
    case 'wave': return 'The Wave';
    case 'spill': return 'Spilled Nachos';
    case 'pep': return 'Pep Talk';
    case 'swap': return 'Switcheroo';
  }
}

/** What the card does, in one plain sentence. */
export function cardText(card: Pick<RaceCard, 'move' | 'steps' | 'who'>): string {
  const name = card.who ? MASCOTS[card.who].name : '';
  const spaces = `${card.steps} ${card.steps === 1 ? 'space' : 'spaces'}`;
  switch (card.move) {
    case 'run': return `${name} runs ${spaces}.`;
    case 'slip': return `${name} falls over.`;
    case 'spin': return `${name} gets dizzy. The next run goes the wrong way.`;
    case 'shove': return `${name} runs ${card.steps} and knocks over everyone on the way.`;
    case 'wave': return 'Everyone standing moves 1 space.';
    case 'spill': return 'Whoever is in front falls over.';
    case 'pep': return 'Last place gets up, faces forward and runs 3 spaces.';
    case 'swap': return 'First and last place trade spots.';
  }
}

/** The small print: when the card does something else. */
export function cardFootnote(card: Pick<RaceCard, 'move'>): string | null {
  switch (card.move) {
    case 'run':
    case 'shove': return 'On the ground? Gets up instead.';
    case 'slip':
    case 'spill': return 'Already down? Slides 1 space on.';
    case 'spin': return 'Already dizzy? Faces forward again.';
    case 'wave': return 'Dizzy ones go the wrong way, then turn round.';
    case 'swap': return 'Only if there is one clear first and one clear last.';
    case 'pep': return 'Shared last place? They all run.';
  }
}
