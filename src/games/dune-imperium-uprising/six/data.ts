/**
 * Printed content of the six-player game: board spaces, cards, contracts, conflicts and leaders.
 * Everything here was read from the cards, boards and rulebooks of Dune: Imperium – Uprising.
 */
import type {
  AllyLeaderId, AgentIcon, BattleIcon, BoardTrack, CardDef, Cond, ConflictDef, ContractDef, Cost, Eff, FactionIcon,
  IntrigueDef, LeaderDef, LeaderId, OrOption, PostId, SpaceDef, SpaceId, Team, Track,
} from './types';

// ---- Short constructors -------------------------------------------------------------
const spice = (n: number): Eff => ({ k: 'gain', spice: n });
const solari = (n: number): Eff => ({ k: 'gain', solari: n });
const water = (n: number): Eff => ({ k: 'gain', water: n });
const troops = (n: number): Eff => ({ k: 'troops', n });
const draw = (n: number): Eff => ({ k: 'draw', n });
const intrigue = (n = 1): Eff => ({ k: 'intrigue', n });
const pers = (n: number): Eff => ({ k: 'persuasion', n });
const swords = (n: number): Eff => ({ k: 'swords', n });
const vp = (n = 1): Eff => ({ k: 'vp', n });
const inf = (f: FactionIcon | 'any', n = 1): Eff => ({ k: 'influence', f, n });
const spy: Eff = { k: 'spy' };
const trash: Eff = { k: 'trash' };
const trashSelf: Eff = { k: 'trashSelf' };
const contract: Eff = { k: 'contract' };
const when = (c: Cond, ...e: Eff[]): Eff => ({ k: 'if', c, e });
const pay = (cost: Cost, ...e: Eff[]): Eff => ({ k: 'pay', cost, e });
const or = (...o: OrOption[]): Eff => ({ k: 'or', o });
const sp = (id: string): Eff => ({ k: 'sp', id });
const bond = (...e: Eff[]): Eff => when({ bond: true }, ...e);

export const TRACK_OF: Record<FactionIcon, BoardTrack> = { E: 'greatHouses', G: 'guild', B: 'bg', F: 'fringe' };
export const TRACK_NAMES: Record<Track, string> = {
  greatHouses: 'Great Houses', guild: 'Spacing Guild', bg: 'Bene Gesserit', fringe: 'Fringe Worlds',
  emperor: 'Emperor', fremen: 'Fremen',
};
export const ICON_NAMES: Record<AgentIcon, string> = {
  E: 'Emperor', G: 'Spacing Guild', B: 'Bene Gesserit', F: 'Fremen', L: 'Landsraad', C: 'City', S: 'Spice Trade', Y: 'Spy',
};
export const BOARD_TRACKS: BoardTrack[] = ['greatHouses', 'guild', 'bg', 'fringe'];
export const TRACKS: Track[] = [...BOARD_TRACKS, 'emperor', 'fremen'];

/** Effects that are easier to describe than to build from parts. */
export const SPECIALS: Record<string, { text: string; optional?: boolean }> = {
  spaceInfluence: { text: 'Gain Influence for the space' },
  secrets: { text: 'Each opponent with four or more Intrigue cards gives you one at random' },
  council: { text: 'Take a High Council seat: 2 persuasion every Reveal turn' },
  swordmaster: { text: 'Gain your Swordmaster and its bonus token' },
  assembly: { text: '+1 persuasion in your Reveal turn this round' },
  signet: { text: 'Use your Signet Ring ability' },
  deploy: { text: 'Send troops into the fight', optional: true },
  contractDone: { text: 'Complete a contract' },
  activatedOther: { text: 'Your activated Ally gains the other resource' },
  critical: { text: 'Water or 2 Solari; your activated Ally gains the other' },
  usul: { text: 'Water or 1 spice; your activated Ally gains the other' },
  alliesTwoTroops: { text: 'Each of your Allies gains 2 troops' },
  distribute: { text: 'Give both face-up contracts, one to each Ally, then replace them' },
  throne: { text: 'Move a non-Fremen card from the Market to the Throne Row' },
  demandAttention: { text: 'Pay 4 spice: gain 2 Influence instead of 1 and trash this card', optional: true },
  subversive: { text: 'At a Faction space: gain 2 Influence instead of 1 and trash this card' },
  treacherous: { text: 'Trash this card and an Emperor card from your hand: gain 2 Influence instead of 1', optional: true },
  overthrow: { text: 'Gain 2 Influence instead of 1' },
  threatenSpice: { text: 'Pay 7 spice: gain 1 point and trash this card. Your Allies may help with spice', optional: true },
  returnToHand: { text: 'Take this card back into your hand' },
  bondMove: { text: 'You may send 1 troop into the fight or pull 1 back', optional: true },
  discardAll: { text: 'Each opponent discards a card' },
  discardOne: { text: 'Discard a card' },
  deployRecruits: { text: 'You may send the troops you recruit this turn into the fight' },
  perEmperor: { text: '1 sword for each Emperor card you revealed' },
  perWorm: { text: 'Draw a card for each sandworm you have in the fight' },
  perSwordCard: { text: '1 sword for each other card you revealed that has swords' },
  perFremen: { text: '2 persuasion for each Fremen card you have in play' },
  perContract: { text: '1 persuasion for each contract you have completed' },
  guildSpy: { text: 'If you get The Spice Must Flow this turn, gain 1 Influence with each Faction your Spies watch' },
  topThree: { text: 'Look at your top three cards: draw one, discard one and trash one' },
  acquireSolari: { text: 'You may buy a card with Solari instead of persuasion. It goes into your hand', optional: true },
  takeCouncil: { text: 'Take your seat on the High Council' },
  acquire3: { text: 'Get a card that costs 3 or less for free' },
  acquire3hand: { text: 'Get a card that costs 3 or less for free (into your hand if you have a sandworm in the fight)' },
  acquire1hand: { text: 'Get a card that costs 1 for free, into your hand' },
  irulanTrash: { text: 'Trash a card from your hand. If it costs 1 or more, gain 2 spice' },
  manipulate: { text: 'Set a card from the Market aside. Only you can buy it, for 1 less, when you reveal this round' },
  callToArms: { text: 'When you reveal this round, recruit a troop for each card you get' },
  garrison4: { text: 'Send up to 4 troops from your garrison into the fight' },
  retreatAny: { text: 'Pull any number of your troops back from the fight' },
  retreatOne: { text: 'You may pull 1 of your troops back from the fight', optional: true },
  flipMouse: { text: 'Turn a card with a mouse, or the wild card, face down: gain 1 point' },
  flipOrnithopter: { text: 'Turn a card with a flyer, or the wild card, face down: gain 1 point' },
  flipCrysknife: { text: 'Turn a card with a knife, or the wild card, face down: gain 1 point' },
  shadowAlliance: { text: 'Gain 1 point if you have 4 Influence on a track where an opponent has the Alliance' },
  spiceTrade: { text: 'With two The Spice Must Flow cards: gain 1 point and 2 spice' },
  shaddamSignet: { text: "No troops go into the fight this turn. Gain 1 Solari and a troop, or pay 3 Solari for 1 Influence" },
  feydSignet: { text: 'Move one step on your Training track' },
  jessicaSignet: { text: 'Pay 1 spice: draw an Intrigue card and turn a troop into a memory', optional: true },
  memory: { text: 'Turn a troop from your supply into a memory' },
  jessicaFlip: { text: 'Draw a card for each memory, then turn your leader over', optional: true },
  repeatSpace: { text: 'Pay 1 water: repeat the effects printed on the space', optional: true },
  stabanSignet: { text: 'Place a Spy; its Faction or Landsraad post offers a further trade', optional: true },
  intrigueSwap: { text: 'You may trash an Intrigue card to draw an Intrigue card', optional: true },
};

