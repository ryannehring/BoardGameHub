/**
 * Command-card battle for the Board Game Hub.
 * Deployments come from the local Tabletop Simulator workshop table.
 * Order names and effects follow the core-box list supplied for this table.
 * The sentences on the cards are written for this sim.
 */

import { createSeededRng, generateCryptoSeed, resolveGameSeed } from '../../hub/random';
import {
  SCENARIO_BY_ID,
  WORKSHOP_SCENARIOS,
  type Badge,
  type ScenarioId,
  type TerrainKind,
} from './hothScenarios';

export type { Badge, ScenarioId, TerrainKind };
export { SCENARIO_BY_ID };
export const SCENARIOS = WORKSHOP_SCENARIOS;

export interface BoardBounds {
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
}

/** Standard snowfield. The epic mission stores wider bounds on the state. */
export const STANDARD_BOUNDS: BoardBounds = { minCol: 0, maxCol: 9, minRow: 0, maxRow: 6 };

export type Side = 'rebel' | 'empire';
export type Section = 'left' | 'center' | 'right';
export type UnitKind = 'snowtrooper' | 'probe' | 'atat' | 'echo' | 'speeder' | 'artillery';
export type UnitClass = 'infantry' | 'vehicle' | 'special';
export type DieFace = 'infantry' | 'vehicle' | 'blast' | 'retreat' | 'miss';
export type HothPhase =
  | 'play'
  | 'choose-section'
  | 'order'
  | 'move'
  | 'battle'
  /** The dice lie on the table and some may be rolled again (Let's Finish This). */
  | 'reroll'
  /** The owner of a unit that is pushed back picks its hex. */
  | 'retreat'
  | 'relocate'
  | 'strike'
  | 'fleet'
  /** The turn ended by itself: draw, or use Special Orders. */
  | 'draw'
  | 'pick-discard'
  | 'pick-recon'
  | 'deploy'
  | 'ridge-discard'
  | 'over';
export type LeaderId = 'leia' | 'luke' | 'han' | 'piett' | 'vader' | 'veers';
export type CardGroup = 'section' | 'tactic' | 'general' | 'campaign';

export interface UnitStats {
  kind: UnitKind;
  name: string;
  short: string;
  unitClass: UnitClass;
  figures: number;
  battleSteps: number;
  maxSteps: number;
  dice: readonly number[];
  flying: boolean;
  ignoreRetreat: boolean;
  medalValue: number;
}

export const UNIT_STATS: Record<UnitKind, UnitStats> = {
  snowtrooper: {
    kind: 'snowtrooper',
    name: 'Snowtroopers',
    short: 'ST',
    unitClass: 'infantry',
    figures: 4,
    battleSteps: 1,
    maxSteps: 2,
    dice: [0, 3, 2, 1],
    flying: false,
    ignoreRetreat: false,
    medalValue: 1,
  },
  echo: {
    kind: 'echo',
    name: 'Echo Troopers',
    short: 'ET',
    unitClass: 'infantry',
    figures: 3,
    battleSteps: 1,
    maxSteps: 2,
    dice: [0, 3, 2, 1],
    flying: false,
    ignoreRetreat: false,
    medalValue: 1,
  },
  probe: {
    kind: 'probe',
    name: 'Probe Droids',
    short: 'PD',
    unitClass: 'special',
    figures: 2,
    battleSteps: 2,
    maxSteps: 2,
    dice: [0, 2, 1],
    flying: false,
    ignoreRetreat: false,
    medalValue: 0,
  },
  atat: {
    kind: 'atat',
    name: 'AT-AT',
    short: 'AT',
    unitClass: 'vehicle',
    figures: 1,
    battleSteps: 1,
    maxSteps: 1,
    dice: [0, 3, 3, 3],
    flying: false,
    ignoreRetreat: true,
    medalValue: 1,
  },
  speeder: {
    kind: 'speeder',
    name: 'Snowspeeders',
    short: 'SS',
    unitClass: 'vehicle',
    figures: 3,
    battleSteps: 3,
    maxSteps: 3,
    dice: [0, 4, 2],
    flying: true,
    ignoreRetreat: false,
    medalValue: 1,
  },
  artillery: {
    kind: 'artillery',
    name: 'Rebel Artillery',
    short: 'RA',
    unitClass: 'special',
    figures: 1,
    battleSteps: 0,
    maxSteps: 0,
    dice: [0, 4, 3, 2, 1],
    flying: false,
    ignoreRetreat: true,
    medalValue: 0,
  },
};

export const DIE_FACES: readonly DieFace[] = [
  'infantry',
  'vehicle',
  'blast',
  'retreat',
  'miss',
  'miss',
];

export interface CardSlot {
  section: Section | 'any';
  count: number;
  /** Order every matching unit, not a chosen subset. */
  all?: boolean;
}

export interface CardDef {
  id: string;
  name: string;
  text: string;
  group: CardGroup;
  copies: number;
  factions: Side[];
  leader?: LeaderId;
  pickSection?: boolean;
  slots: CardSlot[];
  unitClass?: UnitClass;
  unitKind?: UnitKind;
  /** If the required type is gone, order 1 unit anywhere and skip the bonus. */
  fallbackAny?: boolean;
  sameType?: boolean;
  differentSections?: boolean;
  noMove?: boolean;
  noAttack?: boolean;
  extraMove?: number;
  battleAfterExtra?: boolean;
  extraDie?: number;
  closeCombatDie?: number;
  moveAfterAttack?: number;
  extraAttacks?: number;
  ignoreTerrain?: boolean;
  /** Ignore target terrain defense protections in close combat (range 1). */
  ignoreCloseTerrainProtection?: boolean;
  retreatsAsBlasts?: boolean;
  diePenalty?: number;
  doubleOrder?: boolean;
  heal?: 'figure' | 'full' | 'all-infantry';
  reducedOnly?: boolean;
  /** When drawing at end of turn, draw 2 cards, keep 1, and discard the other. */
  reconDraw?: boolean;
  adjacentDie?: boolean;
  concentrated?: boolean;
  fleet?: boolean;
  strike?: {
    dice: number;
    targets: number;
    retreatHits: boolean;
    ignoreTerrain: boolean;
    then: 'play' | 'move' | 'battle' | 'end';
  };
  campaign?:
    | 'combat-experience'
    | 'air-support'
    | 'reroll'
    | 'reserve'
    | 'desperate'
    | 'special-orders'
    | 'incursion'
    | 'scout'
    | 'final-assault'
    | 'rout';
}

const BOTH: Side[] = ['rebel', 'empire'];
const SECTIONS: readonly Section[] = ['left', 'center', 'right'];

function sectionTitle(section: Section): string {
  if (section === 'left') return 'Left';
  if (section === 'center') return 'Center';
  return 'Right';
}

const SECTION_CARDS: CardDef[] = SECTIONS.flatMap((section) => {
  const title = sectionTitle(section);
  return [
    {
      id: `assault-${section}`,
      name: `Assault ${title}`,
      text: `Order every unit in the ${section} section.`,
      group: 'section',
      copies: 1,
      factions: BOTH,
      slots: [{ section, count: 1, all: true }],
    },
    {
      id: `raid-${section}`,
      name: `Raid ${title}`,
      text: `Order up to 2 units in the ${section} section.`,
      group: 'section',
      copies: 1,
      factions: BOTH,
      slots: [{ section, count: 2 }],
    },
    {
      id: `recon-${section}`,
      name: `Recon ${title}`,
      text: `Order 1 unit in the ${section} section. At the end of your turn, draw 2 cards and keep 1 of them.`,
      group: 'section',
      copies: 1,
      factions: BOTH,
      reconDraw: true,
      slots: [{ section, count: 1 }],
    },
  ];
});

const TACTIC_CARDS: CardDef[] = [
  {
    id: 'recon-in-force',
    name: 'Recon In Force',
    text: 'Order 1 unit in each section.',
    group: 'section',
    copies: 1,
    factions: ['rebel'],
    slots: [
      { section: 'left', count: 1 },
      { section: 'center', count: 1 },
      { section: 'right', count: 1 },
    ],
  },
  {
    id: 'pincer-move',
    name: 'Pincer Move',
    text: 'Order up to 2 units on the left and up to 2 units on the right.',
    group: 'section',
    copies: 1,
    factions: ['empire'],
    slots: [
      { section: 'left', count: 2 },
      { section: 'right', count: 2 },
    ],
  },
  {
    id: 'direct-hq',
    name: 'Direct From HQ',
    text: 'Order up to 3 units anywhere.',
    group: 'tactic',
    copies: 1,
    factions: BOTH,
    slots: [{ section: 'any', count: 3 }],
  },
  {
    id: 'trooper-assault',
    name: 'Trooper Assault',
    text: 'Choose a section. Order every infantry unit there. Each rolls 1 extra die.',
    group: 'tactic',
    copies: 1,
    factions: ['rebel'],
    pickSection: true,
    unitClass: 'infantry',
    fallbackAny: true,
    extraDie: 1,
    slots: [{ section: 'any', count: 1, all: true }],
  },
  {
    id: 'trooper-assault-imp',
    name: 'Trooper Assault',
    text: 'Choose a section. Order every infantry unit there.',
    group: 'tactic',
    copies: 1,
    factions: ['empire'],
    pickSection: true,
    unitClass: 'infantry',
    fallbackAny: true,
    slots: [{ section: 'any', count: 1, all: true }],
  },
  {
    id: 'speeder-assault',
    name: 'Speeder Assault',
    text: 'Order up to 2 vehicles. Each may move 1 hex after its attack. If you have none, order any 1 unit.',
    group: 'tactic',
    copies: 1,
    factions: ['rebel'],
    unitClass: 'vehicle',
    fallbackAny: true,
    moveAfterAttack: 1,
    slots: [{ section: 'any', count: 2 }],
  },
  {
    id: 'imperial-assault',
    name: 'Imperial Assault',
    text: 'Order up to 3 units of the same type. They may move 1 extra hex and still attack.',
    group: 'tactic',
    copies: 1,
    factions: ['empire'],
    sameType: true,
    extraMove: 1,
    battleAfterExtra: true,
    slots: [{ section: 'any', count: 3 }],
  },
  {
    id: 'artillery-barrage',
    name: 'Artillery Barrage',
    text: 'Order 1 artillery unit. It may attack twice, and rolls 1 extra die. If you have none, order any 1 unit, without the bonus.',
    group: 'tactic',
    copies: 1,
    factions: ['rebel'],
    unitKind: 'artillery',
    fallbackAny: true,
    noMove: true,
    extraDie: 1,
    extraAttacks: 1,
    slots: [{ section: 'any', count: 1 }],
  },
  {
    id: 'precision-fire',
    name: 'Precision Fire',
    text: 'Order 1 vehicle. It may move 1 extra hex and rolls 1 extra die. If you have none, order any 1 unit, without the bonus.',
    group: 'tactic',
    copies: 1,
    factions: ['empire'],
    unitClass: 'vehicle',
    fallbackAny: true,
    extraMove: 1,
    battleAfterExtra: true,
    extraDie: 1,
    slots: [{ section: 'any', count: 1 }],
  },
  {
    id: 'defensive-position',
    name: 'Defensive Position',
    text: 'Order up to 3 units. They cannot move, but each rolls 1 extra die.',
    group: 'tactic',
    copies: 1,
    factions: ['rebel'],
    noMove: true,
    extraDie: 1,
    slots: [{ section: 'any', count: 3 }],
  },
  {
    id: 'search-and-destroy',
    name: 'Search and Destroy',
    text: 'Order up to 2 units. When they fire at an enemy next to them, its ground does not protect it.',
    group: 'tactic',
    copies: 1,
    factions: ['empire'],
    ignoreCloseTerrainProtection: true,
    slots: [{ section: 'any', count: 2 }],
  },
  {
    id: 'rebel-spearhead',
    name: 'Rebel Spearhead',
    text: 'Order up to 2 units. No ground stops them, blocks their view or keeps them from firing.',
    group: 'tactic',
    copies: 1,
    factions: ['rebel'],
    ignoreTerrain: true,
    slots: [{ section: 'any', count: 2 }],
  },
  {
    id: 'pressing-forward',
    name: 'Pressing Forward',
    text: 'Order up to 2 units. Each may move 2 extra hexes and cannot attack.',
    group: 'tactic',
    copies: 1,
    factions: ['empire'],
    extraMove: 2,
    noAttack: true,
    slots: [{ section: 'any', count: 2 }],
  },
];

const GENERAL_CARDS: CardDef[] = [
  {
    id: 'assistance',
    name: 'Assistance',
    text: 'Each of your infantry units with losses gets 1 figure back. Then order one of them. If you have no infantry, order any 1 unit.',
    group: 'general',
    copies: 1,
    factions: ['rebel'],
    leader: 'leia',
    unitClass: 'infantry',
    fallbackAny: true,
    heal: 'all-infantry',
    slots: [{ section: 'any', count: 1 }],
  },
  {
    id: 'reinforcements',
    name: 'Reinforcements',
    text: 'Order 1 infantry unit. It gets all its lost figures back, and rolls 1 extra die.',
    group: 'general',
    copies: 1,
    factions: ['empire'],
    leader: 'piett',
    unitClass: 'infantry',
    fallbackAny: true,
    heal: 'full',
    extraDie: 1,
    slots: [{ section: 'any', count: 1 }],
  },
  {
    id: 'orders-from-princess',
    name: 'Orders From The Princess',
    text: 'Order up to 2 units. Each rolls 1 extra die.',
    group: 'general',
    copies: 1,
    factions: ['rebel'],
    leader: 'leia',
    extraDie: 1,
    slots: [{ section: 'any', count: 2 }],
  },
  {
    id: 'deploy-the-fleet',
    name: 'Deploy The Fleet',
    text: 'Discard up to 3 of your cards and draw as many plus 1. Then play another card.',
    group: 'general',
    copies: 1,
    factions: ['empire'],
    leader: 'piett',
    fleet: true,
    slots: [],
  },
  {
    id: 'our-last-hope',
    name: 'Our Last Hope',
    text: 'Order 1 infantry unit. It may move 1 extra hex and rolls 1 extra die.',
    group: 'general',
    copies: 1,
    factions: ['rebel'],
    leader: 'leia',
    unitClass: 'infantry',
    fallbackAny: true,
    extraMove: 1,
    battleAfterExtra: true,
    extraDie: 1,
    slots: [{ section: 'any', count: 1 }],
  },
  {
    id: 'orbital-strike',
    name: 'Orbital Strike',
    text: 'Instead of orders, roll 1 die against each of 3 enemy units. Its symbol, a blast or a purple arrow is a hit. No ground protects it.',
    group: 'general',
    copies: 1,
    factions: ['empire'],
    leader: 'piett',
    strike: { dice: 1, targets: 3, retreatHits: true, ignoreTerrain: true, then: 'end' },
    slots: [],
  },
  {
    id: 'in-formation',
    name: 'In Formation',
    text: 'Order up to 2 units. Each may move 1 extra hex and still attack.',
    group: 'general',
    copies: 1,
    factions: ['rebel'],
    leader: 'luke',
    extraMove: 1,
    battleAfterExtra: true,
    slots: [{ section: 'any', count: 2 }],
  },
  {
    id: 'force-powers',
    name: 'Force Powers',
    text: 'Order up to 2 units. The purple arrows they roll count as blasts.',
    group: 'general',
    copies: 1,
    factions: ['empire'],
    leader: 'vader',
    retreatsAsBlasts: true,
    slots: [{ section: 'any', count: 2 }],
  },
  {
    id: 'tactical-assault',
    name: 'Tactical Assault',
    text: 'Order 1 vehicle. It may move 1 extra hex and rolls 1 extra die. If you have none, order any 1 unit, without the bonus.',
    group: 'general',
    copies: 1,
    factions: ['rebel'],
    leader: 'luke',
    unitClass: 'vehicle',
    fallbackAny: true,
    extraMove: 1,
    battleAfterExtra: true,
    extraDie: 1,
    slots: [{ section: 'any', count: 1 }],
  },
  {
    id: 'determination',
    name: 'Determination',
    text: 'Order 1 unit twice: it may move twice as far and attack one extra time.',
    group: 'general',
    copies: 1,
    factions: ['empire'],
    leader: 'vader',
    doubleOrder: true,
    slots: [{ section: 'any', count: 1 }],
  },
  {
    id: 'ready-for-battle',
    name: 'Ready For Battle',
    text: 'Order every unit. They cannot move, but they can attack.',
    group: 'general',
    copies: 1,
    factions: ['rebel'],
    leader: 'luke',
    noMove: true,
    slots: [{ section: 'any', count: 1, all: true }],
  },
  {
    id: 'imperial-discipline',
    name: 'Imperial Discipline',
    text: 'Order every unit. Each rolls 1 die less.',
    group: 'general',
    copies: 1,
    factions: ['empire'],
    leader: 'vader',
    diePenalty: 1,
    slots: [{ section: 'any', count: 1, all: true }],
  },
  {
    id: 'diversion',
    name: 'Diversion',
    text: 'Order 2 units in different sections. Each rolls 1 extra die.',
    group: 'general',
    copies: 1,
    factions: ['rebel'],
    leader: 'han',
    differentSections: true,
    extraDie: 1,
    slots: [{ section: 'any', count: 2 }],
  },
  {
    id: 'walker-attack',
    name: 'Walker Attack',
    text: 'Order up to 3 vehicles. Each rolls 1 extra die against an enemy next to it. If you have none, order any 1 unit, without the bonus.',
    group: 'general',
    copies: 1,
    factions: ['empire'],
    leader: 'veers',
    unitClass: 'vehicle',
    fallbackAny: true,
    closeCombatDie: 1,
    slots: [{ section: 'any', count: 3 }],
  },
  {
    id: 'here-they-come',
    name: 'Here They Come',
    text: 'Order 1 infantry unit. It may move 2 extra hexes and rolls 1 extra die. No ground stops it, blocks its view or keeps it from firing.',
    group: 'general',
    copies: 1,
    factions: ['rebel'],
    leader: 'han',
    unitClass: 'infantry',
    fallbackAny: true,
    extraMove: 2,
    battleAfterExtra: true,
    extraDie: 1,
    ignoreTerrain: true,
    slots: [{ section: 'any', count: 1 }],
  },
  {
    id: 'successful-landings',
    name: 'Successful Landings',
    text: 'Order up to 3 units. After they attack, each may move 1 hex.',
    group: 'general',
    copies: 1,
    factions: ['empire'],
    leader: 'veers',
    moveAfterAttack: 1,
    slots: [{ section: 'any', count: 3 }],
  },
  {
    id: 'scoundrels-support',
    name: "Scoundrel's Support",
    text: 'Order 1 infantry unit. It rolls 1 extra die for each of your units next to it.',
    group: 'general',
    copies: 1,
    factions: ['rebel'],
    leader: 'han',
    unitClass: 'infantry',
    fallbackAny: true,
    adjacentDie: true,
    slots: [{ section: 'any', count: 1 }],
  },
  {
    id: 'concentrated-fire',
    name: 'Concentrated Fire',
    text: 'Order up to 3 units. A second attack on the same target rolls 1 extra die. A third rolls 2 extra dice.',
    group: 'general',
    copies: 1,
    factions: ['empire'],
    leader: 'veers',
    concentrated: true,
    slots: [{ section: 'any', count: 3 }],
  },
];

