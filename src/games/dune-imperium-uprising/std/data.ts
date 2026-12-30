/**
 * Printed content of the 1–4 player game that differs from the six-player game: the standard
 * side of the board, the Conflict I cards, the 1–3 player Objective and two leader texts.
 * Imperium, Intrigue, contract and Conflict II/III cards are the same printed cards as in the
 * six-player game, so they are imported from ../six/data.ts rather than copied.
 *
 * Sources: Uprising rulebook and Board Space Guide (rules supplements PDF), the standard board,
 * Conflict I and Objective card scans from the Dune Uprising TTS mod (Chatanga/DuneImmorality),
 * and the official FAQ of 2025-01-13.
 */
import {
  CARDS, CONFLICTS as SIX_CONFLICTS, CONTRACTS, CONTRACT_DECK, IMPERIUM_DECK, INTRIGUES, INTRIGUE_DECK,
  LEADERS as SIX_LEADERS, OBJECTIVES as SIX_OBJECTIVES, cardLines as sixCardLines, condText as sixCondText, contractText as sixContractText,
  costText, effsText as sixEffsText, intrigueLines as sixIntrigueLines, payText as sixPayText, type TextLine,
} from '../six/data';
import type { BattleIcon, Cond, ConflictDef, Cost, Eff, FactionIcon, LeaderDef, LeaderId, PostId } from '../six/types';
import type { StdSpaceDef, StdSpaceId } from './types';

export { CARDS, CONTRACTS, INTRIGUES, costText };

const spice = (n: number): Eff => ({ k: 'gain', spice: n });
const solari = (n: number): Eff => ({ k: 'gain', solari: n });
const water = (n: number): Eff => ({ k: 'gain', water: n });
const troops = (n: number): Eff => ({ k: 'troops', n });
const draw = (n: number): Eff => ({ k: 'draw', n });
const intrigue = (n = 1): Eff => ({ k: 'intrigue', n });
const sp = (id: string): Eff => ({ k: 'sp', id });

export const FACTIONS: FactionIcon[] = ['E', 'G', 'B', 'F'];
export const FACTION_NAMES: Record<FactionIcon, string> = { E: 'Emperor', G: 'Spacing Guild', B: 'Bene Gesserit', F: 'Fremen' };
/** The bonus printed on the 4 space of each Influence track. */
export const FOUR_BONUS: Record<FactionIcon, { eff: Eff; text: string }> = {
  E: { eff: { k: 'spy' }, text: 'Place a Spy' },
  G: { eff: solari(3), text: 'Gain 3 Solari' },
  B: { eff: intrigue(), text: 'Draw an Intrigue card' },
  F: { eff: water(1), text: 'Gain 1 water' },
};

// ---- Board --------------------------------------------------------------------------
/** The 13 observation posts of the standard board. Ids match the six-player posts with the same spaces. */
export const POST_NAMES: Partial<Record<PostId, string>> = {
  greatHouses: 'Emperor', guild: 'Spacing Guild', bg: 'Bene Gesserit', fringe: 'Fremen',
  landsraad1: 'High Council', landsraad2: 'Assembly Hall', choam: 'CHOAM',
  sietchResearch: 'Sietch Tabr and Research Station', researchRefinery: 'Research Station and Spice Refinery',
  refineryArrakeen: 'Spice Refinery and Arrakeen', deepDesert: 'Deep Desert', haggaBasin: 'Hagga Basin', imperialBasin: 'Imperial Basin',
};
export const POST_IDS = Object.keys(POST_NAMES) as PostId[];
export const FACTION_POSTS: PostId[] = ['greatHouses', 'guild', 'bg', 'fringe'];
export const LANDSRAAD_POSTS: PostId[] = ['landsraad1', 'landsraad2'];
export const CITY_POSTS: PostId[] = ['sietchResearch', 'researchRefinery', 'refineryArrakeen'];
export const POST_FACTION: Partial<Record<PostId, FactionIcon>> = { greatHouses: 'E', guild: 'G', bg: 'B', fringe: 'F' };

