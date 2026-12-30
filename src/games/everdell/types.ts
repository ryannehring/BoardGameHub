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
  /** Resources stored (Storehouse) */
  resources: ResourceBag;
  /** Point tokens stored (Chapel, Clock Tower) */
  vpTokens: number;
  /** How many Critters are locked up beneath (Dungeon) */
  tuckedCount: number;
  /** Which ones */
  tucked?: string[];
  /** Workers currently deployed on this Red Destination card (or 2nd unlocked slot) */
  workers: string[]; // playerIds
  /** Workers who came along from a card that was discarded, and never leave this one (University) */
  stays?: string[];
  /** Non-permanent workers displaced from a card discarded by Ruins or University; they come home next season. */
  resting?: string[];
}

export interface BasicLocationDef {
  id: string;
  label: string;
  shared: boolean;
  reward: Partial<ResourceBag> & { cards?: number; vp?: number };
  haven?: boolean;
  /** The paw, where the workers stand, in % of base-board.webp. */
  xPct: number;
  yPct: number;
  /** The paw together with its sign: left, top, right and bottom. */
  box: readonly [number, number, number, number];
}

export interface ForestLocationDef {
  id: string;
  name: string;
  image: string;
  /** Only where the name does not say everything. */
  text?: string;
  maxWorkersAt4P: number;
}

export interface SpecialEventDef {
  id: string;
  name: string;
  image: string;
  /** The cards your city must hold. */
  needs: string[];
  requires: string;
  text: string;
}

export interface BasicEventDef {
  id: BasicEventId;
  name: string;
  image: string;
  /** This many cards of one color. */
  needs: { category: CardCategory; count: number };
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
  /** The computer plays for this person until they are back. */
  standIn?: boolean;
  season: Season;
  resources: ResourceBag;
  vpTokens: number;
  /** Workers available to place */
  availableWorkers: number;
  /** Total workers unlocked (2 in Winter -> 3 Spring -> 4 Summer -> 6 Autumn) */
  totalWorkers: number;
  /** Workers who left for good, together with a card that was thrown away. */
  lostWorkers?: number;
  /** Cards currently in hand (defIds, max 8) */
  hand: string[];
  city: CityCard[];
  achievedBasicEvents: BasicEventId[];
  achievedSpecialEvents: string[];
  /** Points of what was laid on an event when it was reached. Missing in matches saved before events asked for it. */
  eventPoints?: Record<string, number>;
  journeySlots: number[]; // VP values claimed (2, 3, 4, 5)
}

/** Somewhere a worker can stand. The id of a journey is its points. */
export type PlaceRef =
  | { zone: 'basic' | 'forest' | 'event' | 'journey'; id: string }
  | { zone: 'city'; ownerId: string; cardUid: string };

/** One question to the player whose turn it is. What it offers, and its words, are in choices.ts. */
export type PendingChoice = {
  playerId: string;
  /** The card, forest place or event that asks. */
  by?: string;
} & (
  | { kind: 'choose-any-resource'; remaining: number }
  | { kind: 'one-of'; options: { resource: Resource; count: number }[]; onUid?: string }
  | { kind: 'summer-meadow'; remaining: number }
  | { kind: 'haven-discard'; discarded: number }
  | { kind: 'journey-discard'; targetVp: number; remaining: number }
  | { kind: 'discard-draw'; maxDiscard: number; drawPer: number }
  | { kind: 'discard-for-any'; maxDiscard: number }
  | { kind: 'discard-for-vp'; maxAmount: number }
  | { kind: 'scholars' }
  | { kind: 'gift-cards' }
  | { kind: 'refill-hand' }
  | { kind: 'teacher'; cards: string[] }
  | { kind: 'scrolls'; cards: string[] }
  | { kind: 'undertaker' }
  | { kind: 'cemetery-pile' }
  | { kind: 'free-play-revealed'; cards: string[]; maxCost: number; source: 'postal' | 'cemetery' }
  | { kind: 'play-offer'; source: 'inn' | 'queen' | 'forest'; off: number; /** The cards just drawn, if it has to be one of them. */ cards?: string[] }
  | { kind: 'ruins-target'; excludeUid?: string; from?: string }
  | { kind: 'university'; excludeUid: string }
  | { kind: 'thieves' }
  | { kind: 'croak-wart' }
  | { kind: 'copy-green'; ownerId: string | 'any'; /** With 'any': whose city is left out, if not your own. */ exceptId?: string; excludeUid?: string; excludeDefId?: string; chained?: boolean }
  | { kind: 'copy-place'; source: 'lookout' | 'forest' | 'clock-tower' }
  | { kind: 'ranger-move' }
  | { kind: 'bring-back' }
  | { kind: 'spend-for-vp'; resource: Resource; maxAmount: number; vpPerUnit?: number; giveToOpponent?: boolean }
  | { kind: 'swap-goods' }
  | { kind: 'monastery' }
  | { kind: 'marketing'; left: number }
  | { kind: 'management' }
);