export const CAMPAIGN_CARDS: CardDef[] = [
  {
    id: 'combat-experience',
    name: 'Combat Expertise',
    text: 'Before you roll: your units roll 1 more die against enemies next to them. Lasts for this turn.',
    group: 'campaign',
    copies: 1,
    factions: ['rebel'],
    campaign: 'combat-experience',
    slots: [],
  },
  {
    id: 'air-support',
    name: 'Air Support',
    text: 'At any time in your turn: choose any enemy unit and roll 2 dice against it. Its ground does not protect it.',
    group: 'campaign',
    copies: 1,
    factions: ['rebel'],
    campaign: 'air-support',
    strike: { dice: 2, targets: 1, retreatHits: false, ignoreTerrain: true, then: 'play' },
    slots: [],
  },
  {
    id: 'lets-finish-this',
    name: 'Let’s Finish This!',
    text: 'After one of your units rolled against an enemy unit: roll any of the dice again. Not for the second roll against an AT-AT.',
    group: 'campaign',
    copies: 1,
    factions: ['rebel'],
    campaign: 'reroll',
    slots: [],
  },
  {
    id: 'reserve-forces',
    name: 'Reserve Forces',
    text: 'Before you play a command card: one of your units gets all its lost figures back.',
    group: 'campaign',
    copies: 1,
    factions: ['rebel'],
    campaign: 'reserve',
    slots: [],
  },
  {
    id: 'desperate-stand',
    name: 'Desperate Stand',
    text: 'After you gave your orders: an ordered infantry unit with only 1 figure left attacks with 2 more dice.',
    group: 'campaign',
    copies: 1,
    factions: ['rebel'],
    campaign: 'desperate',
    slots: [],
  },
  {
    id: 'special-orders',
    name: 'Special Orders',
    text: 'At the end of your turn: do not draw. Take any card from your discard pile instead.',
    group: 'campaign',
    copies: 1,
    factions: ['empire'],
    campaign: 'special-orders',
    slots: [],
  },
  {
    id: 'incursion',
    name: 'Incursion',
    text: 'After one of your infantry units attacked: it may move and attack again.',
    group: 'campaign',
    copies: 1,
    factions: ['empire'],
    campaign: 'incursion',
    slots: [],
  },
  {
    id: 'field-scout',
    name: 'Scout',
    text: 'After you chose your units: order 1 more infantry unit, anywhere. It gets no bonus from the command card.',
    group: 'campaign',
    copies: 1,
    factions: ['empire'],
    campaign: 'scout',
    slots: [],
  },
  {
    id: 'final-assault',
    name: 'Final Assault',
    text: 'After an enemy unit had to go back: roll 2 dice against it. Its own symbol or a blast is a hit. Its ground does not protect it.',
    group: 'campaign',
    copies: 1,
    factions: ['empire'],
    campaign: 'final-assault',
    slots: [],
  },
  {
    id: 'rout',
    name: 'Rout',
    text: 'Before you roll: for one of your units, the ground does not protect its target.',
    group: 'campaign',
    copies: 1,
    factions: ['empire'],
    campaign: 'rout',
    slots: [],
  },
];

export const LEADERS: readonly { id: LeaderId; side: Side; name: string; blurb: string }[] = [
  { id: 'leia', side: 'rebel', name: 'Princess Leia', blurb: 'Assistance, Orders From The Princess, Our Last Hope' },
  { id: 'luke', side: 'rebel', name: 'Luke Skywalker', blurb: 'In Formation, Tactical Assault, Ready For Battle' },
  { id: 'han', side: 'rebel', name: 'Han Solo', blurb: "Diversion, Here They Come, Scoundrel's Support" },
  { id: 'piett', side: 'empire', name: 'Admiral Piett', blurb: 'Reinforcements, Deploy The Fleet, Orbital Strike' },
  { id: 'vader', side: 'empire', name: 'Lord Vader', blurb: 'Force Powers, Determination, Imperial Discipline' },
  { id: 'veers', side: 'empire', name: 'General Veers', blurb: 'Walker Attack, Successful Landings, Concentrated Fire' },
];

export function leaderName(id: LeaderId | null): string {
  return LEADERS.find((leader) => leader.id === id)?.name ?? 'No leader';
}

export const CARD_DEFS: readonly CardDef[] = [
  ...SECTION_CARDS,
  ...TACTIC_CARDS,
  ...GENERAL_CARDS,
  ...CAMPAIGN_CARDS,
];

const CARD_BY_ID: Record<string, CardDef> = Object.fromEntries(
  CARD_DEFS.map((card) => [card.id, card])
);

export interface FieldUnit {
  id: string;
  side: Side;
  kind: UnitKind;
  col: number;
  row: number;
  figures: number;
  medalValue: number;
  badge?: Badge;
  /** Elite speeder that cannot attack until it leaves a building. */
  pinned?: boolean;
}

export interface FieldStructure {
  id: string;
  kind: 'shield' | 'ion';
  col: number;
  row: number;
  alive: boolean;
}

export interface BreakthroughOffer {
  unitId: string;
  col: number;
  row: number;
}

export interface DeployPlan {
  kind: 'air' | 'respawn' | 'atat';
  side: Side;
  remaining: number;
  then: 'move' | 'end';
  unitKind: UnitKind;
  figures: number;
  medalValue: number;
}

export interface HothPlayer {
  id: 'p_1' | 'p_2';
  side: Side;
  name: string;
  isAi: boolean;
  leader: LeaderId;
  hand: string[];
  deck: string[];
  discard: string[];
  campaign: string[];
  medals: number;
  medalGoal: number;
  handSize: number;
  /** The computer plays this seat while its player is away. */
  standIn?: boolean;
  /** The cards that came with the last draw. */
  fresh?: string[];
}

export interface RollRecord {
  rollId?: number;
  attackerId: string;
  targetId: string;
  attackerName: string;
  targetName: string;
  faces: DieFace[];
  hits: number;
  /** Hexes the target goes back. */
  retreats: number;
  eliminated: boolean;
  /** Who rolled, and in which turn. */
  side?: Side;
  turn?: number;
  attackerKind?: UnitKind;
  targetKind?: UnitKind | FieldStructure['kind'];
  /** Figures of the target before and after the roll. */
  before?: number;
  after?: number;
  /** Figures lost because there was no way back. */
  lostToRetreat?: number;
  /** AT-AT: the dice from here on are the second roll. */
  confirmFrom?: number;
  medals?: number;
  /** The card that strikes by itself, such as Air Support. */
  card?: string;
  /** For this roll a retreat arrow is a hit. */
  arrowsHit?: boolean;
  /** For this roll a retreat arrow does nothing (Final Assault). */
  arrowsOff?: boolean;
  /** Let's Finish This: the dice may still be rolled again. */
  open?: boolean;
  /** Let's Finish This: these dice were rolled again. An empty list means that the roll was kept. */
  again?: number[];
}

export interface LogLine {
  id: string;
  text: string;
  /** The same line for `tell`, which writes "You" for the reader's own side. */
  told?: string;
  turn?: number;
}

/** A medal won, or lost again when a hex is given up. */
export interface MedalLine {
  side: Side;
  amount: number;
  why: string;
}

/** A card somebody plays, or another big moment without dice. The screens show it large for a moment. */
export interface TableNews {
  id: number;
  side: Side;
  kind: 'card' | 'support' | 'swap' | 'pass' | 'ion' | 'air';
  card?: string;
  told: string;
}

/** A shot that is not over yet: its dice may be rolled again, or the target is on its way back. */
export interface OpenShot {
  targetId: string;
  attackerId: string;
  /** The hex the target stood on. */
  start: { col: number; row: number };
  /** The hex to get away from, in missions where units retreat from the attacker. */
  from: { col: number; row: number } | null;
  /** Hexes the target still has to go back. */
  steps: number;
  resume: 'battle' | 'strike';
}

export type CampaignAim = 'reserve' | 'desperate' | 'scout' | 'incursion';

export interface StrikeState {
  dice: number;
  targetsLeft: number;
  retreatHits: boolean;
  ignoreTerrain: boolean;
  then: 'play' | 'choose-section' | 'order' | 'move' | 'battle' | 'relocate' | 'draw' | 'fleet' | 'end';
  struck: string[];
  card?: string;
}

export interface HothSetup {
  scenarioId: ScenarioId;
  rebelName: string;
  empireName: string;
  aiSide: 'none' | Side;
  rebelLeader: LeaderId;
  empireLeader: LeaderId;
  campaignEnabled?: boolean;
  rebelCampaignIds?: string[];
  empireCampaignIds?: string[];
}

export interface HothState {
  setup: HothSetup;
  scenarioName: string;
  briefing: string;
  turn: number;
  active: 0 | 1;
  players: [HothPlayer, HothPlayer];
  units: FieldUnit[];
  terrain: Record<string, TerrainKind>;
  structures: FieldStructure[];
  minCol: number;
  maxCol: number;
  minRow: number;
  maxRow: number;
  holdCurrent: number;
  holdClaimed: boolean;
  exitCount: number;
  kills: Record<Side, Partial<Record<UnitKind, number>>>;
  ionCharge: number;
  ionFired: boolean;
  bonusShotId: string | null;
  breakthroughUsed: boolean;
  breakthrough: BreakthroughOffer | null;
  phase: HothPhase;
  pendingCardId: string | null;
  chosenSection: Section | null;
  orderedIds: string[];
  moved: Record<string, { steps: number; rushed: boolean }>;
  attacked: string[];
  shotTargets: string[];
  relocatedIds: string[];
  unbuffedIds: string[];
  /** Unit ids reinforced by Princess Leia's Assistance card this turn (reversible on undo). */
  assistedUnitIds: string[];
  /** Drawn cards awaiting a Keep-1-of-2 choice after playing a Recon card. */
  reconChoices: string[];
  desperateId: string | null;
  combatExpertiseArmed: boolean;
  routArmed: boolean;
  specialOrders: boolean;
  fallbackOrder: boolean;
  /** The infantry unit that moves and attacks again with Incursion. */
  incursionId?: string | null;
  /** The player does not want to be asked about Let's Finish This again in this turn. */
  keepRolls?: boolean;
  shot?: OpenShot | null;
  strike: StrikeState | null;
  aim: CampaignAim | null;
  aimCard: string | null;
  log: LogLine[];
  logCount?: number;
  news?: TableNews | null;
  medalLog?: MedalLine[];
  lastRoll: RollRecord | null;
  diceQueue: DieFace[];
  seed?: number;
  rngSeed: number;
  winner: 0 | 1 | null;
  winReason: string | null;
  /** The reason for `tell`. */
  winTold?: string;
  /** Next unit id suffix. Unit ids stay `uN` and never use the card colon scheme. */
  nextUnit: number;
  airTokens: number;
  airUsed: boolean;
  officer: { col: number; row: number } | null;
  officerCarrier: string | null;
  officerLeave: boolean;
  /** Replacements that resolve at the end of the current Empire turn. */
  respawnNow: number;
  /** Replacements that wait until the Empire turn after this one. */
  respawnNext: number;
  ridgeSide: Side | null;
  ridgeDiscardSide: Side | null;
  resumePhase: HothPhase | null;
  deploy: DeployPlan | null;
}

export interface ReachHex {
  col: number;
  row: number;
  steps: number;
  rushed: boolean;
  /** Hexes on the way. A steep ridge costs more steps than hexes. */
  hexes: number;
}

export type StepResult = { ok: true; state: HothState } | { ok: false; error: string };

interface OrderSlot {
  section: Section | 'any';
  count: number;
  all?: boolean;
}

/** The rules in full, but short. The how-to cards are the quick version. */
export const RULES: readonly { title: string; lines: readonly string[] }[] = [
  {
    title: 'Your turn',
    lines: [
      '1. Play one command card. It says how many units may act, and where: on the left, in the center or on the right.',
      '2. Choose the units. Only they move and fire in this turn.',
      '3. Move them, one after the other.',
      '4. Fire with them, one after the other.',
      '5. Draw a new card. Then the other side has its turn.',
      'None of your units stands where the card says? You may still play it. It brings you a new card, and your turn is over.',
    ],
  },
  {
    title: 'Moving',
    lines: [
      'Troopers walk 1 hex and can still fire, or 2 hexes without firing. Probe Droids move up to 2 hexes and Snowspeeders up to 3, and both can still fire. An AT-AT walks 1 hex. Rebel Artillery stays where it is.',
      'Two units never share a hex, and no unit moves through another one.',
      'Rocks, buildings and wreckage: the unit stops there and does not fire in this turn. Ice towers: nobody can enter. Crevasses: only Snowspeeders can cross. Ridges: too steep for an AT-AT.',
      'A dotted line cuts through some hexes. They belong to both parts of the map.',
    ],
  },
  {
    title: 'Firing',
    lines: [
      'A unit fires at one enemy that is close enough and in sight. Other units, ridges, rocks, buildings, wreckage and ice towers in between block the view. Trenches and crevasses do not.',
      'The closer the target, the more dice. A unit that has lost figures still rolls all its dice.',
      'The symbol of the target is a hit: a trooper for infantry, a gear for AT-ATs and Snowspeeders. A blast hits everything. Each hit takes away 1 figure.',
      'Probe Droids, Rebel Artillery, shield generators and the ion cannon are hit only by a blast.',
      'AT-AT: the dice that hit are rolled a second time, and only a blast in this second roll brings it down.',
      'Cover: a target on a ridge, in rocks, in a building or in wreckage, or infantry in a trench, costs the attacker dice.',
    ],
  },
  {
    title: 'Going back',
    lines: [
      'For each purple arrow the target goes back 1 hex toward its own side. Its owner chooses the hex.',
      'Is no hex free behind it? Then it loses 1 figure for each hex that it cannot go.',
      'AT-ATs and Rebel Artillery ignore the arrows. Infantry in a trench ignores 1 arrow.',
    ],
  },
  {
    title: 'Medals',
    lines: [
      'A destroyed unit is worth 1 medal. Probe Droids and Rebel Artillery are worth none, unless the mission says so.',
      'Many missions have goals of their own. A gold ring marks them on the map. Tap it to read what it is worth.',
    ],
  },
  {
    title: 'Badges',
    lines: [
      'Assault: when it fires at a unit next to it and that unit is destroyed or goes back, it may move into the free hex and fire once more. Once per turn.',
      'E-Web: if it did not move, dice that missed are rolled a second time.',
      'Scout: stands on a ridge and sees the target? Then your other units roll 1 more die against it.',
      'Elite Troopers walk 2 hexes and still fire. An Elite Snowspeeder unit starts with 4 figures.',
    ],
  },
  {
    title: 'Support cards',
    lines: ['They lie beside your hand. Each one works once, and the card says when.'],
  },
];

/** Primary label for a column. Border hexes also match the neighboring section. */
export function sectionOf(col: number): Section {
  if (col < 2) return 'left';
  if (col < 6) return 'center';
  return 'right';
}

/**
 * Even rows share a section where the cut runs through the hex (columns 2 and 6).
 * Odd rows are shifted, so the same cuts fall on the hex edge.
 */
export function sectionsOf(col: number, row: number): Section[] {
  if ((row & 1) === 0) {
    if (col < 2) return ['left'];
    if (col === 2) return ['left', 'center'];
    if (col < 6) return ['center'];
    if (col === 6) return ['center', 'right'];
    return ['right'];
  }
  if (col <= 1) return ['left'];
  if (col <= 5) return ['center'];
  return ['right'];
}

export function hexKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function inBounds(col: number, row: number, bounds: BoardBounds = STANDARD_BOUNDS): boolean {
  return col >= bounds.minCol && col <= bounds.maxCol && row >= bounds.minRow && row <= bounds.maxRow;
}

interface Cube {
  x: number;
  y: number;
  z: number;
}

function toCube(col: number, row: number): Cube {
  const x = col - (row - (row & 1)) / 2;
  const z = row;
  const y = -x - z;
  return { x, y, z };
}

function cubeToHex(cube: Cube): { col: number; row: number } {
  const row = cube.z;
  const col = cube.x + (row - (row & 1)) / 2;
  return { col, row };
}

export function hexDistance(
  a: { col: number; row: number },
  b: { col: number; row: number }
): number {
  const ac = toCube(a.col, a.row);
  const bc = toCube(b.col, b.row);
  return Math.max(Math.abs(ac.x - bc.x), Math.abs(ac.y - bc.y), Math.abs(ac.z - bc.z));
}

const EVEN_DELTAS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

const ODD_DELTAS: readonly (readonly [number, number])[] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, 1],
];

export function hexNeighbors(
  col: number,
  row: number,
  bounds: BoardBounds = STANDARD_BOUNDS
): { col: number; row: number }[] {
  const deltas = (row & 1) === 0 ? EVEN_DELTAS : ODD_DELTAS;
  const found: { col: number; row: number }[] = [];
  for (const [dc, dr] of deltas) {
    const nc = col + dc;
    const nr = row + dr;
    if (inBounds(nc, nr, bounds)) found.push({ col: nc, row: nr });
  }
  return found;
}

function cubeRound(cube: Cube): Cube {
  let x = Math.round(cube.x);
  let y = Math.round(cube.y);
  let z = Math.round(cube.z);
  const dx = Math.abs(x - cube.x);
  const dy = Math.abs(y - cube.y);
  const dz = Math.abs(z - cube.z);
  if (dx > dy && dx > dz) x = -y - z;
  else if (dy > dz) y = -x - z;
  else z = -x - y;
  return { x, y, z };
}

function hexLine(
  a: { col: number; row: number },
  b: { col: number; row: number },
  eps: readonly [number, number, number] = [0, 0, 0]
): { col: number; row: number }[] {
  const n = hexDistance(a, b);
  const ac = toCube(a.col, a.row);
  const bc = toCube(b.col, b.row);
  const line: { col: number; row: number }[] = [];
  for (let i = 0; i <= n; i += 1) {
    const t = n === 0 ? 0 : i / n;
    const cube = cubeRound({
      x: ac.x + (bc.x - ac.x) * t + eps[0],
      y: ac.y + (bc.y - ac.y) * t + eps[1],
      z: ac.z + (bc.z - ac.z) * t + eps[2],
    });
    line.push(cubeToHex(cube));
  }
  return line;
}

export function cardDef(uid: string): CardDef {
  const id = uid.split(':')[1] ?? '';
  const def = CARD_BY_ID[id];
  if (!def) throw new Error(`Unknown order ${uid}`);
  return def;
}

export function cardLabel(uid: string): { name: string; text: string } {
  const def = cardDef(uid);
  return { name: def.name, text: def.text };
}

function fail(error: string): StepResult {
  return { ok: false, error };
}

function ok(state: HothState): StepResult {
  return { ok: true, state };
}

function cloneState(state: HothState): HothState {
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      hand: [...player.hand],
      deck: [...player.deck],
      discard: [...player.discard],
      campaign: [...player.campaign],
    })) as [HothPlayer, HothPlayer],
    shot: state.shot ? { ...state.shot } : null,
    units: state.units.map((unit) => ({ ...unit })),
    terrain: state.terrain,
    orderedIds: [...state.orderedIds],
    moved: { ...state.moved },
    attacked: [...state.attacked],
    shotTargets: [...state.shotTargets],
    relocatedIds: [...state.relocatedIds],
    unbuffedIds: [...state.unbuffedIds],
    assistedUnitIds: [...(state.assistedUnitIds ?? [])],
    reconChoices: [...(state.reconChoices ?? [])],
    strike: state.strike ? { ...state.strike, struck: [...state.strike.struck] } : null,
    log: state.log.map((line) => ({ ...line })),
    lastRoll: state.lastRoll ? { ...state.lastRoll, faces: [...state.lastRoll.faces] } : null,
    diceQueue: [...state.diceQueue],
    setup: { ...state.setup },
    structures: state.structures.map((item) => ({ ...item })),
    kills: { rebel: { ...state.kills.rebel }, empire: { ...state.kills.empire } },
    breakthrough: state.breakthrough ? { ...state.breakthrough } : null,
    officer: state.officer ? { ...state.officer } : null,
    deploy: state.deploy ? { ...state.deploy } : null,
  };
}

function boundsOf(state: HothState): BoardBounds {
  return { minCol: state.minCol, maxCol: state.maxCol, minRow: state.minRow, maxRow: state.maxRow };
}

function scenarioOf(state: HothState): (typeof SCENARIOS)[number] {
  return SCENARIO_BY_ID[state.setup.scenarioId];
}

interface MissionRule {
  dataHex?: { col: number; row: number };
  respawn?: boolean;
  airTokens?: number;
  officer?: { col: number; row: number };
  officerExits?: { col: number; row: number }[];
  attrition?: boolean;
  atatDeploy?: boolean;
  ridge?: { col: number; row: number };
}

