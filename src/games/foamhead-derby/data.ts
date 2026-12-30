import type {
  MascotId,
  RaceCard,
  SideBetId,
  TicketRisk,
  TicketTier,
} from './types';

export const GAME_ID = 'foamhead-derby';
export const GAME_NAME = 'Hot Streak';
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 20;
export const PARTY_MODE_MIN_PLAYERS = 9;
export const PARTY_POTS = { 1: 18, 2: 12, 3: 6, side: 18 } as const;
export const PARTY_SWAP_COUNT = 3;
export const isPartyModeCount = (players: number) => players >= PARTY_MODE_MIN_PLAYERS;
export const TOTAL_RACES = 3;
export const START_CASH = 10;

export const START_COL = 2;
export const FINAL_STRETCH_START = 10;
export const BEFORE_FINISH_COL = 12;
export const FINISH_COL = 13;
export const STAR_COLS: readonly number[] = [0, 7, 12, 13];
/** Legal minimum on-track column after 0, 1, 2, or 3 mat folds (exact 3 solid white fold lines). */
export const FOLD_EDGES: readonly number[] = [0, 3, 6, 10];
export const BURN_COUNT = 3;
export const DECK_SIZE = 18;

export const MASCOT_IDS: readonly MascotId[] = ['mum', 'dangle', 'hurley', 'gobbler'];

export const STARTING_LANE: Record<MascotId, number> = {
  mum: 0,
  dangle: 1,
  hurley: 2,
  gobbler: 3,
};

export interface MascotDef {
  id: MascotId;
  name: string;
  team: string;
  color: string;
  ink: string;
  /** Default swerve direction printed on this mascot's 3 swerve cards. */
  swerveDir: 'left' | 'right';
  form: string;
  blurb: string;
  buzz: number[];
}

export const MASCOTS: Record<MascotId, MascotDef> = {
  mum: {
    id: 'mum',
    name: 'Mum',
    team: 'Queveland Queens',
    color: '#d99b1e',
    ink: '#2b1800',
    swerveDir: 'left',
    form: 'Swerves left (inward).',
    blurb: 'Queued straight from Queveland with earl grey and royal drama.',
    buzz: [110],
  },
  dangle: {
    id: 'dangle',
    name: 'Dangle',
    team: 'Ashford Anglers',
    color: '#2563eb',
    ink: '#ffffff',
    swerveDir: 'left',
    form: 'Swerves left (inward).',
    blurb: 'Born in a 1905 deep-sea waterspout. Never blinks.',
    buzz: [40, 40, 40],
  },
  hurley: {
    id: 'hurley',
    name: 'Hurley',
    team: 'Boxford Bun Bangers',
    color: '#ea580c',
    ink: '#ffffff',
    swerveDir: 'right',
    form: 'Swerves right (inward).',
    blurb: 'Definitely NOT a hot dog. Officially a bun banger.',
    buzz: [35, 50, 35],
  },
  gobbler: {
    id: 'gobbler',
    name: 'Gobbler',
    team: 'Glenbrook Gobblers',
    color: '#9333ea',
    ink: '#ffffff',
    swerveDir: 'right',
    form: 'Swerves right (inward).',
    blurb: 'A lockpicking circus bear who ate Tony the Turkey in 1935.',
    buzz: [90],
  },
};

export const PLAYER_COLORS = [
  '#f87171', '#2dd4bf', '#c084fc', '#facc15', '#7dd3fc',
  '#a3e635', '#fda4af', '#e2e8f0', '#fb923c', '#34d399',
  '#f472b6', '#60a5fa', '#fbbf24', '#a78bfa', '#4ade80',
  '#38bdf8', '#f97316', '#e879f9', '#818cf8', '#fde047',
] as const;

export const BOT_NAMES = [
  'Aunt Barb', 'Nacho Dan', 'Coach Lou', 'Big Tina', 'Halftime Hal',
  'Popcorn Pete', 'Referee Rae', 'Loud Linda', 'Bleacher Bob', 'Pretzel Pam',
  'Horn Hank', 'Churro Chet', 'Soda Sal', 'Foam Fred', 'Jersey Jill',
  'Ticket Tom', 'Glove Greg', 'Rally Rita', 'Bench Ben', 'Banner Bea',
] as const;

