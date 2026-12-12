/**
 * Command-card battle for the Board Game Hub.
 * Deployments come from the local Tabletop Simulator workshop table.
 * Order names and effects follow the core-box list supplied for this table.
 * The sentences on the cards are written for this sim.
 */

import { generateCryptoSeed, resolveGameSeed } from '../../hub/random';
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
  | 'relocate'
  | 'strike'
  | 'fleet'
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
      text: `Order 1 unit in the ${section} section. When drawing a new command card, draw 2, choose 1, and discard the other.`,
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
    text: 'Order up to 2 vehicle units. These units may move 1 hex after attacking. If none remain, order 1 unit of your choice.',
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
    text: 'Order 1 artillery unit. It stays put, rolls 1 extra die, and may attack twice. If none remain, order 1 unit with no bonus.',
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
    text: 'Order 1 vehicle. It may move 1 extra hex and rolls 1 extra die. If none remain, order 1 unit with no bonus.',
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
    text: 'Order up to 3 units. They cannot move and each roll 1 extra die.',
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
    text: 'Order up to 2 units of your choice. These units ignore all terrain protections for their close combat attacks.',
    group: 'tactic',
    copies: 1,
    factions: ['empire'],
    ignoreCloseTerrainProtection: true,
    slots: [{ section: 'any', count: 2 }],
  },
  {
    id: 'rebel-spearhead',
    name: 'Rebel Spearhead',
    text: 'Order up to 2 units. They ignore terrain for movement and line of sight. Units still block.',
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
    text: 'Add 1 infantry miniature to each infantry unit that has suffered losses. Then order one of these units. If you do not command any infantry units, order 1 unit of your choice.',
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
    text: 'Order 1 infantry unit. Restore it to full strength. It rolls 1 extra die.',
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
    text: 'Discard up to 3 orders, draw that many plus one, then play another order.',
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
    text: 'Roll 1 die against each of 3 enemy units. A matching symbol, a blast, or a retreat is a hit. This replaces your order.',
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
    text: 'Order up to 2 units. Retreat flags they roll count as blasts.',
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
    text: 'Order 1 vehicle. It may move 1 extra hex and rolls 1 extra die. If none remain, order 1 unit with no bonus.',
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
    text: 'Order every unit. They attack and cannot move.',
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
    text: 'Order every unit. Each rolls 1 fewer die.',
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
    text: 'Order up to 3 vehicles. Each rolls 1 extra die in close combat. If none remain, order 1 unit with no bonus.',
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
    text: 'Order 1 infantry unit. It may move 2 extra hexes, rolls 1 extra die, and ignores terrain. Units still block.',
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
    text: 'Order 1 infantry unit. It rolls 1 extra die for each friendly unit on an adjacent hex.',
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
    text: 'Before rolling your dice: your units roll 1 additional die for their close combat attacks this turn.',
    group: 'campaign',
    copies: 1,
    factions: ['rebel'],
    campaign: 'combat-experience',
    slots: [],
  },
  {
    id: 'air-support',
    name: 'Air Support',
    text: 'At any time during your turn: select any enemy unit and roll 2 dice against it. This attack ignores terrain protections.',
    group: 'campaign',
    copies: 1,
    factions: ['rebel'],
    campaign: 'air-support',
    strike: { dice: 2, targets: 1, retreatHits: false, ignoreTerrain: true, then: 'play' },
    slots: [],
  },
  {
    id: 'lets-finish-this',
    name: "Let's Finish This",
    text: 'The next attack rolls its dice twice and keeps the roll with more hits.',
    group: 'campaign',
    copies: 1,
    factions: ['rebel'],
    campaign: 'reroll',
    slots: [],
  },
  {
    id: 'reserve-forces',
    name: 'Reserve Forces',
    text: 'Restore one friendly unit to full strength. Then play an order.',
    group: 'campaign',
    copies: 1,
    factions: ['rebel'],
    campaign: 'reserve',
    slots: [],
  },
  {
    id: 'desperate-stand',
    name: 'Desperate Stand',
    text: 'One friendly infantry unit with 1 figure left rolls 2 extra dice when it attacks this turn.',
    group: 'campaign',
    copies: 1,
    factions: ['rebel'],
    campaign: 'desperate',
    slots: [],
  },
  {
    id: 'special-orders',
    name: 'Special Orders',
    text: 'This turn, draw one order of your choice from the discard pile instead of from the deck.',
    group: 'campaign',
    copies: 1,
    factions: ['empire'],
    campaign: 'special-orders',
    slots: [],
  },
  {
    id: 'incursion',
    name: 'Incursion',
    text: 'After your attacks, one infantry unit takes another activation with no order bonus.',
    group: 'campaign',
    copies: 1,
    factions: ['empire'],
    campaign: 'incursion',
    slots: [],
  },
  {
    id: 'field-scout',
    name: 'Scout',
    text: 'While ordering, add one extra infantry unit. That unit gains no bonus from the order.',
    group: 'campaign',
    copies: 1,
    factions: ['empire'],
    campaign: 'scout',
    slots: [],
  },
  {
    id: 'final-assault',
    name: 'Final Assault',
    text: 'If an enemy is forced to retreat, roll 2 dice against this unit. Score hits on matching symbols or blasts. Terrain protections are ignored.',
    group: 'campaign',
    copies: 1,
    factions: ['empire'],
    campaign: 'final-assault',
    slots: [],
  },
  {
    id: 'rout',
    name: 'Rout',
    text: 'Before rolling your dice: when attacking, one unit ignores terrain protections.',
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
}

export interface RollRecord {
  rollId?: number;
  attackerId: string;
  targetId: string;
  attackerName: string;
  targetName: string;
  faces: DieFace[];
  hits: number;
  retreats: number;
  eliminated: boolean;
}

export interface LogLine {
  id: string;
  text: string;
}

export type CampaignAim = 'reserve' | 'desperate';

export interface StrikeState {
  dice: number;
  targetsLeft: number;
  retreatHits: boolean;
  ignoreTerrain: boolean;
  then: 'play' | 'move' | 'battle' | 'end';
  struck: string[];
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
  rerollArmed: boolean;
  routArmed: boolean;
  scoutArmed: boolean;
  specialOrders: boolean;
  bareOrder: boolean;
  fallbackOrder: boolean;
  strike: StrikeState | null;
  aim: CampaignAim | null;
  aimCard: string | null;
  log: LogLine[];
  lastRoll: RollRecord | null;
  diceQueue: DieFace[];
  seed?: number;
  rngSeed: number;
  winner: 0 | 1 | null;
  winReason: string | null;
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
}

export type StepResult = { ok: true; state: HothState } | { ok: false; error: string };

interface OrderSlot {
  section: Section | 'any';
  count: number;
  all?: boolean;
}

