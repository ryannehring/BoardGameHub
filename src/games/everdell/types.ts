export type Resource = 'twig' | 'resin' | 'pebble' | 'berry';
export type ResourceBag = Record<Resource, number>;
export type Season = 'winter' | 'spring' | 'summer' | 'autumn' | 'finished';
export type CardCategory = 'tan' | 'green' | 'red' | 'blue' | 'purple';
export type CardKind = 'construction' | 'critter';
export type BasicEventId = 'harvest' | 'monument' | 'tour' | 'cartographers';

export interface EverdellCardDef {
  id: string;
  name: string;
  kind: CardKind;
  category: CardCategory;
  unique: boolean;
  cost: ResourceBag;
  baseVp: number;
  count: number;
  image: string;
  /** Construction paired with this Critter (or Critter paired with this Construction) */
  pairedWith?: string[];
  openDestination?: boolean;
  permanentWorker?: boolean;
  doesNotTakeSpace?: boolean;
  text: string;
}

export interface CityCard {
  uid: string;
  defId: string;
  /** True when a paired Critter has already been played for free via this Construction */
  occupied: boolean;
  /** Resources stored (e.g. Storehouse) */
  resources: ResourceBag;
  /** Point tokens stored (e.g. Chapel, Clock Tower) */
  vpTokens: number;
  /** Prisoners / cards tucked beneath (e.g. Dungeon) */
  tuckedCount: number;
  /** Workers currently deployed on this Red Destination card (or 2nd unlocked slot) */
  workers: string[]; // playerIds
}

export interface BasicLocationDef {
  id: string;
  label: string;
  shortReward: string;
  shared: boolean;
  reward: Partial<ResourceBag> & { cards?: number; vp?: number };
  haven?: boolean;
  /** Coordinates in % on real base-board.webp */
  xPct: number;
  yPct: number;
}

export interface ForestLocationDef {
  id: string;
  name: string;
  image: string;
  text: string;
  maxWorkersAt4P: number;
}

export interface SpecialEventDef {
  id: string;
  name: string;
  image: string;
  requires: string;
  text: string;
}

export interface BasicEventDef {
  id: BasicEventId;
  name: string;
  image: string;
  requires: string;
  vp: number;
  xPct: number;
  yPct: number;
}

export interface EverdellPlayer {
  id: string;
  name: string;
  color: string;
  clan: string;
  isAi: boolean;
  aiDifficulty: 'casual' | 'sharp';
  season: Season;
  resources: ResourceBag;
  vpTokens: number;
  /** Workers available to place */
  availableWorkers: number;
  /** Total workers unlocked (2 in Winter -> 3 Spring -> 4 Summer -> 6 Autumn) */
  totalWorkers: number;
  /** Cards currently in hand (defIds, max 8) */
  hand: string[];
  city: CityCard[];
  achievedBasicEvents: BasicEventId[];
  achievedSpecialEvents: string[];
  journeySlots: number[]; // VP values claimed (2, 3, 4, 5)
}

export type PendingChoice =
  | { kind: 'summer-meadow'; playerId: string; remaining: number; reason: string }
  | { kind: 'choose-any-resource'; playerId: string; remaining: number; reason: string }
  | { kind: 'haven-discard'; playerId: string; discarded: number; reason: string }
  | { kind: 'journey-discard'; playerId: string; targetVp: number; remaining: number; reason: string }
  | { kind: 'discard-draw'; playerId: string; maxDiscard: number; drawPer: number; reason: string }
  | { kind: 'discard-for-any'; playerId: string; maxDiscard: number; reason: string }
  | { kind: 'fool-target'; playerId: string; cardSource: 'hand' | 'meadow'; cardIndex: number; reason: string }
  | { kind: 'ruins-target'; playerId: string; reason: string }
  | { kind: 'judge-swap'; playerId: string; reason: string }
  | { kind: 'copy-green'; playerId: string; ownerId: string | 'any'; excludeUid?: string; excludeDefId?: string; reason: string }
  | { kind: 'ranger-move'; playerId: string; reason: string }
  | { kind: 'spend-for-vp'; playerId: string; resource: Resource; maxAmount: number; vpPerUnit?: number; giveToOpponent?: boolean; reason: string }
  | { kind: 'discard-for-vp'; playerId: string; maxAmount: number; reason: string }
  | { kind: 'free-play-revealed'; playerId: string; cards: string[]; maxCost: number; source: 'postal' | 'cemetery'; reason: string };