// ---- Board --------------------------------------------------------------------------
export const POST_NAMES: Record<PostId, string> = {
  greatHouses: 'Great Houses', guild: 'Spacing Guild', bg: 'Bene Gesserit', fringe: 'Fringe Worlds',
  landsraad1: 'High Council', landsraad2: 'Assembly Hall', choam: 'CHOAM', carthag: 'Carthag',
  refineryArrakeen: 'Spice Refinery and Arrakeen', researchRefinery: 'Research Station and Spice Refinery',
  sietchResearch: 'Sietch Tabr and Research Station', imperialBasin: 'Imperial Basin', deepDesert: 'Deep Desert',
  habbanyaErg: 'Habbanya Erg', haggaBasin: 'Hagga Basin',
};

const S = (d: SpaceDef): SpaceDef => d;
export const SPACES: Record<SpaceId, SpaceDef> = {
  militarySupport: S({ id: 'militarySupport', name: 'Military Support', icon: 'E', track: 'greatHouses', cost: { spice: 2 }, posts: ['greatHouses'], eff: [{ k: 'reinforce' }], text: 'Reinforce: recruit three troops, divided between the two Allies on your team.' }),
  economicSupport: S({ id: 'economicSupport', name: 'Economic Support', icon: 'E', track: 'greatHouses', posts: ['greatHouses'], eff: [spice(1), { k: 'trade' }], text: 'Gain 1 spice. Trade with a teammate.' }),
  heighliner: S({ id: 'heighliner', name: 'Heighliner', icon: 'G', track: 'guild', cost: { spice: 5 }, combat: true, posts: ['guild'], eff: [troops(5)], text: 'Recruit five troops.' }),
  deliverSupplies: S({ id: 'deliverSupplies', name: 'Deliver Supplies', icon: 'G', track: 'guild', posts: ['guild'], eff: [water(1)], text: 'Gain 1 water.' }),
  espionage: S({ id: 'espionage', name: 'Espionage', icon: 'B', track: 'bg', cost: { spice: 1 }, posts: ['bg'], eff: [draw(1), spy], text: 'Draw a card and place a Spy.' }),
  secrets: S({ id: 'secrets', name: 'Secrets', icon: 'B', track: 'bg', posts: ['bg'], eff: [intrigue(), sp('secrets')], text: 'Draw an Intrigue card. Each opponent with four or more Intrigue cards gives you one at random.' }),
  controversialTechnology: S({ id: 'controversialTechnology', name: 'Controversial Technology', icon: 'F', track: 'fringe', cost: { spice: 2 }, posts: ['fringe'], eff: [intrigue(), draw(1), trash], text: 'Draw an Intrigue card, draw a card and you may trash a card.' }),
  expedition: S({ id: 'expedition', name: 'Expedition', icon: 'F', track: 'fringe', posts: ['fringe'], eff: [contract], text: 'Take a contract.' }),
  highCouncil: S({ id: 'highCouncil', name: 'High Council', icon: 'L', cost: { solari: 5 }, posts: ['landsraad1'], eff: [sp('council')], text: 'First visit: take a seat, worth 2 persuasion every Reveal turn. Later visits: 2 spice, an Intrigue card and three troops.' }),
  imperialPrivilege: S({ id: 'imperialPrivilege', name: 'Imperial Privilege', icon: 'L', cost: { solari: 3 }, need: ['E', 2], posts: ['landsraad1'], eff: [sp('intrigueSwap'), { k: 'recallAgent' }, draw(1)], text: 'You may trash an Intrigue card to draw one. Take back one of your other Agents and draw a card.' }),
  swordmaster: S({ id: 'swordmaster', name: 'Swordmaster', icon: 'L', cost: { solari: 8 }, posts: ['landsraad1'], eff: [sp('swordmaster')], text: 'Once per game: gain your Swordmaster, which you can send one time, and a bonus token worth 2 swords every Reveal turn. Costs 6 Solari once any player has one.' }),
  assemblyHall: S({ id: 'assemblyHall', name: 'Assembly Hall', icon: 'L', posts: ['landsraad2'], eff: [intrigue(), sp('assembly')], text: 'Draw an Intrigue card. Your Reveal turn this round has +1 persuasion.' }),
  gatherSupport: S({ id: 'gatherSupport', name: 'Gather Support', icon: 'L', posts: ['landsraad2'], eff: [or({ e: [troops(2)] }, { cost: { solari: 2 }, e: [troops(2), water(1)] })], text: 'Recruit two troops. Pay 2 Solari to also gain 1 water.' }),
  shipping: S({ id: 'shipping', name: 'Shipping', icon: 'S', cost: { spice: 3 }, need: ['G', 2], posts: ['choam'], eff: [solari(5), inf('any')], text: 'Gain 5 Solari and one Influence with any Faction.' }),
  acceptContract: S({ id: 'acceptContract', name: 'Accept Contract', icon: 'S', posts: ['choam'], eff: [contract, draw(1)], text: 'Take a contract and draw a card.' }),
  carthag: S({ id: 'carthag', name: 'Carthag', icon: 'C', combat: true, posts: ['carthag'], eff: [troops(1), intrigue()], text: 'Recruit a troop and draw an Intrigue card.' }),
  spiceRefinery: S({ id: 'spiceRefinery', name: 'Spice Refinery', icon: 'C', combat: true, control: 'spiceRefinery', posts: ['refineryArrakeen', 'researchRefinery'], eff: [or({ e: [solari(2)] }, { cost: { spice: 1 }, e: [solari(4)] })], text: 'Gain 2 Solari, or pay 1 spice to gain 4 Solari.' }),
  arrakeen: S({ id: 'arrakeen', name: 'Arrakeen', icon: 'C', combat: true, control: 'arrakeen', posts: ['refineryArrakeen'], eff: [troops(1), draw(1)], text: 'Recruit a troop and draw a card.' }),
  researchStation: S({ id: 'researchStation', name: 'Research Station', icon: 'C', cost: { water: 2 }, combat: true, posts: ['researchRefinery', 'sietchResearch'], eff: [troops(2), draw(2)], text: 'Recruit two troops and draw two cards.' }),
  sietchTabr: S({ id: 'sietchTabr', name: 'Sietch Tabr', icon: 'C', need: ['F', 2], combat: true, posts: ['sietchResearch'], eff: [or({ e: [sp('hooks'), troops(1), water(1)] }, { e: [water(1), { k: 'wall' }] })], text: 'Gain Maker Hooks, a troop and 1 water; or gain 1 water and you may remove the Shield Wall.' }),
  imperialBasin: S({ id: 'imperialBasin', name: 'Imperial Basin', icon: 'S', combat: true, maker: true, control: 'imperialBasin', posts: ['imperialBasin'], eff: [sp('harvest1')], text: 'Harvest 1 spice plus bonus spice.' }),
  deepDesert: S({ id: 'deepDesert', name: 'Deep Desert', icon: 'S', cost: { water: 3 }, combat: true, maker: true, posts: ['deepDesert'], eff: [sp('harvest0'), or({ e: [sp('harvested4')] }, { c: { hooks: true, wormAllowed: true }, e: [{ k: 'worm', n: 2 }] })], text: 'Gain the bonus spice. Harvest 4 spice, or with Maker Hooks summon two sandworms.' }),
  habbanyaErg: S({ id: 'habbanyaErg', name: 'Habbanya Erg', icon: 'S', cost: { water: 1 }, combat: true, maker: true, posts: ['habbanyaErg'], eff: [sp('harvest2'), draw(1)], text: 'Harvest 2 spice plus bonus spice, and draw a card.' }),
  haggaBasin: S({ id: 'haggaBasin', name: 'Hagga Basin', icon: 'S', cost: { water: 1 }, combat: true, maker: true, posts: ['haggaBasin'], eff: [sp('harvest0'), or({ e: [sp('harvested2')] }, { c: { hooks: true, wormAllowed: true }, e: [{ k: 'worm', n: 1 }] })], text: 'Gain the bonus spice. Harvest 2 spice, or with Maker Hooks summon a sandworm.' }),
  sardaukar: S({ id: 'sardaukar', name: 'Sardaukar', icon: 'E', track: 'emperor', cost: { spice: 3 }, owner: 'shaddam', posts: [], eff: [intrigue(), troops(4)], text: 'Draw an Intrigue card; your activated Ally recruits four troops.' }),
  vastWealth: S({ id: 'vastWealth', name: 'Vast Wealth', icon: 'E', track: 'emperor', owner: 'shaddam', posts: [], eff: [solari(3)], text: 'Gain 3 Solari.' }),
  hardyWarriors: S({ id: 'hardyWarriors', name: 'Hardy Warriors', icon: 'F', track: 'fremen', cost: { water: 1 }, owner: 'muaddib', combat: true, posts: [], eff: [troops(2)], text: 'Your activated Ally recruits two troops.' }),
  desertMastery: S({ id: 'desertMastery', name: 'Desert Mastery', icon: 'F', track: 'fremen', owner: 'muaddib', combat: true, posts: [], eff: [draw(1), spice(1)], text: 'Draw a card and gain 1 spice.' }),
};
Object.assign(SPECIALS, {
  hooks: { text: 'Gain Maker Hooks' },
  harvest0: { text: 'Gain the bonus spice' },
  harvest1: { text: 'Harvest 1 spice plus the bonus spice' },
  harvest2: { text: 'Harvest 2 spice plus the bonus spice' },
  harvested2: { text: 'Harvest 2 spice' },
  harvested4: { text: 'Harvest 4 spice' },
});
export const SPACE_IDS = Object.keys(SPACES) as SpaceId[];
export const MAKER_SPACES: SpaceId[] = ['deepDesert', 'haggaBasin', 'imperialBasin', 'habbanyaErg'];
export const POST_IDS = Object.keys(POST_NAMES) as PostId[];
export const FACTION_POSTS: PostId[] = ['greatHouses', 'guild', 'bg', 'fringe'];
export const CITY_POSTS: PostId[] = ['carthag', 'refineryArrakeen', 'researchRefinery', 'sietchResearch'];
export const spacesAtPost = (post: PostId): SpaceId[] => SPACE_IDS.filter((id) => SPACES[id].posts.includes(post));

