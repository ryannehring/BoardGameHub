export type Faction = 'empire' | 'rebel';
export type CardAffiliation = 'empire' | 'rebel' | 'neutral';
export type CardType = 'unit' | 'capital-ship';

export type CardTrait =
  | 'Transport'
  | 'Trooper'
  | 'Force-User'
  | 'Jedi'
  | 'Sith'
  | 'Fighter'
  | 'Vehicle'
  | 'Droid'
  | 'Officer'
  | 'Bounty Hunter'
  | 'Scoundrel'
  | 'Rebel'
  | 'Imperial'
  | 'Capital Ship';

export interface TargetReward {
  resources?: number;
  force?: number;
  draw?: number;
  repair?: number;
  exileHandOrDiscard?: number;
  summary: string;
}

export type CardEffectId =
  | 'choice-inquisitor' // Choose +1 Attack, +1 Resource, or +1 Force
  | 'exile-for-force-1' // Activated: Exile this card to gain 1 Force (Outer Rim Pilot)
  | 'draw-1' // On play: Draw 1 card
  | 'draw-2' // On play: Draw 2 cards
  | 'if-force-attack-2' // On play: If Force is with you, +2 Attack
  | 'if-force-attack-4' // On play: If Force is with you, +4 Attack (Darth Vader)
  | 'if-force-draw-1' // On play: If Force is with you, draw 1 card
  | 'if-force-resources-2' // On play: If Force is with you, +2 Resources
  | 'if-force-destroy-ship' // Activated: If Force is with you, destroy enemy Capital Ship (Luke Skywalker)
  | 'if-force-repair-3' // On play: If Force is with you, repair 3 damage from your base
  | 'opponent-discard-1' // On play: Opponent discards 1 card at start of their next turn
  | 'repair-2' // On play: Repair 2 damage from your base
  | 'repair-3' // On play: Repair 3 damage from your base
  | 'exile-1-hand-or-discard' // Activated: Exile up to 1 card from your hand or discard pile
  | 'bounty-draw-1' // Passive while in play: When you defeat a Galaxy Row card this turn, draw 1 card (Boba Fett)
  | 'bounty-bonus-attack-2' // Passive: +2 Attack when attacking Galaxy Row cards
  | 'next-buy-to-top' // On play: Next card you buy matching your faction goes on top of your deck (Leia / Admiral Piett)
  | 'next-buy-to-hand' // On play: Next card you buy this turn goes into your hand (Jabba / Mon Mothma)
  | 'falcon-recover-unique' // Activated: Return a Unique card from your discard pile to your hand (Millennium Falcon)
  | 'han-falcon-synergy' // On play: Draw 1 card; if Millennium Falcon is in play, draw 1 extra card
  | 'chewie-unique-synergy' // On play: If you have another Unique card in play, draw 1 card
  | 'fighter-synergy-attack-1' // On play: +1 Attack for each other Fighter in play
  | 'trooper-synergy-attack-1' // On play: +1 Attack for each other Trooper in play
  | 'capital-ship-synergy-draw' // On play: If you have a Capital Ship in play, draw 1 card
  | 'scry-own-deck-1' // Activated: Look at top card of your deck; you may discard it
  | 'jawa-buy-galaxy-discard' // Activated: Spend 1 Resource to acquire a Neutral or faction card (cost <= 4) from Galaxy Discard
  | 'exile-from-galaxy-row' // Activated: Discard 1 card from the Galaxy Row and replace it
  | 'palpatine-force-drain' // On play: Gain 2 Force; if Force is with you, opponent discards 1 and you draw 1
  | 'yoda-force-mastery' // On play: Gain 2 Force; if Force is with you, repair 2 and draw 1
  | 'tarkin-command' // On play: Draw 1 card; opponent discards 1 at start of next turn
  | 'ship-shield-repair-1' // Start of turn (Capital Ship): Repair 1 damage from your base
  | 'ship-draw-if-force' // Start of turn (Capital Ship): If Force is with you, draw 1 card
  | 'ship-exile-discard' // Activated (Capital Ship): Exile 1 card from your discard pile
  | 'ship-fighter-discount' // Passive (Capital Ship): Fighters cost 1 less to purchase
  | 'ship-bounty-reward-1'; // Passive (Capital Ship): +1 Resource when defeating a Galaxy Row card

