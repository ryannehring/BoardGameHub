/**
 * Dune: Imperium – Uprising, official six-player team game.
 * A self-contained, JSON-serialisable state. The 1–4 player game does not use it.
 */

/** Seats run clockwise. 0 is Muad'Dib, 3 is Shaddam; even seats are Muad'Dib's team. */
export type Seat = number;
export type Team = 'muaddib' | 'shaddam';

/** The four shared tracks on the game board plus the two Commanders' own tracks. */
export type BoardTrack = 'greatHouses' | 'guild' | 'bg' | 'fringe';
export type Track = BoardTrack | 'emperor' | 'fremen';

/** Faction icons: Emperor, Spacing Guild, Bene Gesserit, Fremen. */
export type FactionIcon = 'E' | 'G' | 'B' | 'F';
/** Agent icons: the factions, Landsraad, City, Spice Trade and Spy. */
export type AgentIcon = FactionIcon | 'L' | 'C' | 'S' | 'Y';

export type SpaceId =
  | 'militarySupport' | 'economicSupport' | 'heighliner' | 'deliverSupplies'
  | 'espionage' | 'secrets' | 'controversialTechnology' | 'expedition'
  | 'highCouncil' | 'imperialPrivilege' | 'swordmaster' | 'assemblyHall' | 'gatherSupport'
  | 'shipping' | 'acceptContract'
  | 'carthag' | 'spiceRefinery' | 'arrakeen' | 'researchStation' | 'sietchTabr'
  | 'imperialBasin' | 'deepDesert' | 'habbanyaErg' | 'haggaBasin'
  | 'sardaukar' | 'vastWealth' | 'hardyWarriors' | 'desertMastery';

export type PostId =
  | 'greatHouses' | 'guild' | 'bg' | 'fringe' | 'landsraad1' | 'landsraad2' | 'choam'
  | 'carthag' | 'refineryArrakeen' | 'researchRefinery' | 'sietchResearch'
  | 'imperialBasin' | 'deepDesert' | 'habbanyaErg' | 'haggaBasin';

export type ControlSpace = 'arrakeen' | 'spiceRefinery' | 'imperialBasin';
export type BattleIcon = 'crysknife' | 'mouse' | 'ornithopter' | 'wild';
export type AllyLeaderId = 'staban' | 'amber' | 'gurney' | 'margot' | 'irulan' | 'feyd' | 'jessica';
export type LeaderId = AllyLeaderId | 'muaddib' | 'shaddam';

/** Where a player's points came from. "before" is what a match had before the list was kept. */
export type PointKind = 'before' | 'start' | 'influence' | 'alliance' | 'pair' | 'fight' | 'spice' | 'card';
export type Points = Partial<Record<PointKind, number>>;

/** What a card, space or reward needs before it works. */
export interface Cond {
  inf?: [FactionIcon, number];
  alliance?: FactionIcon;
  anyAlliance?: boolean;
  bond?: boolean;
  otherInPlay?: FactionIcon;
  maker?: boolean;
  factionSpace?: boolean;
  recalledSpy?: boolean;
  spiesOut?: number;
  council?: boolean;
  noCouncil?: boolean;
  swordmaster?: boolean;
  contracts?: number;
  units?: number;
  worm?: boolean;
  makerSpied?: boolean;
  spiceGained?: boolean;
  guildDiscarded?: boolean;
  strength?: number;
  hooks?: boolean;
  wormAllowed?: boolean;
}

export interface Cost {
  solari?: number;
  spice?: number;
  water?: number;
  discard?: number;
  trashIntrigue?: number;
  loseInfluence?: number;
  recallSpies?: number;
  /** Exact number of troops to retreat. */
  retreat?: number;
  /** "Retreat one or two". */
  retreatUpTo?: number;
  trashEmperorInPlay?: boolean;
  trashEmperorFromHand?: boolean;
}