// ---- Cards --------------------------------------------------------------------------
type Partial2 = Partial<Omit<CardDef, 'id' | 'name' | 'icons' | 'factions'>>;
const CARD_LIST: CardDef[] = [];
const card = (id: string, name: string, cost: number, factions: string, icons: string, agent: Eff[], reveal: Eff[], more: Partial2 = {}) => {
  CARD_LIST.push({ id, name, cost, factions: [...factions] as FactionIcon[], icons: [...icons] as AgentIcon[], agent, reveal, ...more });
};
const FOUR = 'EGBF';

// Ally starting deck
card('convincingArgument', 'Convincing Argument', 0, '', '', [], [pers(2)]);
card('dagger', 'Dagger', 0, '', 'L', [], [swords(1)]);
card('diplomacy', 'Diplomacy', 0, '', FOUR, [], [pers(1)]);
card('duneTheDesertPlanet', 'Dune, the Desert Planet', 0, '', 'S', [], [pers(1)]);
card('reconnaissance', 'Reconnaissance', 0, '', 'C', [], [pers(1)]);
card('seekAllies', 'Seek Allies', 0, '', FOUR, [trashSelf], []);
card('signetRing', 'Signet Ring', 0, '', 'LCS', [sp('signet')], [pers(1)]);
// Shaddam's starting deck
card('emperorConvincingArgument', 'Convincing Argument', 0, '', '', [], [pers(2)]);
card('emperorCorrinoMight', 'Corrino Might', 0, 'E', 'L', [], [swords(1), pay({ spice: 3 }, sp('alliesTwoTroops'), trashSelf)]);
card('emperorCriticalShipments', 'Critical Shipments', 0, '', 'S', [sp('critical')], [pers(2)]);
card('emperorDemandResults', 'Demand Results', 0, 'E', 'L', [pay({ solari: 2 }, sp('distribute'), trashSelf)], [swords(1)]);
card('emperorDevastatingAssault', 'Devastating Assault', 0, '', 'S', [troops(1), solari(1)], [pers(1), when({ swordmaster: true }, pay({ solari: 3 }, swords(5)))]);
card('emperorImperialOrnithopter', 'Imperial Ornithopter', 0, 'E', 'C', [], [pers(1), solari(1)]);
card('emperorSignetRing', 'Signet Ring', 0, '', 'LCS', [sp('signet')], [pers(1)]);
card('emperorSeekAllies', 'Seek Allies', 0, '', FOUR, [trashSelf], []);
card('emperorImperialTent', 'Imperial Tent', 0, 'E', FOUR, [sp('throne')], [pers(1)]);
// Muad'Dib's starting deck
card('muadDibCommandRespect', 'Command Respect', 0, '', 'C', [when({ swordmaster: true }, sp('commandRespect'))], [pers(1)]);
card('muadDibConvincingArgument', 'Convincing Argument', 0, '', '', [], [pers(2)]);
card('muadDibDemandAttention', 'Demand Attention', 0, '', FOUR, [sp('demandAttention')], [pers(1)]);
card('muadDibDesertCall', 'Desert Call', 0, '', 'S', [when({ hooks: true, wormAllowed: true }, pay({ water: 1 }, { k: 'worm', n: 1 }, trashSelf))], [pers(1)]);
card('muadDibLimitedLandsraadAccess', 'Limited Landsraad Access', 0, '', 'L', [], [spice(1), swords(1)]);
card('muadDibSeekAllies', 'Seek Allies', 0, '', FOUR, [trashSelf], []);
card('muadDibSignetRing', 'Signet Ring', 0, '', 'LCS', [sp('signet')], [pers(1)]);
card('muadDibThreatenSpiceProduction', 'Threaten Spice Production', 0, '', 'S', [sp('threatenSpice')], [pers(1)]);
card('muadDibUsul', 'Usul', 0, 'F', 'C', [sp('usul')], [pers(2)]);
SPECIALS.commandRespect = { text: 'Trash this card to trade with a teammate', optional: true };
// Reserve
card('prepareTheWay', 'Prepare the Way', 2, 'B', 'LC', [when({ inf: ['B', 2] }, draw(1))], [pers(2)]);
card('theSpiceMustFlow', 'The Spice Must Flow', 9, 'G', '', [], [spice(1)], { acquire: [vp()] });
// Imperium deck
card('unswervingLoyalty', 'Unswerving Loyalty', 1, 'F', '', [], [pers(1), troops(1), bond(sp('bondMove'))], { copies: 2 });
card('spaceTimeFolding', 'Space-time Folding', 1, 'G', 'G', [pay({ discard: 1 }, draw(1)), when({ guildDiscarded: true }, draw(1))], [pers(1)], { copies: 1 });
card('weirdingWoman', 'Weirding Woman', 1, 'B', 'CS', [when({ otherInPlay: 'B' }, sp('returnToHand'))], [pers(1), swords(1)], { copies: 2 });
card('sardaukarSoldier', 'Sardaukar Soldier', 1, 'E', 'C', [], [pers(1), swords(1)], { copies: 1, whenTrashed: [intrigue()] });
card('smugglersHarvester', "Smuggler's Harvester", 1, 'G', 'S', [when({ maker: true }, spice(1))], [pers(1)], { copies: 2 });
card('makerKeeper', 'Maker Keeper', 2, 'BF', 'C', [when({ inf: ['B', 2] }, water(1)), when({ inf: ['F', 2] }, spice(1))], [pers(2)], { copies: 2 });
card('reliableInformant', 'Reliable Informant', 2, 'G', 'G', [{ k: 'spy', on: ['greatHouses', 'bg', 'fringe'], onText: 'an Emperor, Bene Gesserit or Fremen post' }], [pers(1), solari(1)], { copies: 1 });
card('hiddenMissive', 'Hidden Missive', 2, 'B', 'L', [when({ inf: ['B', 2] }, troops(1), draw(1))], [pers(1), swords(1)], { copies: 1 });
card('wheelsWithinWheels', 'Wheels Within Wheels', 2, 'EG', 'Y', [when({ inf: ['E', 2] }, solari(2)), when({ inf: ['G', 2] }, spice(1))], [pers(1), spy], { copies: 1 });
card('fedaykinStilltent', 'Fedaykin Stilltent', 2, 'F', 'S', [when({ maker: true }, troops(1))], [water(1)], { copies: 1 });
card('imperialSpymaster', 'Imperial Spymaster', 2, 'E', 'EY', [when({ recalledSpy: true }, intrigue())], [pers(1), swords(1)], { copies: 1 });
card('spyNetwork', 'Spy Network', 2, 'EG', '', [], [pers(2), swords(1), when({ spiesOut: 2 }, pay({ recallSpies: 1 }, intrigue()))], { copies: 1, acquire: [spy] });
card('desertSurvival', 'Desert Survival', 2, 'F', 'S', [trash], [pers(1), swords(1)], { copies: 2 });
card('undercoverAsset', 'Undercover Asset', 2, 'EG', 'LCS', [], [or({ e: [spy] }, { e: [swords(2)] })], { copies: 1, ignoreInfluence: true });
card('beneGesseritOperative', 'Bene Gesserit Operative', 3, 'B', 'B', [spy], [pers(1), when({ spiesOut: 2 }, pers(2))], { copies: 2 });
card('maulaPistol', 'Maula Pistol', 3, 'F', 'CS', [draw(1)], [pers(1), swords(1)], { copies: 2 });
card('northernWatermaster', 'Northern Watermaster', 3, 'F', 'C', [water(1)], [pers(1), bond(spice(2))], { copies: 1 });
card('covertOperation', 'Covert Operation', 3, '', 'Y', [sp('discardAll')], [spy, spy], { copies: 1 });
card('doubleAgent', 'Double Agent', 3, 'EG', 'LCS', [{ k: 'spy', share: 'space' }], [pers(1), swords(1)], { copies: 2 });
card('guildEnvoy', 'Guild Envoy', 3, 'G', FOUR, [sp('discardOne'), when({ guildDiscarded: true }, draw(2))], [pers(1)], { copies: 1 });
card('rebelSupplier', 'Rebel Supplier', 3, 'F', 'C', [when({ recalledSpy: true }, troops(2))], [spice(1), swords(1)], { copies: 2 });
card('calculusOfPower', 'Calculus of Power', 3, 'E', 'CY', [trash], [pers(2), pay({ trashEmperorInPlay: true }, swords(3))], { copies: 2 });
card('guildSpy', 'Guild Spy', 3, 'G', 'Y', [pay({ discard: 1 }, draw(1)), when({ guildDiscarded: true }, intrigue())], [pers(2), sp('guildSpy')], { copies: 1, acquire: [spy] });
card('dangerousRhetoric', 'Dangerous Rhetoric', 3, '', 'LY', [inf('any'), trashSelf], [pers(1), swords(1)], { copies: 1 });
card('branchingPath', 'Branching Path', 3, 'B', 'BC', [when({ alliance: 'B' }, pay({ trashIntrigue: 1 }, intrigue(), spice(2)))], [pers(2)], { copies: 1 });
card('ecologicalTestingStation', 'Ecological Testing Station', 3, 'F', 'FC', [pay({ water: 2 }, draw(2))], [pers(1), bond(water(1))], { copies: 1 });
card('smugglersHaven', "Smuggler's Haven", 4, 'G', 'GS', [pay({ spice: 4 }, vp())], [pers(1), when({ makerSpied: true }, spice(2))], { copies: 1 });
card('shishakli', 'Shishakli', 4, 'F', 'CS', [sp('trashForDraw')], [swords(2), bond(inf('F'))], { copies: 1 });
SPECIALS.trashForDraw = { text: 'Trash a card: draw a card', optional: true };
card('paracompass', 'Paracompass', 4, '', 'C', [solari(2)], [when({ council: true }, pers(2)), when({ council: true, swordmaster: true }, pers(1))], { copies: 1 });
card('sardaukarCoordination', 'Sardaukar Coordination', 4, 'E', 'EL', [sp('deployRecruits')], [pers(2), sp('perEmperor')], { copies: 2 });
card('truthtrance', 'Truthtrance', 4, 'B', FOUR, [], [pers(1)], { copies: 2 });
card('publicSpectacle', 'Public Spectacle', 4, 'E', 'Y', [when({ recalledSpy: true }, inf('any'))], [pers(1), spy], { copies: 2 });
card('southernElders', 'Southern Elders', 4, 'BF', 'BF', [when({ otherInPlay: 'B' }, troops(2))], [water(1), bond(pers(2))], { copies: 1 });
card('treadInDarkness', 'Tread in Darkness', 4, 'B', 'LCS', [when({ otherInPlay: 'B' }, trash, draw(1))], [pers(2), swords(1)], { copies: 2 });
card('spacingGuildsFavor', "Spacing Guild's Favor", 5, 'G', 'GS', [draw(1)], [pers(2), pay({ spice: 3 }, inf('any'))], { copies: 2, whenDiscarded: [spice(2)] });
card('capturedMentat', 'Captured Mentat', 5, '', 'LS', [pay({ discard: 1 }, intrigue(), draw(1))], [pers(1), pay({ loseInfluence: 1 }, inf('any'))], { copies: 1 });
card('subversiveAdvisor', 'Subversive Advisor', 5, '', 'Y', [when({ factionSpace: true }, sp('subversive'))], [pers(1)], { copies: 1, acquire: [spy] });
card('leadership', 'Leadership', 5, 'F', 'FS', [sp('perWorm')], [pers(2), swords(1), sp('perSwordCard')], { copies: 1 });
card('inHighPlaces', 'In High Places', 5, 'EB', 'EB', [when({ otherInPlay: 'B' }, draw(1), spy)], [pers(2), pay({ recallSpies: 2 }, pers(3))], { copies: 1, acquire: [spy] });
card('strikeFleet', 'Strike Fleet', 5, '', 'Y', [when({ recalledSpy: true }, troops(3))], [pers(1), swords(3)], { copies: 1, acquire: [spy] });
card('treacherousManeuver', 'Treacherous Maneuver', 5, 'E', FOUR, [sp('treacherous')], [pers(1), intrigue()], { copies: 1 });
card('chaniCleverTactician', 'Chani, Clever Tactician', 5, 'F', 'FCS', [when({ units: 3 }, intrigue())], [pay({ retreat: 2 }, swords(4)), bond(pers(2))], { copies: 1 });
card('junctionHeadquarters', 'Junction Headquarters', 6, 'G', 'LCS', [when({ alliance: 'G' }, pay({ trashIntrigue: 1, spice: 2 }, vp()))], [pers(1), water(1), troops(1)], { copies: 1 });
card('corrinthCity', 'Corrinth City', 6, 'E', 'EL', [pay({ discard: 2, solari: 5 }, vp())], [or({ e: [solari(5)] }, { cost: { solari: 5 }, c: { noCouncil: true }, e: [sp('takeCouncil')] })], { copies: 1 });
card('stilgarTheDevoted', 'Stilgar, the Devoted', 6, 'F', 'FCS', [troops(2)], [sp('perFremen')], { copies: 1 });
card('desertPower', 'Desert Power', 6, 'F', 'S', [when({ maker: true }, spice(2))], [or({ e: [pers(2)] }, { c: { hooks: true, wormAllowed: true }, cost: { water: 1 }, e: [{ k: 'worm', n: 1 }] })], { copies: 1 });
card('priceIsNoObject', 'Price Is No Object', 6, 'EB', 'EB', [sp('acquireSolari')], [pers(2), solari(2)], { copies: 1, acquire: [solari(2)] });
card('longLiveTheFighters', 'Long Live the Fighters', 7, 'F', 'FC', [sp('topThree')], [pers(2), swords(3)], { copies: 1 });
card('overthrow', 'Overthrow', 8, '', FOUR, [sp('overthrow')], [pers(2), swords(2), troops(1)], { copies: 1, acquire: [intrigue()] });
card('steersman', 'Steersman', 8, 'G', 'GLCS', [draw(1), { k: 'recallAgent' }], [pers(2), spice(2)], { copies: 1, acquire: [inf('G')] });
// CHOAM module
card('cargoRunner', 'Cargo Runner', 3, 'G', 'LCS', [when({ contracts: 2 }, draw(1)), when({ contracts: 4 }, draw(1))], [pers(1)], { copies: 1, choam: true });
card('deliveryAgreement', 'Delivery Agreement', 5, 'G', 'C', [pay({ discard: 1 }, contract)], [or({ e: [spice(1)] }, { c: { contracts: 4 }, e: [trashSelf, vp()] })], { copies: 1, choam: true });
card('priorityContracts', 'Priority Contracts', 6, 'G', 'LS', [contract], [or({ e: [spice(2)] }, { c: { contracts: 4 }, e: [trashSelf, vp()] })], { copies: 1, choam: true });
card('interstellarTrade', 'Interstellar Trade', 7, 'G', 'LCS', [inf('any')], [sp('perContract')], { copies: 1, choam: true, acquire: [contract] });