/** Mission specials that are not part of the generated deployment objects. */
const MISSIONS: Partial<Record<ScenarioId, MissionRule>> = {
  'retrieve-data': { dataHex: { col: 2, row: 3 }, respawn: true },
  'outpost-attack': { airTokens: 5 },
  medevac: {
    officer: { col: 6, row: 3 },
    officerExits: [
      { col: 0, row: 2 },
      { col: 0, row: 6 },
    ],
  },
  'under-siege': { attrition: true },
  'enter-echo-base': { atatDeploy: true },
  'echo-evacuation': { ridge: { col: 1, row: 3 } },
  'last-stand': { attrition: true },
};

function missionOf(state: HothState): MissionRule {
  return MISSIONS[state.setup.scenarioId] ?? {};
}

/** A hex that counts for the mission. The map marks it, and a tap tells what it is worth. */
export interface GoalHex {
  col: number;
  row: number;
  kind: 'medal' | 'exit' | 'card';
  medals: number;
  text: string;
}

export function goalHexes(scenarioId: ScenarioId): GoalHex[] {
  const { hold, exits, minCol, maxCol, minRow, maxRow } = SCENARIO_BY_ID[scenarioId];
  const mission = MISSIONS[scenarioId] ?? {};
  const people = (side: Side) => (side === 'rebel' ? 'Rebel' : 'Imperial');
  const team = (side: Side) => (side === 'rebel' ? 'Rebellion' : 'Empire');
  const found: GoalHex[] = [];
  if (hold) {
    const medals = plural(hold.medals, 'medal');
    const unit = `${people(hold.side)} ${hold.infantryOnly ? 'infantry unit' : 'unit'}`;
    const text = hold.suddenAll
      ? `Do ${people(hold.side)} units stand on all ${hold.hexes.length} marked hexes at the same time? Then the ${team(hold.side)} wins at once.`
      : hold.permanent
        ? `The first ${unit} that enters this hex wins ${medals}, for good.`
        : hold.cap !== null
          ? `The ${team(hold.side)} has ${medals} as long as one ${unit} stands on any of the marked hexes. More units there do not bring more.`
          : `The ${team(hold.side)} has ${medals} as long as one of its units stands here.`;
    for (const hex of hold.hexes) found.push({ ...hex, kind: 'medal', medals: hold.medals, text });
  }
  if (mission.dataHex) {
    const text = 'Does Rebel infantry stand here when a Rebel turn begins? Then the Rebellion wins 1 medal, every time.';
    found.push({ ...mission.dataHex, kind: 'medal', medals: 1, text });
  }
  if (exits) {
    const unit = `${people(exits.side)} ${exits.infantryOnly ? 'infantry unit' : 'unit'}`;
    const worth = exits.sudden !== null ? `${exits.sudden} units off the map win the battle.` : `That wins ${plural(exits.medals, 'medal')}.`;
    const text = `Way out: a ${unit} that starts its move here can leave the map. ${worth}`.replace('a Imperial', 'an Imperial');
    const row = exits.side === 'rebel' ? minRow : maxRow;
    const hexes =
      exits.hexes === 'enemy-baseline'
        ? Array.from({ length: maxCol - minCol + 1 }, (_, i) => ({ col: minCol + i, row }))
        : exits.hexes;
    for (const hex of hexes) found.push({ ...hex, kind: 'exit', medals: exits.medals, text });
  }
  for (const hex of mission.officerExits ?? []) {
    const text = 'Way out: a Rebel unit with the officer that starts its move here can bring him to safety. Then the Rebellion wins at once.';
    found.push({ ...hex, kind: 'exit', medals: 0, text });
  }
  if (mission.ridge) {
    const text = 'The side that stands on this ridge draws 1 more card at the end of its turn. If it loses the ridge, it gives 1 card away.';
    found.push({ ...mission.ridge, kind: 'card', medals: 0, text });
  }
  return found;
}

function occupantSide(state: HothState, col: number, row: number): Side | null {
  return living(state).find((unit) => unit.col === col && unit.row === row)?.side ?? null;
}

function shuffle(items: string[], rng: { next: () => number }): string[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng.next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const tag = (side: Side) => (side === 'rebel' ? 'r' : 'e');
/** Words about a player in a line for `tell`: "Max" or "You", "Max’s" or "your", "plays" or "play". */
const who = (side: Side) => `{${tag(side)}}`;
const whose = (side: Side) => `{${tag(side)}’s}`;
const does = (side: Side, verb: string) =>
  `{${tag(side)}:${verb === 'are' ? 'is' : verb === 'have' ? 'has' : /(s|sh|ch|x|o)$/.test(verb) ? `${verb}es` : `${verb}s`}|${verb}}`;

/** A line as this player reads it: "You play Raid Left", and for everybody else "Max plays Raid Left". */
export function tell(line: string, players: HothState['players'], me: Side | null): string {
  return line.replace(/\{([re])(’s)?(?::([^|}]*)\|([^}]*))?\}/g, (_, t: string, owns, others, own, at: number) => {
    const side: Side = t === 'r' ? 'rebel' : 'empire';
    const mine = side === me;
    if (others !== undefined) return mine ? own : others;
    if (!mine) return `${players[sideIndex(side)].name}${owns ? '’s' : ''}`;
    const word = owns ? 'your' : 'you';
    return at === 0 || /[.!?] $/.test(line.slice(0, at)) ? word[0]!.toUpperCase() + word.slice(1) : word;
  });
}

/** What a log line says to this player. */
export const logText = (state: HothState, line: LogLine, me: Side | null): string =>
  line.told ? tell(line.told, state.players, me) : line.text;

function pushLog(state: HothState, told: string): void {
  const n = state.logCount ?? state.log.length;
  const text = tell(told, state.players, null);
  state.logCount = n + 1;
  state.log = [...state.log, { id: `h${n}`, text, turn: state.turn, ...(text === told ? {} : { told }) }].slice(-80);
}

/** A big moment: a line in the log, and the screens show it large for a moment. */
function announce(state: HothState, side: Side, kind: TableNews['kind'], told: string, card?: string): void {
  pushLog(state, told);
  state.news = { id: (state.news?.id ?? 0) + 1, side, kind, told, ...(card ? { card } : {}) };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** "Snowtroopers fire", "The AT-AT fires". */
const isMany = (name: string) => name.endsWith('s');

export function activePlayer(state: HothState): HothPlayer {
  return state.players[state.active];
}

export function sideIndex(side: Side): 0 | 1 {
  return side === 'rebel' ? 0 : 1;
}

/** The seat that has to decide now. A retreat and a lost ridge belong to the side they happened to. */
export function seatToAct(state: HothState): 0 | 1 {
  if (state.phase === 'ridge-discard' && state.ridgeDiscardSide) return sideIndex(state.ridgeDiscardSide);
  if (state.phase === 'retreat') {
    const unit = state.shot && unitById(state, state.shot.targetId);
    if (unit) return sideIndex(unit.side);
  }
  return state.active;
}

/** Whether the table waits for a computer player. */
export const computerActs = (state: HothState): boolean =>
  state.winner === null && state.phase !== 'over' && state.players[seatToAct(state)].isAi;

/** How many figures the unit started with. An elite snowspeeder unit has 4. */
export function fullFigures(unit: Pick<FieldUnit, 'kind' | 'badge'>): number {
  return unit.kind === 'speeder' && unit.badge === 'elite' ? 4 : UNIT_STATS[unit.kind].figures;
}

function living(state: HothState, side?: Side): FieldUnit[] {
  return state.units.filter((unit) => unit.figures > 0 && (side === undefined || unit.side === side));
}

export function unitById(state: HothState, id: string): FieldUnit | undefined {
  return state.units.find((unit) => unit.id === id);
}

function terrainAt(state: HothState, col: number, row: number): TerrainKind {
  return state.terrain[hexKey(col, row)] ?? 'open';
}

function occupied(state: HothState, col: number, row: number, ignoreId?: string): boolean {
  return state.units.some(
    (unit) => unit.figures > 0 && unit.id !== ignoreId && unit.col === col && unit.row === row
  );
}

function structureAt(state: HothState, col: number, row: number): FieldStructure | undefined {
  return state.structures.find((item) => item.alive && item.col === col && item.row === row);
}

function structureById(state: HothState, id: string): FieldStructure | undefined {
  return state.structures.find((item) => item.id === id && item.alive);
}

function stopsMovement(terrain: TerrainKind): boolean {
  return terrain === 'rocks' || terrain === 'building' || terrain === 'wreckage';
}

function canEnter(state: HothState, kind: UnitKind, col: number, row: number, ignore: boolean): boolean {
  if (structureAt(state, col, row)) return false;
  if (ignore) return true;
  const terrain = terrainAt(state, col, row);
  if (terrain === 'serac') return false;
  if (terrain === 'crevasse') return UNIT_STATS[kind].flying;
  if (terrain === 'ridge' && kind === 'atat') return false;
  return true;
}

function canRetreatInto(state: HothState, kind: UnitKind, col: number, row: number): boolean {
  if (structureAt(state, col, row)) return false;
  const terrain = terrainAt(state, col, row);
  if (terrain === 'serac') return false;
  if (terrain === 'crevasse') return UNIT_STATS[kind].flying;
  return true;
}

function pendingDef(state: HothState): CardDef | null {
  return state.pendingCardId ? cardDef(state.pendingCardId) : null;
}

function matchesRestriction(unit: FieldUnit, card: CardDef): boolean {
  const stats = UNIT_STATS[unit.kind];
  if (card.unitClass && stats.unitClass !== card.unitClass) return false;
  if (card.unitKind && unit.kind !== card.unitKind) return false;
  if (card.reducedOnly && unit.figures >= fullFigures(unit)) return false;
  return true;
}

function needsFallback(state: HothState, card: CardDef): boolean {
  if (!card.fallbackAny || (!card.unitClass && !card.unitKind)) return false;
  return !living(state, activePlayer(state).side).some((unit) => matchesRestriction(unit, card));
}

function bonusCard(state: HothState, unitId?: string): CardDef | null {
  if (state.fallbackOrder) return null;
  if (unitId && state.unbuffedIds.includes(unitId)) return null;
  return pendingDef(state);
}

function effectiveSlots(state: HothState, card: CardDef): OrderSlot[] {
  if (state.fallbackOrder) return [{ section: 'any', count: 1 }];
  if (card.pickSection) {
    const slot = card.slots[0] ?? { section: 'any' as const, count: 1 };
    return [{ section: 'any', count: slot.count, all: slot.all }];
  }
  return card.slots;
}

function slotMatches(state: HothState, unit: FieldUnit, slot: OrderSlot, card: CardDef): boolean {
  if (!state.fallbackOrder) {
    if (card.heal === 'all-infantry' && state.assistedUnitIds.length > 0) {
      if (!state.assistedUnitIds.includes(unit.id)) return false;
    } else if (!matchesRestriction(unit, card)) {
      return false;
    }
  }
  const section = slot.section === 'any' ? (state.chosenSection ?? 'any') : slot.section;
  if (section !== 'any' && !sectionsOf(unit.col, unit.row).includes(section)) return false;
  return true;
}

function matchingUnits(state: HothState, card: CardDef, slot: OrderSlot): FieldUnit[] {
  return living(state, activePlayer(state).side).filter((unit) => slotMatches(state, unit, slot, card));
}

function assignmentWorks(state: HothState, ids: string[]): boolean {
  const card = pendingDef(state);
  if (!card) return false;
  const extras = ids.filter((id) => state.unbuffedIds.includes(id));
  if (extras.length > 1) return false;
  for (const id of extras) {
    const unit = unitById(state, id);
    if (!unit || UNIT_STATS[unit.kind].unitClass !== 'infantry') return false;
  }
  const core = ids.filter((id) => !state.unbuffedIds.includes(id));
  const slots = effectiveSlots(state, card);
  const left = slots.map((slot) => (slot.all ? matchingUnits(state, card, slot).length : slot.count));
  const picked: FieldUnit[] = [];
  for (const id of core) {
    const unit = unitById(state, id);
    if (!unit) return false;
    const index = slots.findIndex((slot, slotIndex) => (left[slotIndex] ?? 0) > 0 && slotMatches(state, unit, slot, card));
    if (index < 0) return false;
    left[index] = (left[index] ?? 0) - 1;
    picked.push(unit);
  }
  if (!state.fallbackOrder && card.sameType && picked.length > 1) {
    const typed = UNIT_STATS[picked[0].kind].unitClass;
    if (picked.some((unit) => UNIT_STATS[unit.kind].unitClass !== typed)) return false;
  }
  if (!state.fallbackOrder && card.differentSections) {
    if (!differentOk(picked)) return false;
  }
  return true;
}

export function canOrderUnit(state: HothState, unitId: string): boolean {
  if (state.phase !== 'order' || state.winner !== null) return false;
  const unit = unitById(state, unitId);
  if (!unit || unit.figures <= 0 || unit.side !== activePlayer(state).side) return false;
  return !state.orderedIds.includes(unitId) && assignmentWorks(state, [...state.orderedIds, unitId]);
}

function differentOk(units: FieldUnit[]): boolean {
  const options = units.map((unit) => sectionsOf(unit.col, unit.row));
  const walk = (index: number, used: Set<Section>): boolean => {
    if (index === options.length) return true;
    for (const section of options[index] ?? []) {
      if (used.has(section)) continue;
      used.add(section);
      if (walk(index + 1, used)) return true;
      used.delete(section);
    }
    return false;
  };
  return walk(0, new Set());
}

export function orderLimit(state: HothState): number {
  if (state.phase === 'play' || state.phase === 'choose-section' || state.phase === 'over') return 0;
  const card = pendingDef(state);
  if (!card) return 0;
  return effectiveSlots(state, card).reduce((sum, slot) => {
    if (slot.all) return sum + matchingUnits(state, card, slot).length;
    return sum + slot.count;
  }, 0);
}

/** Whether the card would give an order to somebody. Without that it can still be swapped for a new one. */
export function cardPlayable(state: HothState, uid: string): boolean {
  const card = cardDef(uid);
  const units = living(state, activePlayer(state).side);
  if (units.length === 0) return false;
  if (card.fleet) return true;
  if (card.strike) return living(state).some((unit) => unit.side !== activePlayer(state).side);
  if (needsFallback(state, card)) return true;
  if (card.pickSection) {
    return SECTIONS.some((section) =>
      units.some((unit) => sectionsOf(unit.col, unit.row).includes(section) && matchesRestriction(unit, card))
    );
  }
  if (card.slots.length === 0) return false;
  return card.slots.some((slot) =>
    units.some((unit) => {
      if (!matchesRestriction(unit, card)) return false;
      return slot.section === 'any' || sectionsOf(unit.col, unit.row).includes(slot.section);
    })
  );
}

export function playableCardIds(state: HothState): string[] {
  if (state.phase !== 'play' || state.winner !== null) return [];
  return activePlayer(state).hand.filter((uid) => cardPlayable(state, uid));
}

function baseMove(unit: FieldUnit): { battleSteps: number; maxSteps: number } {
  const stats = UNIT_STATS[unit.kind];
  let battleSteps = stats.battleSteps;
  let maxSteps = stats.maxSteps;
  if (unit.badge === 'elite' && stats.unitClass === 'infantry') {
    battleSteps = Math.max(2, battleSteps);
    maxSteps = Math.max(2, maxSteps);
  }
  return { battleSteps, maxSteps };
}

function moveProfile(state: HothState, unit: FieldUnit): { battleSteps: number; maxSteps: number } {
  const stats = baseMove(unit);
  if (state.phase === 'relocate') return { battleSteps: 1, maxSteps: 1 };
  const card = bonusCard(state, unit.id);
  if (!card) return stats;
  if (card.noMove) return { battleSteps: 0, maxSteps: 0 };
  let maxSteps = stats.maxSteps + (card.extraMove ?? 0);
  let battleSteps = stats.battleSteps;
  if (card.extraMove && card.battleAfterExtra) battleSteps += card.extraMove;
  if (card.doubleOrder) {
    maxSteps += stats.maxSteps;
    battleSteps += stats.battleSteps;
  }
  if (card.noAttack) battleSteps = 0;
  return { battleSteps: Math.min(battleSteps, maxSteps), maxSteps };
}

export function reachableHexes(state: HothState, unitId: string): ReachHex[] {
  const unit = unitById(state, unitId);
  if (!unit) return [];
  const { battleSteps, maxSteps } = moveProfile(state, unit);
  if (maxSteps <= 0) return [];
  const ignore = state.phase !== 'relocate' && Boolean(bonusCard(state, unit.id)?.ignoreTerrain);
  const bounds = boundsOf(state);
  const steep = scenarioOf(state).steepRidges;
  const start = hexKey(unit.col, unit.row);
  const best = new Map<string, number>([[start, 0]]);
  const queue: { col: number; row: number; steps: number; hexes: number }[] = [
    { col: unit.col, row: unit.row, steps: 0, hexes: 0 },
  ];
  const found = new Map<string, ReachHex>();
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;
    if ((best.get(hexKey(current.col, current.row)) ?? -1) !== current.steps) continue;
    const here = terrainAt(state, current.col, current.row);
    for (const next of hexNeighbors(current.col, current.row, bounds)) {
      const terrain = terrainAt(state, next.col, next.row);
      if (!canEnter(state, unit.kind, next.col, next.row, ignore)) continue;
      if (occupied(state, next.col, next.row, unit.id)) continue;
      let cost = 1;
      if (!ignore && steep && terrain === 'ridge' && here !== 'ridge') cost = 2;
      const steps = current.steps + cost;
      if (steps > maxSteps) continue;
      const key = hexKey(next.col, next.row);
      const prev = best.get(key);
      if (prev !== undefined && prev <= steps) continue;
      best.set(key, steps);
      const stop = !ignore && stopsMovement(terrain);
      found.set(key, {
        col: next.col,
        row: next.row,
        steps,
        rushed: steps > battleSteps || (steps > 0 && stop),
        hexes: current.hexes + 1,
      });
      if (!stop) queue.push({ col: next.col, row: next.row, steps, hexes: current.hexes + 1 });
    }
  }
  return [...found.values()];
}

function blocksSight(
  state: HothState,
  col: number,
  row: number,
  ignoreTerrain: boolean,
  ridgeLane: boolean
): boolean {
  if (!ignoreTerrain) {
    const terrain = terrainAt(state, col, row);
    if (ridgeLane) {
      if (terrain === 'serac') return true;
      return terrain === 'ridge' && occupied(state, col, row);
    }
    if (
      terrain === 'rocks' ||
      terrain === 'ridge' ||
      terrain === 'serac' ||
      terrain === 'building' ||
      terrain === 'wreckage'
    ) {
      return true;
    }
    if (structureAt(state, col, row)) return true;
  }
  return occupied(state, col, row);
}

export function hasLineOfSight(
  state: HothState,
  from: { col: number; row: number },
  to: { col: number; row: number },
  ignoreTerrain = false
): boolean {
  const dist = hexDistance(from, to);
  if (dist <= 1) return true;
  const ridgeLane =
    !ignoreTerrain && terrainAt(state, from.col, from.row) === 'ridge' && terrainAt(state, to.col, to.row) === 'ridge';
  const bounds = boundsOf(state);
  const rayClear = (eps: readonly [number, number, number]): boolean => {
    const line = hexLine(from, to, eps);
    for (let i = 1; i < line.length - 1; i += 1) {
      const hex = line[i];
      if (!hex || !inBounds(hex.col, hex.row, bounds)) return false;
      if (blocksSight(state, hex.col, hex.row, ignoreTerrain, ridgeLane)) return false;
    }
    return true;
  };
  return rayClear([1e-6, 2e-6, -3e-6]) || rayClear([-1e-6, -2e-6, 3e-6]);
}

function adjacentAllies(state: HothState, unit: FieldUnit): number {
  return hexNeighbors(unit.col, unit.row, boundsOf(state)).filter((hex) =>
    living(state, unit.side).some((other) => other.col === hex.col && other.row === hex.row)
  ).length;
}

