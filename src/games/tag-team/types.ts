import type { BattleStep } from '../../hub/animations';

export type BaseFighterId =
  | 'bodvar'
  | 'ching-shih'
  | 'joan'
  | 'maman-brijit'
  | 'mephisto'
  | 'milady'
  | 'mordred'
  | 'shango'
  | 'the-fey-folk'
  | 'the-golem'
  | 'the-wild-bunch'
  | 'wong-fei-hung';

/** Tag Team: Arthur's Legacy (2026) — opt-in at setup, mixes freely with the base box. */
export type ArthursLegacyFighterId =
  | 'excalibur'
  | 'merlin'
  | 'morgan'
  | 'perceval'
  | 'the-dragon'
  | 'the-green-knight';

export type FighterId = BaseFighterId | ArthursLegacyFighterId;

export type SchemeKind =
  | 'attack_both'
  | 'partner_power_unleash'
  | 'partner_heal_6'
  | 'self_power_2'
  | 'partner_power_2'
  | 'poison_halve'
  | 'direct_4'
  | 'both_power_1'
  | 'attack_unleash';

export interface FightCardDef {
  id: string;
  fighterId: FighterId;
  name: string;
  copies: number;
  isStartingCard?: boolean;
  imageUrl: string;
  tags: (
    | 'attack'
    | 'block'
    | 'heal'
    | 'power'
    | 'direct'
    | 'cancel'
    | 'special'
  )[];
  description: string;
  flippedDescription?: string; // For Fey Folk Summonings once flipped!
  instantBonus?: {
    label: string;
    healSelf?: number;
  };
}

export type HealthTrackIcon =
  | 'power_1'
  | 'flip_serpent'
  | 'unleash_scheme'
  | 'stop';

export interface FighterDef {
  id: FighterId;
  name: string;
  nickname: string;
  complexity: number; // 1..5
  roleTags: [string, string];
  color: string;
  maxHp: number;
  startingPower: number;
  partnerStartingPowerBonus?: number; // The Wild Bunch gives Partner +1 Power at setup!
  /** One plain sentence for somebody who is choosing fighters. */
  plain: string;
  specialSummary: string;
  portraitUrl: string;
  boardUrl: string;
  /** Which box the Fighter comes from (absent = base box). */
  box?: 'base' | 'arthurs-legacy';
  /** Other side of a double-sided board (Excalibur → The Broken Blade). */
  boardBackUrl?: string;
  boardBackName?: string;
  /** The Green Knight: Temporary Power printed next to Health spaces (hp -> +N). */
  tempPowerTrack?: Record<number, number>;
  healthTrackIcons: Record<number, HealthTrackIcon>; // hpSpace -> icon
  cards: FightCardDef[];
}

export interface FighterRuntimeState {
  fighterId: FighterId;
  hp: number;
  maxHp: number;
  power: number; // purple Power Cubes (no upper cap!)
  // Fighter-specific official mechanics:
  rage?: number; // Bödvar 0..7: the seventh makes him the bear
  isBear?: boolean; // Bodvar transformed into Berserker Bear (15 HP, +3 Power)
  ships?: number; // Ching Shih 0..20
  divineVoice?: number; // Joan: -1 is the space in the middle where she starts, 0..3 go around the circle
  serpentSide?: 'white' | 'black'; // Mephisto starts 'white'
  schemeBag?: SchemeKind[]; // Milady remaining unplanted schemes (starts 11)
  plantedSchemes?: SchemeKind[]; // Milady face-down planted schemes
  aflameTokens: number; // Shango Aflame! tokens ON this fighter (5 = instant KO!)
  concentrationTokens: number; // Wong Fei-Hung Concentration tokens ON this fighter
  hasGolemToken?: boolean; // Golem's Presence token currently protecting this fighter
  hasSheriffToken?: boolean; // Wild Bunch's Sheriff token currently held by this fighter
  feySprites?: [number, number, number]; // Health of the three Fey Folk [3, 4, 5]; 0 = a Spirit
  feyActive?: 0 | 1 | 2 | null; // Which of them fights; null = their player has to choose (old matches: absent)
  feySpirits?: number; // Fey Folk Spirit count (starts at 1, max 4)
  // --- Arthur's Legacy ---
  isBroken?: boolean; // Excalibur flipped to The Broken Blade
  scales?: number; // The Dragon's Scales (0..5)
  treeMarkers?: string[]; // Merlin: Tree node of every Special marker on the Tree board
  treeActive?: number | null; // Merlin: index in treeMarkers of the marker still moving (null = none left)
  treePool?: number; // Merlin: Special markers still in the Pool (starts 3)
}

export interface DeckSlot {
  uid: string;
  cardId: string;
  revealedEver: boolean;
  flipped?: boolean; // Fey Folk Summoning cards flip upside-down permanently after successful Block!
  percevalValue?: number; // Perceval cards this slot counted for when played this Round (Knight Errant)
}

export interface PendingInstantBonus {
  playerIndex: 0 | 1;
  fighterId: FighterId;
  label: string;
  healSelf?: number;
}