export const CARDS: Record<string, CardDef> = Object.fromEntries(CARD_LIST.map((c) => [c.id, c]));
export const IMPERIUM_DECK: string[] = CARD_LIST.flatMap((c) => Array<string>(c.copies ?? 0).fill(c.id));
export const ALLY_DECK = ['convincingArgument', 'convincingArgument', 'dagger', 'dagger', 'diplomacy', 'duneTheDesertPlanet', 'duneTheDesertPlanet', 'reconnaissance', 'seekAllies', 'signetRing'];
export const SHADDAM_DECK = ['emperorConvincingArgument', 'emperorCorrinoMight', 'emperorCriticalShipments', 'emperorDemandResults', 'emperorDevastatingAssault', 'emperorImperialOrnithopter', 'emperorImperialOrnithopter', 'emperorSignetRing', 'emperorSeekAllies', 'emperorImperialTent'];
export const MUADDIB_DECK = ['muadDibCommandRespect', 'muadDibConvincingArgument', 'muadDibDemandAttention', 'muadDibDesertCall', 'muadDibLimitedLandsraadAccess', 'muadDibLimitedLandsraadAccess', 'muadDibSeekAllies', 'muadDibSignetRing', 'muadDibThreatenSpiceProduction', 'muadDibUsul'];

// ---- Intrigue cards -----------------------------------------------------------------
const INTRIGUE_LIST: IntrigueDef[] = [];
const intr = (id: string, name: string, use: Pick<IntrigueDef, 'plot' | 'combat' | 'endgame'>, copies = 1, choam = false) => {
  INTRIGUE_LIST.push({ id, name, copies, ...(choam ? { choam } : {}), ...use });
};
intr('sietchRitual', 'Sietch Ritual', { plot: [pay({ discard: 1 }, { k: 'influencePick', of: ['B', 'F'], count: 1 })] });
intr('mercenaries', 'Mercenaries', { plot: [pay({ solari: 3 }, intrigue(), troops(2))] });
intr('councilorsAmbition', "Councilor's Ambition", { plot: [when({ council: true }, water(2))] });
intr('strategicStockpiling', 'Strategic Stockpiling', { plot: [pay({ spice: 5 }, vp()), when({ inf: ['F', 3] }, pay({ water: 3 }, vp()))] });
intr('detonation', 'Detonation', { plot: [or({ e: [{ k: 'wall' }] }, { e: [sp('garrison4')] })] }, 2);
intr('departForArrakis', 'Depart for Arrakis', { plot: [pay({ spice: 2 }, troops(3)), when({ inf: ['G', 3] }, draw(1))] });
intr('cunning', 'Cunning', { plot: [or({ e: [draw(1)] }, { cost: { spice: 1 }, e: [draw(1), trash] })] });
intr('opportunism', 'Opportunism', { plot: [pay({ loseInfluence: 2, solari: 2 }, vp())] });
intr('changeAllegiances', 'Change Allegiances', { plot: [pay({ loseInfluence: 1 }, inf('any')), pay({ spice: 3 }, inf('any'))] });
intr('specialMission', 'Special Mission', { plot: [or({ e: [{ k: 'spy', on: CITY_POSTS, onText: 'a City post' }] }, { cost: { recallSpies: 1 }, e: [{ k: 'wall' }, spice(2)] })] }, 2);
intr('unexpectedAllies', 'Unexpected Allies', { plot: [pay({ water: 2 }, { k: 'wall' }, { k: 'worm', n: 1 })] });
intr('callToArms', 'Call to Arms', { plot: [sp('callToArms')] });
intr('buyAccess', 'Buy Access', { plot: [pay({ solari: 5 }, { k: 'influencePick', of: ['E', 'G', 'B', 'F'], count: 2 })] });
intr('imperiumPolitics', 'Imperium Politics', { plot: [pay({ solari: 1 }, { k: 'influencePick', of: ['E', 'G'], count: 1 })] });
intr('shaddamsFavor', "Shaddam's Favor", { plot: [troops(1), when({ inf: ['E', 3] }, solari(3))] });
intr('intelligenceReport', 'Intelligence Report', { plot: [draw(1), when({ spiesOut: 2 }, draw(1))] });
intr('manipulate', 'Manipulate', { plot: [sp('manipulate')] });
intr('distraction', 'Distraction', { plot: [{ k: 'spy', share: 'any' }] }, 2);
intr('marketOpportunity', 'Market Opportunity', { plot: [or({ cost: { spice: 2 }, e: [solari(5)] }, { cost: { solari: 5 }, e: [spice(5)] })] });
intr('inspireAwe', 'Inspire Awe', { plot: [sp('acquire3hand')] });
intr('leverage', 'Leverage', { plot: [when({ spiceGained: true }, contract, solari(1))] }, 1, true);
intr('contingencyPlan', 'Contingency Plan', { plot: [solari(2)], combat: [swords(3)] }, 3);
intr('backedByChoam', 'Backed by CHOAM', { plot: [pay({ loseInfluence: 1 }, solari(4))], combat: [when({ contracts: 2 }, swords(4))] }, 1, true);
intr('desertMouse', 'Desert Mouse', { plot: [spice(1)], endgame: [sp('flipMouse')] });
intr('ornithopter', 'Ornithopter', { plot: [spice(1)], endgame: [sp('flipOrnithopter')] });
intr('crysknife', 'Crysknife', { plot: [spice(1)], endgame: [sp('flipCrysknife')] });
intr('goToGround', 'Go to Ground', { combat: [pay({ retreatUpTo: 2 }, spy)] });
intr('findWeakness', 'Find Weakness', { combat: [swords(2), pay({ recallSpies: 1 }, swords(3))] });
intr('spiceIsPower', 'Spice Is Power', { combat: [or({ cost: { retreat: 3 }, e: [spice(3)] }, { cost: { spice: 3 }, e: [swords(6)] })] });
intr('devour', 'Devour', { combat: [swords(2), when({ worm: true }, swords(2), trash)] });
intr('impress', 'Impress', { combat: [swords(2), sp('acquire3')] });
intr('springTheTrap', 'Spring the Trap', { combat: [pay({ recallSpies: 2 }, swords(7))] });
intr('weirdingCombat', 'Weirding Combat', { combat: [swords(3), when({ inf: ['B', 3] }, swords(2))] });
intr('tacticalOption', 'Tactical Option', { combat: [or({ e: [swords(2)] }, { e: [sp('retreatAny')] })] });
intr('questionableMethods', 'Questionable Methods', { combat: [swords(1), pay({ loseInfluence: 1 }, swords(4))] });
intr('reachAgreement', 'Reach Agreement', { combat: [pay({ retreatUpTo: 2 }, contract)] }, 1, true);
intr('shadowAlliance', 'Shadow Alliance', { endgame: [sp('shadowAlliance')] });
intr('secureSpiceTrade', 'Secure Spice Trade', { endgame: [sp('spiceTrade')] });
intr('choamProfits', 'CHOAM Profits', { endgame: [when({ contracts: 4 }, vp())] }, 1, true);
export const INTRIGUES: Record<string, IntrigueDef> = Object.fromEntries(INTRIGUE_LIST.map((c) => [c.id, c]));
export const INTRIGUE_DECK: string[] = INTRIGUE_LIST.flatMap((c) => Array<string>(c.copies).fill(c.id));