// ---- Official 53-Card Racing Deck ----
export type CardTemplate = Omit<RaceCard, 'id' | 'by'>;

export function buildFullDeck(): CardTemplate[] {
  const cards: CardTemplate[] = [];
  for (const who of MASCOT_IDS) {
    const dir = MASCOTS[who].swerveDir;
    cards.push(
      { artKey: `${who}-rec2`, kind: 'recover_move', who, steps: 2, swerve: null, starter: true },
      { artKey: `${who}-rec1`, kind: 'recover_move', who, steps: 1, swerve: null },
      { artKey: `${who}-fall`, kind: 'fall', who, steps: 0, swerve: null },
      { artKey: `${who}-turn`, kind: 'turn', who, steps: 0, swerve: null },
      { artKey: `${who}-3`, kind: 'move', who, steps: 3, swerve: null },
      { artKey: `${who}-2`, kind: 'move', who, steps: 2, swerve: null },
      { artKey: `${who}-back2`, kind: 'move', who, steps: -2, swerve: null },
      { artKey: `${who}-star`, kind: 'star', who, steps: 0, swerve: null },
      { artKey: `${who}-swerve1`, kind: 'move', who, steps: 1, swerve: dir },
      { artKey: `${who}-swerve2`, kind: 'move', who, steps: 2, swerve: dir },
      { artKey: `${who}-swerve3`, kind: 'move', who, steps: 3, swerve: dir }
    );
  }
  // 9 Green multi-cards (affect ALL active mascots, no colliding, no finishing)
  cards.push(
    { artKey: 'green-rec2', kind: 'green_recover_move', who: null, steps: 2, swerve: null },
    { artKey: 'green-rec3', kind: 'green_recover_move', who: null, steps: 3, swerve: null },
    { artKey: 'green-1', kind: 'green_move', who: null, steps: 1, swerve: null },
    { artKey: 'green-1', kind: 'green_move', who: null, steps: 1, swerve: null },
    { artKey: 'green-2', kind: 'green_move', who: null, steps: 2, swerve: null },
    { artKey: 'green-2', kind: 'green_move', who: null, steps: 2, swerve: null },
    { artKey: 'green-3', kind: 'green_move', who: null, steps: 3, swerve: null },
    { artKey: 'green-3', kind: 'green_move', who: null, steps: 3, swerve: null },
    { artKey: 'green-back2', kind: 'green_move', who: null, steps: -2, swerve: null }
  );
  return cards;
}

// ---- Official 18 Betting Ticket Payouts (verified from Workshop mod 3543065959 + Rulebook) ----
/** Payouts for 1st, 2nd, 3rd place. 4th place is always $0. */
export const MASCOT_PAYOUTS: Record<TicketTier, Record<TicketRisk, readonly [number, number, number]>> = {
  0: { safe: [10, 7, 5], risky: [15, 5, 2] }, // Top Bet
  1: { safe: [7, 5, 3], risky: [11, 3, 1] },  // Middle Bet
  2: { safe: [5, 3, 2], risky: [8, 2, 0] },   // Bottom Bet
};

/** Payouts for [correct, incorrect] on both YES and NO side bet tickets. */
export const SIDE_BET_PAYOUTS: Record<TicketTier, Record<TicketRisk, readonly [number, number]>> = {
  0: { safe: [10, 0], risky: [15, -5] }, // Top Bet
  1: { safe: [7, 0], risky: [12, -5] },  // Middle Bet
  2: { safe: [5, 0], risky: [10, -5] },  // Bottom Bet
};

export const TIER_NAMES: Record<TicketTier, string> = {
  0: 'Top Bet',
  1: 'Middle Bet',
  2: 'Bottom Bet',
};

// ---- Official 12 Side Bet Cards ----
export interface SideBetDef {
  id: SideBetId;
  question: string;
  short: string;
  note?: string;
}