export const RULE_LINES = [
  'The snowfield is 10 hexes wide and 7 deep. Two cuts divide it into left, center, and right. A hex a cut passes through belongs to both sections. The wide mission keeps those cuts and adds hexes on the wings.',
  'Play one order from your hand. The deck is 16 section and tactic orders plus the 3 orders of the chosen leader. Five campaign cards sit beside the deck. Each is played once.',
  '+1 hex on an order adds movement and still allows an attack unless the order forbids it. +1 die adds an attack die. When the deck is empty, shuffle the discard pile.',
  'Echo troopers and snowtroopers move 1 hex and attack, or 2 and skip the attack. An elite infantry badge may move 2 and still attack. Snowspeeders move up to 3 and may cross crevasses. The AT-AT moves 1 and cannot enter a ridge. Artillery cannot move.',
  'A unit attacks one enemy in range and line of sight. Infantry and vehicles are hit by their own symbol or a blast. Probe droids, artillery, and structures are destroyed only by a blast. Crevasses do not block sight. Rocks, ridges, seracs, buildings, and wreckage do.',
  'A unit on a ridge is harder to hit unless the attacker is also on a ridge. Rocks, buildings, and wreckage protect the target. A vehicle standing on a building or wreckage rolls fewer dice. Infantry in a trench ignore one retreat. Entering rocks, a building, or wreckage ends the move and the attack.',
  'Each hit removes one figure. Retreat flags then push the target one hex toward its baseline, or away from the attacker when the mission says so. A retreat that cannot be taken removes another figure. AT-ATs and artillery ignore retreats. An AT-AT falls only when a hit is confirmed by a blast.',
  'Eliminating a unit scores its medals unless the mission says that side scores none. Probe droids and artillery are worth no medal unless the mission says otherwise. Some hexes grant medals while held, once entered, or when a unit leaves the map. Draw one order at the end of the turn.',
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

function occupantSide(state: HothState, col: number, row: number): Side | null {
  return living(state).find((unit) => unit.col === col && unit.row === row)?.side ?? null;
}

function makeRng(seed: number): { next: () => number; seed: () => number } {
  let a = seed >>> 0;
  return {
    next: () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    seed: () => a >>> 0,
  };
}

function shuffle(items: string[], rng: { next: () => number }): string[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng.next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pushLog(state: HothState, text: string): void {
  state.log = [...state.log, { id: `h${state.turn}_${state.log.length}_${text.length}`, text }].slice(
    -60
  );
}

export function activePlayer(state: HothState): HothPlayer {
  return state.players[state.active];
}

export function sideIndex(side: Side): 0 | 1 {
  return side === 'rebel' ? 0 : 1;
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
  if (card.reducedOnly && unit.figures >= stats.figures) return false;
  return true;
}

function needsFallback(state: HothState, card: CardDef): boolean {
  if (!card.fallbackAny || (!card.unitClass && !card.unitKind)) return false;
  return !living(state, activePlayer(state).side).some((unit) => matchesRestriction(unit, card));
}

function bonusCard(state: HothState, unitId?: string): CardDef | null {
  if (state.bareOrder || state.fallbackOrder) return null;
  if (unitId && state.unbuffedIds.includes(unitId)) return null;
  return pendingDef(state);
}

function effectiveSlots(state: HothState, card: CardDef): OrderSlot[] {
  if (state.bareOrder || state.fallbackOrder) return [{ section: 'any', count: 1 }];
  if (card.pickSection) {
    const slot = card.slots[0] ?? { section: 'any' as const, count: 1 };
    return [{ section: 'any', count: slot.count, all: slot.all }];
  }
  return card.slots;
}

function slotMatches(state: HothState, unit: FieldUnit, slot: OrderSlot, card: CardDef): boolean {
  if (state.bareOrder) {
    if (UNIT_STATS[unit.kind].unitClass !== 'infantry') return false;
  } else if (!state.fallbackOrder) {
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
  if (!card && !state.bareOrder) return false;
  const extras = ids.filter((id) => state.unbuffedIds.includes(id));
  if (extras.length > 1) return false;
  for (const id of extras) {
    const unit = unitById(state, id);
    if (!unit || UNIT_STATS[unit.kind].unitClass !== 'infantry') return false;
  }
  const core = ids.filter((id) => !state.unbuffedIds.includes(id));
  const slots = effectiveSlots(state, card ?? CAMPAIGN_CARDS[0]);
  const left = slots.map((slot) => (slot.all ? matchingUnits(state, card ?? CAMPAIGN_CARDS[0], slot).length : slot.count));
  const picked: FieldUnit[] = [];
  for (const id of core) {
    const unit = unitById(state, id);
    if (!unit || !card) return false;
    const index = slots.findIndex((slot, slotIndex) => (left[slotIndex] ?? 0) > 0 && slotMatches(state, unit, slot, card));
    if (index < 0) return false;
    left[index] = (left[index] ?? 0) - 1;
    picked.push(unit);
  }
  if (card && !state.fallbackOrder && !state.bareOrder && card.sameType && picked.length > 1) {
    const typed = UNIT_STATS[picked[0].kind].unitClass;
    if (picked.some((unit) => UNIT_STATS[unit.kind].unitClass !== typed)) return false;
  }
  if (card && !state.fallbackOrder && !state.bareOrder && card.differentSections) {
    if (!differentOk(picked)) return false;
  }
  return true;
}

export function canOrderUnit(state: HothState, unitId: string): boolean {
  if (state.phase !== 'order' || state.winner !== null) return false;
  const unit = unitById(state, unitId);
  if (!unit || unit.figures <= 0 || unit.side !== activePlayer(state).side) return false;
  if (state.orderedIds.includes(unitId)) return false;
  if (assignmentWorks(state, [...state.orderedIds, unitId])) return true;
  return Boolean(
    state.scoutArmed &&
      UNIT_STATS[unit.kind].unitClass === 'infantry' &&
      !state.unbuffedIds.includes(unitId)
  );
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
  if (state.bareOrder) return 1;
  if (state.phase === 'play' || state.phase === 'choose-section' || state.phase === 'over') return 0;
  const card = pendingDef(state);
  if (!card) return 0;
  return effectiveSlots(state, card).reduce((sum, slot) => {
    if (slot.all) return sum + matchingUnits(state, card, slot).length;
    return sum + slot.count;
  }, 0);
}

function cardPlayable(state: HothState, uid: string): boolean {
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
  const queue: { col: number; row: number; steps: number }[] = [
    { col: unit.col, row: unit.row, steps: 0 },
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
      });
      if (!stop) queue.push({ col: next.col, row: next.row, steps });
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
  if (attacker.pinned) return false;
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
  const bonus = state.bonusShotId === attackerId ? 1 : 0;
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
    const rng = makeRng(state.rngSeed);
    while (faces.length < count) {
      const index = Math.floor(rng.next() * DIE_FACES.length);
      faces.push(DIE_FACES[index] ?? 'miss');
    }
    state.rngSeed = rng.seed();
  }
  return faces;
}

function faceHits(face: DieFace, unitClass: UnitClass): boolean {
  if (face === 'blast') return true;
  if (face === 'infantry' && unitClass === 'infantry') return true;
  if (face === 'vehicle' && unitClass === 'vehicle') return true;
  return false;
}

function retreatStep(
  state: HothState,
  unit: FieldUnit,
  from: { col: number; row: number } | null
): { col: number; row: number } | null {
  const away = Boolean(from) && scenarioOf(state).retreatFromAttacker;
  const toward = unit.side === 'empire' ? -1 : 1;
  const options = hexNeighbors(unit.col, unit.row, boundsOf(state)).filter((hex) => {
    if (!canRetreatInto(state, unit.kind, hex.col, hex.row)) return false;
    if (occupied(state, hex.col, hex.row, unit.id)) return false;
    if (away && from) return hexDistance(hex, from) > hexDistance(unit, from);
    return Math.sign(hex.row - unit.row) === toward;
  });
  options.sort((a, b) => {
    if (away && from) {
      const gap = hexDistance(b, from) - hexDistance(a, from);
      if (gap !== 0) return gap;
    }
    return Math.abs(a.col - unit.col) - Math.abs(b.col - unit.col);
  });
  return options[0] ?? null;
}

function declareWin(state: HothState, side: Side, reason: string): void {
  if (state.winner !== null) return;
  state.winner = sideIndex(side);
  state.phase = 'over';
  state.winReason = reason;
}

function grantMedals(state: HothState, side: Side, amount: number, reason: string): void {
  if (amount <= 0 || state.winner !== null) return;
  const player = state.players[sideIndex(side)];
  player.medals += amount;
  pushLog(state, `${player.name} gains ${amount} medal${amount === 1 ? '' : 's'} (${reason}).`);
  if (player.medals >= player.medalGoal) {
    declareWin(state, side, `${player.name} reached ${player.medalGoal} victory medals.`);
  }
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
      grantMedals(state, hold.side, hold.medals, 'the objective');
    }
  } else {
    let raw = hold.perHex ? occupied * hold.medals : occupied > 0 ? hold.medals : 0;
    if (hold.cap !== null) raw = Math.min(hold.cap, raw);
    const delta = raw - state.holdCurrent;
    state.holdCurrent = raw;
    if (delta !== 0) {
      const player = state.players[sideIndex(hold.side)];
      player.medals += delta;
      if (delta > 0) {
        pushLog(state, `${player.name} holds the objective for ${raw} medal${raw === 1 ? '' : 's'}.`);
        if (player.medals >= player.medalGoal) {
          declareWin(state, hold.side, `${player.name} reached ${player.medalGoal} victory medals.`);
        }
      } else {
        pushLog(state, `${player.name} no longer holds every objective medal.`);
      }
    }
  }
  if (hold.suddenAll && occupied === hold.hexes.length) {
    const player = state.players[sideIndex(hold.side)];
    declareWin(state, hold.side, `${player.name} holds every objective hex.`);
  }
}