// ---- Conflicts ----------------------------------------------------------------------
const conflict = (id: string, name: string, level: 2 | 3, icon: ConflictDef['icon'], at: ConflictDef['at'], first: Eff[], second: Eff[], third: Eff[]): ConflictDef =>
  ({ id, name, level, icon, ...(at ? { at } : {}), first, second, third });
const ctl = (at: NonNullable<ConflictDef['at']>): Eff => ({ k: 'control', at });
const CONFLICT_LIST: ConflictDef[] = [
  conflict('choamSecurity', 'CHOAM Security', 2, 'crysknife', undefined, [inf('G'), contract, troops(1)], [water(1), solari(2), troops(2)], [intrigue(), troops(1)]),
  conflict('spiceFreighters', 'Spice Freighters', 2, 'crysknife', undefined, [inf('any'), pay({ spice: 3 }, vp())], [water(1), spice(1), troops(1)], [spice(1), troops(1)]),
  conflict('siegeOfArrakeen', 'Siege of Arrakeen', 2, 'ornithopter', 'arrakeen', [ctl('arrakeen'), solari(2), troops(2)], [solari(4), troops(1)], [solari(3)]),
  conflict('seizeSpiceRefinery', 'Seize Spice Refinery', 2, 'crysknife', 'spiceRefinery', [ctl('spiceRefinery'), spy, spice(2)], [intrigue(), spice(1), troops(1)], [spice(2)]),
  conflict('testOfLoyalty', 'Test of Loyalty', 2, 'ornithopter', undefined, [inf('E'), spy, solari(2)], [solari(4), troops(1)], [solari(3)]),
  conflict('shadowContest', 'Shadow Contest', 2, 'ornithopter', undefined, [inf('B'), intrigue()], [intrigue(), spice(1), troops(1)], [spice(1), troops(1)]),
  conflict('secureImperialBasin', 'Secure Imperial Basin', 2, 'mouse', 'imperialBasin', [ctl('imperialBasin'), spice(2), troops(1)], [water(2), troops(1)], [water(1), troops(1)]),
  conflict('protectTheSietches', 'Protect the Sietches', 2, 'mouse', undefined, [inf('F'), water(1), troops(1)], [spice(3), troops(1)], [spice(2)]),
  conflict('tradeDispute', 'Trade Dispute', 2, 'mouse', undefined, [contract, water(1), trash], [water(1), spice(1), trash], [water(1), troops(1)]),
  conflict('propaganda', 'Propaganda', 3, 'wild', undefined, [{ k: 'influencePick', of: ['E', 'G', 'B', 'F'], count: 2 }], [intrigue(), spice(3)], [spice(3)]),
  conflict('battleForImperialBasin', 'Battle for Imperial Basin', 3, 'ornithopter', 'imperialBasin', [vp(), ctl('imperialBasin'), pay({ spice: 4 }, vp())], [spice(5)], [spice(3)]),
  conflict('battleForArrakeen', 'Battle for Arrakeen', 3, 'crysknife', 'arrakeen', [vp(), ctl('arrakeen'), pay({ recallSpies: 2 }, vp())], [intrigue(), spice(1), solari(3)], [spice(2), solari(2)]),
  conflict('battleForSpiceRefinery', 'Battle for Spice Refinery', 3, 'mouse', 'spiceRefinery', [vp(), ctl('spiceRefinery'), pay({ solari: 6 }, vp())], [intrigue(), spice(3)], [spice(3)]),
];
export const CONFLICTS: Record<string, ConflictDef> = Object.fromEntries(CONFLICT_LIST.map((c) => [c.id, c]));