const S = (d: StdSpaceDef): StdSpaceDef => d;
export const SPACES: Record<StdSpaceId, StdSpaceDef> = {
  sardaukar: S({ id: 'sardaukar', name: 'Sardaukar', icon: 'E', faction: 'E', cost: { spice: 4 }, posts: ['greatHouses'], eff: [intrigue(), troops(4)], text: 'Draw an Intrigue card and recruit four troops.' }),
  dutifulService: S({ id: 'dutifulService', name: 'Dutiful Service', icon: 'E', faction: 'E', posts: ['greatHouses'], eff: [{ k: 'contract' }], text: 'Take a contract. If none are left, gain 2 Solari.' }),
  heighliner: S({ id: 'heighliner', name: 'Heighliner', icon: 'G', faction: 'G', cost: { spice: 5 }, combat: true, posts: ['guild'], eff: [troops(5)], text: 'Recruit five troops.' }),
  deliverSupplies: S({ id: 'deliverSupplies', name: 'Deliver Supplies', icon: 'G', faction: 'G', posts: ['guild'], eff: [water(1)], text: 'Gain 1 water.' }),
  espionage: S({ id: 'espionage', name: 'Espionage', icon: 'B', faction: 'B', cost: { spice: 1 }, posts: ['bg'], eff: [draw(1), { k: 'spy' }], text: 'Draw a card and place a Spy.' }),
  secrets: S({ id: 'secrets', name: 'Secrets', icon: 'B', faction: 'B', posts: ['bg'], eff: [intrigue(), sp('secrets')], text: 'Draw an Intrigue card. Each opponent with four or more Intrigue cards gives you one at random.' }),
  desertTactics: S({ id: 'desertTactics', name: 'Desert Tactics', icon: 'F', faction: 'F', cost: { water: 1 }, combat: true, posts: ['fringe'], eff: [troops(1), { k: 'trash' }], text: 'Recruit a troop and trash a card.' }),
  fremkit: S({ id: 'fremkit', name: 'Fremkit', icon: 'F', faction: 'F', combat: true, posts: ['fringe'], eff: [draw(1)], text: 'Draw a card.' }),
  highCouncil: S({ id: 'highCouncil', name: 'High Council', icon: 'L', cost: { solari: 5 }, posts: ['landsraad1'], eff: [sp('council')], text: 'First visit: take a seat, worth 2 persuasion in every Reveal turn. Later visits: 2 spice, an Intrigue card and three troops.' }),
  imperialPrivilege: S({ id: 'imperialPrivilege', name: 'Imperial Privilege', icon: 'L', cost: { solari: 3 }, need: ['E', 2], posts: ['landsraad1'], eff: [sp('intrigueSwap'), { k: 'recallAgent' }, draw(1)], text: 'You may swap an Intrigue card for a new one. Take back one of your other Agents and draw a card.' }),
  swordmaster: S({ id: 'swordmaster', name: 'Swordmaster', icon: 'L', cost: { solari: 8 }, posts: ['landsraad1'], eff: [sp('swordmaster')], text: 'Once per game: gain your Swordmaster, a third Agent for the rest of the game (this round too). Costs 6 Solari once any player has one.' }),
  assemblyHall: S({ id: 'assemblyHall', name: 'Assembly Hall', icon: 'L', posts: ['landsraad2'], eff: [intrigue(), sp('assembly')], text: 'Draw an Intrigue card. Your Reveal turn has 1 more persuasion while your Agent is here.' }),
  gatherSupport: S({ id: 'gatherSupport', name: 'Gather Support', icon: 'L', posts: ['landsraad2'], eff: [{ k: 'or', o: [{ e: [troops(2)] }, { cost: { solari: 2 }, e: [troops(2), water(1)] }] }], text: 'Recruit two troops. If you pay 2 Solari, also gain 1 water.' }),
  shipping: S({ id: 'shipping', name: 'Shipping', icon: 'S', cost: { spice: 3 }, need: ['G', 2], posts: ['choam'], eff: [solari(5), { k: 'influence', f: 'any' }], text: 'Gain 5 Solari and one Influence with any Faction.' }),
  acceptContract: S({ id: 'acceptContract', name: 'Accept Contract', icon: 'S', posts: ['choam'], eff: [draw(1), { k: 'contract' }], text: 'Draw a card and take a contract. If none are left, gain 2 Solari.' }),
  arrakeen: S({ id: 'arrakeen', name: 'Arrakeen', icon: 'C', combat: true, control: 'arrakeen', posts: ['refineryArrakeen'], eff: [troops(1), draw(1)], text: 'Recruit a troop and draw a card. Its controller gains 1 Solari.' }),
  spiceRefinery: S({ id: 'spiceRefinery', name: 'Spice Refinery', icon: 'C', combat: true, control: 'spiceRefinery', posts: ['researchRefinery', 'refineryArrakeen'], eff: [{ k: 'or', o: [{ e: [solari(2)] }, { cost: { spice: 1 }, e: [solari(4)] }] }], text: 'Gain 2 Solari, or pay 1 spice to gain 4 Solari. Its controller gains 1 Solari.' }),
  researchStation: S({ id: 'researchStation', name: 'Research Station', icon: 'C', cost: { water: 2 }, combat: true, posts: ['sietchResearch', 'researchRefinery'], eff: [troops(2), draw(2)], text: 'Recruit two troops and draw two cards.' }),
  sietchTabr: S({ id: 'sietchTabr', name: 'Sietch Tabr', icon: 'C', need: ['F', 2], combat: true, posts: ['sietchResearch'], eff: [{ k: 'or', o: [{ e: [sp('hooks'), troops(1), water(1)] }, { e: [water(1), { k: 'wall' }] }] }], text: 'Take Maker Hooks, recruit a troop and gain 1 water; or gain 1 water and you may remove the Shield Wall.' }),
  imperialBasin: S({ id: 'imperialBasin', name: 'Imperial Basin', icon: 'S', combat: true, maker: true, control: 'imperialBasin', posts: ['imperialBasin'], eff: [sp('harvest1')], text: 'Harvest 1 spice plus the bonus spice. Its controller gains 1 spice.' }),
  haggaBasin: S({ id: 'haggaBasin', name: 'Hagga Basin', icon: 'S', cost: { water: 1 }, combat: true, maker: true, posts: ['haggaBasin'], eff: [sp('harvest0'), { k: 'or', o: [{ e: [sp('harvested2')] }, { c: { hooks: true, wormAllowed: true }, e: [{ k: 'worm', n: 1 }] }] }], text: 'Take the bonus spice. Then harvest 2 spice, or with Maker Hooks summon a sandworm.' }),
  deepDesert: S({ id: 'deepDesert', name: 'Deep Desert', icon: 'S', cost: { water: 3 }, combat: true, maker: true, posts: ['deepDesert'], eff: [sp('harvest0'), { k: 'or', o: [{ e: [sp('harvested4')] }, { c: { hooks: true, wormAllowed: true }, e: [{ k: 'worm', n: 2 }] }] }], text: 'Take the bonus spice. Then harvest 4 spice, or with Maker Hooks summon two sandworms.' }),
};
export const SPACE_IDS = Object.keys(SPACES) as StdSpaceId[];
export const MAKER_SPACES: StdSpaceId[] = ['imperialBasin', 'haggaBasin', 'deepDesert'];
export const spacesAtPost = (post: PostId): StdSpaceId[] => SPACE_IDS.filter((id) => SPACES[id].posts.includes(post));
/** What a space gives. In a match without contracts the contract icons are worth 2 Solari. */
export const spaceText = (id: StdSpaceId, choam: boolean): string =>
  !choam && id === 'dutifulService' ? 'Gain 2 Solari.' : !choam && id === 'acceptContract' ? 'Draw a card and gain 2 Solari.' : SPACES[id].text;