function checkWipe(state: HothState): void {
  if (state.winner !== null) return;
  const rebels = living(state, 'rebel').length;
  const empire = living(state, 'empire').length;
  if (rebels === 0 || empire === 0) {
    const winner = rebels === 0 ? 1 : 0;
    state.winner = winner;
    state.phase = 'over';
    state.winReason = `${state.players[winner].name} cleared the field.`;
  }
}

function applyDamage(
  state: HothState,
  victim: FieldUnit,
  hits: number,
  retreatFlags: number,
  victor: Side,
  from: { col: number; row: number } | null
): { eliminated: boolean; retreated: number } {
  victim.figures -= hits;
  let flags = retreatFlags;
  if (
    victim.figures > 0 &&
    terrainAt(state, victim.col, victim.row) === 'trench' &&
    UNIT_STATS[victim.kind].unitClass === 'infantry'
  ) {
    flags = Math.max(0, flags - 1);
  }
  let retreated = 0;
  const willRetreat = victim.figures > 0 && flags > 0 && !UNIT_STATS[victim.kind].ignoreRetreat;
  if (willRetreat && state.officerCarrier === victim.id) {
    state.officerCarrier = null;
    state.officerLeave = false;
  }
  if (victim.figures > 0 && !UNIT_STATS[victim.kind].ignoreRetreat) {
    for (let flag = 0; flag < flags && victim.figures > 0; flag += 1) {
      const step = retreatStep(state, victim, from);
      if (!step) victim.figures -= 1;
      else {
        victim.col = step.col;
        victim.row = step.row;
        retreated += 1;
      }
    }
  }
  const eliminated = victim.figures <= 0;
  if (eliminated) {
    const scenario = scenarioOf(state);
    const medal = scenario.noKill.includes(victor) ? 0 : victim.medalValue;
    const name = UNIT_STATS[victim.kind].name;
    const kind = victim.kind;
    if (state.officerCarrier === victim.id) {
      state.officerCarrier = null;
      state.officerLeave = false;
    }
    state.units = state.units.filter((unit) => unit.id !== victim.id);
    grantMedals(state, victor, medal, name);
    if (missionOf(state).respawn && victim.side === 'empire' && kind === 'snowtrooper') {
      // A loss on the Empire's own turn waits one extra Empire turn.
      if (activePlayer(state).side === 'empire') state.respawnNext += 1;
      else state.respawnNow += 1;
      pushLog(state, 'A replacement snowtrooper is marked for the Empire baseline.');
    }
    const sudden = scenario.killSudden;
    if (sudden && sudden.side === victor && sudden.kind === kind) {
      const bag = state.kills[victor];
      bag[kind] = (bag[kind] ?? 0) + 1;
      if ((bag[kind] ?? 0) >= sudden.count) {
        declareWin(state, victor, `${state.players[sideIndex(victor)].name} destroyed enough ${name}.`);
      }
    }
    checkWipe(state);
  }
  syncHolds(state);
  checkOfficer(state);
  syncRidge(state);
  return { eliminated, retreated };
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
  const rng = makeRng(initialSeed);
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
    rerollArmed: false,
    routArmed: false,
    scoutArmed: false,
    specialOrders: false,
    bareOrder: false,
    fallbackOrder: false,
    strike: null,
    aim: null,
    aimCard: null,
    log: [],
    lastRoll: null,
    diceQueue: [...(options.diceQueue ?? [])],
    seed: initialSeed,
    rngSeed: rng.seed(),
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

function describeOrders(state: HothState): string {
  return state.orderedIds
    .map((id) => unitById(state, id))
    .filter((unit): unit is FieldUnit => Boolean(unit))
    .map((unit) => (unit.kind === 'atat' ? 'the AT-AT' : UNIT_STATS[unit.kind].name))
    .join(', ');
}

function applyHeal(state: HothState): void {
  const card = pendingDef(state);
  if (!card?.heal || card.heal === 'all-infantry' || state.fallbackOrder || state.bareOrder) return;
  for (const id of state.orderedIds) {
    if (state.unbuffedIds.includes(id)) continue;
    const unit = unitById(state, id);
    if (!unit) continue;
    const max = UNIT_STATS[unit.kind].figures;
    if (card.reducedOnly && unit.figures >= max) continue;
    const before = unit.figures;
    unit.figures = card.heal === 'full' ? max : Math.min(max, unit.figures + 1);
    if (unit.figures !== before) {
      pushLog(state, `${UNIT_STATS[unit.kind].name} recovers to ${unit.figures} figure${unit.figures === 1 ? '' : 's'}.`);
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
  pushLog(state, state.orderedIds.length ? `Orders go to ${describeOrders(state)}.` : 'No unit takes the order.');
}

export function playCommand(state: HothState, cardUid: string): StepResult {
  if (state.winner !== null) return fail('The battle is over.');
  if (state.phase !== 'play') return fail('Finish the current order before playing another.');
  const player = activePlayer(state);
  if (!player.hand.includes(cardUid)) return fail('That order is not in your hand.');
  if (!cardPlayable(state, cardUid)) return fail('No unit can carry out that order.');
  const def = cardDef(cardUid);
  const next = cloneState(state);
  const actor = next.players[next.active];
  actor.hand = actor.hand.filter((uid) => uid !== cardUid);
  next.pendingCardId = cardUid;
  next.chosenSection = null;
  next.orderedIds = [];
  next.moved = {};
  next.attacked = [];
  next.shotTargets = [];
  next.relocatedIds = [];
  next.assistedUnitIds = [];
  next.reconChoices = [];
  next.bareOrder = false;
  next.fallbackOrder = needsFallback(next, def);
  next.aim = null;
  next.aimCard = null;
  pushLog(next, `${actor.name} plays ${def.name}.`);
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
    };
    return ok(next);
  }
  if (next.fallbackOrder) {
    next.phase = 'order';
    pushLog(next, 'The required unit type is gone. Order 1 unit. The order bonus is skipped.');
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
    if (healedIds.length > 0) {
      pushLog(
        next,
        `Assistance adds 1 infantry miniature to ${healedIds.length} damaged infantry unit${healedIds.length === 1 ? '' : 's'}. Order one of them.`
      );
    } else {
      pushLog(next, 'No infantry unit has suffered losses. Order 1 infantry unit.');
    }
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
  pushLog(next, `${activePlayer(next).name} chooses the ${section} section.`);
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
  if (state.scoutArmed && UNIT_STATS[unit.kind].unitClass === 'infantry' && !state.unbuffedIds.includes(unitId)) {
    const next = cloneState(state);
    next.orderedIds = nextIds;
    next.unbuffedIds = [...next.unbuffedIds, unitId];
    next.scoutArmed = false;
    pushLog(next, `${UNIT_STATS[unit.kind].name} scouts ahead with no order bonus.`);
    return ok(next);
  }
  return fail('That unit is outside this order.');
}

export function canUndoCommand(state: HothState): boolean {
  if (state.winner !== null) return false;
  if (!state.pendingCardId || state.bareOrder) return false;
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
    !state.rerollArmed &&
    !state.routArmed &&
    !state.breakthrough &&
    !state.officerLeave
  );
}

export function undoCommand(state: HothState): StepResult {
  if (!canUndoCommand(state) || !state.pendingCardId) {
    return fail('Orders are already locked in.');
  }
  const next = cloneState(state);
  const actor = next.players[next.active];
  const uid = next.pendingCardId!;
  const def = cardDef(uid);
  if (def.group === 'campaign') {
    if (!actor.campaign.includes(uid)) actor.campaign.push(uid);
  } else if (!actor.hand.includes(uid)) {
    actor.hand.push(uid);
  }
  if (actor.side === 'empire' && (next.scoutArmed || next.unbuffedIds.length > 0)) {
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
  next.scoutArmed = false;
  next.fallbackOrder = false;
  next.bareOrder = false;
  next.strike = null;
  next.moved = {};
  next.attacked = [];
  next.shotTargets = [];
  next.relocatedIds = [];
  pushLog(next, `${actor.name} takes back ${def.name}.`);
  return ok(next);
}

export function lockOrders(state: HothState): StepResult {
  if (state.phase !== 'order') return fail('You are not giving orders.');
  if (state.orderedIds.length === 0) return fail('Order at least one unit.');
  if (!assignmentWorks(state, state.orderedIds)) return fail('Those units do not match the order.');
  const next = cloneState(state);
  applyHeal(next);
  const card = pendingDef(next);
  const skipMove = Boolean(card?.noMove) && !next.bareOrder && !next.fallbackOrder;
  next.phase = skipMove ? 'battle' : 'move';
  pushLog(next, `Orders go to ${describeOrders(next)}.`);
  return ok(next);
}

export function moveUnit(state: HothState, unitId: string, col: number, row: number): StepResult {
  if (state.phase !== 'move' && state.phase !== 'relocate') return fail('Movement is closed.');
  if (!state.orderedIds.includes(unitId)) return fail('That unit was not ordered.');
  if (state.phase === 'relocate') {
    if (!state.attacked.includes(unitId)) return fail('Only units that attacked may relocate.');
    if (state.relocatedIds.includes(unitId)) return fail('That unit already shifted.');
  } else if (state.moved[unitId]) return fail('That unit already moved.');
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
  syncHolds(next);
  carryOfficer(next, unit, from);
  return ok(next);
}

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
  if (!state.orderedIds.includes(unitId) || state.moved[unitId]) return false;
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
  grantMedals(next, rule.side, rule.medals, `${name} leaving the map`);
  if (rule.sudden !== null && next.exitCount >= rule.sudden) {
    declareWin(next, rule.side, `${next.players[sideIndex(rule.side)].name} moved enough units off the map.`);
  }
  syncHolds(next);
  checkOfficer(next);
  syncRidge(next);
  pushLog(next, `${name} leaves the map.`);
  return ok(next);
}

export function takeBreakthrough(state: HothState): StepResult {
  const offer = state.breakthrough;
  if (!offer || state.phase !== 'battle') return fail('No assault advance is open.');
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
  pushLog(next, `${UNIT_STATS[unit.kind].name} advances into the vacated hex.`);
  return ok(next);
}

export function skipBreakthrough(state: HothState): StepResult {
  if (!state.breakthrough) return fail('No assault advance is open.');
  const next = cloneState(state);
  next.breakthrough = null;
  next.breakthroughUsed = true;
  return ok(next);
}

export function fireIonCannon(state: HothState): StepResult {
  if (state.phase !== 'play') return fail('Fire the ion cannon before playing an order.');
  if (state.winner !== null) return fail('The battle is over.');
  const ion = scenarioOf(state).ion;
  if (!ion) return fail('This mission has no ion cannon.');
  if (activePlayer(state).side !== 'rebel') return fail('Only the Rebellion fires the ion cannon.');
  if (state.ionCharge < ion.need) return fail('The ion cannon is not charged.');
  const next = cloneState(state);
  next.ionCharge = 0;
  next.ionFired = true;
  grantMedals(next, 'rebel', ion.medals, 'the ion cannon');
  pushLog(next, 'The ion cannon fires.');
  if (next.winner === null) passTurn(next, false);
  return ok(next);
}

export function lockMovement(state: HothState): StepResult {
  if (state.phase !== 'move') return fail('You are not moving.');
  const next = cloneState(state);
  const card = pendingDef(next);
  next.phase = 'battle';
  pushLog(next, card?.noAttack ? 'These units do not attack.' : 'Movement ends. Ordered units may attack.');
  return ok(next);
}

function rolledAttack(
  state: HothState,
  count: number,
  retreatsAsBlasts: boolean,
  unitClass: UnitClass
): { faces: DieFace[]; hits: number; retreatFlags: number } {
  const raw = rollFaces(state, count);
  const faces = retreatsAsBlasts ? raw.map((face) => (face === 'retreat' ? 'blast' : face)) : raw;
  const hits = faces.filter((face) => faceHits(face, unitClass)).length;
  const retreatFlags = retreatsAsBlasts ? 0 : faces.filter((face) => face === 'retreat').length;
  return { faces, hits, retreatFlags };
}

function faceIsUseful(face: DieFace, unitClass: UnitClass, retreatsAsBlasts: boolean, structure: boolean): boolean {
  if (retreatsAsBlasts && face === 'retreat') return true;
  if (structure) return face === 'blast';
  if (faceHits(face, unitClass)) return true;
  return face === 'retreat';
}

function rerollMisses(
  state: HothState,
  rolled: { faces: DieFace[]; hits: number; retreatFlags: number },
  unitClass: UnitClass,
  retreatsAsBlasts: boolean,
  structure: boolean
): void {
  let junk = 0;
  const keep: DieFace[] = [];
  for (const face of rolled.faces) {
    if (faceIsUseful(face, unitClass, retreatsAsBlasts, structure)) keep.push(face);
    else junk += 1;
  }
  if (junk === 0) return;
  const fresh = rollFaces(state, junk);
  const combined = retreatsAsBlasts ? [...keep, ...fresh].map((face) => (face === 'retreat' ? 'blast' : face)) : [...keep, ...fresh];
  rolled.faces = combined;
  rolled.hits = structure
    ? combined.filter((face) => face === 'blast').length
    : combined.filter((face) => faceHits(face, unitClass)).length;
  rolled.retreatFlags = retreatsAsBlasts || structure ? 0 : combined.filter((face) => face === 'retreat').length;
}

function confirmWalker(
  state: HothState,
  rolled: { faces: DieFace[]; hits: number; retreatFlags: number },
  figures: number
): void {
  if (rolled.hits <= 0) return;
  const confirm = rollFaces(state, rolled.hits);
  rolled.faces = [...rolled.faces, ...confirm];
  if (confirm.some((face) => face === 'blast')) {
    rolled.hits = figures;
    rolled.retreatFlags = 0;
    return;
  }
  rolled.hits = 0;
  rolled.retreatFlags = 0;
}

function scoreStructure(state: HothState, shooter: FieldUnit, structure: FieldStructure): void {
  structure.alive = false;
  const score = scenarioOf(state).structuresScore;
  if (!score || score.side !== shooter.side) return;
  const label = structure.kind === 'ion' ? 'the ion cannon' : 'a shield generator';
  if (score.medals > 0) grantMedals(state, shooter.side, score.medals, label);
  if (score.suddenEach) {
    declareWin(state, shooter.side, `${state.players[sideIndex(shooter.side)].name} destroyed ${label}.`);
  }
  if (score.suddenAll && state.structures.every((item) => !item.alive)) {
    declareWin(state, shooter.side, `${state.players[sideIndex(shooter.side)].name} destroyed every structure.`);
  }
}

function attackStructure(state: HothState, attackerId: string, structure: FieldStructure): StepResult {
  const next = cloneState(state);
  const shooter = unitById(next, attackerId);
  const target = structureById(next, structure.id);
  if (!shooter || !target) return fail('That structure is gone.');
  const card = bonusCard(next, attackerId);
  const retreatsAsBlasts = Boolean(card?.retreatsAsBlasts);
  const dist = hexDistance(shooter, target);
  const count = attackDice(next, shooter, null, dist, terrainAt(next, target.col, target.row));
  let rolled = rolledAttack(next, count, retreatsAsBlasts, 'special');
  if (next.rerollArmed) {
    const second = rolledAttack(next, count, retreatsAsBlasts, 'special');
    next.rerollArmed = false;
    if (second.hits > rolled.hits) rolled = second;
    pushLog(next, 'The attack is rolled twice. The stronger hit count stands.');
  }
  if (shooter.badge === 'eweb' && !next.moved[attackerId]) {
    rerollMisses(next, rolled, 'special', retreatsAsBlasts, true);
  }
  if (next.routArmed) next.routArmed = false;
  const label = target.kind === 'ion' ? 'the ion cannon' : 'a shield generator';
  const destroyed = rolled.hits > 0;
  if (destroyed) scoreStructure(next, shooter, target);
  if (next.bonusShotId === attackerId) next.bonusShotId = null;
  next.attacked = [...next.attacked, attackerId];
  next.shotTargets = [...next.shotTargets, target.id];
  next.lastRoll = {
    rollId: (next.lastRoll?.rollId ?? 0) + 1,
    attackerId,
    targetId: target.id,
    attackerName: UNIT_STATS[shooter.kind].name,
    targetName: label,
    faces: rolled.faces,
    hits: destroyed ? 1 : 0,
    retreats: 0,
    eliminated: destroyed,
  };
  pushLog(
    next,
    destroyed
      ? `${UNIT_STATS[shooter.kind].name} rolls ${rolled.faces.join(', ')} and destroys ${label}.`
      : `${UNIT_STATS[shooter.kind].name} rolls ${rolled.faces.join(', ')} and ${label} still stands.`
  );
  return ok(next);
}

export function attackUnit(state: HothState, attackerId: string, targetId: string): StepResult {
  if (state.phase !== 'battle') return fail('Finish movement before attacking.');
  if (state.winner !== null) return fail('The battle is over.');
  if (state.breakthrough) return fail('Resolve the close-assault advance first.');
  const attacker = unitById(state, attackerId);
  if (!attacker) return fail('That unit is not on the field.');
  if (!legalTargets(state, attackerId).includes(targetId)) {
    return fail('That shot is out of range, blocked, or already taken.');
  }
  const structure = structureById(state, targetId);
  if (structure) return attackStructure(state, attackerId, structure);
  const target = unitById(state, targetId);
  if (!target) return fail('That unit is not on the field.');
  const next = cloneState(state);
  const shooter = unitById(next, attackerId);
  const victim = unitById(next, targetId);
  if (!shooter || !victim) return fail('That unit is not on the field.');
  const card = bonusCard(next, attackerId);
  const retreatsAsBlasts = Boolean(card?.retreatsAsBlasts);
  const start = { col: victim.col, row: victim.row };
  const dist = hexDistance(shooter, victim);
  const count = attackDice(next, shooter, victim, dist, terrainAt(next, victim.col, victim.row));
  const unitClass = UNIT_STATS[victim.kind].unitClass;
  let rolled = rolledAttack(next, count, retreatsAsBlasts, unitClass);
  if (next.rerollArmed) {
    const second = rolledAttack(next, count, retreatsAsBlasts, unitClass);
    next.rerollArmed = false;
    if (second.hits > rolled.hits) rolled = second;
    pushLog(next, 'The attack is rolled twice. The stronger hit count stands.');
  }
  if (shooter.badge === 'eweb' && !next.moved[attackerId]) {
    rerollMisses(next, rolled, unitClass, retreatsAsBlasts, false);
  }
  if (victim.kind === 'atat') confirmWalker(next, rolled, victim.figures);
  if (next.routArmed) next.routArmed = false;
  const damage = applyDamage(next, victim, rolled.hits, rolled.retreatFlags, shooter.side, shooter);
  const attackerName = UNIT_STATS[shooter.kind].name;
  const targetName = UNIT_STATS[victim.kind].name;
  if (next.bonusShotId === attackerId) next.bonusShotId = null;
  next.attacked = [...next.attacked, attackerId];
  next.shotTargets = [...next.shotTargets, targetId];
  next.lastRoll = {
    rollId: (next.lastRoll?.rollId ?? 0) + 1,
    attackerId,
    targetId,
    attackerName,
    targetName,
    faces: rolled.faces,
    hits: rolled.hits,
    retreats: damage.retreated,
    eliminated: damage.eliminated,
  };
  const faceText = rolled.faces.join(', ');
  const rollVerb = attackerName.endsWith('s') ? 'roll' : 'rolls';
  const elimVerb = attackerName.endsWith('s') ? 'eliminate' : 'eliminates';
  if (damage.eliminated) {
    pushLog(next, `${attackerName} ${rollVerb} ${faceText} and ${elimVerb} ${targetName}.`);
  } else {
    const left = unitById(next, victim.id);
    const remain = left?.figures ?? 0;
    pushLog(
      next,
      `${attackerName} ${rollVerb} ${faceText} against ${targetName}: ${rolled.hits} hit${rolled.hits === 1 ? '' : 's'}${
        damage.retreated ? `, retreats ${damage.retreated}` : ''
      }. ${remain} ${remain === 1 ? 'figure remains' : 'figures remain'}.`
    );
  }
  if (
    shooter.badge === 'shock' &&
    !next.breakthroughUsed &&
    dist <= 1 &&
    (damage.eliminated || damage.retreated > 0) &&
    canEnter(next, shooter.kind, start.col, start.row, false) &&
    !occupied(next, start.col, start.row, shooter.id)
  ) {
    next.breakthrough = { unitId: shooter.id, col: start.col, row: start.row };
  }
  return ok(next);
}

function popDeckCard(state: HothState, player: HothPlayer): string | null {
  if (player.deck.length === 0) {
    if (player.discard.length === 0) return null;
    const rng = makeRng(state.rngSeed);
    player.deck = shuffle(player.discard, rng);
    player.discard = [];
    state.rngSeed = rng.seed();
  }
  return player.deck.pop() ?? null;
}

function drawOne(state: HothState, player: HothPlayer): void {
  const drawn = popDeckCard(state, player);
  if (drawn) player.hand.push(drawn);
}

function clearTurn(state: HothState): void {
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
  state.rerollArmed = false;
  state.routArmed = false;
  state.scoutArmed = false;
  state.specialOrders = false;
  state.bareOrder = false;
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
  if (held) grantMedals(state, 'rebel', 1, 'the shuttle wreck');
}

function checkOfficer(state: HothState): void {
  const hex = state.officer;
  if (!hex || state.winner !== null) return;
  const rebelThere = living(state, 'rebel').some((unit) => unit.col === hex.col && unit.row === hex.row);
  if (rebelThere) return;
  const empireThere = living(state, 'empire').some((unit) => unit.col === hex.col && unit.row === hex.row);
  if (empireThere) declareWin(state, 'empire', `${state.players[1].name} takes the officer.`);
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
  pushLog(state, `${player.name} loses the ridge.`);
  if (player.hand.length === 0) {
    pushLog(state, `${player.name} has no order to discard.`);
    return;
  }
  if (player.isAi) {
    const uid = player.hand[player.hand.length - 1];
    if (!uid) return;
    player.hand = player.hand.slice(0, -1);
    player.discard = [...player.discard, uid];
    pushLog(state, `${player.name} discards ${cardDef(uid).name}.`);
    return;
  }
  state.ridgeDiscardSide = previous;
  state.resumePhase = state.phase;
  state.phase = 'ridge-discard';
  pushLog(state, `${player.name} must discard one order.`);
}

function handoff(state: HothState): void {
  if (state.winner !== null) {
    state.phase = 'over';
    return;
  }
  state.active = state.active === 0 ? 1 : 0;
  state.turn += 1;
  state.phase = 'play';
  pushLog(state, `${state.players[state.active].name}'s turn.`);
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
    pushLog(
      state,
      state.orderedIds.length
        ? 'The snowspeeders are ordered and may move and attack.'
        : 'No open baseline hex for the snowspeeders.'
    );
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
  pushLog(next, `${UNIT_STATS[unit.kind].name} deploys.`);
  syncHolds(next);
  syncRidge(next);
  if (next.phase === 'ridge-discard') return ok(next);
  if (plan.remaining <= 0 || legalDeployHexes(next).length === 0) {
    if (plan.remaining > 0) {
      pushLog(next, `${plan.remaining} unit${plan.remaining === 1 ? '' : 's'} cannot be placed.`);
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
    pushLog(next, 'The Empire holds the infantry back.');
  } else if (plan.remaining > 0) {
    pushLog(next, `${plan.remaining} reinforcement${plan.remaining === 1 ? '' : 's'} cannot be placed.`);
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
  if (!airReady(state)) return fail('The air reserve is not ready.');
  const next = cloneState(state);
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
  pushLog(next, 'Snowspeeders deploy on the Rebel baseline.');
  return ok(next);
}

export function canPassForAttrition(state: HothState): boolean {
  return (
    state.phase === 'play' &&
    state.winner === null &&
    Boolean(missionOf(state).attrition) &&
    activePlayer(state).hand.length > 0
  );
}

export function passForAttrition(state: HothState): StepResult {
  if (state.phase !== 'play' || state.winner !== null) return fail('Finish the current order first.');
  if (!missionOf(state).attrition) return fail('This mission has no attrition pass.');
  if (activePlayer(state).hand.length === 0) return fail('No orders to discard.');
  const next = cloneState(state);
  const actor = next.players[next.active];
  const count = actor.hand.length;
  actor.discard = [...actor.discard, ...actor.hand];
  actor.hand = [];
  for (let drawn = 0; drawn < count - 1; drawn += 1) drawOne(next, actor);
  pushLog(next, `${actor.name} discards ${count} orders and draws ${count - 1}.`);
  beginPass(next, false);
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
  if (!canLeaveOfficer(state)) return fail('No ordered unit is with the officer.');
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
  pushLog(next, `${UNIT_STATS[unit.kind].name} carries the officer off the map.`);
  declareWin(next, 'rebel', `${next.players[0].name} carries the officer off the map.`);
  return ok(next);
}

export function discardRidgeCard(state: HothState, cardUid: string): StepResult {
  if (state.phase !== 'ridge-discard' || !state.ridgeDiscardSide) return fail('No ridge loss to answer.');
  const index = sideIndex(state.ridgeDiscardSide);
  if (!state.players[index].hand.includes(cardUid)) return fail('That order is not in the hand that lost the ridge.');
  const next = cloneState(state);
  const actor = next.players[index];
  actor.hand = actor.hand.filter((uid) => uid !== cardUid);
  actor.discard = [...actor.discard, cardUid];
  pushLog(next, `${actor.name} discards ${cardDef(cardUid).name}.`);
  next.ridgeDiscardSide = null;
  const resume = next.resumePhase ?? 'play';
  next.resumePhase = null;
  next.phase = next.winner !== null ? 'over' : resume;
  return ok(next);
}

function openDeploy(state: HothState, plan: DeployPlan, emptyNote: string, readyNote: string): void {
  state.deploy = plan;
  state.phase = 'deploy';
  if (legalDeployHexes(state).length === 0) {
    if (emptyNote) pushLog(state, emptyNote);
    if (state.deploy) state.deploy.remaining = 0;
    finishDeploy(state);
    return;
  }
  pushLog(state, readyNote);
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
    pushLog(state, `${player.name} draws an extra order from the ridge.`);
  }
  if (player.side === 'rebel' && state.airTokens > 0) {
    state.airTokens -= 1;
    pushLog(state, `Air reserve: ${state.airTokens} token${state.airTokens === 1 ? '' : 's'} left.`);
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
      'No open baseline hex for the replacement infantry.',
      `Place ${state.respawnNow} replacement snowtrooper${state.respawnNow === 1 ? '' : 's'} on the Empire baseline.`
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
      '',
      'The Empire may deploy one snowtrooper beside an AT-AT.'
    );
    return;
  }
  if (player.side === 'empire' && mission.respawn) rotateRespawn(state);
  handoff(state);
}

function passTurn(state: HothState, draw: boolean): void {
  beginPass(state, draw);
}

function offerDiscardPick(state: HothState): boolean {
  const player = state.players[state.active];
  if (state.pendingCardId) {
    const def = cardDef(state.pendingCardId);
    if (def.group !== 'campaign') player.discard.push(state.pendingCardId);
    state.pendingCardId = null;
  }
  if (!state.specialOrders || player.discard.length === 0) return false;
  state.phase = 'pick-discard';
  pushLog(state, `${player.name} chooses one order from the discard pile.`);
  return true;
}

function offerReconDraw(state: HothState, wasRecon: boolean): boolean {
  if (!wasRecon || state.specialOrders) return false;
  const player = state.players[state.active];
  const drawn: string[] = [];
  const first = popDeckCard(state, player);
  if (first) drawn.push(first);
  const second = popDeckCard(state, player);
  if (second) drawn.push(second);
  if (drawn.length === 0) return false;
  if (drawn.length === 1) {
    player.hand.push(drawn[0]!);
    passTurn(state, false);
    return true;
  }
  if (player.isAi) {
    const ranked = [...drawn].sort((a, b) => scoreCard(state, b) - scoreCard(state, a));
    const keep = ranked[0]!;
    const drop = ranked[1]!;
    player.hand.push(keep);
    player.discard.push(drop);
    pushLog(state, `${player.name} draws 2 for Recon, keeps ${cardDef(keep).name}, and discards ${cardDef(drop).name}.`);
    passTurn(state, false);
    return true;
  }
  state.reconChoices = drawn;
  state.phase = 'pick-recon';
  pushLog(state, `${player.name} draws 2 Command Cards for Recon.`);
  return true;
}

export function chooseReconCard(state: HothState, cardUid: string): StepResult {
  if (state.phase !== 'pick-recon') return fail('No Recon draw is pending.');
  if (!state.reconChoices.includes(cardUid)) return fail('Choose one of the 2 drawn orders.');
  const next = cloneState(state);
  const actor = next.players[next.active];
  const dropped = next.reconChoices.filter((uid) => uid !== cardUid);
  actor.hand.push(cardUid);
  actor.discard.push(...dropped);
  next.reconChoices = [];
  pushLog(
    next,
    `${actor.name} keeps ${cardDef(cardUid).name}${dropped[0] ? ` and discards ${cardDef(dropped[0]).name}` : ''}.`
  );
  passTurn(next, false);
  return ok(next);
}

export function endTurn(state: HothState): StepResult {
  if (state.phase !== 'battle' && state.phase !== 'relocate') {
    return fail('Resolve attacks, or pass, before ending the turn.');
  }
  if (state.winner !== null) return ok(state);
  const next = cloneState(state);
  if (next.breakthrough) {
    next.breakthrough = null;
    next.breakthroughUsed = true;
  }
  const card = pendingDef(next);
  if (
    next.phase === 'battle' &&
    card?.moveAfterAttack &&
    !next.bareOrder &&
    !next.fallbackOrder &&
    next.attacked.length > 0
  ) {
    next.phase = 'relocate';
    pushLog(next, 'Ordered units that attacked may each move 1 hex.');
    return ok(next);
  }
  const wasRecon = Boolean(card?.reconDraw && !next.bareOrder);
  if (offerDiscardPick(next)) return ok(next);
  if (offerReconDraw(next, wasRecon)) return ok(next);
  passTurn(next, true);
  return ok(next);
}

export function confirmFleet(state: HothState, discardUids: string[]): StepResult {
  if (state.phase !== 'fleet') return fail('No fleet order is in play.');
  if (discardUids.length > 3) return fail('Discard at most three orders.');
  if (new Set(discardUids).size !== discardUids.length) return fail('Choose each order once.');
  const next = cloneState(state);
  const player = next.players[next.active];
  for (const uid of discardUids) {
    if (!player.hand.includes(uid)) return fail('That order is not in your hand.');
  }
  const dropping = new Set(discardUids);
  player.hand = player.hand.filter((uid) => !dropping.has(uid));
  player.discard.push(...discardUids);
  const drawCount = discardUids.length + 1;
  for (let i = 0; i < drawCount; i += 1) drawOne(next, player);
  if (next.pendingCardId && cardDef(next.pendingCardId).group !== 'campaign') {
    player.discard.push(next.pendingCardId);
  }
  next.pendingCardId = null;
  next.fallbackOrder = false;
  next.phase = 'play';
  pushLog(next, `${player.name} discards ${discardUids.length} and draws ${drawCount}. Play another order.`);
  return ok(next);
}

function finishStrike(state: HothState): void {
  const then = state.strike?.then ?? 'end';
  state.strike = null;
  if (state.winner !== null) {
    state.phase = 'over';
    return;
  }
  if (then === 'play' || then === 'move' || then === 'battle') {
    if (then === 'play') state.pendingCardId = null;
    state.phase = then;
    pushLog(
      state,
      then === 'play' ? 'The strike is over. Play an order.' : 'Air Support complete. Continue your turn.'
    );
    return;
  }
  if (offerDiscardPick(state)) return;
  passTurn(state, true);
}

export function resolveStrike(state: HothState, targetId: string): StepResult {
  if (state.phase !== 'strike' || !state.strike) return fail('No strike is pending.');
  if (state.winner !== null) return fail('The battle is over.');
  const target = unitById(state, targetId);
  if (!target || target.side === activePlayer(state).side) return fail('Choose an enemy unit.');
  if (state.strike.struck.includes(targetId)) return fail('That unit was already struck.');
  const next = cloneState(state);
  const victim = unitById(next, targetId);
  const plan = next.strike;
  if (!victim || !plan) return fail('That unit is not on the field.');
  const faces = rollFaces(next, plan.dice);
  const unitClass = UNIT_STATS[victim.kind].unitClass;
  const rolled = { faces: [...faces], hits: 0, retreatFlags: 0 };
  for (const face of faces) {
    if (plan.retreatHits && face === 'retreat') rolled.hits += 1;
    else if (faceHits(face, unitClass)) rolled.hits += 1;
    else if (face === 'retreat') rolled.retreatFlags += 1;
  }
  if (victim.kind === 'atat') confirmWalker(next, rolled, victim.figures);
  const damage = applyDamage(
    next,
    victim,
    rolled.hits,
    plan.retreatHits ? 0 : rolled.retreatFlags,
    activePlayer(next).side,
    null
  );
  const targetName = UNIT_STATS[victim.kind].name;
  plan.struck = [...plan.struck, targetId];
  plan.targetsLeft -= 1;
  next.lastRoll = {
    rollId: (next.lastRoll?.rollId ?? 0) + 1,
    attackerId: 'strike',
    targetId,
    attackerName: next.pendingCardId ? cardDef(next.pendingCardId).name : 'Air Support',
    targetName,
    faces: rolled.faces,
    hits: rolled.hits,
    retreats: damage.retreated,
    eliminated: damage.eliminated,
  };
  pushLog(
    next,
    `${next.lastRoll.attackerName} rolls ${rolled.faces.join(', ')} against ${targetName}: ${rolled.hits} hit${rolled.hits === 1 ? '' : 's'}.`
  );
  if (next.winner !== null) {
    next.phase = 'over';
    next.strike = null;
    return ok(next);
  }
  const enemies = living(next).filter((unit) => unit.side !== activePlayer(next).side);
  const unfinished = enemies.filter((unit) => !plan.struck.includes(unit.id));
  if (plan.targetsLeft <= 0 || unfinished.length === 0) finishStrike(next);
  return ok(next);
}

export function takeDiscard(state: HothState, cardUid: string): StepResult {
  if (state.phase !== 'pick-discard') return fail('You are not taking from the discard pile.');
  const player = activePlayer(state);
  if (!player.discard.includes(cardUid)) return fail('That order is not in the discard pile.');
  const next = cloneState(state);
  const actor = next.players[next.active];
  actor.discard = actor.discard.filter((uid) => uid !== cardUid);
  actor.hand.push(cardUid);
  pushLog(next, `${actor.name} takes ${cardDef(cardUid).name} from the discard pile.`);
  passTurn(next, false);
  return ok(next);
}

function spendCampaign(state: HothState, uid: string): void {
  const player = state.players[state.active];
  player.campaign = player.campaign.filter((id) => id !== uid);
}

export function cancelAim(state: HothState): StepResult {
  if (!state.aim) return fail('No campaign choice is pending.');
  const next = cloneState(state);
  next.aim = null;
  next.aimCard = null;
  return ok(next);
}

export function chooseAimTarget(state: HothState, unitId: string): StepResult {
  if (!state.aim || !state.aimCard) return fail('No campaign choice is pending.');
  const unit = unitById(state, unitId);
  if (!unit || unit.side !== activePlayer(state).side) return fail('Choose one of your units.');
  if (!activePlayer(state).campaign.includes(state.aimCard)) return fail('That campaign card is spent.');
  if (state.aim === 'desperate') {
    if (UNIT_STATS[unit.kind].unitClass !== 'infantry' || unit.figures !== 1) {
      return fail('Choose an infantry unit with 1 figure left.');
    }
    if ((state.phase === 'move' || state.phase === 'battle') && !state.orderedIds.includes(unitId)) {
      return fail('Choose an ordered infantry unit with 1 figure left.');
    }
  }
  const next = cloneState(state);
  const chosen = unitById(next, unitId);
  if (!chosen) return fail('That unit is gone.');
  spendCampaign(next, state.aimCard);
  if (next.aim === 'reserve') {
    chosen.figures = UNIT_STATS[chosen.kind].figures;
    pushLog(next, `${UNIT_STATS[chosen.kind].name} is restored to ${chosen.figures} figures.`);
  } else {
    next.desperateId = unitId;
    pushLog(next, `${UNIT_STATS[chosen.kind].name} stands with 2 extra dice this turn.`);
  }
  next.aim = null;
  next.aimCard = null;
  return ok(next);
}

export function playCampaign(state: HothState, cardUid: string): StepResult {
  if (state.winner !== null) return fail('The battle is over.');
  const player = activePlayer(state);
  if (!player.campaign.includes(cardUid)) return fail('That campaign card is spent.');
  const def = cardDef(cardUid);
  if (def.group !== 'campaign' || !def.campaign) return fail('That is not a campaign card.');
  if (state.aim) return fail('Choose the unit for the campaign card already in play.');
  const kind = def.campaign;

  if (kind === 'combat-experience') {
    if (state.phase !== 'move' && state.phase !== 'battle') {
      return fail('Play Combat Expertise before rolling your dice.');
    }
    const next = cloneState(state);
    spendCampaign(next, cardUid);
    next.combatExpertiseArmed = true;
    pushLog(next, `${player.name} plays ${def.name}: +1 die on close combat attacks this turn.`);
    return ok(next);
  }
  if (kind === 'air-support') {
    if (state.phase !== 'play' && state.phase !== 'move' && state.phase !== 'battle') {
      return fail('Play Air Support during your turn.');
    }
    if (!living(state).some((unit) => unit.side !== player.side)) return fail('No enemy is left to strike.');
    const next = cloneState(state);
    spendCampaign(next, cardUid);
    if (state.phase === 'play') next.pendingCardId = cardUid;
    next.phase = 'strike';
    next.strike = { dice: 2, targetsLeft: 1, retreatHits: false, ignoreTerrain: true, then: state.phase, struck: [] };
    pushLog(next, `${player.name} calls air support.`);
    return ok(next);
  }
  if (kind === 'reroll') {
    if (state.phase !== 'battle' && state.phase !== 'move') return fail('Arm this before an attack.');
    const next = cloneState(state);
    spendCampaign(next, cardUid);
    next.rerollArmed = true;
    pushLog(next, "The next attack will be rolled twice.");
    return ok(next);
  }
  if (kind === 'reserve') {
    if (state.phase !== 'play') return fail('Play this before your order.');
    const next = cloneState(state);
    next.aim = 'reserve';
    next.aimCard = cardUid;
    return ok(next);
  }
  if (kind === 'desperate') {
    if (state.phase !== 'play' && state.phase !== 'move' && state.phase !== 'battle') {
      return fail('Play Desperate Stand during your turn.');
    }
    const next = cloneState(state);
    next.aim = 'desperate';
    next.aimCard = cardUid;
    return ok(next);
  }
  if (kind === 'special-orders') {
    if (state.phase !== 'play') return fail('Play this before your order.');
    if (player.discard.length === 0) return fail('The discard pile is empty.');
    const next = cloneState(state);
    spendCampaign(next, cardUid);
    next.specialOrders = true;
    pushLog(next, `${player.name} will draw from the discard pile this turn.`);
    return ok(next);
  }
  if (kind === 'incursion') {
    if (state.phase !== 'battle') return fail('Use this after your attacks, before the turn ends.');
    if (!living(state, player.side).some((unit) => UNIT_STATS[unit.kind].unitClass === 'infantry')) {
      return fail('No infantry unit can take the extra activation.');
    }
    const next = cloneState(state);
    spendCampaign(next, cardUid);
    next.bareOrder = true;
    next.orderedIds = [];
    next.moved = {};
    next.attacked = [];
    next.shotTargets = [];
    next.relocatedIds = [];
    next.breakthrough = null;
    next.phase = 'order';
    pushLog(next, 'One infantry unit takes another activation with no order bonus.');
    return ok(next);
  }
  if (kind === 'scout') {
    if (state.phase !== 'order') return fail('Use this while choosing units.');
    const next = cloneState(state);
    spendCampaign(next, cardUid);
    next.scoutArmed = true;
    pushLog(next, 'One extra infantry unit may be ordered with no bonus.');
    return ok(next);
  }
  if (kind === 'rout') {
    if (state.phase !== 'battle') return fail('Arm this before an attack.');
    const next = cloneState(state);
    spendCampaign(next, cardUid);
    next.routArmed = true;
    pushLog(next, 'The next attack ignores terrain.');
    return ok(next);
  }
  if (state.phase !== 'battle') return fail('Use this when an enemy has just retreated.');
  if (!state.lastRoll || state.lastRoll.retreats <= 0) return fail('No enemy retreated.');
  const victim = unitById(state, state.lastRoll.targetId);
  if (!victim || victim.figures <= 0) return fail('That unit is gone.');
  const next = cloneState(state);
  const target = unitById(next, victim.id);
  if (!target) return fail('That unit is gone.');
  spendCampaign(next, cardUid);
  const faces = rollFaces(next, 2);
  const unitClass = UNIT_STATS[target.kind].unitClass;
  const rolled = {
    faces: [...faces],
    hits: faces.filter((face) => faceHits(face, unitClass)).length,
    retreatFlags: 0,
  };
  if (target.kind === 'atat') confirmWalker(next, rolled, target.figures);
  const damage = applyDamage(next, target, rolled.hits, 0, player.side, null);
  next.lastRoll = {
    rollId: (next.lastRoll?.rollId ?? 0) + 1,
    attackerId: 'final-assault',
    targetId: victim.id,
    attackerName: 'Final Assault',
    targetName: UNIT_STATS[target.kind].name,
    faces: rolled.faces,
    hits: rolled.hits,
    retreats: damage.retreated,
    eliminated: damage.eliminated,
  };
  pushLog(next, `Final Assault rolls ${rolled.faces.join(', ')}: ${rolled.hits} hit${rolled.hits === 1 ? '' : 's'}.`);
  return ok(next);
}

function nearestEnemy(state: HothState, unit: FieldUnit, col: number, row: number): number {
  const enemies = living(state).filter((other) => other.side !== unit.side);
  if (enemies.length === 0) return 99;
  return Math.min(...enemies.map((enemy) => hexDistance({ col, row }, enemy)));
}

function positionScore(state: HothState, unit: FieldUnit, col: number, row: number, rushed: boolean): number {
  if (!rushed) {
    const shots = living(state).filter((enemy) => canShootFrom(state, unit, col, row, enemy));
    if (shots.length > 0) {
      const best = Math.min(...shots.map((enemy) => enemy.figures * 8 - enemy.medalValue * 6));
      return 180 - best;
    }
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
  const view = { ...state, fallbackOrder: false, bareOrder: false };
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

function noOrdersLeft(state: HothState): HothState {
  const next = cloneState(state);
  const other: 0 | 1 = next.active === 0 ? 1 : 0;
  next.winner = other;
  next.phase = 'over';
  next.winReason = `${next.players[next.active].name} cannot issue an order.`;
  return next;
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

export function takeAiTurn(state: HothState): HothState {
  if (state.phase === 'over' || state.winner !== null) return state;
  const seat = state.active;
  let next = state;
  for (let guard = 0; guard < 16; guard += 1) {
    if (next.winner !== null || next.phase === 'over' || next.active !== seat) return next;
    if (next.phase === 'play') {
      const ion = scenarioOf(next).ion;
      const actor = activePlayer(next);
      if (ion && actor.side === 'rebel' && next.ionCharge >= ion.need && actor.medals + ion.medals >= actor.medalGoal) {
        const fired = fireIonCannon(next);
        if (fired.ok) {
          next = fired.state;
          continue;
        }
      }
      if (airReady(next)) {
        const called = callAirSupport(next);
        if (!called.ok) return next;
        next = called.state;
        continue;
      }
      const cards = playableCardIds(next).sort((a, b) => scoreCard(next, b) - scoreCard(next, a));
      if (!cards[0]) {
        if (missionOf(next).attrition && activePlayer(next).hand.length > 1) {
          const passed = passForAttrition(next);
          if (!passed.ok) return noOrdersLeft(next);
          next = passed.state;
          continue;
        }
        return noOrdersLeft(next);
      }
      const played = playCommand(next, cards[0]);
      if (!played.ok) return noOrdersLeft(next);
      next = played.state;
      continue;
    }
    if (next.phase === 'deploy') {
      const hexes = legalDeployHexes(next);
      if (hexes.length === 0) {
        const skipped = skipDeploy(next);
        if (!skipped.ok) return next;
        next = skipped.state;
        continue;
      }
      const placed = deployUnit(next, hexes[0].col, hexes[0].row);
      if (!placed.ok) {
        const skipped = skipDeploy(next);
        if (!skipped.ok) return next;
        next = skipped.state;
        continue;
      }
      next = placed.state;
      continue;
    }
    if (next.phase === 'ridge-discard') {
      const side = next.ridgeDiscardSide;
      if (!side) return next;
      const player = next.players[sideIndex(side)];
      if (!player.isAi) return next;
      const uid = player.hand[player.hand.length - 1];
      if (!uid) return next;
      const dropped = discardRidgeCard(next, uid);
      if (!dropped.ok) return next;
      next = dropped.state;
      continue;
    }
    if (next.phase === 'fleet') {
      const confirmed = confirmFleet(next, []);
      if (!confirmed.ok) return noOrdersLeft(next);
      next = confirmed.state;
      continue;
    }
    if (next.phase === 'strike') {
      const target = aiStrikeTarget(next);
      if (!target) {
        const forced = cloneState(next);
        finishStrike(forced);
        next = forced;
        continue;
      }
      const shot = resolveStrike(next, target);
      if (!shot.ok) return next;
      next = shot.state;
      continue;
    }
    if (next.phase === 'choose-section') {
      const chosen = chooseSection(next, bestSection(next));
      if (!chosen.ok) return noOrdersLeft(next);
      next = chosen.state;
      continue;
    }
    if (next.phase === 'order') {
      const ranked = living(next, activePlayer(next).side).sort(
        (a, b) => nearestEnemy(next, a, a.col, a.row) - nearestEnemy(next, b, b.col, b.row)
      );
      for (const unit of ranked) {
        const toggled = toggleOrder(next, unit.id);
        if (toggled.ok) next = toggled.state;
      }
      const locked = lockOrders(next);
      if (!locked.ok) return noOrdersLeft(next);
      next = locked.state;
      continue;
    }
    if (next.phase === 'move') {
      for (const id of [...next.orderedIds]) {
        if (canEvacuate(next, id)) {
          const carried = evacuateOfficer(next, id);
          if (carried.ok) {
            next = carried.state;
            if (next.winner !== null || next.phase === 'over') return next;
            continue;
          }
        }
        if (canExit(next, id)) {
          const left = exitUnit(next, id);
          if (left.ok) {
            next = left.state;
            continue;
          }
        }
        const dest = bestDestination(next, id);
        if (!dest) continue;
        const moved = moveUnit(next, id, dest.col, dest.row);
        if (moved.ok) next = moved.state;
      }
      const locked = lockMovement(next);
      if (!locked.ok) return next;
      next = locked.state;
      continue;
    }
    if (next.phase === 'battle') {
      let progressed = true;
      while (progressed && next.phase === 'battle' && next.winner === null) {
        progressed = false;
        if (next.breakthrough) {
          const taken = takeBreakthrough(next);
          if (taken.ok) {
            next = taken.state;
            progressed = true;
            continue;
          }
          const skipped = skipBreakthrough(next);
          if (skipped.ok) next = skipped.state;
          continue;
        }
        for (const id of [...next.orderedIds]) {
          if (next.phase !== 'battle' || attacksRemaining(next, id) <= 0) continue;
          const targets = legalTargets(next, id).sort((a, b) => targetRank(next, a) - targetRank(next, b));
          const target = targets[0];
          if (!target) continue;
          const shot = attackUnit(next, id, target);
          if (shot.ok) {
            next = shot.state;
            progressed = true;
            if (next.phase === 'over' || next.winner !== null) return next;
          }
        }
      }
      if (next.winner !== null) return next;
      const ended = endTurn(next);
      if (!ended.ok) return next;
      next = ended.state;
      continue;
    }
    if (next.phase === 'relocate') {
      for (const id of [...next.orderedIds]) {
        if (!next.attacked.includes(id) || next.relocatedIds.includes(id)) continue;
        const dest = bestDestination(next, id);
        if (!dest) continue;
        const moved = moveUnit(next, id, dest.col, dest.row);
        if (moved.ok) next = moved.state;
      }
      const ended = endTurn(next);
      if (!ended.ok) return next;
      next = ended.state;
      continue;
    }
    if (next.phase === 'pick-recon') {
      const ranked = [...next.reconChoices].sort((a, b) => scoreCard(next, b) - scoreCard(next, a));
      const choice = ranked[0];
      if (!choice) return next;
      const picked = chooseReconCard(next, choice);
      if (!picked.ok) return next;
      next = picked.state;
      continue;
    }
    if (next.phase === 'pick-discard') {
      const pile = activePlayer(next).discard;
      const choice = pile[pile.length - 1];
      if (!choice) return next;
      const taken = takeDiscard(next, choice);
      if (!taken.ok) return next;
      next = taken.state;
      continue;
    }
    return next;
  }
  return next;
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