export const OBJECTIVES: Record<string, { name: string; icon: 'mouse' | 'crysknife' }> = {
  desertMouse: { name: 'Desert Mouse (First Player)', icon: 'mouse' },
  desertMouse4to6p: { name: 'Desert Mouse (4/6P)', icon: 'mouse' },
  crysknife: { name: 'Crysknife', icon: 'crysknife' },
  crysknife4to6p: { name: 'Crysknife (4/6P)', icon: 'crysknife' },
};
/** The pictures in the corner of prize cards. Two of a kind make a pair. */
export const BATTLE_ICON_NAMES: Record<BattleIcon, string> = { crysknife: 'Knife', mouse: 'Mouse', ornithopter: 'Flyer', wild: 'Wild' };

// ---- Contracts ----------------------------------------------------------------------
const con = (id: string, name: string, how: Partial<ContractDef>, reward: Eff[], copies = 1): ContractDef => ({ id, name, image: id, copies, reward, ...how });
const CONTRACT_LIST: ContractDef[] = [
  con('spiceRefineryWater', 'Spice Refinery', { space: 'spiceRefinery' }, [water(1)]),
  con('spiceRefineryCard', 'Spice Refinery', { space: 'spiceRefinery' }, [draw(2)]),
  con('researchStationSpy', 'Research Station', { space: 'researchStation' }, [solari(2), spy]),
  con('researchStationSolari', 'Research Station', { space: 'researchStation' }, [solari(3)]),
  con('arrakeenSpy', 'Arrakeen', { space: 'arrakeen' }, [troops(1), spy]),
  con('arrakeenWater', 'Arrakeen', { space: 'arrakeen' }, [water(1)]),
  con('espionage', 'Espionage', { space: 'espionage' }, [solari(3)], 2),
  con('highCouncilSolari', 'High Council', { space: 'highCouncil' }, [solari(3)]),
  con('highCouncilInfluence', 'High Council', { space: 'highCouncil' }, [inf('B')]),
  con('immediate', 'Immediate', { immediate: true }, [solari(2)]),
  con('heighlinerTroop', 'Heighliner', { space: 'heighliner' }, [troops(2)]),
  con('heighlinerWater', 'Heighliner', { space: 'heighliner' }, [water(2)]),
  con('deliverSupplies', 'Deliver Supplies', { space: 'deliverSupplies' }, [solari(3)]),
  con('acquire', 'Buy The Spice Must Flow', { acquire: true }, [inf('G'), solari(3)]),
  con('harvest', 'Harvest 3 or more spice', { harvest: 3 }, [solari(3)], 2),
  con('harvestMore', 'Harvest 4 or more spice', { harvest: 4 }, [solari(4)]),
  con('sardaukarRecall', 'Sardaukar', { space: 'sardaukar' }, [{ k: 'recallAgent' }]),
  con('sardaukarCard', 'Sardaukar', { space: 'sardaukar' }, [draw(2)]),
];
export const CONTRACTS: Record<string, ContractDef> = Object.fromEntries(CONTRACT_LIST.map((c) => [c.id, c]));
export const CONTRACT_DECK: string[] = CONTRACT_LIST.filter((c) => c.space !== 'sardaukar').flatMap((c) => Array<string>(c.copies).fill(c.id));