export interface CardDef {
  id: string;
  name: string;
  affiliation: CardAffiliation;
  type: CardType;
  cost: number;
  attack: number;
  resources: number;
  force: number;
  /** Only for capital ships */
  hp?: number;
  /** Target value when attacked in the Galaxy Row by the opposing faction */
  targetValue?: number;
  /** Reward granted when defeated in the Galaxy Row */
  reward?: TargetReward;
  traits: CardTrait[];
  unique?: boolean;
  abilityText: string;
  effect?: CardEffectId;
  /** Copies in the Galaxy Deck (0 for starter/pilot cards) */
  copiesInGalaxy: number;
  /** Visual accent color & art motif */
  motif: string;
  /** Local official card scan image URL */
  imageUrl?: string;
}

export interface CardInstance {
  uid: string;
  defId: string;
  /** Damage currently on this card (Capital Ships only) */
  damage: number;
  /** Whether this card has already been committed to an attack this turn */
  attacked: boolean;
  /** Whether this card's once-per-turn activated ability has been used this turn */
  abilityUsed: boolean;
  /** Temporary bonus attack granted to this card for the current turn */
  bonusAttack: number;
}

export type BaseAbilityId =
  | 'none'
  | 'hoth-shield' // Reduce first attack against your base each turn by 2
  | 'mon-cala-free-buy' // On reveal: Acquire 1 Rebel or Neutral card from Galaxy Row for free
  | 'sullust-exile' // Activated (1/turn): Spend 1 Resource to exile 1 card from hand or discard
  | 'yavin4-sabotage-dmg' // Passive: Defeating a Galaxy Row card deals 2 damage to enemy base
  | 'alderaan-force-4' // On reveal: Gain 4 Force
  | 'bespin-neutral-res' // On reveal: Draw 1. Passive: First Neutral card played each turn grants +1 Resource
  | 'dagobah-exile-3' // On reveal: Exile up to 3 cards from hand and/or discard
  | 'jedha-neutral-hand' // Passive: First Neutral card bought each turn goes directly into hand
  | 'tatooine-neutral-rebate' // Passive: First Neutral card bought each turn grants +1 Resource
  | 'corellia-free-buy' // On reveal: Acquire 1 Empire or Neutral card (cost <= 5) from Galaxy Row for free
  | 'coruscant-scry' // Start of turn: Look at top 2 of Galaxy Deck; put 1 on top, discard 1
  | 'death-star-laser' // Activated (1/turn): Spend 4 Resources to destroy enemy Capital Ship (or deal 4 to enemy base if none)
  | 'endor-garrison' // Passive: Each Trooper or Fighter unit played gains +1 Attack
  | 'mustafar-force-exile' // On reveal: Gain 2 Force and exile up to 2 cards from discard
  | 'kessel-exile-res' // On reveal: Exile up to 2 cards from hand/discard and gain +2 Resources
  | 'kafrene-bounty-bonus' // Passive: Defeating a Galaxy Row card grants +1 Resource and +1 Force
  | 'ord-mantell-neutral-draw' // Passive: First Neutral/Bounty Hunter played each turn draws 1 card
  | 'rodia-repair'; // Activated (1/turn): Spend 2 Resources to repair 2 damage from your base

export interface BaseDef {
  id: string;
  name: string;
  faction: Faction;
  hp: number;
  isStarting?: boolean;
  isStarterPool: boolean;
  abilityText: string;
  abilityId: BaseAbilityId;
  planetColor: string;
  planetSecondary: string;
  /** Local official base scan image URL */
  imageUrl?: string;
}