function attackDice(
  state: HothState,
  attacker: FieldUnit,
  target: FieldUnit | null,
  distance: number,
  ground: TerrainKind
): number {
  const table = UNIT_STATS[attacker.kind].dice;
  const base = table[distance] ?? 0;
  if (base <= 0) return 0;
  const card = bonusCard(state, attacker.id);
  let dice = base;
  if (card?.extraDie) dice += card.extraDie;
  if (card?.closeCombatDie && distance <= 1) dice += card.closeCombatDie;
  if (state.combatExpertiseArmed && distance <= 1) dice += 1;
  if (card?.adjacentDie) dice += adjacentAllies(state, attacker);
  if (card?.concentrated && target) {
    dice += Math.min(2, state.shotTargets.filter((id) => id === target.id).length);
  }
  if (state.desperateId === attacker.id) dice += 2;
  if (card?.diePenalty) dice -= card.diePenalty;
  const attackerClass = UNIT_STATS[attacker.kind].unitClass;
  const stand = terrainAt(state, attacker.col, attacker.row);
  if (!card?.ignoreTerrain && (stand === 'building' || stand === 'wreckage') && attackerClass === 'vehicle') {
    dice -= 2;
  }
  const ignoreProtection =
    state.routArmed || Boolean(card?.ignoreCloseTerrainProtection && distance <= 1);
  const protectedTarget = !ignoreProtection && (!target || target.kind !== 'atat');
  if (protectedTarget) {
    if (ground === 'ridge' && stand !== 'ridge') dice -= 1;
    if (ground === 'rocks' || ground === 'building' || ground === 'wreckage') {
      dice -= attackerClass === 'vehicle' ? 2 : 1;
    }
    if (target && ground === 'trench' && UNIT_STATS[target.kind].unitClass === 'infantry') dice -= 1;
  }
  if (target && scoutSpots(state, attacker, target)) dice += 1;
  return Math.max(0, dice);
}

function scoutSpots(state: HothState, attacker: FieldUnit, target: FieldUnit): boolean {
  return living(state, attacker.side).some(
    (unit) =>
      unit.id !== attacker.id &&
      unit.badge === 'scout' &&
      terrainAt(state, unit.col, unit.row) === 'ridge' &&
      hasLineOfSight(state, unit, target)
  );
}

export function canShootFrom(
  state: HothState,
  attacker: FieldUnit,
  col: number,
  row: number,
  target: FieldUnit
): boolean {
  if (attacker.pinned) return false;
  if (target.side === attacker.side || target.figures <= 0) return false;
  const card = bonusCard(state, attacker.id);
  if (card?.noAttack) return false;
  const dist = hexDistance({ col, row }, target);
  if (attackDice(state, attacker, target, dist, terrainAt(state, target.col, target.row)) <= 0) return false;
  const ignore = Boolean(card?.ignoreTerrain);
  return hasLineOfSight(state, { col, row }, target, ignore);
}

function canShootStructure(state: HothState, attacker: FieldUnit, structure: FieldStructure): boolean {
  // The shield generators and the ion cannon belong to the Rebellion.
  if (attacker.pinned || attacker.side === 'rebel') return false;
  const card = bonusCard(state, attacker.id);
  if (card?.noAttack) return false;
  const dist = hexDistance(attacker, structure);
  const ground = terrainAt(state, structure.col, structure.row);
  if (attackDice(state, attacker, null, dist, ground) <= 0) return false;
  const ignore = Boolean(card?.ignoreTerrain);
  return hasLineOfSight(state, attacker, structure, ignore);
}

export function attacksRemaining(state: HothState, attackerId: string): number {
  if (state.breakthrough) return 0;
  const card = bonusCard(state, attackerId);
  const bonus = (state.bonusShotId === attackerId ? 1 : 0) + (state.incursionId === attackerId ? 1 : 0);
  const allowed = 1 + (card?.extraAttacks ?? 0) + (card?.doubleOrder ? 1 : 0) + bonus;
  const taken = state.attacked.filter((id) => id === attackerId).length;
  return Math.max(0, allowed - taken);
}

export function legalTargets(state: HothState, attackerId: string): string[] {
  if (state.phase !== 'battle' || state.winner !== null || state.breakthrough) return [];
  const attacker = unitById(state, attackerId);
  if (!attacker || attacker.side !== activePlayer(state).side) return [];
  if (!state.orderedIds.includes(attackerId) || attacksRemaining(state, attackerId) <= 0) return [];
  if (state.moved[attackerId]?.rushed) return [];
  const units = living(state)
    .filter((target) => canShootFrom(state, attacker, attacker.col, attacker.row, target))
    .map((target) => target.id);
  const structures = state.structures
    .filter((item) => item.alive && canShootStructure(state, attacker, item))
    .map((item) => item.id);
  return [...units, ...structures];
}

function rollFaces(state: HothState, count: number): DieFace[] {
  const faces: DieFace[] = [];
  const queued = state.diceQueue.splice(0, Math.min(count, state.diceQueue.length));
  faces.push(...queued);
  if (faces.length < count) {
    const rng = createSeededRng(state.rngSeed);
    while (faces.length < count) {
      const index = Math.floor(rng.next() * DIE_FACES.length);
      faces.push(DIE_FACES[index] ?? 'miss');
    }
    state.rngSeed = rng.getState();
  }
  return faces;
}

function faceHits(face: DieFace, unitClass: UnitClass): boolean {
  if (face === 'blast') return true;
  if (face === 'infantry' && unitClass === 'infantry') return true;
  if (face === 'vehicle' && unitClass === 'vehicle') return true;
  return false;
}

type Hex = { col: number; row: number };

/** The hexes one step back from `at`: toward the unit's own side, or away from the attacker if the mission says so. */
function stepsBack(state: HothState, unit: FieldUnit, at: Hex, from: Hex | null): Hex[] {
  const toward = unit.side === 'empire' ? -1 : 1;
  return hexNeighbors(at.col, at.row, boundsOf(state)).filter((hex) => {
    if (!canRetreatInto(state, unit.kind, hex.col, hex.row)) return false;
    if (occupied(state, hex.col, hex.row, unit.id)) return false;
    return from ? hexDistance(hex, from) > hexDistance(at, from) : Math.sign(hex.row - at.row) === toward;
  });
}

function canGoBack(state: HothState, unit: FieldUnit, at: Hex, steps: number, from: Hex | null): boolean {
  return steps <= 0 || stepsBack(state, unit, at, from).some((hex) => canGoBack(state, unit, hex, steps - 1, from));
}

/**
 * Where the unit may go with its next step back. While a way for all steps is open, a way that ends too early
 * is not allowed (rulebook p. 7). The first one is what the computer takes.
 */
export function retreatHexes(state: HothState): Hex[] {
  const shot = state.shot;
  const unit = shot && unitById(state, shot.targetId);
  if (!shot || !unit || shot.steps <= 0) return [];
  const { from, steps } = shot;
  return stepsBack(state, unit, unit, from)
    .filter((hex) => canGoBack(state, unit, hex, steps - 1, from))
    .sort((a, b) => {
      const gap = from ? hexDistance(b, from) - hexDistance(a, from) : 0;
      return gap || Math.abs(a.col - unit.col) - Math.abs(b.col - unit.col);
    });
}

function declareWin(state: HothState, side: Side, reason: string): void {
  if (state.winner !== null) return;
  state.winner = sideIndex(side);
  state.phase = 'over';
  state.winTold = reason;
  state.winReason = tell(reason, state.players, null);
}

/** Counts medals won, or lost again (`amount` below 0), and ends the battle when there are enough. */
function countMedals(state: HothState, side: Side, amount: number, why: string): void {
  const player = state.players[sideIndex(side)];
  player.medals += amount;
  state.medalLog = [...(state.medalLog ?? []), { side, amount, why }];
  if (amount > 0) {
    const goal = player.medalGoal < 99 ? ` of ${player.medalGoal}` : '';
    pushLog(
      state,
      `${who(side)} ${does(side, 'take')} ${amount === 1 ? 'a medal' : `${amount} medals`} (${why}): ${player.medals}${goal}.`
    );
    if (player.medals >= player.medalGoal) {
      declareWin(state, side, `${who(side)} ${does(side, 'have')} ${plural(player.medals, 'medal')}.`);
    }
  } else {
    pushLog(state, `${who(side)} ${does(side, 'lose')} ${amount === -1 ? 'a medal' : `${-amount} medals`} (marked hex left).`);
  }
}

function grantMedals(state: HothState, side: Side, amount: number, why: string): void {
  if (amount > 0 && state.winner === null) countMedals(state, side, amount, why);
}

function holdOccupants(state: HothState): number {
  const hold = scenarioOf(state).hold;
  if (!hold) return 0;
  return hold.hexes.filter((hex) =>
    living(state, hold.side).some((unit) => {
      if (unit.col !== hex.col || unit.row !== hex.row) return false;
      if (hold.infantryOnly && UNIT_STATS[unit.kind].unitClass !== 'infantry') return false;
      return true;
    })
  ).length;
}

function syncHolds(state: HothState): void {
  const hold = scenarioOf(state).hold;
  if (!hold) return;
  const occupied = holdOccupants(state);
  if (hold.permanent) {
    if (occupied > 0 && !state.holdClaimed) {
      state.holdClaimed = true;
      grantMedals(state, hold.side, hold.medals, 'mission goal reached');
    }
  } else {
    let raw = hold.perHex ? occupied * hold.medals : occupied > 0 ? hold.medals : 0;
    if (hold.cap !== null) raw = Math.min(hold.cap, raw);
    const delta = raw - state.holdCurrent;
    state.holdCurrent = raw;
    if (delta !== 0) countMedals(state, hold.side, delta, 'marked hex held');
  }
  if (hold.suddenAll && occupied === hold.hexes.length) {
    declareWin(state, hold.side, `${who(hold.side)} ${does(hold.side, 'hold')} all ${hold.hexes.length} marked hexes.`);
  }
}

function checkWipe(state: HothState): void {
  if (state.winner !== null) return;
  const rebels = living(state, 'rebel').length;
  const empire = living(state, 'empire').length;
  if (rebels === 0 || empire === 0) {
    const side: Side = rebels === 0 ? 'empire' : 'rebel';
    declareWin(state, side, `No ${side === 'empire' ? 'Rebel' : 'Imperial'} unit is left on the map.`);
  }
}

function removeUnit(state: HothState, victim: FieldUnit, victor: Side): number {
  const scenario = scenarioOf(state);
  const medals = scenario.noKill.includes(victor) ? 0 : victim.medalValue;
  const kind = victim.kind;
  const name = UNIT_STATS[kind].name;
  if (state.officerCarrier === victim.id) {
    state.officerCarrier = null;
    state.officerLeave = false;
  }
  state.units = state.units.filter((unit) => unit.id !== victim.id);
  grantMedals(state, victor, medals, `${name} destroyed`);
  if (missionOf(state).respawn && victim.side === 'empire' && kind === 'snowtrooper') {
    // A loss on the Empire's own turn waits one extra Empire turn.
    if (activePlayer(state).side === 'empire') state.respawnNext += 1;
    else state.respawnNow += 1;
    pushLog(state, 'New Snowtroopers are on their way to the Imperial edge of the map.');
  }
  const sudden = scenario.killSudden;
  if (sudden && sudden.side === victor && sudden.kind === kind) {
    const bag = state.kills[victor];
    bag[kind] = (bag[kind] ?? 0) + 1;
    if ((bag[kind] ?? 0) >= sudden.count) {
      const what = kind === 'atat' ? 'AT-ATs' : `units of ${name}`;
      declareWin(state, victor, `${who(victor)} ${does(victor, 'have')} destroyed ${sudden.count} ${what}.`);
    }
  }
  checkWipe(state);
  return medals;
}

/** Turns the dice into losses, and sends the target back as far as nobody has to choose a hex. */
function settleRoll(
  state: HothState,
  shot: OpenShot,
  hits: number,
  arrows: number,
  victor: Side
): Required<Pick<RollRecord, 'before' | 'after' | 'retreats' | 'lostToRetreat' | 'eliminated' | 'medals'>> {
  const victim = unitById(state, shot.targetId);
  if (!victim) throw new Error('The target is gone.');
  const stats = UNIT_STATS[victim.kind];
  const before = victim.figures;
  victim.figures = Math.max(0, before - hits);
  let flags = victim.figures > 0 && !stats.ignoreRetreat ? arrows : 0;
  if (stats.unitClass === 'infantry' && terrainAt(state, victim.col, victim.row) === 'trench') flags = Math.max(0, flags - 1);
  let steps = flags;
  while (steps > 0 && !canGoBack(state, victim, victim, steps, shot.from)) steps -= 1;
  const lostToRetreat = Math.min(victim.figures, flags - steps);
  victim.figures -= lostToRetreat;
  const eliminated = victim.figures <= 0;
  if (eliminated) steps = 0;
  if (steps > 0 && state.officerCarrier === victim.id) {
    state.officerCarrier = null;
    state.officerLeave = false;
  }
  state.shot = { ...shot, steps };
  return { before, after: victim.figures, retreats: steps, lostToRetreat, eliminated, medals: 0 };
}

/** Everything after the dice: the unit is taken off the map or goes back, and the shot is closed. */
function finishShot(state: HothState, victor: Side): void {
  const shot = state.shot;
  const victim = shot && unitById(state, shot.targetId);
  if (shot && victim && victim.figures <= 0) {
    const medals = removeUnit(state, victim, victor);
    if (state.lastRoll) state.lastRoll.medals = medals;
  }
  walkBack(state);
}

function walkBack(state: HothState): void {
  const shot = state.shot;
  if (!shot) return;
  for (;;) {
    const unit = unitById(state, shot.targetId);
    const ways = retreatHexes(state);
    if (!unit || shot.steps <= 0 || !ways[0]) break;
    if (ways.length > 1 && !state.players[sideIndex(unit.side)].isAi) {
      state.phase = 'retreat';
      return;
    }
    unit.col = ways[0].col;
    unit.row = ways[0].row;
    shot.steps -= 1;
  }
  closeShot(state, shot);
}

function closeShot(state: HothState, shot: OpenShot): void {
  state.shot = null;
  if (state.winner !== null) {
    state.phase = 'over';
    state.strike = null;
    return;
  }
  state.phase = shot.resume;
  syncHolds(state);
  checkOfficer(state);
  if (state.winner !== null) return;
  if (shot.resume === 'strike') {
    const plan = state.strike;
    const side = activePlayer(state).side;
    if (!plan || plan.targetsLeft <= 0 || !living(state).some((unit) => unit.side !== side && !plan.struck.includes(unit.id))) {
      finishStrike(state);
    }
  } else {
    const shooter = unitById(state, shot.attackerId);
    if (
      shooter?.badge === 'shock' &&
      !state.breakthroughUsed &&
      hexDistance(shooter, shot.start) <= 1 &&
      canEnter(state, shooter.kind, shot.start.col, shot.start.row, false) &&
      !occupied(state, shot.start.col, shot.start.row, shooter.id)
    ) {
      state.breakthrough = { unitId: shooter.id, col: shot.start.col, row: shot.start.row };
    }
  }
  syncRidge(state);
}

/** The owner of a unit that is pushed back picks the hex (rulebook p. 7). */
export function retreatUnit(state: HothState, col: number, row: number): StepResult {
  if (state.phase !== 'retreat' || !state.shot) return fail('No unit has to go back.');
  if (!retreatHexes(state).some((hex) => hex.col === col && hex.row === row)) return fail('The unit cannot go back there.');
  const next = cloneState(state);
  const unit = unitById(next, state.shot.targetId);
  if (!unit || !next.shot) return fail('That unit is gone.');
  unit.col = col;
  unit.row = row;
  next.shot.steps -= 1;
  walkBack(next);
  return ok(next);
}

function leaderFor(side: Side, requested: LeaderId | undefined, fallback: LeaderId): LeaderId {
  const id = requested ?? fallback;
  const known = LEADERS.find((leader) => leader.id === id && leader.side === side);
  return known ? known.id : fallback;
}

export function campaignCardIdsForSide(side: Side): string[] {
  return CAMPAIGN_CARDS.filter((card) => card.factions.includes(side)).map((card) => card.id);
}

function normalizeCampaignIds(side: Side, requested?: string[]): string[] {
  const valid = campaignCardIdsForSide(side);
  if (requested === undefined) return valid;
  const picked = new Set(requested);
  return valid.filter((id) => picked.has(id));
}

function campaignUids(side: Side, enabled: boolean, selectedIds: string[]): string[] {
  if (!enabled) return [];
  const picked = new Set(selectedIds);
  return CARD_DEFS.filter(
    (card) => card.group === 'campaign' && card.factions.includes(side) && picked.has(card.id)
  ).map((card) => `${side}:${card.id}:0`);
}

function buildDeck(side: Side, leader: LeaderId, rng: { next: () => number }): string[] {
  const ids: string[] = [];
  for (const card of CARD_DEFS) {
    if (card.group === 'campaign') continue;
    if (!card.factions.includes(side)) continue;
    if (card.group === 'general' && card.leader !== leader) continue;
    for (let copy = 0; copy < card.copies; copy += 1) ids.push(`${side}:${card.id}:${copy}`);
  }
  return shuffle(ids, rng);
}

export interface CreateHothOptions {
  scenarioId: ScenarioId;
  rebelName: string;
  empireName: string;
  aiSide: 'none' | Side;
  rebelLeader?: LeaderId;
  empireLeader?: LeaderId;
  campaignEnabled?: boolean;
  rebelCampaignIds?: string[];
  empireCampaignIds?: string[];
  seed?: number;
  diceQueue?: DieFace[];
}

export function createHothGame(options: CreateHothOptions): HothState {
  const scenario = SCENARIO_BY_ID[options.scenarioId] ?? SCENARIOS[0];
  const initialSeed = options.seed !== undefined ? resolveGameSeed(options.seed) : generateCryptoSeed();
  const rng = createSeededRng(initialSeed);
  const rebelLeader = leaderFor('rebel', options.rebelLeader, 'leia');
  const empireLeader = leaderFor('empire', options.empireLeader, 'veers');
  const campaignEnabled = options.campaignEnabled ?? true;
  const rebelCampaignIds = normalizeCampaignIds('rebel', options.rebelCampaignIds);
  const empireCampaignIds = normalizeCampaignIds('empire', options.empireCampaignIds);
  const terrain: Record<string, TerrainKind> = {};
  for (const tile of scenario.terrain) terrain[hexKey(tile.col, tile.row)] = tile.kind;
  const units: FieldUnit[] = scenario.units.map((placement, index) => ({
    id: `u${index + 1}`,
    side: placement.side,
    kind: placement.kind,
    col: placement.col,
    row: placement.row,
    figures: placement.figures,
    medalValue: placement.medalValue,
    ...(placement.badge ? { badge: placement.badge } : {}),
    ...(placement.pinned ? { pinned: true } : {}),
  }));
  const structures: FieldStructure[] = scenario.structures.map((item) => ({
    id: item.id,
    kind: item.kind,
    col: item.col,
    row: item.row,
    alive: true,
  }));
  const mk = (id: 'p_1' | 'p_2', side: Side, name: string, handSize: number, leader: LeaderId): HothPlayer => {
    const deck = buildDeck(side, leader, rng);
    const chosenCampaignIds = side === 'rebel' ? rebelCampaignIds : empireCampaignIds;
    return {
      id,
      side,
      name: name.trim() || (side === 'rebel' ? 'Rebel Alliance' : 'Galactic Empire'),
      isAi: options.aiSide === side,
      leader,
      hand: deck.splice(0, handSize),
      deck,
      discard: [],
      campaign: campaignUids(side, campaignEnabled, chosenCampaignIds),
      medals: 0,
      medalGoal: side === 'rebel' ? scenario.rebelGoal : scenario.empireGoal,
      handSize,
    };
  };
  const state: HothState = {
    setup: {
      scenarioId: scenario.id,
      rebelName: options.rebelName,
      empireName: options.empireName,
      aiSide: options.aiSide,
      rebelLeader,
      empireLeader,
      campaignEnabled,
      rebelCampaignIds,
      empireCampaignIds,
    },
    scenarioName: scenario.name,
    briefing: scenario.briefing,
    turn: 1,
    active: sideIndex(scenario.first),
    players: [
      mk('p_1', 'rebel', options.rebelName, scenario.rebelHand, rebelLeader),
      mk('p_2', 'empire', options.empireName, scenario.empireHand, empireLeader),
    ],
    units,
    terrain,
    structures,
    minCol: scenario.minCol,
    maxCol: scenario.maxCol,
    minRow: scenario.minRow,
    maxRow: scenario.maxRow,
    holdCurrent: 0,
    holdClaimed: false,
    exitCount: 0,
    kills: { rebel: {}, empire: {} },
    ionCharge: 0,
    ionFired: false,
    bonusShotId: null,
    breakthroughUsed: false,
    breakthrough: null,
    phase: 'play',
    pendingCardId: null,
    chosenSection: null,
    orderedIds: [],
    moved: {},
    attacked: [],
    shotTargets: [],
    relocatedIds: [],
    unbuffedIds: [],
    assistedUnitIds: [],
    reconChoices: [],
    desperateId: null,
    combatExpertiseArmed: false,
    routArmed: false,
    specialOrders: false,
    fallbackOrder: false,
    strike: null,
    aim: null,
    aimCard: null,
    log: [],
    lastRoll: null,
    diceQueue: [...(options.diceQueue ?? [])],
    seed: initialSeed,
    rngSeed: rng.getState(),
    winner: null,
    winReason: null,
    nextUnit: units.length + 1,
    airTokens: MISSIONS[scenario.id]?.airTokens ?? 0,
    airUsed: false,
    officer: null,
    officerCarrier: null,
    officerLeave: false,
    respawnNow: 0,
    respawnNext: 0,
    ridgeSide: null,
    ridgeDiscardSide: null,
    resumePhase: null,
    deploy: null,
  };
  const mission = missionOf(state);
  if (mission.officer) state.officer = { ...mission.officer };
  if (mission.ridge) state.ridgeSide = occupantSide(state, mission.ridge.col, mission.ridge.row);
  pushLog(
    state,
    `${scenario.name}. ${leaderName(state.players[0].leader)} leads the Rebellion. ${leaderName(state.players[1].leader)} leads the Empire. ${state.players[state.active].name} takes the first turn.`
  );
  syncHolds(state);
  scoreData(state);
  return state;
}