export type Eff =
  | { k: 'gain'; solari?: number; spice?: number; water?: number }
  | { k: 'troops' | 'draw' | 'intrigue' | 'vp' | 'persuasion' | 'swords'; n: number }
  | { k: 'influence'; f: FactionIcon | 'any'; n?: number }
  | { k: 'influencePick'; of: FactionIcon[]; count: number }
  | { k: 'spy'; on?: PostId[]; onText?: string; share?: 'any' | 'space' }
  | { k: 'trash' }
  | { k: 'trashSelf' }
  | { k: 'contract' }
  | { k: 'reinforce' }
  | { k: 'trade' }
  | { k: 'recallAgent' }
  | { k: 'worm'; n: number }
  | { k: 'wall' }
  | { k: 'control'; at: ControlSpace }
  | { k: 'if'; c: Cond; e: Eff[] }
  | { k: 'pay'; cost: Cost; e: Eff[] }
  | { k: 'or'; o: OrOption[] }
  /** One-off effects, named and described in `SPECIALS`. */
  | { k: 'sp'; id: string };

export interface OrOption {
  cost?: Cost;
  c?: Cond;
  e: Eff[];
}

export interface CardDef {
  id: string;
  name: string;
  cost: number;
  factions: FactionIcon[];
  icons: AgentIcon[];
  agent: Eff[];
  reveal: Eff[];
  acquire?: Eff[];
  whenDiscarded?: Eff[];
  whenTrashed?: Eff[];
  copies?: number;
  choam?: boolean;
  /** Faction influence requirements on board spaces are ignored. */
  ignoreInfluence?: boolean;
}

export type IntrigueKind = 'plot' | 'combat' | 'endgame';
export interface IntrigueDef {
  id: string;
  name: string;
  copies: number;
  choam?: boolean;
  plot?: Eff[];
  combat?: Eff[];
  endgame?: Eff[];
}

export interface ConflictDef {
  id: string;
  name: string;
  /** Conflict I cards are used only in the 1–4 player game. */
  level: 1 | 2 | 3;
  icon: BattleIcon;
  at?: ControlSpace;
  first: Eff[];
  second: Eff[];
  third: Eff[];
}

export interface ContractDef {
  id: string;
  name: string;
  image: string;
  space?: SpaceId;
  harvest?: number;
  acquire?: boolean;
  immediate?: boolean;
  copies: number;
  reward: Eff[];
}

export interface SpaceDef {
  id: SpaceId;
  name: string;
  icon: AgentIcon;
  /** Faction track that moves when an Agent is sent here. */
  track?: Track;
  cost?: Cost;
  need?: [FactionIcon, number];
  combat?: boolean;
  maker?: boolean;
  control?: ControlSpace;
  posts: PostId[];
  /** Only this Commander may use the space. */
  owner?: Team;
  eff: Eff[];
  text: string;
}

export interface LeaderDef {
  id: LeaderId;
  name: string;
  house: string;
  abilityName: string;
  ability: string;
  signetName: string;
  signetText: string;
  side: Team | 'either';
}

export interface CardInst {
  uid: string;
  id: string;
}

/** Agent tokens. A Commander's left and right tokens fix the activated Ally. */
export type AgentToken = 'a1' | 'a2' | 'left' | 'right' | 'sm';

export interface WonCard {
  id: string;
  icon: BattleIcon;
  faceUp: boolean;
  objective?: boolean;
}

export interface SixPlayer {
  seat: Seat;
  team: Team;
  commander: boolean;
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
  /** Troops: supply → garrison → conflict. Commanders have none. */
  supply: number;
  garrison: number;
  troops: number;
  worms: number;
  swords: number;
  spies: number;
  /** Agent tokens still with the leader. */
  agents: AgentToken[];
  swordmasterSent: boolean;
  swordmasterBonus: boolean;
  council: boolean;
  revealed: boolean;
  influence: Record<Track, number>;
  contracts: CardInst[];
  completed: CardInst[];
  won: WonCard[];
  callToArms: boolean;
  feydStep: number;
  memories: number;
  reverendMother: boolean;
}

/** Something the player still has to resolve this turn. */
export interface Group {
  id: string;
  src: string;
  eff: Eff;
  /** Card the effect is printed on, for "trash this card". */
  uid?: string;
}