export interface EverdellLogEntry {
  id: number;
  turn: number;
  playerId: string;
  playerName: string;
  text: string;
}

export interface EverdellEvent {
  id: number;
  kind: 'season' | 'event' | 'game-over';
  title: string;
  summary: string;
  image?: string;
}

export interface EverdellScoreBreakdown {
  playerId: string;
  name: string;
  cardsBase: number;
  vpTokens: number;
  prosperity: number;
  basicEvents: number;
  specialEvents: number;
  journey: number;
  total: number;
  eventsCount: number;
  leftoverResources: number;
}

export interface EverdellState {
  seed: number;
  nextUid: number;
  nextLogId: number;
  nextEventId: number;
  players: EverdellPlayer[];
  activePlayerIndex: number;
  turn: number;
  deck: string[];
  discard: string[];
  meadow: (string | null)[];
  /** Dealt 3 (2P) or 4 (3–4P) Forest Locations */
  forestIds: string[];
  /** Forest location id -> worker playerIds */
  forestWorkers: Record<string, string[]>;
  /** Basic location id -> worker playerIds */
  basicWorkers: Record<string, string[]>;
  /** Dealt 4 Special Events */
  specialEventIds: string[];
  specialEventOwners: Record<string, string>;
  basicEventOwners: Record<BasicEventId, string | null>;
  /** Journey slot VP (2,3,4,5) -> playerIds (2 is shared; 3,4,5 single) */
  journeyWorkers: Record<number, string[]>;
  pending: PendingChoice | null;
  phase: 'playing' | 'finished';
  scores: EverdellScoreBreakdown[] | null;
  winners: string[];
  log: EverdellLogEntry[];
  lastEvent: EverdellEvent | null;
}

export type RangerSpotRef =
  | { zone: 'basic'; id: string }
  | { zone: 'forest'; id: string }
  | { zone: 'city'; ownerId: string; cardUid: string };

export type EverdellAction =
  | { type: 'place-basic'; locationId: string }
  | { type: 'place-forest'; forestId: string }
  | { type: 'place-journey'; slotVp: number }
  | { type: 'place-city-dest'; ownerId: string; cardUid: string }
  | { type: 'claim-basic-event'; eventId: BasicEventId }
  | { type: 'claim-special-event'; eventId: string }
  | { type: 'play-card'; source: 'hand' | 'meadow'; index: number; payOccupied?: boolean; sacrificeUid?: string; targetOpponentId?: string; judgeSwap?: { give: Resource; for: Resource } }
  | { type: 'prepare-season' }
  | { type: 'resolve-summer-meadow'; meadowIndex: number }
  | { type: 'resolve-any-resource'; resource: Resource }
  | { type: 'resolve-discard-hand'; handIndex: number }
  | { type: 'resolve-select-city-card'; cardUid: string }
  | { type: 'resolve-free-revealed'; pickIndex: number | null }
  | { type: 'resolve-amount'; amount: number; targetOpponentId?: string }
  | { type: 'resolve-ranger-move'; from: RangerSpotRef; to: RangerSpotRef }
  | { type: 'resolve-skip' };

export interface EverdellSeatConfig {
  id: string;
  name: string;
  color: string;
  clan: string;
  isAi: boolean;
  aiDifficulty: 'casual' | 'sharp';
}