export const SIDE_BETS: Record<SideBetId, SideBetDef> = {
  bottom2_gobbler: { id: 'bottom2_gobbler', question: 'Will GOBBLER finish in the bottom 2?', short: 'Gobbler bottom 2?' },
  bottom2_mum: { id: 'bottom2_mum', question: 'Will MUM finish in the bottom 2?', short: 'Mum bottom 2?' },
  bottom2_hurley: { id: 'bottom2_hurley', question: 'Will HURLEY finish in the bottom 2?', short: 'Hurley bottom 2?' },
  bottom2_dangle: { id: 'bottom2_dangle', question: 'Will DANGLE finish in the bottom 2?', short: 'Dangle bottom 2?' },
  two_fallen: { id: 'two_fallen', question: 'Will at least 2 mascots be fallen down at the same time?', short: '2+ fallen at once?' },
  two_at_finish: {
    id: 'two_at_finish',
    question: 'Will at least 2 mascots be at the finish line at the same time?',
    short: '2+ at finish line?',
    note: 'The space right before the checkered finish line.',
  },
  any_dq: { id: 'any_dq', question: 'Will at least 1 mascot be disqualified?', short: 'Any DQ?' },
  crawl_final_stretch: {
    id: 'crawl_final_stretch',
    question: 'Will a mascot crawl in the final stretch?',
    short: 'Crawl in final stretch?',
    note: 'From the final solid white line to the finish line, including moving into or out of it.',
  },
  empty_final_stretch_on_win: {
    id: 'empty_final_stretch_on_win',
    question: 'Will the final stretch be empty when first place is won?',
    short: 'Empty stretch on win?',
    note: 'Area between the final solid white line and the finish line.',
  },
  out_of_bounds: {
    id: 'out_of_bounds',
    question: 'Will a mascot go out of bounds?',
    short: 'Any out of bounds?',
    note: 'DQed off the back or side of the track, or trapped under the folded mat.',
  },
  two_same_space: {
    id: 'two_same_space',
    question: 'Will 2 mascots be stopped on the same space at the same time?',
    short: '2+ on same space?',
    note: 'Not counting the instant a mascot is DQed on that space.',
  },
  knocked_out: {
    id: 'knocked_out',
    question: 'Will a mascot be knocked out?',
    short: 'Any knockout?',
    note: 'DQed by having to fall down while already fallen down.',
  },
};

export const SIDE_BET_IDS = Object.keys(SIDE_BETS) as SideBetId[];

// ---- Player-Count Scaling (Rulebook pp. 14, 28) ----
export const randomSetupCards = (players: number): number => {
  const table: Record<number, number> = { 2: 10, 3: 11, 4: 10, 5: 9, 6: 8, 7: 7, 8: 6 };
  return table[Math.min(8, Math.max(2, players))];
};

export const ticketsPerPlayer = (players: number) => (players === 2 ? 3 : 2);
export const handSizeFor = (players: number) => (players === 2 ? 4 : 3);
export const sneakCountFor = (players: number) => (players === 2 ? 2 : 1);

/** Short title on cards & chips. */
export function cardTitle(card: Pick<RaceCard, 'kind' | 'steps' | 'swerve'>): string {
  switch (card.kind) {
    case 'recover_move':
      return `Recover Then ${card.steps}`;
    case 'green_recover_move':
      return `All: Recover Then ${card.steps}`;
    case 'green_move':
      return `All: ${card.steps > 0 ? card.steps : card.steps}`;
    case 'star':
      return 'Star';
    case 'fall':
      return 'Fall Down';
    case 'turn':
      return 'Turn Around';
    case 'move':
      return card.swerve ? `${card.steps} Swerve ${card.swerve === 'left' ? 'Left' : 'Right'}` : `${card.steps}`;
  }
}

export function cardChipLabel(card: Pick<RaceCard, 'kind' | 'steps' | 'swerve'>): string {
  switch (card.kind) {
    case 'recover_move':
    case 'green_recover_move':
      return `R+${card.steps}`;
    case 'green_move':
      return card.steps > 0 ? `${card.steps}` : `${card.steps}`;
    case 'star':
      return '★';
    case 'fall':
      return 'FALL';
    case 'turn':
      return 'TURN';
    case 'move':
      return card.swerve ? `${card.steps}${card.swerve === 'left' ? '↙' : '↖'}` : `${card.steps}`;
  }
}