export interface Turn {
  seat: Seat;
  /** The Ally a Commander activated. Null for Allies. */
  ally: Seat | null;
  kind: 'start' | 'agent' | 'reveal' | 'combat';
  space: SpaceId | null;
  token: AgentToken | null;
  card: string | null;
  groups: Group[];
  recruited: number;
  fromGarrison: number;
  deployed: number;
  /** Recruits already offered for deployment, so the question isn't repeated. */
  deployAsked: number;
  deployRecruits: boolean;
  noDeploy: boolean;
  recalledSpy: boolean;
  spiceGained: boolean;
  harvested: number;
  guildDiscarded: boolean;
  influenceBonus: number;
  persuasion: number;
  /** Contracts held when the Agent was sent. Only these can be completed by it. */
  contractsHeld: string[];
  /** Cards revealed this turn. */
  revealed: string[];
  repeated: boolean;
  guildSpies: number;
}

export interface PromptOption {
  id: string;
  label: string;
  detail?: string;
  disabled?: string;
  /** Art for the option. */
  card?: string;
  intrigue?: string;
  contract?: string;
  post?: PostId;
  space?: SpaceId;
  seat?: Seat;
  track?: Track;
}

export interface Task {
  t: string;
  seat: Seat;
  eff?: Eff;
  uid?: string;
  src?: string;
  n?: number;
  x?: string;
  pick?: string;
  g?: Group;
  list?: string[];
  seats?: Seat[];
  effs?: Eff[];
  cost?: Cost;
  nums?: number[];
}

export interface Prompt {
  id: string;
  seat: Seat;
  kind: 'choice' | 'menu' | 'reveal' | 'combat' | 'endgame' | 'post';
  title: string;
  text: string;
  options: PromptOption[];
  task: Task;
}

export interface LogEntry {
  id: string;
  round: number;
  seat: Seat | null;
  text: string;
  /** Entries of the same move carry the same number, so they can be told in one sentence. */
  step?: number;
}

export interface CombatResult {
  id: string;
  round: number;
  conflict: string;
  ranks: { seat: Seat; strength: number; troops: number; worms: number; swords: number; place: 0 | 1 | 2 | 3 }[];
  /** The winner already had a card with the same picture. */
  pair?: boolean;
}

export interface FinalScore {
  teams: Record<Team, { vp: number; spice: number; solari: number; water: number; garrison: number }>;
  /** Both teams when every tiebreaker is equal. */
  winners: Team[];
  decidedBy: string;
}

export interface SixState {
  mode: 'six';
  version: 1;
  seed: number;
  rng: number;
  nextId: number;
  /** Moves made so far. */
  step?: number;
  round: number;
  phase: 'setup' | 'turns' | 'combat' | 'endgame' | 'over';
  first: Seat;
  active: Seat;
  players: SixPlayer[];
  agents: Partial<Record<SpaceId, { seat: Seat; token: AgentToken }[]>>;
  posts: Partial<Record<PostId, Seat[]>>;
  bonusSpice: Partial<Record<SpaceId, number>>;
  control: Record<ControlSpace, Seat | null>;
  shieldWall: boolean;
  hooks: boolean;
  alliances: Record<Track, Seat | null>;
  swordmasterTaken: boolean;
  deck: CardInst[];
  row: CardInst[];
  throne: CardInst[];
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
  turn: Turn | null;
  stack: Task[];
  prompt: Prompt | null;
  passes: number;
  log: LogEntry[];
  combat: CombatResult | null;
  final: FinalScore | null;
}

export type SixAction =
  | { type: 'send'; seat: Seat; uid: string; space: SpaceId; token: AgentToken; ally?: Seat; recall?: PostId }
  | { type: 'reveal'; seat: Seat; ally?: Seat }
  | { type: 'intrigue'; seat: Seat; uid: string; ally?: Seat }
  | { type: 'choose'; seat: Seat; id: string }
  | SeatChange;

/** Who plays a seat. Allowed at any time, also in the middle of somebody's turn. */
export type SeatChange =
  | { type: 'stand-in'; seat: Seat; on: boolean }
  | { type: 'take-over'; seat: Seat; name: string };

export interface SeatSetup {
  name: string;
  leader?: LeaderId;
  human: boolean;
}

export interface SixSetup {
  seed: number;
  seats: SeatSetup[];
}