export interface TagTeamPlayerState {
  id: string; // 'p_1' | 'p_2'
  name: string;
  isAi: boolean;
  /** The computer plays this seat only while its person is away. */
  standIn?: boolean;
  fighters: [FighterRuntimeState, FighterRuntimeState];
  activeFighterIndex: 0 | 1;
  fightDeck: DeckSlot[];
  buildDeck: string[]; // cardIds
  buildOptions: string[]; // 3 cardIds drawn during Build! Step
  buildLocked: boolean;
  pendingInstantBonus: PendingInstantBonus | null;
  doubleNextTurn: boolean; // Golem's Reanimation!
  shangoSupplyAflame: number; // remaining Aflame! tokens (starts 5)
  wongSupplyConcentration: number; // remaining Concentration tokens (starts 2)
  /** Morgan's Crow's Eye: waiting for the other player's Build pick before drawing. */
  crowWaiting?: boolean;
  /** Morgan's Crow's Eye: the card the other player showed this Build step. */
  crowSeenCardId?: string | null;
}

/** One number for each of the four fighters: [side][fighter]. */
export type Standing = [[number, number], [number, number]];

export interface ClashStep extends BattleStep {
  actorFighterId?: FighterId;
  targetFighterId?: FighterId;
  /** Health and Power of all four fighters once this step has been told. */
  hp?: Standing;
  power?: Standing;
}

export interface ClashSummary {
  /** Counts the turns of the whole match, from 1. */
  no?: number;
  /** The table just before this turn, for a device that is still telling it. Only the newest turns keep it. */
  before?: {
    turn: number;
    teams: Pick<TagTeamPlayerState, 'fighters' | 'activeFighterIndex' | 'fightDeck' | 'doubleNextTurn'>[];
  };
  round: number;
  turnNumber: number;
  p1CardId: string;
  p2CardId: string;
  p1CardFlipped?: boolean;
  p2CardFlipped?: boolean;
  p1FighterId: FighterId;
  p2FighterId: FighterId;
  /** Health and Power before the first step. */
  preHp?: Standing;
  prePower?: Standing;
  /** What happened, one thing after the other. */
  steps?: ClashStep[];
}

export interface TagTeamLogEntry {
  id: string;
  round: number;
  category: 'clash' | 'damage' | 'block' | 'bonus' | 'system' | 'ko';
  message: string;
  /** The turn of the match it belongs to, so that nobody reads about a turn their device has not told yet. */
  no?: number;
}

export interface TagTeamConfig {
  players: [
    { name: string; fighterIds: [FighterId, FighterId]; isAi?: boolean },
    { name: string; fighterIds: [FighterId, FighterId]; isAi?: boolean }
  ];
  seed?: number;
  /** Arthur's Legacy Fighters were offered at setup. */
  arthursLegacy?: boolean;
}

/** Merlin must choose where his Special marker goes when Gaining Ancient Knowledge. */
export interface PendingKnowledgeChoice {
  side: 0 | 1;
  fighterIdx: 0 | 1;
  remaining: number;
}

/** Somebody who is out, and why. */
export interface FallenFighter {
  side: 0 | 1;
  fighterId: FighterId;
  how: 'ko' | 'burned' | 'spirits';
}

/** How the match ended, in parts, so that every device can say it with "you" and "your". */
export interface TagTeamOutcome {
  fallen: FallenFighter[];
  /** Who dealt the last blow, if it was somebody of the other team. */
  by?: { side: 0 | 1; fighterId: FighterId };
  /** Mephisto turned the defeat around with Drag You to Hell. */
  dragged?: boolean;
}

/** What a card gave at once when it was added, told at the start of the new round. */
export interface RoundNews {
  side: 0 | 1;
  fighterId: FighterId;
  health: number;
  power: number;
}

export interface TagTeamState {
  seed?: number;
  rng?: number;
  round: number;
  phase: 'setup_order' | 'fight' | 'build' | 'game_over';
  fightTurnIndex: number;
  players: [TagTeamPlayerState, TagTeamPlayerState];
  roundClashes: ClashSummary[];
  winnerIndex: 0 | 1 | 'draw' | null;
  winReason: string | null;
  /** Who wants the cards to turn over by themselves. It happens while every person at the table wants it. */
  autoFightReady?: [boolean, boolean];
  log: TagTeamLogEntry[];
  nextUid: number;
  arthursLegacy?: boolean;
  /** Fight is paused until Merlin's player picks a Tree branch. */
  pendingKnowledge?: PendingKnowledgeChoice | null;
  /** Fight is paused until the player of the Fey Folk says who of them comes next. */
  pendingFey?: { side: 0 | 1; fighterIdx: 0 | 1 } | null;
  /** Turns of the whole match so far. */
  clashCount?: number;
  /** Who is ready for the first turn of a round, or for the Build step after the last one. */
  ready?: [boolean, boolean];
  roundNews?: RoundNews[];
  outcome?: TagTeamOutcome;
  /** After the end: who wants to play again with the same fighters. */
  rematch?: [boolean, boolean];
}