/** "Snowtroopers", "the AT-AT". */
const nameOf = (unit: Pick<FieldUnit, 'kind'>) =>
  `${isMany(UNIT_STATS[unit.kind].name) ? '' : 'the '}${UNIT_STATS[unit.kind].name}`;

/** "2 × Snowtroopers and the AT-AT". */
function describeOrders(state: HothState): string {
  const count = new Map<UnitKind, number>();
  for (const id of state.orderedIds) {
    const unit = unitById(state, id);
    if (unit) count.set(unit.kind, (count.get(unit.kind) ?? 0) + 1);
  }
  const parts = [...count].map(([kind, n]) => (n > 1 ? `${n} × ${UNIT_STATS[kind].name}` : nameOf({ kind })));
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

function applyHeal(state: HothState): void {
  const card = pendingDef(state);
  if (!card?.heal || card.heal === 'all-infantry' || state.fallbackOrder) return;
  for (const id of state.orderedIds) {
    if (state.unbuffedIds.includes(id)) continue;
    const unit = unitById(state, id);
    if (!unit) continue;
    const max = fullFigures(unit);
    if (card.reducedOnly && unit.figures >= max) continue;
    const before = unit.figures;
    unit.figures = card.heal === 'full' ? max : Math.min(max, unit.figures + 1);
    if (unit.figures !== before) {
      pushLog(state, `${whose(unit.side)} ${UNIT_STATS[unit.kind].name} are back to ${plural(unit.figures, 'figure')}.`);
    }
  }
}

function fillOrders(state: HothState, card: CardDef): void {
  const ids: string[] = [];
  for (const slot of effectiveSlots(state, card)) {
    const matches = matchingUnits(state, card, slot);
    const take = slot.all ? matches : matches.slice(0, slot.count);
    for (const unit of take) ids.push(unit.id);
  }
  state.orderedIds = [...new Set(ids)];
  applyHeal(state);
  state.phase = card.noMove ? 'battle' : 'move';
  pushLog(state, state.orderedIds.length ? `Orders for ${describeOrders(state)}.` : 'No unit gets an order.');
}

/**
 * A card that fits none of the player's units still counts as played (rulebook p. 5): it is discarded, a new one
 * is drawn, and the turn is over.
 */
function swapCard(state: HothState, cardUid: string): StepResult {
  const next = cloneState(state);
  const actor = activePlayer(next);
  actor.hand = actor.hand.filter((uid) => uid !== cardUid);
  actor.fresh = [];
  next.pendingCardId = cardUid;
  announce(
    next,
    actor.side,
    'swap',
    `${who(actor.side)} ${does(actor.side, 'have')} no unit there and ${does(actor.side, 'swap')} ${cardDef(cardUid).name} for a new card.`,
    cardUid
  );
  endByItself(next);
  return ok(next);
}

export function playCommand(state: HothState, cardUid: string): StepResult {
  if (state.winner !== null) return fail('The battle is over.');
  if (state.phase !== 'play') return fail('Finish the card you played first.');
  const player = activePlayer(state);
  if (!player.hand.includes(cardUid)) return fail('That card is not in your hand.');
  if (!cardPlayable(state, cardUid)) return swapCard(state, cardUid);
  const def = cardDef(cardUid);
  const next = cloneState(state);
  const actor = next.players[next.active];
  actor.hand = actor.hand.filter((uid) => uid !== cardUid);
  actor.fresh = [];
  next.pendingCardId = cardUid;
  next.chosenSection = null;
  next.orderedIds = [];
  next.moved = {};
  next.attacked = [];
  next.shotTargets = [];
  next.relocatedIds = [];
  next.assistedUnitIds = [];
  next.reconChoices = [];
  next.fallbackOrder = needsFallback(next, def);
  next.aim = null;
  next.aimCard = null;
  announce(next, actor.side, 'card', `${who(actor.side)} ${does(actor.side, 'play')} ${def.name}.`, cardUid);
  if (def.fleet) {
    next.phase = 'fleet';
    return ok(next);
  }
  if (def.strike) {
    next.phase = 'strike';
    next.strike = {
      dice: def.strike.dice,
      targetsLeft: def.strike.targets,
      retreatHits: def.strike.retreatHits,
      ignoreTerrain: def.strike.ignoreTerrain,
      then: def.strike.then,
      struck: [],
      card: cardUid,
    };
    return ok(next);
  }
  if (next.fallbackOrder) {
    next.phase = 'order';
    pushLog(next, 'The card finds none of its units. Any 1 unit may act, without the bonus of the card.');
    return ok(next);
  }
  if (def.heal === 'all-infantry') {
    const healedIds: string[] = [];
    for (const unit of living(next, actor.side)) {
      const stats = UNIT_STATS[unit.kind];
      if (stats.unitClass !== 'infantry') continue;
      if (unit.figures < stats.figures) {
        unit.figures = Math.min(stats.figures, unit.figures + 1);
        healedIds.push(unit.id);
      }
    }
    next.assistedUnitIds = healedIds;
    pushLog(
      next,
      healedIds.length > 0
        ? `Assistance brings 1 figure back to ${plural(healedIds.length, 'infantry unit')}. One of them may act.`
        : 'No infantry unit has lost a figure. Any 1 infantry unit may act.'
    );
    next.phase = 'order';
    return ok(next);
  }
  if (def.pickSection) {
    next.phase = 'choose-section';
    return ok(next);
  }
  if (def.slots.length > 0 && def.slots.every((slot) => slot.all)) {
    fillOrders(next, def);
    return ok(next);
  }
  next.phase = 'order';
  return ok(next);
}

export function chooseSection(state: HothState, section: Section): StepResult {
  if (state.phase !== 'choose-section') return fail('This order does not ask you to pick a section.');
  const card = pendingDef(state);
  if (!card) return fail('Play an order first.');
  const next = cloneState(state);
  next.chosenSection = section;
  const slots = effectiveSlots(next, card);
  const match = living(next, activePlayer(next).side).some((unit) =>
    slots.some((slot) => slotMatches(next, unit, slot, card))
  );
  if (!match) return fail('No unit of yours matches that section.');
  const { side } = activePlayer(next);
  pushLog(next, `${who(side)} ${does(side, 'choose')} the ${section === 'center' ? 'center' : `${section} side`}.`);
  if (card.slots.every((slot) => slot.all)) fillOrders(next, card);
  else next.phase = 'order';
  return ok(next);
}

export function toggleOrder(state: HothState, unitId: string): StepResult {
  if (state.phase !== 'order') return fail('Choose units only while giving orders.');
  const unit = unitById(state, unitId);
  if (!unit || unit.side !== activePlayer(state).side) return fail('Choose one of your units.');
  const already = state.orderedIds.includes(unitId);
  const nextIds = already ? state.orderedIds.filter((id) => id !== unitId) : [...state.orderedIds, unitId];
  if (already) {
    const next = cloneState(state);
    next.orderedIds = nextIds;
    next.unbuffedIds = next.unbuffedIds.filter((id) => id !== unitId);
    return ok(next);
  }
  if (assignmentWorks(state, nextIds)) {
    const next = cloneState(state);
    next.orderedIds = nextIds;
    return ok(next);
  }
  return fail('This card does not reach that unit.');
}

/** A support card that strikes can be taken back until its first dice. */
const supportStrike = (state: HothState): StrikeState | null =>
  state.phase === 'strike' && state.strike?.card && state.strike.struck.length === 0 && cardDef(state.strike.card).campaign
    ? state.strike
    : null;

export function canUndoCommand(state: HothState): boolean {
  if (state.winner !== null) return false;
  if (supportStrike(state)) return true;
  if (!state.pendingCardId || state.incursionId) return false;
  if (state.phase === 'order' || state.phase === 'choose-section' || state.phase === 'fleet') {
    return true;
  }
  if (state.phase === 'strike') {
    return Boolean(state.strike && state.strike.struck.length === 0);
  }
  const def = cardDef(state.pendingCardId);
  const isAutoFilledAll =
    def.slots.length > 0 && def.slots.every((slot) => slot.all) && !state.fallbackOrder && !def.heal;
  if (!isAutoFilledAll) return false;
  const initialPhase: HothPhase = def.noMove ? 'battle' : 'move';
  if (state.phase !== initialPhase) return false;
  return (
    Object.keys(state.moved).length === 0 &&
    state.attacked.length === 0 &&
    state.shotTargets.length === 0 &&
    state.relocatedIds.length === 0 &&
    !state.desperateId &&
    !state.routArmed &&
    !state.breakthrough &&
    !state.officerLeave
  );
}

export function undoCommand(state: HothState): StepResult {
  if (!canUndoCommand(state)) return fail('This card can no longer be taken back.');
  const next = cloneState(state);
  const actor = next.players[next.active];
  const strike = supportStrike(state);
  if (strike) {
    actor.campaign.push(strike.card!);
    next.strike = null;
    next.phase = strike.then as HothPhase;
    pushLog(next, `${who(actor.side)} ${does(actor.side, 'take')} ${cardDef(strike.card!).name} back.`);
    return ok(next);
  }
  const uid = next.pendingCardId;
  if (!uid) return fail('This card can no longer be taken back.');
  const def = cardDef(uid);
  if (!actor.hand.includes(uid)) actor.hand.push(uid);
  if (next.unbuffedIds.length > 0) {
    const scoutUid = 'empire:field-scout:0';
    if (!actor.campaign.includes(scoutUid)) actor.campaign.push(scoutUid);
  }
  if (next.assistedUnitIds.length > 0) {
    for (const id of next.assistedUnitIds) {
      const unit = unitById(next, id);
      if (unit && unit.figures > 1) unit.figures -= 1;
    }
    next.assistedUnitIds = [];
  }
  next.phase = 'play';
  next.pendingCardId = null;
  next.chosenSection = null;
  next.orderedIds = [];
  next.unbuffedIds = [];
  next.fallbackOrder = false;
  next.strike = null;
  next.moved = {};
  next.attacked = [];
  next.shotTargets = [];
  next.relocatedIds = [];
  next.aim = null;
  next.aimCard = null;
  pushLog(next, `${who(actor.side)} ${does(actor.side, 'take')} ${def.name} back into the hand.`);
  return ok(next);
}

export function lockOrders(state: HothState): StepResult {
  if (state.phase !== 'order') return fail('You are not choosing units.');
  if (state.orderedIds.length === 0) return fail('Choose at least one unit.');
  if (!assignmentWorks(state, state.orderedIds)) return fail('The card does not reach those units.');
  const next = cloneState(state);
  next.aim = null;
  next.aimCard = null;
  applyHeal(next);
  const card = pendingDef(next);
  const skipMove = Boolean(card?.noMove) && !next.fallbackOrder;
  next.phase = skipMove ? 'battle' : 'move';
  pushLog(next, `Orders for ${describeOrders(next)}.`);
  return ok(next);
}

export function moveUnit(state: HothState, unitId: string, col: number, row: number): StepResult {
  if (state.phase !== 'move' && state.phase !== 'relocate') return fail('No unit can move now.');
  if (!state.orderedIds.includes(unitId)) return fail('That unit has no order.');
  if (state.phase === 'relocate') {
    if (!state.attacked.includes(unitId)) return fail('Only units that fired may move now.');
    if (state.relocatedIds.includes(unitId)) return fail('That unit has moved already.');
  } else if (!mayMove(state, unitId)) return fail('That unit has moved already.');
  const dest = reachableHexes(state, unitId).find((hex) => hex.col === col && hex.row === row);
  if (!dest) return fail('That hex is out of reach.');
  const next = cloneState(state);
  const unit = unitById(next, unitId);
  if (!unit) return fail('That unit is gone.');
  const from = { col: unit.col, row: unit.row };
  unit.col = col;
  unit.row = row;
  if (unit.pinned && terrainAt(next, col, row) !== 'building') unit.pinned = false;
  if (next.phase === 'relocate') next.relocatedIds = [...next.relocatedIds, unitId];
  else next.moved = { ...next.moved, [unitId]: { steps: dest.steps, rushed: dest.rushed } };
  pushLog(next, `${who(unit.side)} ${does(unit.side, 'move')} ${nameOf(unit)} ${plural(dest.hexes, 'hex', 'hexes')}.`);
  syncHolds(next);
  carryOfficer(next, unit, from);
  return ok(next);
}

/** Whether the unit has not used its move of the phase `move` yet. With Incursion only that one unit moves again. */
export const mayMove = (state: HothState, unitId: string): boolean =>
  state.orderedIds.includes(unitId) && !state.moved[unitId] && (!state.incursionId || state.incursionId === unitId);

function exitHexes(state: HothState): { col: number; row: number }[] {
  const rule = scenarioOf(state).exits;
  if (!rule) return [];
  if (rule.hexes !== 'enemy-baseline') return rule.hexes;
  const row = rule.side === 'rebel' ? state.minRow : state.maxRow;
  const hexes: { col: number; row: number }[] = [];
  for (let col = state.minCol; col <= state.maxCol; col += 1) hexes.push({ col, row });
  return hexes;
}

export function canExit(state: HothState, unitId: string): boolean {
  if (state.phase !== 'move' || state.winner !== null) return false;
  const rule = scenarioOf(state).exits;
  const unit = unitById(state, unitId);
  if (!rule || !unit || unit.side !== rule.side) return false;
  if (!mayMove(state, unitId)) return false;
  if (moveProfile(state, unit).maxSteps < 1) return false;
  if (rule.infantryOnly && UNIT_STATS[unit.kind].unitClass !== 'infantry') return false;
  return exitHexes(state).some((hex) => hex.col === unit.col && hex.row === unit.row);
}

export function exitUnit(state: HothState, unitId: string): StepResult {
  if (!canExit(state, unitId)) return fail('That unit cannot leave the map.');
  const rule = scenarioOf(state).exits;
  if (!rule) return fail('This mission has no exit.');
  const next = cloneState(state);
  const unit = unitById(next, unitId);
  if (!unit) return fail('That unit is gone.');
  const name = UNIT_STATS[unit.kind].name;
  if (next.officerCarrier === unitId) {
    next.officerCarrier = null;
    next.officerLeave = false;
  }
  next.units = next.units.filter((item) => item.id !== unitId);
  next.exitCount += 1;
  next.orderedIds = next.orderedIds.filter((id) => id !== unitId);
  pushLog(next, `${who(unit.side)} ${does(unit.side, 'lead')} ${nameOf(unit)} off the map.`);
  grantMedals(next, rule.side, rule.medals, `${name} off the map`);
  if (rule.sudden !== null && next.exitCount >= rule.sudden) {
    declareWin(next, rule.side, `${who(rule.side)} ${does(rule.side, 'have')} led ${rule.sudden} units off the map.`);
  }
  syncHolds(next);
  checkOfficer(next);
  syncRidge(next);
  return ok(next);
}

export function takeBreakthrough(state: HothState): StepResult {
  const offer = state.breakthrough;
  if (!offer || state.phase !== 'battle') return fail('No unit can advance now.');
  const next = cloneState(state);
  const unit = unitById(next, offer.unitId);
  if (!unit) return fail('That unit is gone.');
  if (!canEnter(next, unit.kind, offer.col, offer.row, false) || occupied(next, offer.col, offer.row, unit.id)) {
    return fail('That hex is blocked.');
  }
  const from = { col: unit.col, row: unit.row };
  unit.col = offer.col;
  unit.row = offer.row;
  if (unit.pinned && terrainAt(next, offer.col, offer.row) !== 'building') unit.pinned = false;
  next.breakthrough = null;
  next.breakthroughUsed = true;
  const terrain = terrainAt(next, offer.col, offer.row);
  if (stopsMovement(terrain)) {
    const prior = next.moved[unit.id]?.steps ?? 1;
    next.moved = { ...next.moved, [unit.id]: { steps: Math.max(1, prior), rushed: true } };
  } else {
    next.bonusShotId = unit.id;
  }
  syncHolds(next);
  carryOfficer(next, unit, from);
  pushLog(next, `${who(unit.side)} ${does(unit.side, 'advance')} ${nameOf(unit)} into the free hex.`);
  return ok(next);
}

export function skipBreakthrough(state: HothState): StepResult {
  if (!state.breakthrough) return fail('No unit can advance now.');
  const next = cloneState(state);
  next.breakthrough = null;
  next.breakthroughUsed = true;
  return ok(next);
}

export function fireIonCannon(state: HothState): StepResult {
  if (state.phase !== 'play') return fail('Fire the ion cannon instead of playing a card.');
  if (state.winner !== null) return fail('The battle is over.');
  const ion = scenarioOf(state).ion;
  if (!ion) return fail('This mission has no ion cannon.');
  if (activePlayer(state).side !== 'rebel') return fail('Only the Rebellion fires the ion cannon.');
  if (state.ionCharge < ion.need) return fail('The ion cannon is not charged.');
  const next = cloneState(state);
  next.ionCharge = 0;
  next.ionFired = true;
  announce(next, 'rebel', 'ion', `${who('rebel')} ${does('rebel', 'fire')} the ion cannon. A transport gets away.`);
  grantMedals(next, 'rebel', ion.medals, 'ion cannon fired');
  if (next.winner === null) passTurn(next, false);
  return ok(next);
}

export function lockMovement(state: HothState): StepResult {
  if (state.phase !== 'move') return fail('You are not moving.');
  const next = cloneState(state);
  next.phase = 'battle';
  next.aim = null;
  next.aimCard = null;
  return ok(next);
}

/** The faces as they count: with Force Powers a retreat arrow is a blast. */
const asCounted = (faces: DieFace[], arrowsAreBlasts: boolean): DieFace[] =>
  arrowsAreBlasts ? faces.map((face) => (face === 'retreat' ? 'blast' : face)) : faces;

/** An E-Web that has not moved rolls the dice that missed once more. */
function rollMissesAgain(state: HothState, faces: DieFace[], useful: (face: DieFace) => boolean): DieFace[] {
  const kept = faces.filter(useful);
  const misses = faces.length - kept.length;
  if (misses === 0) return faces;
  pushLog(state, `The E-Web rolls ${misses === 1 ? '1 die' : `${misses} dice`} again.`);
  return [...kept, ...rollFaces(state, misses)];
}

function scoreStructure(state: HothState, shooter: FieldUnit, structure: FieldStructure): number {
  structure.alive = false;
  const score = scenarioOf(state).structuresScore;
  if (!score || score.side !== shooter.side) return 0;
  const { side } = shooter;
  const name = structureName(structure);
  if (score.medals > 0) grantMedals(state, side, score.medals, `${name} destroyed`);
  if (score.suddenEach) {
    declareWin(state, side, `${who(side)} ${does(side, 'have')} destroyed the ${name}.`);
  }
  if (score.suddenAll && state.structures.every((item) => !item.alive)) {
    declareWin(state, side, `${who(side)} ${does(side, 'have')} destroyed every ${name}.`);
  }
  return score.medals;
}

const structureName = (structure: Pick<FieldStructure, 'kind'>) =>
  structure.kind === 'ion' ? 'ion cannon' : 'shield generator';

function attackStructure(state: HothState, attackerId: string, structure: FieldStructure): StepResult {
  const next = cloneState(state);
  const shooter = unitById(next, attackerId);
  const target = structureById(next, structure.id);
  if (!shooter || !target) return fail('It is gone already.');
  const arrowsAreBlasts = Boolean(bonusCard(next, attackerId)?.retreatsAsBlasts);
  const count = diceFor(next, shooter, target.id);
  useRout(next, shooter, target.id, count);
  let faces = asCounted(rollFaces(next, count), arrowsAreBlasts);
  if (shooter.badge === 'eweb' && !next.moved[attackerId]) {
    faces = asCounted(rollMissesAgain(next, faces, (face) => face === 'blast'), arrowsAreBlasts);
  }
  const destroyed = faces.includes('blast');
  const name = structureName(target);
  spendAttack(next, attackerId, target.id);
  next.lastRoll = {
    rollId: (next.lastRoll?.rollId ?? 0) + 1,
    attackerId,
    targetId: target.id,
    attackerName: UNIT_STATS[shooter.kind].name,
    targetName: `the ${name}`,
    faces,
    hits: destroyed ? 1 : 0,
    retreats: 0,
    eliminated: destroyed,
    side: shooter.side,
    turn: next.turn,
    attackerKind: shooter.kind,
    targetKind: target.kind,
    before: 1,
    after: destroyed ? 0 : 1,
    lostToRetreat: 0,
    medals: 0,
  };
  pushLog(next, `${firesOn(shooter)} the ${name}: ${destroyed ? 'it is destroyed' : 'it still stands'}.`);
  if (destroyed) next.lastRoll.medals = scoreStructure(next, shooter, target);
  return ok(next);
}

/** "Max’s Snowspeeders fire on". */
const firesOn = (unit: FieldUnit) => {
  const { name } = UNIT_STATS[unit.kind];
  return `${whose(unit.side)} ${name} ${isMany(name) ? 'fire' : 'fires'} on`;
};

function diceFor(state: HothState, shooter: FieldUnit, targetId: string): number {
  const unit = unitById(state, targetId) ?? null;
  const target = unit ?? structureById(state, targetId);
  if (!target) return 0;
  return attackDice(state, shooter, unit, hexDistance(shooter, target), terrainAt(state, target.col, target.row));
}

/** Rout is spent by the first attack that it helps. */
function useRout(state: HothState, shooter: FieldUnit, targetId: string, count: number): void {
  if (state.routArmed && diceFor({ ...state, routArmed: false }, shooter, targetId) < count) state.routArmed = false;
}

function spendAttack(state: HothState, attackerId: string, targetId: string): void {
  if (state.bonusShotId === attackerId) state.bonusShotId = null;
  state.attacked = [...state.attacked, attackerId];
  state.shotTargets = [...state.shotTargets, targetId];
}

export function attackUnit(state: HothState, attackerId: string, targetId: string): StepResult {
  if (state.phase !== 'battle') return fail('Units fire after everybody has moved.');
  if (state.winner !== null) return fail('The battle is over.');
  if (state.breakthrough) return fail('First decide whether your unit advances.');
  const attacker = unitById(state, attackerId);
  if (!attacker) return fail('That unit is not on the map.');
  if (!legalTargets(state, attackerId).includes(targetId)) {
    return fail('That target is too far away or out of sight, or the unit has fired already.');
  }
  const structure = structureById(state, targetId);
  if (structure) return attackStructure(state, attackerId, structure);
  const next = cloneState(state);
  const shooter = unitById(next, attackerId);
  const victim = unitById(next, targetId);
  if (!shooter || !victim) return fail('That unit is not on the map.');
  const card = bonusCard(next, attackerId);
  const arrowsAreBlasts = Boolean(card?.retreatsAsBlasts);
  const { unitClass } = UNIT_STATS[victim.kind];
  const count = diceFor(next, shooter, targetId);
  useRout(next, shooter, targetId, count);
  let faces = asCounted(rollFaces(next, count), arrowsAreBlasts);
  if (shooter.badge === 'eweb' && !next.moved[attackerId]) {
    faces = asCounted(
      rollMissesAgain(next, faces, (face) => faceHits(face, unitClass) || face === 'retreat'),
      arrowsAreBlasts
    );
  }
  spendAttack(next, attackerId, targetId);
  next.shot = {
    targetId,
    attackerId,
    start: { col: victim.col, row: victim.row },
    from: scenarioOf(next).retreatFromAttacker ? { col: shooter.col, row: shooter.row } : null,
    steps: 0,
    resume: 'battle',
  };
  next.lastRoll = {
    rollId: (next.lastRoll?.rollId ?? 0) + 1,
    attackerId,
    targetId,
    attackerName: UNIT_STATS[shooter.kind].name,
    targetName: UNIT_STATS[victim.kind].name,
    faces,
    hits: 0,
    retreats: 0,
    eliminated: false,
    side: shooter.side,
    turn: next.turn,
    attackerKind: shooter.kind,
    targetKind: victim.kind,
    before: victim.figures,
    after: victim.figures,
  };
  if (mayRollAgain(next) && (!activePlayer(next).isAi || aiRollsAgain(next).length > 0)) {
    next.lastRoll.open = true;
    next.phase = 'reroll';
    return ok(next);
  }
  resolveRoll(next, `${firesOn(shooter)} ${whose(victim.side)} ${UNIT_STATS[victim.kind].name}`);
  return ok(next);
}

/** Counts the dice that lie on the table: hits, the second roll against an AT-AT, retreats. */
function resolveRoll(state: HothState, told: string): void {
  const roll = state.lastRoll;
  const shot = state.shot;
  const victim = shot && unitById(state, shot.targetId);
  if (!roll || !shot || !victim) return;
  const side = roll.side ?? activePlayer(state).side;
  const { unitClass } = UNIT_STATS[victim.kind];
  const isHit = (face: DieFace) => faceHits(face, unitClass) || (face === 'retreat' && Boolean(roll.arrowsHit));
  let hits = roll.faces.filter(isHit).length;
  const arrows = roll.arrowsHit || roll.arrowsOff ? 0 : roll.faces.filter((face) => face === 'retreat').length;
  let armorHolds = false;
  if (victim.kind === 'atat' && hits > 0) {
    // Each hit is rolled once more, and only a blast counts (rulebook p. 8).
    const second = rollFaces(state, hits);
    roll.confirmFrom = roll.faces.length;
    roll.faces = [...roll.faces, ...second];
    armorHolds = !second.includes('blast');
    hits = armorHolds ? 0 : victim.figures;
  }
  const settled = settleRoll(state, shot, hits, arrows, side);
  Object.assign(roll, settled, { hits, open: undefined });
  const { after, retreats, lostToRetreat, eliminated } = settled;
  const parts: string[] = [];
  if (armorHolds) parts.push('its armor holds');
  if (hits > 0) parts.push(plural(hits, 'hit'));
  if (retreats > 0) parts.push(`${plural(retreats, 'hex', 'hexes')} back`);
  if (lostToRetreat > 0) parts.push(`no way back, ${plural(lostToRetreat, 'figure')} lost`);
  if (parts.length === 0) parts.push('no hit');
  const end = eliminated ? ' The unit is destroyed.' : hits > 0 || lostToRetreat > 0 ? ` ${plural(after, 'figure')} left.` : '';
  pushLog(state, `${told}: ${parts.join(', ')}.${end}`);
  finishShot(state, side);
}

/** The printed moment of Let's Finish This: the dice of an attack on a unit are rolled, and one of them could do better. */
function mayRollAgain(state: HothState): boolean {
  const roll = state.lastRoll;
  const victim = state.shot && unitById(state, state.shot.targetId);
  if (!roll || !victim || state.keepRolls) return false;
  if (!activePlayer(state).campaign.some((uid) => cardDef(uid).campaign === 'reroll')) return false;
  const { unitClass } = UNIT_STATS[victim.kind];
  const hits = roll.faces.filter((face) => faceHits(face, unitClass)).length;
  return hits < roll.faces.length && (victim.kind === 'atat' || hits < victim.figures);
}

function rollIsOpen(state: HothState): boolean {
  return state.phase === 'reroll' && Boolean(state.shot && state.lastRoll?.open);
}

const openShotTold = (state: HothState): string => {
  const shooter = unitById(state, state.shot?.attackerId ?? '');
  const victim = unitById(state, state.shot?.targetId ?? '');
  return shooter && victim ? `${firesOn(shooter)} ${whose(victim.side)} ${UNIT_STATS[victim.kind].name}` : 'The attack';
};

/** Let's Finish This: the dice at these places are rolled again. */
export function rollAgain(state: HothState, dice: number[]): StepResult {
  if (!rollIsOpen(state) || !state.lastRoll) return fail('There are no dice to roll again.');
  const count = state.lastRoll.faces.length;
  const picked = [...new Set(dice)].filter((i) => Number.isInteger(i) && i >= 0 && i < count);
  if (picked.length === 0) return fail('Tap the dice that you want to roll again.');
  const uid = activePlayer(state).campaign.find((id) => cardDef(id).campaign === 'reroll');
  if (!uid) return fail('That support card is used up.');
  const next = cloneState(state);
  const { side } = activePlayer(next);
  spendCampaign(next, uid);
  const fresh = rollFaces(next, picked.length);
  const roll = next.lastRoll!;
  announce(
    next,
    side,
    'support',
    `${who(side)} ${does(side, 'play')} ${cardDef(uid).name} and ${does(side, 'roll')} ${picked.length === 1 ? '1 die' : `${picked.length} dice`} again.`,
    uid
  );
  const faces = roll.faces.map((face, i) => (picked.includes(i) ? fresh[picked.indexOf(i)]! : face));
  next.lastRoll = { ...roll, rollId: (roll.rollId ?? 0) + 1, faces, again: picked };
  resolveRoll(next, openShotTold(state));
  return ok(next);
}

/** The roll counts as it is. `restOfTurn`: and nobody asks again in this turn. */
export function keepRoll(state: HothState, restOfTurn = false): StepResult {
  if (!rollIsOpen(state) || !state.lastRoll) return fail('There are no dice to keep.');
  const next = cloneState(state);
  next.lastRoll = { ...next.lastRoll!, rollId: (state.lastRoll.rollId ?? 0) + 1, again: [] };
  if (restOfTurn) next.keepRolls = true;
  resolveRoll(next, openShotTold(state));
  return ok(next);
}

function popDeckCard(state: HothState, player: HothPlayer): string | null {
  if (player.deck.length === 0) {
    if (player.discard.length === 0) return null;
    const rng = createSeededRng(state.rngSeed);
    player.deck = shuffle(player.discard, rng);
    player.discard = [];
    state.rngSeed = rng.getState();
  }
  return player.deck.pop() ?? null;
}

/** The card goes to the hand and is marked as new there. */
function takeCard(player: HothPlayer, uid: string): void {
  player.hand.push(uid);
  player.fresh = [...(player.fresh ?? []), uid];
}

function drawOne(state: HothState, player: HothPlayer): void {
  const drawn = popDeckCard(state, player);
  if (drawn) takeCard(player, drawn);
}

function clearTurn(state: HothState): void {
  // A Rout that helped no attack is not used up.
  if (state.routArmed) activePlayer(state).campaign.push('empire:rout:0');
  state.pendingCardId = null;
  state.chosenSection = null;
  state.orderedIds = [];
  state.moved = {};
  state.attacked = [];
  state.shotTargets = [];
  state.relocatedIds = [];
  state.unbuffedIds = [];
  state.assistedUnitIds = [];
  state.reconChoices = [];
  state.desperateId = null;
  state.combatExpertiseArmed = false;
  state.routArmed = false;
  state.specialOrders = false;
  state.keepRolls = false;
  state.incursionId = null;
  state.shot = null;
  state.fallbackOrder = false;
  state.strike = null;
  state.aim = null;
  state.aimCard = null;
  state.bonusShotId = null;
  state.breakthroughUsed = false;
  state.breakthrough = null;
  state.ionFired = false;
  state.officerLeave = false;
}

function scoreData(state: HothState): void {
  const hex = missionOf(state).dataHex;
  if (!hex || state.winner !== null || activePlayer(state).side !== 'rebel') return;
  const held = living(state, 'rebel').some(
    (unit) =>
      unit.col === hex.col &&
      unit.row === hex.row &&
      UNIT_STATS[unit.kind].unitClass === 'infantry'
  );
  if (held) grantMedals(state, 'rebel', 1, 'data from the shuttle wreck');
}

function checkOfficer(state: HothState): void {
  const hex = state.officer;
  if (!hex || state.winner !== null) return;
  const rebelThere = living(state, 'rebel').some((unit) => unit.col === hex.col && unit.row === hex.row);
  if (rebelThere) return;
  const empireThere = living(state, 'empire').some((unit) => unit.col === hex.col && unit.row === hex.row);
  if (empireThere) declareWin(state, 'empire', `${who('empire')} ${does('empire', 'have')} caught the Rebel officer.`);
}

function carryOfficer(state: HothState, unit: FieldUnit, from: { col: number; row: number }): void {
  if (state.officer && unit.side === 'rebel') {
    const stoodOn = state.officer.col === from.col && state.officer.row === from.row;
    const isCarrier = state.officerCarrier === unit.id;
    if ((stoodOn || isCarrier) && !state.officerLeave) {
      state.officer = { col: unit.col, row: unit.row };
      state.officerCarrier = unit.id;
      state.officerLeave = false;
    } else if (stoodOn || isCarrier) {
      if (state.officerCarrier === unit.id) state.officerCarrier = null;
      state.officerLeave = false;
    } else if (
      unit.col === state.officer.col &&
      unit.row === state.officer.row &&
      state.officerCarrier === null
    ) {
      state.officerCarrier = unit.id;
    }
  }
  checkOfficer(state);
  syncRidge(state);
}

function syncRidge(state: HothState): void {
  const ridge = missionOf(state).ridge;
  if (!ridge || state.winner !== null || state.phase === 'over' || state.phase === 'ridge-discard') return;
  const now = occupantSide(state, ridge.col, ridge.row);
  if (now === state.ridgeSide) return;
  const previous = state.ridgeSide;
  state.ridgeSide = now;
  if (previous === null) return;
  const player = state.players[sideIndex(previous)];
  pushLog(state, `${who(previous)} ${does(previous, 'lose')} the ridge.`);
  if (player.hand.length === 0) return;
  if (player.isAi) {
    const uid = player.hand[player.hand.length - 1];
    if (!uid) return;
    player.hand = player.hand.slice(0, -1);
    player.discard = [...player.discard, uid];
    pushLog(state, `${who(previous)} ${does(previous, 'discard')} ${cardDef(uid).name}.`);
    return;
  }
  state.ridgeDiscardSide = previous;
  state.resumePhase = state.phase;
  state.phase = 'ridge-discard';
}

function handoff(state: HothState): void {
  if (state.winner !== null) {
    state.phase = 'over';
    return;
  }
  state.active = state.active === 0 ? 1 : 0;
  state.turn += 1;
  state.phase = 'play';
  pushLog(state, `${whose(activePlayer(state).side)} turn.`);
  checkWipe(state);
  scoreData(state);
}

function rotateRespawn(state: HothState): void {
  state.respawnNow = state.respawnNext;
  state.respawnNext = 0;
}

function emptyEnterable(state: HothState, kind: UnitKind, col: number, row: number): boolean {
  return canEnter(state, kind, col, row, false) && !occupied(state, col, row);
}

export function legalDeployHexes(state: HothState): { col: number; row: number }[] {
  const plan = state.deploy;
  if (state.phase !== 'deploy' || !plan || plan.remaining <= 0) return [];
  const found: { col: number; row: number }[] = [];
  if (plan.kind === 'air' || plan.kind === 'respawn') {
    const row = plan.kind === 'air' ? state.maxRow : state.minRow;
    for (let col = state.minCol; col <= state.maxCol; col += 1) {
      if (emptyEnterable(state, plan.unitKind, col, row)) found.push({ col, row });
    }
    return found;
  }
  const seen = new Set<string>();
  for (const walker of living(state, 'empire')) {
    if (walker.kind !== 'atat') continue;
    for (const hex of hexNeighbors(walker.col, walker.row, boundsOf(state))) {
      const key = hexKey(hex.col, hex.row);
      if (seen.has(key)) continue;
      if (!emptyEnterable(state, 'snowtrooper', hex.col, hex.row)) continue;
      seen.add(key);
      found.push(hex);
    }
  }
  found.sort((a, b) => a.row - b.row || a.col - b.col);
  return found;
}

function spawnUnit(state: HothState, plan: DeployPlan, col: number, row: number): FieldUnit {
  const unit: FieldUnit = {
    id: `u${state.nextUnit}`,
    side: plan.side,
    kind: plan.unitKind,
    col,
    row,
    figures: plan.figures,
    medalValue: plan.medalValue,
  };
  state.nextUnit += 1;
  state.units = [...state.units, unit];
  return unit;
}

function finishDeploy(state: HothState): void {
  const plan = state.deploy;
  state.deploy = null;
  if (!plan || plan.then === 'move') {
    state.phase = 'move';
    state.airUsed = true;
    if (state.orderedIds.length === 0) pushLog(state, 'There is no free hex for the Snowspeeders.');
    return;
  }
  if (plan.kind === 'respawn') rotateRespawn(state);
  handoff(state);
}

export function canSkipDeploy(state: HothState): boolean {
  if (state.phase !== 'deploy' || !state.deploy) return false;
  if (state.deploy.kind === 'atat') return true;
  return legalDeployHexes(state).length === 0;
}

export function deployUnit(state: HothState, col: number, row: number): StepResult {
  if (state.phase !== 'deploy' || !state.deploy) return fail('No deployment is open.');
  if (state.winner !== null) return fail('The battle is over.');
  if (!legalDeployHexes(state).some((hex) => hex.col === col && hex.row === row)) {
    return fail('That hex cannot take the unit.');
  }
  const next = cloneState(state);
  const plan = next.deploy;
  if (!plan) return fail('No deployment is open.');
  const unit = spawnUnit(next, plan, col, row);
  if (plan.kind === 'air') next.orderedIds = [...next.orderedIds, unit.id];
  plan.remaining -= 1;
  pushLog(next, `${who(unit.side)} ${does(unit.side, 'bring')} in ${nameOf(unit)}.`);
  syncHolds(next);
  syncRidge(next);
  if (next.phase === 'ridge-discard') return ok(next);
  if (plan.remaining <= 0 || legalDeployHexes(next).length === 0) {
    if (plan.remaining > 0) {
      pushLog(next, `There is no free hex for ${plural(plan.remaining, 'more unit')}.`);
      plan.remaining = 0;
    }
    finishDeploy(next);
  }
  return ok(next);
}

export function skipDeploy(state: HothState): StepResult {
  if (state.phase !== 'deploy' || !state.deploy) return fail('No deployment is open.');
  if (!canSkipDeploy(state)) return fail('Place the unit on an open hex.');
  const next = cloneState(state);
  const plan = next.deploy;
  if (!plan) return fail('No deployment is open.');
  if (plan.kind === 'atat' && legalDeployHexes(next).length > 0) {
    pushLog(next, `${who('empire')} ${does('empire', 'bring')} in no new unit.`);
  } else if (plan.remaining > 0) {
    pushLog(next, `There is no free hex for ${plural(plan.remaining, 'unit')}.`);
  }
  plan.remaining = 0;
  finishDeploy(next);
  return ok(next);
}

export function airReady(state: HothState): boolean {
  return (
    Boolean(missionOf(state).airTokens) &&
    state.phase === 'play' &&
    state.winner === null &&
    state.airTokens === 0 &&
    !state.airUsed &&
    activePlayer(state).side === 'rebel'
  );
}

export function callAirSupport(state: HothState): StepResult {
  if (!airReady(state)) return fail('The Snowspeeders in reserve are not here yet.');
  const next = cloneState(state);
  announce(next, 'rebel', 'air', `${who('rebel')} ${does('rebel', 'call')} in the Snowspeeders from the reserve.`);
  next.airUsed = true;
  next.orderedIds = [];
  next.pendingCardId = null;
  next.moved = {};
  next.attacked = [];
  next.deploy = {
    kind: 'air',
    side: 'rebel',
    remaining: 2,
    then: 'move',
    unitKind: 'speeder',
    figures: 3,
    medalValue: 1,
  };
  next.phase = 'deploy';
  const room = legalDeployHexes(next).length;
  if (room === 0) {
    if (next.deploy) next.deploy.remaining = 0;
    finishDeploy(next);
    return ok(next);
  }
  if (next.deploy) next.deploy.remaining = Math.min(2, room);
  return ok(next);
}

export function canPassForAttrition(state: HothState): boolean {
  return (
    state.phase === 'play' &&
    state.winner === null &&
    Boolean(missionOf(state).attrition) &&
    // With the last card gone there would be nothing to play next time.
    activePlayer(state).hand.length > 1
  );
}

export function passForAttrition(state: HothState): StepResult {
  if (state.phase !== 'play' || state.winner !== null) return fail('Finish the card you played first.');
  if (!missionOf(state).attrition) return fail('In this mission nobody can pass.');
  if (activePlayer(state).hand.length === 0) return fail('There are no cards to discard.');
  const next = cloneState(state);
  const actor = next.players[next.active];
  const count = actor.hand.length;
  actor.discard = [...actor.discard, ...actor.hand];
  actor.hand = [];
  actor.fresh = [];
  for (let drawn = 0; drawn < count - 1; drawn += 1) drawOne(next, actor);
  const { side } = actor;
  announce(
    next,
    side,
    'pass',
    `${who(side)} ${does(side, 'pass')}: ${plural(count, 'card')} out, ${count === 1 ? 'no new one' : `${count - 1} new`} in.`
  );
  beginPass(next, false);
  return ok(next);
}

/** Somebody without a card draws one instead of playing. Losing the ridge again and again can lead there. */
export function drawInstead(state: HothState): StepResult {
  if (state.phase !== 'play' || state.winner !== null) return fail('You cannot draw now.');
  if (activePlayer(state).hand.length > 0) return fail('Play one of your cards.');
  const next = cloneState(state);
  const { side } = activePlayer(next);
  pushLog(next, `${who(side)} ${does(side, 'have')} no card and ${does(side, 'draw')} one.`);
  beginPass(next, true);
  return ok(next);
}

function officerCompanion(state: HothState): FieldUnit | undefined {
  if (!state.officer) return undefined;
  return living(state, 'rebel').find((unit) => {
    if (!state.orderedIds.includes(unit.id)) return false;
    const already = state.phase === 'relocate' ? state.relocatedIds.includes(unit.id) : Boolean(state.moved[unit.id]);
    if (already) return false;
    if (state.officerCarrier === unit.id) return true;
    return state.officer !== null && unit.col === state.officer.col && unit.row === state.officer.row;
  });
}

export function canLeaveOfficer(state: HothState): boolean {
  if (state.winner !== null || (state.phase !== 'move' && state.phase !== 'relocate')) return false;
  if (!state.officer || state.officerLeave) return false;
  return Boolean(officerCompanion(state));
}

export function leaveOfficer(state: HothState): StepResult {
  if (!canLeaveOfficer(state)) return fail('None of your units with an order carries the officer.');
  const next = cloneState(state);
  next.officerLeave = true;
  pushLog(next, 'The officer stays on this hex.');
  return ok(next);
}

export function canEvacuate(state: HothState, unitId: string): boolean {
  const exits = missionOf(state).officerExits;
  if (!exits || state.phase !== 'move' || state.winner !== null) return false;
  const unit = unitById(state, unitId);
  if (!unit || unit.side !== 'rebel' || state.officerCarrier !== unitId) return false;
  if (!state.orderedIds.includes(unitId) || state.moved[unitId]) return false;
  if (moveProfile(state, unit).maxSteps < 1) return false;
  return exits.some((hex) => hex.col === unit.col && hex.row === unit.row);
}

export function evacuateOfficer(state: HothState, unitId: string): StepResult {
  if (!canEvacuate(state, unitId)) return fail('That unit cannot carry the officer off the map.');
  const next = cloneState(state);
  const unit = unitById(next, unitId);
  if (!unit) return fail('That unit is gone.');
  next.units = next.units.filter((item) => item.id !== unitId);
  next.orderedIds = next.orderedIds.filter((id) => id !== unitId);
  next.officer = null;
  next.officerCarrier = null;
  next.officerLeave = false;
  declareWin(next, 'rebel', `${who('rebel')} ${does('rebel', 'have')} brought the officer to safety.`);
  pushLog(next, next.winTold!);
  return ok(next);
}

export function discardRidgeCard(state: HothState, cardUid: string): StepResult {
  if (state.phase !== 'ridge-discard' || !state.ridgeDiscardSide) return fail('Nobody has to give away a card.');
  const index = sideIndex(state.ridgeDiscardSide);
  if (!state.players[index].hand.includes(cardUid)) return fail('That card is not in the hand of the side that lost the ridge.');
  const next = cloneState(state);
  const actor = next.players[index];
  actor.hand = actor.hand.filter((uid) => uid !== cardUid);
  actor.discard = [...actor.discard, cardUid];
  pushLog(next, `${who(actor.side)} ${does(actor.side, 'discard')} ${cardDef(cardUid).name}.`);
  next.ridgeDiscardSide = null;
  const resume = next.resumePhase ?? 'play';
  next.resumePhase = null;
  next.phase = next.winner !== null ? 'over' : resume;
  return ok(next);
}

function openDeploy(state: HothState, plan: DeployPlan, emptyNote: string): void {
  state.deploy = plan;
  state.phase = 'deploy';
  if (legalDeployHexes(state).length === 0) {
    if (emptyNote) pushLog(state, emptyNote);
    if (state.deploy) state.deploy.remaining = 0;
    finishDeploy(state);
  }
}

function beginPass(state: HothState, draw: boolean): void {
  if (state.winner !== null) {
    state.phase = 'over';
    return;
  }
  const player = state.players[state.active];
  const mission = missionOf(state);
  const ion = scenarioOf(state).ion;
  if (player.side === 'rebel' && ion && !state.ionFired) {
    state.ionCharge = Math.min(ion.need, state.ionCharge + 1);
  }
  if (state.pendingCardId) {
    const def = cardDef(state.pendingCardId);
    if (def.group !== 'campaign') player.discard.push(state.pendingCardId);
  }
  if (draw) drawOne(state, player);
  if (mission.ridge && state.ridgeSide === player.side) {
    drawOne(state, player);
    pushLog(state, `${who(player.side)} ${does(player.side, 'draw')} 1 more card for the ridge.`);
  }
  if (player.side === 'rebel' && state.airTokens > 0) {
    state.airTokens -= 1;
    pushLog(
      state,
      state.airTokens === 0
        ? 'The Snowspeeders of the reserve are ready.'
        : `The Snowspeeders of the reserve need ${plural(state.airTokens, 'more Rebel turn')}.`
    );
  }
  clearTurn(state);
  if (player.side === 'empire' && state.respawnNow > 0) {
    openDeploy(
      state,
      {
        kind: 'respawn',
        side: 'empire',
        remaining: state.respawnNow,
        then: 'end',
        unitKind: 'snowtrooper',
        figures: 4,
        medalValue: 1,
      },
      'There is no free hex for the new Snowtroopers.'
    );
    return;
  }
  if (player.side === 'empire' && mission.atatDeploy) {
    openDeploy(
      state,
      {
        kind: 'atat',
        side: 'empire',
        remaining: 1,
        then: 'end',
        unitKind: 'snowtrooper',
        figures: 4,
        medalValue: 1,
      },
      ''
    );
    return;
  }
  if (player.side === 'empire' && mission.respawn) rotateRespawn(state);
  handoff(state);
}

function passTurn(state: HothState, draw: boolean): void {
  beginPass(state, draw);
}

/** The played card goes to the discard pile. Then the player draws, or takes a card back with Special Orders. */
function closeTurn(state: HothState): void {
  const recon = Boolean(pendingDef(state)?.reconDraw);
  if (offerDiscardPick(state) || offerReconDraw(state, recon)) return;
  passTurn(state, true);
}

/** The turn is over without another step of the player. This is the moment for Special Orders, so ask for it. */
function endByItself(state: HothState): void {
  const player = activePlayer(state);
  if (!player.isAi && player.campaign.some((uid) => cardDef(uid).campaign === 'special-orders')) state.phase = 'draw';
  else closeTurn(state);
}

function offerDiscardPick(state: HothState): boolean {
  const player = activePlayer(state);
  if (state.pendingCardId) {
    const def = cardDef(state.pendingCardId);
    if (def.group !== 'campaign') player.discard.push(state.pendingCardId);
    state.pendingCardId = null;
  }
  if (!state.specialOrders || player.discard.length === 0) return false;
  state.phase = 'pick-discard';
  return true;
}

function offerReconDraw(state: HothState, wasRecon: boolean): boolean {
  if (!wasRecon || state.specialOrders) return false;
  const player = activePlayer(state);
  const drawn: string[] = [];
  const first = popDeckCard(state, player);
  if (first) drawn.push(first);
  const second = popDeckCard(state, player);
  if (second) drawn.push(second);
  if (drawn.length === 0) return false;
  if (drawn.length === 1) {
    takeCard(player, drawn[0]!);
    passTurn(state, false);
    return true;
  }
  state.reconChoices = drawn;
  if (player.isAi) {
    keepReconCard(state, [...drawn].sort((a, b) => scoreCard(state, b) - scoreCard(state, a))[0]!);
    return true;
  }
  state.phase = 'pick-recon';
  pushLog(state, `${who(player.side)} ${does(player.side, 'draw')} 2 cards and ${does(player.side, 'keep')} 1.`);
  return true;
}

/** Only the player reads which card stays in the hand. */
function keepReconCard(state: HothState, uid: string): void {
  const player = activePlayer(state);
  const dropped = state.reconChoices.filter((other) => other !== uid);
  takeCard(player, uid);
  player.discard.push(...dropped);
  state.reconChoices = [];
  const t = tag(player.side);
  const rest = dropped[0] ? ` and ${does(player.side, 'discard')} ${cardDef(dropped[0]).name}` : '';
  pushLog(state, `${who(player.side)} {${t}:keeps 1 card|keep ${cardDef(uid).name}}${rest}.`);
  passTurn(state, false);
}

export function chooseReconCard(state: HothState, cardUid: string): StepResult {
  if (state.phase !== 'pick-recon') return fail('There are no cards to choose from.');
  if (!state.reconChoices.includes(cardUid)) return fail('Choose one of the 2 new cards.');
  const next = cloneState(state);
  keepReconCard(next, cardUid);
  return ok(next);
}

export function endTurn(state: HothState): StepResult {
  if (state.phase !== 'battle' && state.phase !== 'relocate' && state.phase !== 'draw') {
    return fail('Finish your moves and your attacks first.');
  }
  if (state.winner !== null) return ok(state);
  const next = cloneState(state);
  next.breakthrough = null;
  next.aim = null;
  next.aimCard = null;
  const card = pendingDef(next);
  if (next.phase === 'battle' && card?.moveAfterAttack && !next.fallbackOrder && next.attacked.length > 0) {
    next.phase = 'relocate';
    return ok(next);
  }
  closeTurn(next);
  return ok(next);
}

export function confirmFleet(state: HothState, discardUids: string[]): StepResult {
  if (state.phase !== 'fleet') return fail('You cannot swap cards now.');
  if (discardUids.length > 3) return fail('Choose at most 3 cards.');
  if (new Set(discardUids).size !== discardUids.length) return fail('Choose each card once.');
  const next = cloneState(state);
  const player = next.players[next.active];
  for (const uid of discardUids) {
    if (!player.hand.includes(uid)) return fail('That card is not in your hand.');
  }
  const dropping = new Set(discardUids);
  player.hand = player.hand.filter((uid) => !dropping.has(uid));
  player.discard.push(...discardUids);
  player.fresh = [];
  const drawCount = discardUids.length + 1;
  for (let i = 0; i < drawCount; i += 1) drawOne(next, player);
  if (next.pendingCardId && cardDef(next.pendingCardId).group !== 'campaign') {
    player.discard.push(next.pendingCardId);
  }
  next.pendingCardId = null;
  next.fallbackOrder = false;
  next.phase = 'play';
  const { side } = player;
  pushLog(
    next,
    `${who(side)} ${does(side, 'discard')} ${plural(discardUids.length, 'card')}, ${does(side, 'draw')} ${drawCount} and ${does(side, 'play')} another card.`
  );
  return ok(next);
}

function finishStrike(state: HothState): void {
  const then = state.strike?.then ?? 'end';
  state.strike = null;
  if (state.winner !== null) state.phase = 'over';
  else if (then === 'end') endByItself(state);
  else state.phase = then;
}

/** A card that rolls dice by itself: Air Support, Orbital Strike, Final Assault. */
function rollForCard(
  state: HothState,
  uid: string,
  dice: number,
  victim: FieldUnit,
  resume: OpenShot['resume'],
  arrows: Pick<RollRecord, 'arrowsHit' | 'arrowsOff'>
): void {
  const { side } = activePlayer(state);
  const { name } = cardDef(uid);
  state.shot = {
    targetId: victim.id,
    attackerId: 'card',
    start: { col: victim.col, row: victim.row },
    from: null,
    steps: 0,
    resume,
  };
  state.lastRoll = {
    rollId: (state.lastRoll?.rollId ?? 0) + 1,
    attackerId: 'card',
    targetId: victim.id,
    attackerName: name,
    targetName: UNIT_STATS[victim.kind].name,
    faces: rollFaces(state, dice),
    hits: 0,
    retreats: 0,
    eliminated: false,
    side,
    turn: state.turn,
    targetKind: victim.kind,
    before: victim.figures,
    after: victim.figures,
    card: uid,
    ...arrows,
  };
  resolveRoll(state, `${whose(side)} ${name} ${name.endsWith('s') ? 'strike' : 'strikes'} ${whose(victim.side)} ${UNIT_STATS[victim.kind].name}`);
}

export function resolveStrike(state: HothState, targetId: string): StepResult {
  if (state.phase !== 'strike' || !state.strike) return fail('There is nothing to aim now.');
  if (state.winner !== null) return fail('The battle is over.');
  const target = unitById(state, targetId);
  if (!target || target.side === activePlayer(state).side) return fail('Choose an enemy unit.');
  if (state.strike.struck.includes(targetId)) return fail('This card has fired on that unit already.');
  const next = cloneState(state);
  const victim = unitById(next, targetId);
  const plan = next.strike;
  const uid = plan?.card ?? next.pendingCardId;
  if (!victim || !plan || !uid) return fail('That unit is not on the map.');
  plan.struck = [...plan.struck, targetId];
  plan.targetsLeft -= 1;
  rollForCard(next, uid, plan.dice, victim, 'strike', { arrowsHit: plan.retreatHits });
  return ok(next);
}

export function takeDiscard(state: HothState, cardUid: string): StepResult {
  if (state.phase !== 'pick-discard') return fail('You cannot take a card back now.');
  const player = activePlayer(state);
  if (!player.discard.includes(cardUid)) return fail('That card is not in your discard pile.');
  const next = cloneState(state);
  const actor = next.players[next.active];
  actor.discard = actor.discard.filter((uid) => uid !== cardUid);
  takeCard(actor, cardUid);
  pushLog(next, `${who(actor.side)} ${does(actor.side, 'take')} ${cardDef(cardUid).name} from the discard pile.`);
  passTurn(next, false);
  return ok(next);
}

function spendCampaign(state: HothState, uid: string): void {
  const player = state.players[state.active];
  player.campaign = player.campaign.filter((id) => id !== uid);
}

const isInfantry = (unit: FieldUnit) => UNIT_STATS[unit.kind].unitClass === 'infantry';

/** The units that a support card can be used for right now. */
export function supportUnits(state: HothState, aim: CampaignAim): string[] {
  const own = living(state, activePlayer(state).side);
  const ordered = own.filter((unit) => state.orderedIds.includes(unit.id));
  const { phase } = state;
  const pick = (units: FieldUnit[]) => units.map((unit) => unit.id);
  switch (aim) {
    case 'reserve':
      return phase === 'play' ? pick(own.filter((unit) => unit.figures < fullFigures(unit))) : [];
    case 'desperate':
      if (phase !== 'battle' && (phase !== 'move' || pendingDef(state)?.noAttack)) return [];
      return pick(
        ordered.filter(
          (unit) =>
            isInfantry(unit) &&
            unit.figures === 1 &&
            (phase === 'battle' ? legalTargets(state, unit.id).length > 0 : !state.moved[unit.id]?.rushed)
        )
      );
    case 'scout':
      if (state.unbuffedIds.length > 0 || state.orderedIds.length === 0 || state.incursionId) return [];
      if (phase !== 'order' && (phase !== 'move' || Object.keys(state.moved).length > 0)) return [];
      return pick(own.filter((unit) => isInfantry(unit) && !state.orderedIds.includes(unit.id)));
    case 'incursion':
      if (phase !== 'battle' || state.breakthrough) return [];
      return pick(ordered.filter((unit) => isInfantry(unit) && state.attacked.includes(unit.id)));
  }
}

/** An enemy that had to go back in this turn, for Final Assault. */
function chased(state: HothState): FieldUnit | undefined {
  const roll = state.lastRoll;
  const { side } = activePlayer(state);
  if (!roll || roll.retreats <= 0 || roll.side !== side || roll.turn !== state.turn) return undefined;
  const unit = unitById(state, roll.targetId);
  return unit && unit.side !== side ? unit : undefined;
}

/** Why a support card cannot be played right now, in plain words. Null if it can. */
export function supportBlock(state: HothState, uid: string): string | null {
  if (state.winner !== null) return 'The battle is over.';
  const player = activePlayer(state);
  const kind = cardDef(uid).campaign;
  if (!kind || !player.campaign.includes(uid)) return 'This support card is used up.';
  if (state.aim) return 'First choose the unit for the support card you have just played.';
  const { phase } = state;
  const ordered = state.orderedIds.flatMap((id) => unitById(state, id) ?? []);
  switch (kind) {
    case 'reserve':
      if (phase !== 'play') return 'Only before you play a command card.';
      return supportUnits(state, 'reserve').length > 0 ? null : 'None of your units has lost a figure.';
    case 'air-support':
      return phase === 'play' ||
        phase === 'choose-section' ||
        phase === 'order' ||
        phase === 'move' ||
        (phase === 'battle' && !state.breakthrough) ||
        phase === 'relocate' ||
        phase === 'draw' ||
        phase === 'fleet'
        ? null
        : 'Finish the step you are in first.';
    case 'combat-experience': {
      const near = ordered.some((unit) =>
        legalTargets(state, unit.id).some((id) => {
          const target = unitById(state, id) ?? structureById(state, id);
          return target && hexDistance(unit, target) <= 1;
        })
      );
      return near ? null : 'Only while you attack, with a target right next to one of your units.';
    }
    case 'rout': {
      const armed = { ...state, routArmed: true };
      const helps = ordered.some((unit) =>
        legalTargets(armed, unit.id).some((id) => diceFor(armed, unit, id) > diceFor(state, unit, id))
      );
      return helps && !state.routArmed ? null : 'Only while you attack, with a target that its ground protects.';
    }
    case 'reroll':
      return 'You are asked after each attack of one of your units.';
    case 'desperate':
      return supportUnits(state, 'desperate').length > 0
        ? null
        : 'Only after your orders, for infantry with 1 figure left that can still fire.';
    case 'scout':
      return supportUnits(state, 'scout').length > 0
        ? null
        : 'Only right after you chose your units, for an infantry unit without an order.';
    case 'incursion':
      return supportUnits(state, 'incursion').length > 0 ? null : 'Only after one of your infantry units has fired.';
    case 'final-assault':
      return phase === 'battle' && chased(state) ? null : 'Only right after an enemy unit had to go back.';
    case 'special-orders':
      return phase === 'relocate' || phase === 'draw' || (phase === 'battle' && !state.breakthrough)
        ? null
        : 'Only at the end of your turn, instead of drawing a card.';
  }
}

export function cancelAim(state: HothState): StepResult {
  if (!state.aim) return fail('There is no unit to choose.');
  const next = cloneState(state);
  next.aim = null;
  next.aimCard = null;
  return ok(next);
}

export function chooseAimTarget(state: HothState, unitId: string): StepResult {
  if (!state.aim || !state.aimCard) return fail('There is no unit to choose.');
  if (!activePlayer(state).campaign.includes(state.aimCard)) return fail('This support card is used up.');
  if (!supportUnits(state, state.aim).includes(unitId)) return fail('The support card does not work for that unit.');
  const next = cloneState(state);
  const chosen = unitById(next, unitId);
  const uid = state.aimCard;
  if (!chosen) return fail('That unit is gone.');
  spendCampaign(next, uid);
  const name = UNIT_STATS[chosen.kind].name;
  let what: string;
  if (state.aim === 'reserve') {
    chosen.figures = fullFigures(chosen);
    what = `${name} are back to ${plural(chosen.figures, 'figure')}`;
  } else if (state.aim === 'desperate') {
    next.desperateId = unitId;
    what = `${name} with 1 figure attack with 2 more dice`;
  } else if (state.aim === 'scout') {
    next.orderedIds = [...next.orderedIds, unitId];
    next.unbuffedIds = [...next.unbuffedIds, unitId];
    what = `1 more ${name} unit gets an order`;
  } else {
    const { [unitId]: _before, ...moved } = next.moved;
    next.moved = moved;
    next.incursionId = unitId;
    next.phase = 'move';
    what = `${name} move and attack again`;
  }
  next.aim = null;
  next.aimCard = null;
  sayPlayed(next, uid, what);
  return ok(next);
}

function sayPlayed(state: HothState, uid: string, what: string): void {
  const { side } = activePlayer(state);
  const name = cardDef(uid).name.replace(/!$/, '');
  announce(state, side, 'support', `${who(side)} ${does(side, 'play')} ${name}: ${what}.`, uid);
}

const AIMS: Partial<Record<NonNullable<CardDef['campaign']>, CampaignAim>> = {
  reserve: 'reserve',
  desperate: 'desperate',
  scout: 'scout',
  incursion: 'incursion',
};

export function playCampaign(state: HothState, cardUid: string): StepResult {
  const blocked = supportBlock(state, cardUid);
  if (blocked) return fail(blocked);
  const kind = cardDef(cardUid).campaign!;
  const next = cloneState(state);
  const aim = AIMS[kind];
  if (aim) {
    next.aim = aim;
    next.aimCard = cardUid;
    return ok(next);
  }
  spendCampaign(next, cardUid);
  if (kind === 'combat-experience') {
    next.combatExpertiseArmed = true;
    sayPlayed(next, cardUid, '1 more die in every close attack of this turn');
  } else if (kind === 'rout') {
    next.routArmed = true;
    sayPlayed(next, cardUid, 'the ground does not protect the next target');
  } else if (kind === 'air-support') {
    next.strike = {
      dice: 2,
      targetsLeft: 1,
      retreatHits: false,
      ignoreTerrain: true,
      then: state.phase as StrikeState['then'],
      struck: [],
      card: cardUid,
    };
    next.phase = 'strike';
    sayPlayed(next, cardUid, '2 dice against any enemy unit');
  } else if (kind === 'special-orders') {
    next.specialOrders = true;
    sayPlayed(next, cardUid, 'a card from the discard pile instead of a new one');
    return endTurn(next);
  } else if (kind === 'final-assault') {
    const target = chased(next);
    if (!target) return fail('That unit is gone.');
    sayPlayed(next, cardUid, `2 more dice against ${whose(target.side)} ${UNIT_STATS[target.kind].name}`);
    rollForCard(next, cardUid, 2, target, 'battle', { arrowsOff: true });
  }
  return ok(next);
}

function nearestEnemy(state: HothState, unit: FieldUnit, col: number, row: number): number {
  const enemies = living(state).filter((other) => other.side !== unit.side);
  if (enemies.length === 0) return 99;
  return Math.min(...enemies.map((enemy) => hexDistance({ col, row }, enemy)));
}

function positionScore(state: HothState, unit: FieldUnit, col: number, row: number, rushed: boolean): number {
  const goals = unit.side === 'empire' ? state.structures.filter((item) => item.alive) : [];
  if (!rushed && goals.some((goal) => canShootStructure(state, { ...unit, col, row }, goal))) return 190;
  const shots = rushed ? [] : living(state).filter((enemy) => canShootFrom(state, unit, col, row, enemy));
  if (goals.length > 0 && scenarioOf(state).noKill.includes(unit.side)) {
    // Only the structures count here, so get closer to them, and fire on the way.
    const way = Math.min(...goals.map((goal) => hexDistance({ col, row }, goal)));
    return 100 - 10 * way + (shots.length > 0 ? 9 : 0);
  }
  if (shots.length > 0) {
    const best = Math.min(...shots.map((enemy) => enemy.figures * 8 - enemy.medalValue * 6));
    return 180 - best;
  }
  return 30 - nearestEnemy(state, unit, col, row);
}

function bestDestination(state: HothState, unitId: string): { col: number; row: number } | null {
  const unit = unitById(state, unitId);
  if (!unit) return null;
  let best = { col: unit.col, row: unit.row, score: positionScore(state, unit, unit.col, unit.row, false) };
  for (const hex of reachableHexes(state, unitId)) {
    const score = positionScore(state, unit, hex.col, hex.row, hex.rushed);
    if (score > best.score) best = { col: hex.col, row: hex.row, score };
  }
  if (best.col === unit.col && best.row === unit.row) return null;
  return { col: best.col, row: best.row };
}

function scoreCard(state: HothState, uid: string): number {
  const card = cardDef(uid);
  if (card.fleet) return 3;
  if (card.strike) return 4;
  const units = living(state, activePlayer(state).side);
  if (needsFallback(state, card)) return 1;
  if (card.pickSection) {
    return SECTIONS.reduce((best, section) => {
      const count = units.filter(
        (unit) => sectionsOf(unit.col, unit.row).includes(section) && matchesRestriction(unit, card)
      ).length;
      return Math.max(best, count);
    }, 0);
  }
  const view = { ...state, fallbackOrder: false };
  const slots = effectiveSlots(view, card);
  const count = units.filter((unit) => slots.some((slot) => slotMatches(view, unit, slot, card))).length;
  return count + (card.extraDie ?? 0) + (card.closeCombatDie ?? 0);
}

function bestSection(state: HothState): Section {
  const card = pendingDef(state);
  const units = living(state, activePlayer(state).side);
  const counts: Record<Section, number> = { left: 0, center: 0, right: 0 };
  for (const unit of units) {
    if (card && !state.fallbackOrder && !matchesRestriction(unit, card)) continue;
    for (const section of sectionsOf(unit.col, unit.row)) counts[section] += 1;
  }
  if (counts.center >= counts.left && counts.center >= counts.right) return 'center';
  return counts.left >= counts.right ? 'left' : 'right';
}

function aiStrikeTarget(state: HothState): string | null {
  const plan = state.strike;
  if (!plan) return null;
  const enemies = living(state).filter(
    (unit) => unit.side !== activePlayer(state).side && !plan.struck.includes(unit.id)
  );
  if (enemies.length === 0) return null;
  enemies.sort((a, b) => a.figures - b.medalValue - (b.figures - b.medalValue));
  return enemies[0]?.id ?? null;
}

function targetRank(state: HothState, id: string): number {
  const unit = unitById(state, id);
  if (unit) return unit.figures - unit.medalValue;
  if (structureById(state, id)) return -1;
  return 9;
}

/** The computer's best shot: the weakest target that is worth the most. */
function bestShot(state: HothState): { unitId: string; targetId: string } | null {
  let best: { unitId: string; targetId: string; rank: number } | null = null;
  for (const unitId of state.orderedIds) {
    for (const targetId of legalTargets(state, unitId)) {
      const rank = targetRank(state, targetId);
      if (!best || rank < best.rank) best = { unitId, targetId, rank };
    }
  }
  return best;
}

/** Let's Finish This: the dice that the computer would roll again, if that is worth the card. */
function aiRollsAgain(state: HothState): number[] {
  const roll = state.lastRoll;
  const victim = state.shot && unitById(state, state.shot.targetId);
  if (!roll || !victim) return [];
  const { unitClass } = UNIT_STATS[victim.kind];
  const misses = roll.faces.flatMap((face, i) => (faceHits(face, unitClass) ? [] : [i]));
  const need = victim.kind === 'atat' ? 1 : victim.figures - (roll.faces.length - misses.length);
  return victim.medalValue > 0 && misses.length >= 2 && need <= misses.length ? misses : [];
}

const done = (result: StepResult): HothState | null => (result.ok ? result.state : null);

/** A support card, if it clearly helps the computer right now. */
function aiSupport(state: HothState): HothState | null {
  const use = (kind: NonNullable<CardDef['campaign']>, unitId?: string): HothState | null => {
    const uid = activePlayer(state).campaign.find((id) => cardDef(id).campaign === kind);
    const played = uid ? done(playCampaign(state, uid)) : null;
    return played && unitId ? done(chooseAimTarget(played, unitId)) : played;
  };
  const unitsFor = (aim: CampaignAim) => supportUnits(state, aim).flatMap((id) => unitById(state, id) ?? []);
  if (state.phase === 'play') {
    const hurt = unitsFor('reserve').find((unit) => unit.medalValue > 0 && fullFigures(unit) - unit.figures >= 2);
    return hurt ? use('reserve', hurt.id) : null;
  }
  if (state.phase === 'move') {
    const extra = unitsFor('scout').find((unit) => {
      const moved = bestDestination(state, unit.id);
      return living(state).some((enemy) => canShootFrom(state, unit, moved?.col ?? unit.col, moved?.row ?? unit.row, enemy));
    });
    return extra ? use('scout', extra.id) : null;
  }
  if (state.phase !== 'battle') return null;
  const chasedUnit = chased(state);
  if (chasedUnit && chasedUnit.figures <= 2 && chasedUnit.medalValue > 0) {
    const shot = use('final-assault');
    if (shot) return shot;
  }
  const last = living(state).find(
    (unit) => unit.side !== activePlayer(state).side && unit.figures === 1 && unit.kind !== 'atat' && unit.medalValue > 0
  );
  const shot = bestShot(state);
  if (!shot) {
    const strike = last ? use('air-support') : null;
    if (strike) return strike;
    const again = unitsFor('incursion').find((unit) =>
      living(state).some((enemy) => canShootFrom(state, unit, unit.col, unit.row, enemy))
    );
    if (again) return use('incursion', again.id);
    const pile = [...activePlayer(state).discard, ...(state.pendingCardId ? [state.pendingCardId] : [])];
    return pile.some((uid) => scoreCard(state, uid) >= 5) ? use('special-orders') : null;
  }
  const desperate = supportUnits(state, 'desperate')[0];
  if (desperate) return use('desperate', desperate);
  const shooter = unitById(state, shot.unitId);
  const target = unitById(state, shot.targetId) ?? structureById(state, shot.targetId);
  if (!shooter || !target) return null;
  if (diceFor({ ...state, routArmed: true }, shooter, target.id) >= diceFor(state, shooter, target.id) + 2) return use('rout');
  return hexDistance(shooter, target) <= 1 ? use('combat-experience') : null;
}

/** What the computer does next with the phase it is in. Null if a rule stood in the way. */
function aiChoice(state: HothState): HothState | null {
  const actor = activePlayer(state);
  if (state.aim) return done(cancelAim(state));
  switch (state.phase) {
    case 'play': {
      const ion = scenarioOf(state).ion;
      if (ion && actor.side === 'rebel' && state.ionCharge >= ion.need) return done(fireIonCannon(state));
      if (airReady(state)) return done(callAirSupport(state));
      const support = aiSupport(state);
      if (support) return support;
      const best = playableCardIds(state).sort((a, b) => scoreCard(state, b) - scoreCard(state, a))[0];
      if (best) return done(playCommand(state, best));
      if (canPassForAttrition(state) && actor.hand.length > 3) return done(passForAttrition(state));
      return done(actor.hand[0] ? playCommand(state, actor.hand[0]) : drawInstead(state));
    }
    case 'choose-section':
      return done(chooseSection(state, bestSection(state)));
    case 'order': {
      let next = state;
      const near = (unit: FieldUnit) => nearestEnemy(state, unit, unit.col, unit.row);
      for (const unit of living(state, actor.side).sort((a, b) => near(a) - near(b))) {
        if (canOrderUnit(next, unit.id)) next = done(toggleOrder(next, unit.id)) ?? next;
      }
      return done(lockOrders(next));
    }
    case 'move': {
      const support = Object.keys(state.moved).length === 0 ? aiSupport(state) : null;
      if (support) return support;
      for (const id of state.orderedIds) {
        if (canEvacuate(state, id)) return done(evacuateOfficer(state, id));
        if (canExit(state, id)) return done(exitUnit(state, id));
        const dest = mayMove(state, id) ? bestDestination(state, id) : null;
        const moved = dest && done(moveUnit(state, id, dest.col, dest.row));
        if (moved) return moved;
      }
      // Nobody is left to move, so the first attack belongs to the same step.
      const ready = done(lockMovement(state));
      return ready && aiChoice(ready);
    }
    case 'battle': {
      if (state.breakthrough) return done(takeBreakthrough(state)) ?? done(skipBreakthrough(state));
      const support = aiSupport(state);
      if (support) return support;
      const shot = bestShot(state);
      return done(shot ? attackUnit(state, shot.unitId, shot.targetId) : endTurn(state));
    }
    case 'reroll': {
      const dice = aiRollsAgain(state);
      return done(dice.length > 0 ? rollAgain(state, dice) : keepRoll(state));
    }
    case 'retreat': {
      const hex = retreatHexes(state)[0];
      return hex ? done(retreatUnit(state, hex.col, hex.row)) : null;
    }
    case 'relocate':
      for (const id of state.orderedIds) {
        if (!state.attacked.includes(id) || state.relocatedIds.includes(id)) continue;
        const dest = bestDestination(state, id);
        const moved = dest && done(moveUnit(state, id, dest.col, dest.row));
        if (moved) return moved;
      }
      return done(endTurn(state));
    case 'draw':
      return done(endTurn(state));
    case 'strike': {
      const target = aiStrikeTarget(state);
      return target ? done(resolveStrike(state, target)) : null;
    }
    case 'fleet':
      return done(confirmFleet(state, []));
    case 'deploy': {
      const hex = legalDeployHexes(state)[0];
      return done(hex ? deployUnit(state, hex.col, hex.row) : skipDeploy(state));
    }
    case 'ridge-discard': {
      const hand = state.players[seatToAct(state)].hand;
      return done(discardRidgeCard(state, hand[hand.length - 1] ?? ''));
    }
    case 'pick-recon':
      return done(
        chooseReconCard(state, [...state.reconChoices].sort((a, b) => scoreCard(state, b) - scoreCard(state, a))[0] ?? '')
      );
    case 'pick-discard':
      return done(takeDiscard(state, [...actor.discard].sort((a, b) => scoreCard(state, b) - scoreCard(state, a))[0] ?? ''));
    default:
      return null;
  }
}

/**
 * One step that the table can see, for the seat that has to decide now: a card, the orders, one move, one attack,
 * the end of the turn. It also answers what comes up in the other player's turn.
 */
export function takeAiStep(state: HothState): HothState {
  if (state.phase === 'over' || state.winner !== null) return state;
  const next = aiChoice(state);
  if (next) return next;
  // A rule stood in the way. End the turn instead of standing still.
  const forced = cloneState(state);
  forced.strike = null;
  forced.breakthrough = null;
  forced.ridgeDiscardSide = null;
  forced.resumePhase = null;
  forced.deploy = null;
  beginPass(forced, true);
  return forced;
}

/** A whole turn at once, for tests and simulations. It stops where a person has to decide. */
export function takeAiTurn(state: HothState): HothState {
  const seat = state.active;
  let next = state;
  for (let step = 0; step < 400 && next.winner === null && next.active === seat; step += 1) {
    const decides = seatToAct(next);
    if (decides !== seat && !next.players[decides].isAi) return next;
    next = takeAiStep(next);
  }
  return next;
}

/**
 * The computer plays for somebody who is gone, or gives the seat back. That works at any time, also in the middle
 * of a decision.
 */
export function setStandIn(state: HothState, playerId: string, on: boolean): StepResult {
  const seat = state.players.findIndex((player) => player.id === playerId);
  if (seat < 0 || state.winner !== null) return fail('That seat cannot change now.');
  const player = state.players[seat]!;
  if (on ? player.isAi : !player.standIn) return ok(state);
  const next = cloneState(state);
  const actor = next.players[seat]!;
  actor.isAi = on;
  actor.standIn = on;
  if (seatToAct(next) === seat) {
    next.aim = null;
    next.aimCard = null;
  }
  pushLog(next, on ? `The computer plays for ${who(player.side)} now.` : `${who(player.side)} ${does(player.side, 'are')} back.`);
  return ok(next);
}

/** A person takes over a seat that the computer has played. */
export function takeOverSeat(state: HothState, playerId: string, name: string): StepResult {
  const seat = state.players.findIndex((player) => player.id === playerId);
  if (seat < 0 || !state.players[seat]!.isAi) return fail('The computer does not play that seat.');
  const next = cloneState(state);
  const actor = next.players[seat]!;
  const other = next.players[seat === 0 ? 1 : 0].name;
  const wanted = name.trim() || (actor.side === 'rebel' ? 'Rebel Alliance' : 'Galactic Empire');
  const before = actor.name;
  actor.name = wanted.toLowerCase() === other.toLowerCase() ? `${wanted} 2` : wanted;
  actor.isAi = false;
  actor.standIn = false;
  next.setup = {
    ...next.setup,
    aiSide: 'none',
    ...(actor.side === 'rebel' ? { rebelName: actor.name } : { empireName: actor.name }),
  };
  pushLog(next, `${who(actor.side)} ${does(actor.side, 'play')} for ${before} now.`);
  return ok(next);
}

export function rematch(state: HothState): HothState {
  return createHothGame({
    scenarioId: state.setup.scenarioId,
    rebelName: state.setup.rebelName,
    empireName: state.setup.empireName,
    aiSide: state.setup.aiSide,
    rebelLeader: state.setup.rebelLeader,
    empireLeader: state.setup.empireLeader,
    campaignEnabled: state.setup.campaignEnabled,
    rebelCampaignIds: state.setup.rebelCampaignIds,
    empireCampaignIds: state.setup.empireCampaignIds,
    seed: generateCryptoSeed(),
  });
}
