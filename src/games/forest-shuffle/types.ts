/** The ten kinds of trees. Every card shows one or two of their leaves. */
export type TreeSymbol =
  | 'Beech'
  | 'Birch'
  | 'Douglas Fir'
  | 'Horse Chestnut'
  | 'Linden'
  | 'Oak'
  | 'Silver Fir'
  | 'Sycamore'
  | 'European Larch'
  | 'Stone Pine';

export type DwellerTag =
  | 'Tree'
  | 'Shrub'
  | 'Bat'
  | 'Deer'
  | 'Hoof'
  | 'Paw'
  | 'Bird'
  | 'Insect'
  | 'Butterfly'
  | 'Amphibian'
  | 'Plant'
  | 'Mushroom'
  | 'Alps'
  | 'Woodland';

export type CardSlot = 'top' | 'bottom' | 'left' | 'right';
/** What a card is played as: the whole tree or shrub, or one half of a split card. */
export type FaceKey = 'whole' | CardSlot;
export type ForestCardKind = 'tree' | 'shrub' | 'topBottom' | 'leftRight';
export type ForestExpansion = 'base' | 'alpine' | 'woodland';

interface StepBase {
  /** The card that makes this happen. */
  from?: string;
}

interface ChoiceBase extends StepBase {
  /** The player has used it at least once. */
  used?: boolean;
  /** What comes of the cards played with this step. It waits until the player is done. */
  later?: ForestStep[];
}

/** Something the player decides. `remaining` above 9 means any number. */
export type ChoiceStep =
  | (ChoiceBase & { kind: 'tuck-hand-to-cave' })
  | (ChoiceBase & { kind: 'take-clearing-to-hand'; remaining: number })
  | (ChoiceBase & { kind: 'take-clearing-to-cave'; remaining: number })
  | (ChoiceBase & { kind: 'free-play'; filterTag?: DwellerTag; /** Legacy saved games only. */ filterKind?: 'tree' | 'shrub' | 'dweller' | 'sapling'; squeaker?: boolean; remaining: number })
  | (ChoiceBase & { kind: 'play-saplings' })
  /** Mole: cards at their usual price until the player is done. */
  | (ChoiceBase & { kind: 'mole-play' });

/** Something that happens by itself. */
export type AutoStep =
  | (StepBase & { kind: 'flip' })
  | (StepBase & { kind: 'draw'; n: number })
  | (StepBase & { kind: 'draw-per'; per: 'Hare' | 'Deer' })
  | (StepBase & { kind: 'another-turn'; withBat?: boolean })
  | (StepBase & { kind: 'bats-to-hand' })
  | (StepBase & { kind: 'clearing-to-cave'; tags?: DwellerTag[] })
  | (StepBase & { kind: 'empty-clearing' });

export type ForestStep = ChoiceStep | AutoStep;

/** Draws a card whenever the player plays such a card, or one on top of or under a tree. */
export type DrawsOn = 'Tree' | 'Paw' | 'Alps' | 'Plant' | 'Bat' | 'Butterfly' | 'top' | 'bottom';

export interface Species {
  cost: number;
  tags: DwellerTag[];
  effect?: ForestStep[];
  bonus?: ForestStep[];
  drawsOn?: DrawsOn;
  /** What is special about its place, in plain words. */
  note?: string;
  score: string;
}

/** One thing a card can be played as. */
export interface CardFace extends Species {
  name: string;
  symbol: TreeSymbol;
}

export interface ForestCardDef {
  id: string;
  expansion: ForestExpansion;
  kind: ForestCardKind;
  count: number;
  image: string;
  faces: Partial<Record<FaceKey, CardFace>>;
}

export interface CaveDef {
  id: 'standard' | 'collectors' | 'lonely' | 'smugglers' | 'supply' | 'bat';
  name: string;
  image: string;
  text: string;
}

export interface AttachedCard {
  uid: string;
  defId: string;
}

export interface PlantedTree extends Record<CardSlot, AttachedCard[]> {
  uid: string;
  /** The card, or 'sapling' for any card that lies face down. */
  defId: string;
}

export interface ForestPlayer {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  /** The computer plays for this person until they are back. */
  standIn?: boolean;
  aiDifficulty: 'casual' | 'sharp';
  caveId: string;
  caveCards: string[];
  hand: string[];
  forest: PlantedTree[];
}

export interface ForestLogEntry {
  id: number;
  turn: number;
  /** 'system' for what nobody did: then the text is a sentence of its own. */
  playerId: string;
  playerName: string;
  /** In the past tense and without a name, so that it reads well after "You" and after "Rose". */
  text: string;
  /** Cards that everybody saw. */
  cards?: string[];
  /** What the first of these cards was played as. */
  face?: FaceKey;
  /** It stops the table for a moment. `n` is which winter card, or how many cards left the clearing. */
  event?: 'winter' | 'clearing';
  n?: number;
}

export interface ForestExpansions {
  alpine: boolean;
  woodland: boolean;
  collectorsCaves: boolean;
}

export interface ForestShuffleState {
  seed: number;
  nextUid: number;
  nextLogId: number;
  expansions: ForestExpansions;
  players: ForestPlayer[];
  activePlayerIndex: number;
  turn: number;
  /** Cards are taken from the end. 'WINTER:n' is a winter card. */
  deck: string[];
  clearing: string[];
  /** Cards that have left the game. */
  removed: string[];
  winterCount: number;
  drawsThisTurn: number;
  extraTurns: number;
  /** This is another turn of the same player. */
  again?: boolean;
  /** Cards with a uid from here on were played in this turn. */
  turnUid?: number;
  /** What still has to happen before the turn ends, the next thing first. */
  pending: ForestStep[];
  phase: 'playing' | 'finished';
  winners: string[];
  log: ForestLogEntry[];
}

export type ForestAction =
  | { type: 'draw-deck' }
  | { type: 'draw-clearing'; card: string }
  | { type: 'sapling'; card: string }
  | { type: 'play'; card: string; face: FaceKey; tree?: string; pay: string[] }
  | { type: 'free-play'; card: string; face: FaceKey; tree?: string }
  /** From the clearing, into the hand or the cave as the step says. */
  | { type: 'take'; card: string }
  | { type: 'to-cave'; cards: string[] }
  | { type: 'saplings'; cards: string[] }
  /** Nothing (more) for the step that waits. */
  | { type: 'done' }
  | { type: 'stand-in'; playerId: string; on: boolean }
  | { type: 'take-over'; playerId: string; name: string };

export interface ForestSeatConfig {
  id: string;
  name: string;
  color: string;
  isAi: boolean;
  aiDifficulty: 'casual' | 'sharp';
}