// ---- Conflicts and Objectives -------------------------------------------------------
const skirmish = (id: string, icon: BattleIcon, first: Eff[], second: Eff[], third: Eff[]): ConflictDef => ({ id, name: 'Skirmish', level: 1, icon, first, second, third });
/** The three Conflict I cards, read from their scans. */
export const CONFLICT_ONE: ConflictDef[] = [
  skirmish('skirmishA', 'crysknife', [{ k: 'influence', f: 'any' }], [intrigue(), spice(1)], [spice(1)]),
  skirmish('skirmishB', 'ornithopter', [intrigue(), solari(1)], [intrigue(), solari(2)], [intrigue()]),
  skirmish('skirmishC', 'mouse', [solari(2)], [solari(3)], [solari(2)]),
];
export const CONFLICTS: Record<string, ConflictDef> = { ...SIX_CONFLICTS, ...Object.fromEntries(CONFLICT_ONE.map((c) => [c.id, c])) };

export const OBJECTIVES: Record<string, { name: string; icon: 'mouse' | 'crysknife' | 'ornithopter' }> = {
  ...SIX_OBJECTIVES,
  ornithopter1to3p: { name: 'Ornithopter (1–3P)', icon: 'ornithopter' },
};
/** Objective cards used for each player count (rulebook setup step H). */
export function objectivesFor(n: number): string[] {
  if (n >= 4) return ['desertMouse', 'crysknife', 'desertMouse4to6p', 'crysknife4to6p'];
  if (n === 3) return ['desertMouse', 'crysknife', 'ornithopter1to3p'];
  // Two players: the two cards the humans share in the printed two-player game.
  return ['desertMouse', 'crysknife'];
}
export { BATTLE_ICON_NAMES } from '../six/data';