export function cardText(card: Pick<RaceCard, 'kind' | 'who' | 'steps' | 'swerve'>): string {
  const name = card.who ? MASCOTS[card.who].name : 'Every mascot';
  const dir = card.swerve ? ` then swerves ${card.swerve}` : '';
  switch (card.kind) {
    case 'recover_move':
      return `${name} recovers (stands up & faces forward), then moves ${card.steps}.`;
    case 'green_recover_move':
      return `All active mascots recover, then move ${card.steps}. No colliding, no finishing.`;
    case 'green_move':
      return `All active mascots move ${card.steps > 0 ? card.steps : `back ${Math.abs(card.steps)}`}. No colliding, no finishing.`;
    case 'star':
      return `${name} moves to the next star the way they face (crawls 1 if down).`;
    case 'fall':
      return `${name} falls down. If already down, ${name} is knocked out (DQ)!`;
    case 'turn':
      return `${name} turns around to face the opposite direction.`;
    case 'move':
      if (card.steps < 0) return `${name} moves ${Math.abs(card.steps)} back (1 if down).`;
      return `${name} moves ${card.steps}${dir} (crawls 1 if down).`;
  }
}

export function cardFootnote(card: Pick<RaceCard, 'kind' | 'swerve'>): string | null {
  if (card.kind === 'green_move' || card.kind === 'green_recover_move') {
    return 'Green cards never cause collisions and stop at the finish line.';
  }
  if (card.kind === 'fall') return 'Already down? Knockout DQ!';
  if (card.swerve) return 'Swerve direction flips if turned around. Off the track = DQ!';
  if (card.kind === 'star') return 'Can cross the finish line. No star ahead? No move.';
  return null;
}