// ---- Leaders ------------------------------------------------------------------------
const leader = (id: LeaderId, name: string, house: string, side: Team | 'either', abilityName: string, ability: string, signetName: string, signetText: string): LeaderDef =>
  ({ id, name, house, side, abilityName, ability, signetName, signetText });
export const LEADERS: Record<LeaderId, LeaderDef> = {
  muaddib: leader('muaddib', "Muad'Dib", 'House Atreides', 'muaddib', 'Unpredictable Foe', 'When you reveal with a sandworm in the fight, draw an Intrigue card.', 'Lead the Way', 'Draw a card.'),
  shaddam: leader('shaddam', 'Shaddam Corrino IV', 'House Corrino', 'shaddam', 'Sardaukar Commander', 'Two Sardaukar contracts are set aside. Only you can take them.', 'Emperor of the Known Universe', 'No troops go into the fight this turn. Gain 1 Solari and a troop, or pay 3 Solari for 1 Influence with any Faction.'),
  staban: leader('staban', 'Staban Tuek', '', 'muaddib', 'Limited Allies · Smuggle Spice', 'You start without the card Diplomacy. When somebody else sends an Agent to a Maker space that your Spy watches, gain 1 spice.', 'Unseen Network', 'Place a Spy. On a Landsraad post you may pay 1 spice for 3 Solari; on a Faction post you may pay 2 Solari for an Intrigue card.'),
  amber: leader('amber', 'Lady Amber Metulli', 'House Metulli', 'either', 'Desert Scouts', 'When you reveal, you may pull one of your troops back from the fight.', 'Fill Coffers', 'Gain 1 Solari. With an Alliance also 1 spice.'),
  gurney: leader('gurney', 'Gurney Halleck', 'House Atreides', 'muaddib', 'Always Smiling', 'When you reveal with 10 or more strength in the fight, you get 1 more persuasion.', 'Warmaster', 'Recruit a troop.'),
  margot: leader('margot', 'Lady Margot Fenring', 'House Fenring', 'shaddam', 'Loyalty', 'When you reach 2 Influence with the Bene Gesserit, gain 2 spice.', 'Arrakis Informant', 'Place a Spy on a City post.'),
  irulan: leader('irulan', 'Princess Irulan', 'House Corrino', 'shaddam', 'Imperial Birthright', 'When you reach 2 Influence with the Great Houses, draw an Intrigue card.', "Chronicler's Insight", 'Get a card that costs 1 into your hand, or trash a card from your hand (gain 2 spice if it costs 1 or more).'),
  feyd: leader('feyd', 'Feyd-Rautha Harkonnen', 'House Harkonnen', 'shaddam', 'Devious Strength', 'When you reveal, you may take back a Spy for 2 swords.', 'Personal Training', 'Move one step on your Training track and gain what it shows.'),
  jessica: leader('jessica', 'Lady Jessica', 'House Atreides', 'muaddib', 'Other Memories', 'When you send an Agent to a Bene Gesserit space, you may draw a card for each of your memories. Then this leader turns over.', 'Spice Agony', 'Pay 1 spice: draw an Intrigue card, and a troop from your supply becomes a memory.'),
};
export const REVEREND_MOTHER = {
  name: 'Reverend Mother Jessica',
  abilityName: 'Reverend Mother',
  ability: 'When you send an Agent to a Bene Gesserit or Fremen space, you may pay 1 water to get what the space gives once more.',
  signetName: 'Water of Life',
  signetText: 'Pay 1 spice: gain 1 water.',
};
export const ALLY_LEADERS: AllyLeaderId[] = ['gurney', 'jessica', 'staban', 'amber', 'feyd', 'margot', 'irulan'];

/** Feyd's Training track. Each entry lists where the token may go next and what it earns there. */
export const FEYD_TRACK: { next: number[]; text: string; reward: Eff[] }[] = [
  { next: [1, 2], text: 'Start', reward: [] },
  { next: [3], text: 'Pay 1 Solari to trash a card', reward: [pay({ solari: 1 }, trash)] },
  { next: [3], text: 'Place a Spy', reward: [spy] },
  { next: [4, 5], text: 'Trash a card', reward: [trash] },
  { next: [7], text: 'Trash a card', reward: [trash] },
  { next: [6], text: 'Place a Spy', reward: [spy] },
  { next: [7], text: 'Gain 2 spice', reward: [spice(2)] },
  { next: [], text: 'A troop and a Spy', reward: [troops(1), spy] },
];

