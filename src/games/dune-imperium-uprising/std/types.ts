/**
 * Dune: Imperium – Uprising, the printed 1–4 player game (standard side of the board).
 * A JSON-serialisable state. Cards, Intrigue cards, contracts and Conflict cards share the
 * catalogue in ../six/data.ts; only the board, objectives and Conflict I cards live here.
 */
import type { AgentIcon, CardInst, ControlSpace, Cost, Eff, FactionIcon, LeaderId, Points, PostId, SeatChange, WonCard } from '../six/types';

export type { CardInst, FactionIcon, LeaderId, PostId, WonCard };
export type Seat = number;

export type StdSpaceId =
  | 'dutifulService' | 'sardaukar' | 'heighliner' | 'deliverSupplies' | 'espionage' | 'secrets'
  | 'desertTactics' | 'fremkit' | 'highCouncil' | 'imperialPrivilege' | 'swordmaster' | 'assemblyHall'
  | 'gatherSupport' | 'shipping' | 'acceptContract' | 'arrakeen' | 'spiceRefinery' | 'researchStation'
  | 'sietchTabr' | 'imperialBasin' | 'haggaBasin' | 'deepDesert';

export interface StdSpaceDef {
  id: StdSpaceId;
  name: string;
  icon: AgentIcon;
  /** Faction whose track moves when an Agent is sent here. */
  faction?: FactionIcon;
  cost?: Cost;
  need?: [FactionIcon, number];
  combat?: boolean;
  maker?: boolean;
  control?: ControlSpace;
  posts: PostId[];
  eff: Eff[];
  text: string;
}

export interface StdPlayer {
  seat: Seat;
  leader: LeaderId;
  name: string;
  human: boolean;
  /** The computer plays for this person until they are back. */
  standIn?: boolean;
  vp: number;
  points?: Points;
  solari: number;
  spice: number;
  water: number;
  deck: CardInst[];
  hand: CardInst[];
  discard: CardInst[];
  /** Played on Agent turns and revealed this round. */
  play: CardInst[];
  intrigues: CardInst[];
  /** Troops: supply → garrison → conflict. */
  supply: number;
  garrison: number;
  troops: number;
  worms: number;
  swords: number;
  spies: number;
  /** Agents still with the leader this round. */
  agents: number;
  /** Two, or three once the Swordmaster is gained. */
  agentsTotal: number;
  swordmaster: boolean;
  council: boolean;
  hooks: boolean;
  revealed: boolean;
  influence: Record<FactionIcon, number>;
  contracts: CardInst[];
  completed: CardInst[];
  won: WonCard[];
  callToArms: boolean;
  feydStep: number;
  memories: number;
  reverendMother: boolean;
}

export interface StdGroup {
  id: string;
  src: string;
  eff: Eff;
  /** Card the effect is printed on, for "trash this card". */
  uid?: string;
}

export interface StdTurn {
  seat: Seat;
  kind: 'start' | 'agent' | 'reveal' | 'combat';
  space: StdSpaceId | null;
  card: string | null;
  groups: StdGroup[];
  recruited: number;
  fromGarrison: number;
  deployed: number;
  deployAsked: number;
  deployRecruits: boolean;
  noDeploy: boolean;
  recalledSpy: boolean;
  spiceGained: boolean;
  harvested: number;
  guildDiscarded: boolean;
  influenceBonus: number;
  persuasion: number;
  contractsHeld: string[];
  revealed: string[];
  repeated: boolean;
  guildSpies: number;
}

export interface StdOption {
  id: string;
  label: string;
  detail?: string;
  disabled?: string;
  card?: string;
  intrigue?: string;
  contract?: string;
  post?: PostId;
  space?: StdSpaceId;
  seat?: Seat;
  faction?: FactionIcon;
}

export interface StdTask {
  t: string;
  seat: Seat;
  eff?: Eff;
  uid?: string;
  src?: string;
  n?: number;
  x?: string;
  pick?: string;
  g?: StdGroup;
  list?: string[];
  seats?: Seat[];
  nums?: number[];
  /** An Intrigue card's cost has to be paid: the card was played for it. */
  must?: boolean;
}

export interface StdPrompt {
  id: string;
  seat: Seat;
  kind: 'choice' | 'menu' | 'reveal' | 'combat' | 'endgame' | 'post';
  title: string;
  text: string;
  options: StdOption[];
  task: StdTask;
}

export interface StdLog {
  id: string;
  round: number;
  seat: Seat | null;
  text: string;
  /** Entries of the same move carry the same number, so they can be told in one sentence. */
  step?: number;
}

export interface StdCombat {
  id: string;
  round: number;
  conflict: string;
  ranks: { seat: Seat; strength: number; troops: number; worms: number; swords: number; place: 0 | 1 | 2 | 3 }[];
  wallBlocked: boolean;
  /** The winner already had a card with the same picture. */
  pair?: boolean;
}

export interface StdFinal {
  /** Seats in finishing order. */
  order: Seat[];
  winners: Seat[];
  decidedBy: string;
}

export interface StdState {
  mode: 'std';
  version: 2;
  seed: number;
  rng: number;
  nextId: number;
  /** Moves made so far. */
  step?: number;
  round: number;
  phase: 'turns' | 'combat' | 'endgame' | 'over';
  choam: boolean;
  first: Seat;
  active: Seat;
  players: StdPlayer[];
  agents: Partial<Record<StdSpaceId, Seat[]>>;
  posts: Partial<Record<PostId, Seat[]>>;
  bonusSpice: Partial<Record<StdSpaceId, number>>;
  control: Record<ControlSpace, Seat | null>;
  shieldWall: boolean;
  alliances: Record<FactionIcon, Seat | null>;
  swordmasterTaken: boolean;
  deck: CardInst[];
  row: CardInst[];
  prepareTheWay: number;
  spiceMustFlow: number;
  manipulated: { seat: Seat; card: CardInst } | null;
  intrigueDeck: CardInst[];
  intrigueDiscard: CardInst[];
  contractDeck: CardInst[];
  contracts: CardInst[];
  sardaukarContracts: CardInst[];
  conflictDeck: string[];
  conflict: string | null;
  /** Seats in the order they took their Reveal turn this round (last tiebreaker). */
  revealOrder: Seat[];
  turn: StdTurn | null;
  stack: StdTask[];
  prompt: StdPrompt | null;
  passes: number;
  log: StdLog[];
  combat: StdCombat | null;
  final: StdFinal | null;
}

export type StdAction =
  | { type: 'send'; seat: Seat; uid: string; space: StdSpaceId; recall?: PostId }
  | { type: 'reveal'; seat: Seat }
  | { type: 'intrigue'; seat: Seat; uid: string }
  | { type: 'choose'; seat: Seat; id: string }
  | SeatChange;

export interface StdSeatSetup {
  name: string;
  leader: LeaderId;
  human: boolean;
}

export interface StdSetup {
  seed: number;
  choam: boolean;
  seats: StdSeatSetup[];
}