export interface ActiveBaseState {
  defId: string;
  damage: number;
  abilityUsed: boolean;
  /** Used to track once-per-turn passive triggers (e.g. Hoth shield, Bespin, Jedha, Tatooine, Ord Mantell) */
  passiveUsedThisTurn: boolean;
}

export interface PlayerState {
  id: Faction;
  name: string;
  isAI: boolean;
  activeBase: ActiveBaseState | null;
  availableBaseIds: string[];
  destroyedBaseIds: string[];
  deck: CardInstance[];
  hand: CardInstance[];
  inPlay: CardInstance[];
  capitalShips: CardInstance[];
  discard: CardInstance[];
  /** Number of cards this player must discard at the start of their next turn */
  pendingDiscardNextTurn: number;
}

export type PendingPrompt =
  | {
      type: 'choose-base';
      faction: Faction;
      reason: string;
    }
  | {
      type: 'discard-from-hand';
      faction: Faction;
      count: number;
      reason: string;
    }
  | {
      type: 'choice-inquisitor';
      faction: Faction;
      cardUid: string;
      cardName: string;
    }
  | {
      type: 'exile-cards';
      faction: Faction;
      maxCount: number;
      fromHand: boolean;
      fromDiscard: boolean;
      reason: string;
    }
  | {
      type: 'free-acquire';
      faction: Faction;
      maxCost: number | null;
      reason: string;
    }
  | {
      type: 'coruscant-scry';
      faction: Faction;
      cards: CardInstance[];
    }
  | {
      type: 'scry-own-deck';
      faction: Faction;
      card: CardInstance;
    }
  | {
      type: 'recover-unique';
      faction: Faction;
      reason: string;
    }
  | {
      type: 'destroy-enemy-ship';
      faction: Faction;
      sourceName: string;
    }
  | {
      type: 'jawa-buy-discard';
      faction: Faction;
      maxCost: number;
    }
  | {
      type: 'exile-galaxy-row';
      faction: Faction;
      sourceName: string;
    };

export interface LogEntry {
  id: number;
  turn: number;
  faction: Faction | 'system';
  category: 'system' | 'play' | 'buy' | 'combat' | 'force' | 'base';
  text: string;
}

export interface MatchSettings {
  basePool: 'full' | 'starter';
  basesToWin: 3 | 4;
  allowAttackNeutral: boolean;
}

export interface TurnPool {
  resources: number;
  /** Floating bonus attack not tied to a single card (e.g., Inquisitor +1 Attack choice) */
  bonusAttack: number;
  /** Next faction-matching buy goes to top of deck */
  nextBuyToTop: boolean;
  /** Next buy goes directly into hand */
  nextBuyToHand: boolean;
  /** Whether a base attack has already happened this turn (for Hoth shield) */
  baseAttackedThisTurn: boolean;
}

export interface StarWarsDeckState {
  seed?: number;
  rng?: number;
  version: number;
  turn: number;
  activeFaction: Faction;
  /** -3 (full Empire, +1 Res) .. 0 (Neutral) .. +3 (full Rebel, +1 Res). Starts at +3. */
  forceTrack: number;
  players: [PlayerState, PlayerState]; // [0] = empire, [1] = rebel
  galaxyDeck: CardInstance[];
  galaxyRow: CardInstance[];
  galaxyDiscard: CardInstance[];
  outerRimPilots: CardInstance[];
  exiled: CardInstance[];
  turnPool: TurnPool;
  prompt: PendingPrompt | null;
  winner: Faction | null;
  winReason: string | null;
  settings: MatchSettings;
  log: LogEntry[];
  nextUid: number;
  nextLogId: number;
  /** True when the turn has no non-reversible hidden-info reveals since the last snapshot */
  canUndo: boolean;
}