// ---- Official $0–$100+ Life Outcomes (Rulebook pp. 32–37) ----
export const LIFE_OUTCOMES: readonly string[] = [
  'You have not won enough money. You become feral.', // 0
  'Ape got ya.', // 1
  'You shred your losing tickets to build a cozy nest for your geckos.', // 2
  'Your winnings don’t add up to much but you fold them over and use them to fix a wiggly table. Nice!', // 3
  'Your winnings cover the cost of a coffee. You spill it on a rat who’s trying to slurp your shoelace like spaghetti.', // 4
  'You treat yourself to a nice stadium dinner of free diced onions and a bottled water.', // 5
  'You slip your winnings under the windshield wiper of a random car in the stadium lot to “pay it forward” in a confusing way.', // 6
  'You buy one share of stock in Mascot Racing League Worldwide Corp. Buy what you know!', // 7
  'You’ve got just enough for a cheap net to capture the mayor’s poodle for ransom, and a dollar left over as poodle bait.', // 8
  'You sell your winnings on Facebook Marketplace for $8.', // 9
  'You leave with the exact same amount of money you started with, go to bed, and wake up in the morning back at the start of the day you just lived. Here we go again!!', // 10
  'Thanks to your gambling, you can buy your family some ketchup.', // 11
  'You buy a cursed ring. But it’s not a big deal curse. It’s fine.', // 12
  'You sneeze all over your winnings, so now they’re gross, so into the trash they go.', // 13
  'You’re disgusted at yourself for gambling. You go to church and have them hose you down with holy water.', // 14
  'At the stadium, you buy your son a Hurley action figure with juice oozing action. The little guy’s just crazy about meat juices!', // 15
  'You use your winnings on a Frankenstein mask to kickstart your door-to-door Frankenstein business.', // 16
  'You ask for your winnings in coins. They weigh you down and you’re sucked into a mud puddle forever.', // 17
  'Your winnings give you a paper cut so you flush them as revenge.', // 18
  'Your winnings make you bold enough to quit your job. Then you count them again. Oops.', // 19
  'You’re overcome with the irrepressible urge to eat a $20 bill and devour your winnings. The rest of your life is normal.', // 20
  'You stash the money in your cheek and it gets moldy.', // 21
  'You mail your winnings to your niece, who uses them to buy a sweet butterfly knife to do tricks with.', // 22
  'You finally have enough money to fulfill your dream of buying a used copy of Tony Hawk’s Downhill Jam for the Xbox 360, so you do it.', // 23
  'You get your winnings in nickels and use the weight to explore the bottom of the river, where you find some nickels.', // 24
  'You buy a hardcover book about what to do with $25. It says you made the best possible choice. Wow!', // 25
  'You buy yourself a modest crown and live out your days as a well respected local regent.', // 26
  'You use the money to hire a mercenary to punch your uncle, but your uncle shakes it off like it’s nothing.', // 27
  'A mugger corners you in the parking lot, and that’s how you meet your wife.', // 28
  'You throw your winnings onto the field, where you assume the mascots live, because they did such a good job today.', // 29
  'Ape tried to get ya, but you paid it off with a cool $30.', // 30
  'You get addicted to winning $31 specifically, and your life doesn’t get great from there.', // 31
  'Your winnings go straight into Gobbler’s college fund.', // 32
  'You buy a jaunty hat and unlock your dangerous new persona, Jackknife Jones.', // 33
  'You fold all the cash you win into little origami boxes to make a bug zoo with.', // 34
  'You buy yourself a new boomerang. Someday you will learn to throw them right.', // 35
  'You can finally pay off your debt to the kid you borrowed $5 from in sixth grade, with interest.', // 36
  'You have won too average an amount of money. You become feral.', // 37
  'You get yourself a back alley toupee but a seagull steals it.', // 38
  'You buy yourself a shovel, get really into digging big holes, and dig a really big one.', // 39
  'You use your winnings to buy a copy of the game Hot Streak, by Jon Perry and CMYK. You enjoy playing it for years with friends and family.', // 40
  'You lose all your winnings trying to win a cigarette from a claw machine.', // 41
  'You add your winnings to the dowry you plan to give Mum to convince her to marry you. A queen deserves the best!', // 42
  'You won enough to pay off a bit of your peanut debt to the peanut girl. To celebrate, you borrow some more peanuts.', // 43
  'You donate your winnings to NASA. You believe in what they’re doing.', // 44
  'You have enough to buy yourself a single mascot glove. Soon, you will be the mascot.', // 45
  'You invest your winnings in hog futures and triple them thanks to an outbreak of Good For Hogs Disease.', // 46
  'It’s actually illegal to have $47. You are sent into exile.', // 47
  'A t-shirt cannon t-shirt is shot directly into your mouth, cursing you with an insatiable hunger for high velocity shirts.', // 48
  'You book studio time to record your soon-to-be smash hit, “I Saw What I’m Pretty Sure Was A Hot Dog Run Around.”', // 49
  'Since $50 is objectively the coolest amount of money, you become wildly popular, with many girlfriends and/or boyfriends.', // 50
  'You are caught in a net and pulled into the sky and never seen again.', // 51
  'You buy a wishing coin from a curio shop and have one magical summer before you accidentally wish yourself into being a zoo koala.', // 52
  'You rub your winnings all over you to have that coveted Money Smell. It attracts wolves.', // 53
  'You throw all your winnings in the air to impress your son, but they never come down.', // 54
  'You put it all into scratchoffs and win $53.', // 55
  'On your way out of the stadium, you leave such a big tip for the peanut girl she becomes the first member of your cult.', // 56
  'You bring your winnings to an old weaver-woman, who crafts them into a fine cloak of good fortune that all will envy. And don’t you look handsome in it!', // 57
  'You re-invest your winnings in bribing Gobbler to take a dive in next week’s race. Unfortunately Gobbler has too much integrity and snitches to the Council of Mascots. Now you are hunted.', // 58
  'You get yourself some rope. You can never have too much rope!', // 59
  'You’re able to buy a week’s worth of meatball subs. And what a week it is!', // 60
  'The money goes straight into your legal defense fund for having shaved “ASS” into the haunch of the mayor’s poodle.', // 61
  'A family of robins make a nest in your winnings. They become your lifelong companions.', // 62
  'Unfortunately your winnings are seized by the Gaming Commission when it turns out all the mascots were wearing performance-enhancing goofy oversized shoes.', // 63
  'You buy one therapy session, where you finally, tearfully accept that your parents were annoying.', // 64
  'With this big win, you can finally pay your parking bill and leave the stadium, after five months of trying.', // 65
  'Nice!', // 66
  'You donate to the mayor’s re-election campaign to get back on her good side. But her poodle will never forgive you for calling it a “bug type creature.”', // 67
  'You treat yourself to some Luxury Corn.', // 68
  'You finally have enough funds to build a big ramp in your driveway to jump your car over your house.', // 69
  'You take your family out to a celebratory dinner, one thing leads to another, and now you’ve got a whole Batman thing going on.', // 70
  'You go broke after dumping your newfound wealth into a rich guy top hat.', // 71
  'Nice spaghetti dinner :)', // 72
  'To prove you’re not a loser, you spend the next five years getting really shredded so you can throw Dangle into the ocean.', // 73
  'You can finally afford to get your dog a silk bowtie so he’s taken seriously in his workplace.', // 74
  'You slide your winnings under the door of a defunct Red Lobster and are rewarded with a cheddar biscuit on your doorstep every morning for the rest of your life.', // 75
  'You mail your winnings to Jon Bon Jovi. He’s earned ‘em!', // 76
  'You’re kickin’ it to this day.', // 77
  'You drop your winnings on your way home and they’re dragged into a hole by a very strong beetle. Well, easy come easy go.', // 78
  'You commission a portrait of yourself but when it’s done everyone likes it more than you.', // 79
  'Pizza party.', // 80
  'Pizza party with a premium topping.', // 81
  'Money changes you. You grow a few inches.', // 82
  'Money changes you. You look identical to the guy on the dollar now.', // 83
  'Your winnings only serve to fuel your crippling addiction to bun bangers and luxury condiments.', // 84
  'An angel descends from heaven and offers you a one-time $86 flash discount on a seat in heaven. But you’re a dollar short. Was it a scam? You’ll never know!', // 85
  'You lose your winnings to a scam by an angel who promises you a seat in heaven for $86. You don’t realize you’ve been scammed til you die.', // 86
  'You slip security your winnings so they’ll let you party with the mascots. Unfortunately, it turns out those are just costumes.', // 87
  'You found your own rival mascot league race. Sure, you can only afford one mascot, but it goes on an unbelievable winning streak.', // 88
  'You buy a controlling share of stock in Mascot Racing League Worldwide Corp and force the board to add you as a mascot.', // 89
  'You blow all your winnings on one hour of college tuition, and learn all about the humble newt.', // 90
  'You’re able to bid enough at a silent auction to win a date with Mum, but honestly, you both have to admit there’s no chemistry.', // 91
  'You donate enough to get a plaque with your name installed on Hurley’s stomach.', // 92
  'Everyone at the stadium is going crazy for how big you won. They crowdsurf you down onto the field and you’re immediately removed by security and banned for life.', // 93
  'You give a dollar to every one of the ninety four fairies who blessed you with a little bit of luck so they will finally leave you alone and stop swarming around your head.', // 94
  'You pay some contractors to dig a tunnel between the stadium and your home so you can come bet on mascot races even when it’s kinda rainy out.', // 95
  'You can finally buy the hat at the merch booth that says I WON $96 BETTING ON MASCOT RACES AND ALL I GOT WAS THIS HAT THAT COSTS $96 BECAUSE IT’S MADE OF SUCH QUALITY MATERIALS.', // 96
  'A statue of you throwing money in the air is added to the Big Winner’s Row outside the stadium. Someone vandalizes it with a surprisingly tasteful mustache.', // 97
  'You treat yourself by ordering a rare imported ape and letting it loose in town, for the drama of it all.', // 98
  'You are terrified you’ve used up all your luck at once and stay under your bed for the rest of your life.', // 99
  'You have won too much money. You become feral.', // 100+
];

export function lifeOutcomeFor(cash: number): string {
  const idx = Math.max(0, Math.min(100, Math.round(cash)));
  return LIFE_OUTCOMES[idx];
}