/** What still has to happen before the turn goes on: questions, and effects that wait for the ones before them. */
export type EverdellStep =
  | PendingChoice
  /** One green card pays. `ownerId`: whose city its text talks about. */
  | { kind: 'green'; playerId: string; defId: string; uid?: string; ownerId: string; chained?: boolean }
  /** Courthouse, Shopkeeper and Historian answer to a card that was played. */
  | { kind: 'after-play'; playerId: string; defId: string }
  | { kind: 'draw'; playerId: string; count: number }
  | { kind: 'new-season'; playerId: string };

/** How a card is paid for. Nothing at all means its plain price. */
export interface PayPlan {
  /** The animal moves in for free, and its building gets the “occupied” token. */
  payOccupied?: boolean;
  /** The Crane or the Innkeeper that leaves for 3 less. */
  sacrificeUid?: string;
  /** The animal that goes into the Dungeon for 3 less. */
  prisonerUid?: string;
  judgeSwap?: { give: Resource; for: Resource };
  /** What is paid when something is waived. Left out: what is missing is waived first, then the rarest. */
  pay?: ResourceBag;
  /** Who gets the Fool, or the Shepherd's berries. */
  targetOpponentId?: string;
}

export interface EverdellAnswer {
  /** The chosen cards, by the keys the question gave them. */
  cards?: string[];
  resource?: Resource;
  amount?: number;
  goods?: ResourceBag;
  place?: PlaceRef;
  /** The Ranger's worker, before he moves. */
  from?: PlaceRef;
  pile?: 'deck' | 'discard';
  /** Who gets it. */
  to?: string;
  /** How the chosen card is paid for, if the question lets you play one. */
  plan?: PayPlan;
}

export interface EverdellLogEntry {
  id: number;
  turn: number;
  playerId: string;
  playerName: string;
  /** Goes on after the name. {p1} stands for a player, {p1's} for something of theirs. A bar stands between its parts. */
  text: string;
  /** The card, forest place or event it is about. */
  about?: string;
}

export interface EverdellEvent {
  id: number;
  kind: 'season' | 'event' | 'game-over';
  title: string;
  /** Written like a log text, with the names in braces. */
  summary: string;
  image?: string;
  playerId?: string;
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
  /** Events where the worker still stands: event id -> playerId */
  eventWorkers?: Record<string, string>;
  /** Non-permanent workers displaced from cards discarded for an event (Croak Wart Cure); they come home next season. */
  eventResting?: Record<string, string[]>;
  /** Journey slot VP (2,3,4,5) -> playerIds (2 is shared; 3,4,5 single) */
  journeyWorkers: Record<number, string[]>;
  pending: PendingChoice | null;
  steps?: EverdellStep[];
  /** The piece that moved last, and where it came from, as names of places on the table (see placeKey). */
  newest?: { at: string; from: string } | null;
  phase: 'playing' | 'finished';
  scores: EverdellScoreBreakdown[] | null;
  winners: string[];
  log: EverdellLogEntry[];
  lastEvent: EverdellEvent | null;
}

export type EverdellAction =
  | { type: 'place'; place: PlaceRef }
  | ({ type: 'play-card'; source: 'hand' | 'meadow'; index: number } & PayPlan)
  | { type: 'prepare-season' }
  /** The answer to `pending`. An empty one takes nothing, where the question allows that. */
  | ({ type: 'answer' } & EverdellAnswer)
  /** Somebody is away, or back: the computer plays for them in the meantime. */
  | { type: 'stand-in'; playerId: string; on: boolean }
  /** Somebody came late and plays on for a computer player, with a name of their own. */
  | { type: 'take-over'; playerId: string; name: string };

export interface EverdellSeatConfig {
  id: string;
  name: string;
  color: string;
  clan: string;
  isAi: boolean;
  aiDifficulty: 'casual' | 'sharp';
}