// ---- Plain-language text ------------------------------------------------------------
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export function costText(c: Cost): string {
  const out: string[] = [];
  if (c.solari) out.push(`${c.solari} Solari`);
  if (c.spice) out.push(`${c.spice} spice`);
  if (c.water) out.push(`${c.water} water`);
  if (c.discard) out.push(`discard ${plural(c.discard, 'card')}`);
  if (c.trashIntrigue) out.push('trash an Intrigue card');
  if (c.loseInfluence) out.push(`lose ${c.loseInfluence} Influence`);
  if (c.recallSpies) out.push(`take back ${plural(c.recallSpies, 'Spy', 'Spies')}`);
  if (c.retreat) out.push(`pull back ${plural(c.retreat, 'troop')}`);
  if (c.retreatUpTo) out.push('pull back 1 or 2 troops');
  if (c.trashEmperorInPlay) out.push('trash another Emperor card you have in play');
  if (c.trashEmperorFromHand) out.push('trash an Emperor card from your hand');
  return out.join(' and ');
}
const small = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const big = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** Only money is paid: "Pay 2 Solari", but "Take back 1 Spy". */
export const payText = (c: Cost): string => (c.solari || c.spice || c.water ? `Pay ${costText(c)}` : big(costText(c)));
export function condText(c: Cond): string {
  const out: string[] = [];
  if (c.inf) out.push(`${c.inf[1]} ${ICON_NAMES[c.inf[0]]} Influence`);
  if (c.alliance) out.push(`the ${ICON_NAMES[c.alliance]} Alliance`);
  if (c.anyAlliance) out.push('an Alliance');
  if (c.bond) out.push('another Fremen card in play');
  if (c.otherInPlay) out.push(`another ${ICON_NAMES[c.otherInPlay]} card in play`);
  if (c.maker) out.push('an Agent sent to a Maker space this turn');
  if (c.factionSpace) out.push('an Agent sent to a Faction space');
  if (c.recalledSpy) out.push('a Spy taken back this turn');
  if (c.spiesOut) out.push(`${c.spiesOut} Spies on the board`);
  if (c.council) out.push('a High Council seat');
  if (c.noCouncil) out.push('no High Council seat yet');
  if (c.swordmaster) out.push('a Swordmaster Bonus token');
  if (c.contracts) out.push(`${c.contracts} completed contracts`);
  if (c.units) out.push(`${c.units} troops or sandworms in the fight`);
  if (c.worm) out.push('a sandworm in the fight');
  if (c.makerSpied) out.push('a Spy on a Maker space');
  if (c.spiceGained) out.push('spice gained this turn');
  if (c.guildDiscarded) out.push('a Spacing Guild card discarded');
  if (c.strength) out.push(`${c.strength} strength in the fight`);
  if (c.hooks) out.push('Maker Hooks');
  if (c.wormAllowed) out.push('a fight that the Shield Wall does not protect');
  return out.join(' and ');
}
export function effText(e: Eff): string {
  switch (e.k) {
    case 'gain': {
      const parts = [e.solari && `${e.solari} Solari`, e.spice && `${e.spice} spice`, e.water && `${e.water} water`].filter(Boolean);
      return `Gain ${parts.join(' and ')}`;
    }
    case 'troops': return `Recruit ${plural(e.n, 'troop')}`;
    case 'draw': return `Draw ${plural(e.n, 'card')}`;
    case 'intrigue': return `Draw ${plural(e.n, 'Intrigue card')}`;
    case 'vp': return `Gain ${plural(e.n, 'point')}`;
    case 'persuasion': return `${e.n} persuasion`;
    case 'swords': return plural(e.n, 'sword');
    case 'influence': return `Gain ${e.n ?? 1} Influence with ${e.f === 'any' ? 'any Faction' : `the ${TRACK_NAMES[TRACK_OF[e.f]]}`}`;
    case 'influencePick': return e.count === 1
      ? `Gain 1 Influence with ${e.of.map((f) => ICON_NAMES[f]).join(' or ')}`
      : `Gain 1 Influence with ${e.count} different Factions`;
    case 'spy': return `Place a Spy${e.onText ? ` on ${e.onText}` : ''}${e.share === 'space' ? ' on the space you just used, sharing the post if needed' : e.share ? ', sharing a post if you like' : ''}`;
    case 'trash': return 'You may trash a card';
    case 'trashSelf': return 'Trash this card';
    case 'contract': return 'Take a contract';
    case 'reinforce': return 'Reinforce: three troops between your team’s Allies';
    case 'trade': return 'Trade with a teammate';
    case 'recallAgent': return 'Take back one of your other Agents';
    case 'worm': return `Summon ${plural(e.n, 'sandworm')}`;
    case 'wall': return 'You may remove the Shield Wall';
    case 'control': return `Take control of ${SPACES[e.at].name}`;
    case 'if': return `With ${condText(e.c)}: ${small(effsText(e.e))}`;
    case 'pay': return `${payText(e.cost)}: ${small(effsText(e.e))}`;
    case 'or': return big(e.o.map((o) => [o.c && `with ${condText(o.c)}`, o.cost && small(payText(o.cost)), small(effsText(o.e))].filter(Boolean).join(': ')).join(', or '));
    case 'sp': return SPECIALS[e.id]?.text ?? e.id;
  }
}
/** "Gain 2 spice and recruit 1 troop". Parts with a condition, a price or a choice stay sentences of their own. */
export function effsText(list: Eff[]): string {
  const out: string[] = [];
  let easy: string[] = [];
  const flush = () => {
    if (easy.length) out.push(easy.slice(0, -1).join(', ') + (easy.length < 2 ? '' : easy.some((t) => t.includes(' and ')) ? ', and ' : ' and ') + easy[easy.length - 1]);
    easy = [];
  };
  const together = list.reduce<Eff[]>((all, e) => {
    const last = all[all.length - 1];
    if (e.k === 'gain' && last?.k === 'gain') {
      all[all.length - 1] = { k: 'gain', solari: (last.solari ?? 0) + (e.solari ?? 0), spice: (last.spice ?? 0) + (e.spice ?? 0), water: (last.water ?? 0) + (e.water ?? 0) };
    } else all.push(e);
    return all;
  }, []);
  for (const e of together) {
    let t = effText(e);
    // What comes with a condition, and without a price, is a bonus on top of what the line gives anyway.
    if (e.k === 'if' && (out.length || easy.length) && t.split(': ').length === 2) t = t.replace(/: (?!you may)/, ': also ');
    if (/[:.]|, or /.test(t)) {
      flush();
      out.push(t);
    } else easy.push(easy.length ? small(t) : t);
  }
  flush();
  return out.join('. ');
}
export interface TextLine { when: string; text: string }
const asText = (lines: TextLine[]) => lines.map((l) => `${l.when}: ${small(l.text)}.`).join(' ');

/** What a card does, one line for each moment it matters. */
export function cardLines(id: string): TextLine[] {
  const c = CARDS[id];
  if (!c) return [];
  const spaces = c.icons.filter((i) => i !== 'Y').map((i) => ICON_NAMES[i]);
  const where = [spaces.length ? `${spaces.join(', ')} spaces` : '', c.icons.includes('Y') ? 'any space your Spy watches' : ''].filter(Boolean).join(', or ');
  const line = (when: string, list?: Eff[]) => (list?.length ? [{ when, text: effsText(list) }] : []);
  return [
    { when: 'Sends an Agent to', text: where || 'no space. Keep it for the reveal' },
    ...(c.ignoreInfluence ? [{ when: 'When you send it', text: 'You need no Influence to enter a space' }] : []),
    ...line('When you send it', c.agent),
    ...line('When you reveal it', c.reveal),
    ...line('When you get it', c.acquire),
    ...line('When you discard it', c.whenDiscarded),
    ...line('When you trash it', c.whenTrashed),
  ];
}
export const cardText = (id: string): string => asText(cardLines(id));

/** An Intrigue card. With `how` only the part that counts at that moment. */
export function intrigueLines(id: string, how?: 'plot' | 'combat' | 'endgame'): TextLine[] {
  const c = INTRIGUES[id];
  const all = [['plot', 'Plot, in your turn'], ['combat', 'Combat, in the fight'], ['endgame', 'Endgame, after the last round']] as const;
  return all.flatMap(([k, when]) => (c?.[k] && (!how || how === k) ? [{ when, text: effsText(c[k]!) }] : []));
}
export const intrigueText = (id: string, how?: 'plot' | 'combat' | 'endgame'): string =>
  (how ? intrigueLines(id, how).map((l) => `${l.text}.`).join(' ') : asText(intrigueLines(id)));

/** What a contract asks for, and what it gives. */
export function contractText(id: string): string {
  const c = CONTRACTS[id];
  if (!c) return '';
  if (c.immediate) return `${effsText(c.reward)} at once.`;
  const task = c.space ? `Send an Agent to ${SPACES[c.space].name}` : c.harvest ? `Harvest ${c.harvest} or more spice in one turn` : 'Get the card The Spice Must Flow';
  return `${task}, then ${small(effsText(c.reward))}.`;
}