// ---- Decks --------------------------------------------------------------------------
export const imperiumDeck = (choam: boolean) => IMPERIUM_DECK.filter((id) => choam || !CARDS[id]!.choam);
export const intrigueDeck = (choam: boolean) => INTRIGUE_DECK.filter((id) => choam || !INTRIGUES[id]!.choam);
/** All 20 contracts. Shaddam sets the two Sardaukar contracts aside. */
export const contractDeck = (shaddam: boolean) => (shaddam ? CONTRACT_DECK : [...CONTRACT_DECK, 'sardaukarRecall', 'sardaukarCard']);
export const STARTER_DECK = ['convincingArgument', 'convincingArgument', 'dagger', 'dagger', 'diplomacy', 'duneTheDesertPlanet', 'duneTheDesertPlanet', 'reconnaissance', 'seekAllies', 'signetRing'];

// ---- Leaders ------------------------------------------------------------------------
/** The same Leader cards; Gurney and Irulan print a different value for six-player games. */
export const LEADERS: Record<LeaderId, LeaderDef> = {
  ...SIX_LEADERS,
  gurney: { ...SIX_LEADERS.gurney, ability: 'When you reveal with 6 or more strength in the fight, you get 1 more persuasion.' },
  irulan: { ...SIX_LEADERS.irulan, ability: 'When you reach 2 Influence with the Emperor, draw an Intrigue card.' },
};
export const LEADER_ORDER: LeaderId[] = ['muaddib', 'feyd', 'jessica', 'shaddam', 'irulan', 'staban', 'gurney', 'margot', 'amber'];

// ---- Text ---------------------------------------------------------------------------
const fix = (t: string) => t
  .replace(/a Swordmaster Bonus token/g, 'a Swordmaster')
  .replace(/([Gg])ain your Swordmaster and its bonus token/g, '$1ain your Swordmaster, a third Agent')
  .replace(/Gain Maker Hooks/g, 'Take Maker Hooks').replace(/gain Maker Hooks/g, 'take Maker Hooks')
  .replace(/the Great Houses/g, 'the Emperor').replace(/the Fringe Worlds/g, 'the Fremen');
const fixLines = (list: TextLine[]): TextLine[] => list.map((l) => ({ when: l.when, text: fix(l.text) }));
export const condText = (c: Cond) => fix(sixCondText(c));
export const payText = (c: Cost) => fix(sixPayText(c));
export const effsText = (list: Eff[]) => fix(sixEffsText(list));
export const effText = (e: Eff) => effsText([e]);
export const contractText = (id: string) => fix(sixContractText(id));
export const cardLines = (id: string) => fixLines(sixCardLines(id));
export const intrigueLines = (id: string, how?: 'plot' | 'combat' | 'endgame') => fixLines(sixIntrigueLines(id, how));
