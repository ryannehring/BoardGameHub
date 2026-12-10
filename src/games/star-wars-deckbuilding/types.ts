export type Faction = 'empire' | 'rebel';
export type CardAffiliation = Faction | 'neutral';
export type CardType = 'unit' | 'capital-ship';

export type CardTrait =
  | 'Trooper'
  | 'Fighter'
  | 'Vehicle'
  | 'Transport'
  | 'Officer'
  | 'Bounty Hunter'
  | 'Scoundrel'
  | 'Droid'
  | 'Force User'
  | 'Capital Ship'
  | 'Rebel Leader'
  | 'Imperial Leader'
  | 'Pilot'
  | 'Spy';

export type CardEffectId =
  | 'none'
  // Choice / "this or that" (always explicit prompt)
  | 'choice-inquisitor'
  | 'choice-lobot'
  | 'choice-res-or-repair'
  // Dynamic ongoing attack modifiers
  | 'while-force-atk-4'
  | 'while-force-atk-2'
  | 'while-in-play-fighters-atk-1'
  | 'while-in-play-ships-atk-1'
  | 'baze-destroyed-bases-atk'
  // On-play immediate / conditional draws, repairs, buffs
  | 'if-ship-draw-1'
  | 'if-opp-ship-draw-1'
  | 'if-trooper-or-vehicle-draw-1'
  | 'krennic-draw'
  | 'if-force-draw-1'
  | 'if-force-repair-3'
  | 'chewie-unique-draw'
  | 'han-falcon-draw'
  | 'lando-draw-force-discard'
  | 'next-buy-to-top'
  // On-play / activated interactive prompts
  | 'leia-free-rebel'
  | 'tarkin-borrow-empire'
  | 'discard-galaxy-row'
  | 'at-at-recover-trooper'
  | 'sail-barge-recover-bh'
  | 'falcon-recover-unique'
  | 'scout-reveal-galaxy'
  | 'interceptor-reveal-galaxy'
  | 'jerjerrod-scry-swap'
  | 'jyn-peek-hand'
  | 'if-force-destroy-ship'
  | 'opp-discard-1'
  | 'opp-discard-1-force-random'
  | 'opp-choice-discard-or-atk2'
  | 'opp-choice-discard-or-force1'
  | 'jabba-exile-draw'
  | 'gozanti-discard-draw'
  | 'croc-discard-repair'
  | 'rodian-exile-1'
  // Self-exile activated abilities
  | 'exile-self-for-force-1'
  | 'exile-self-deal-2'
  | 'exile-self-repair-4'
  | 'exile-self-jawa-buy'
  | 'exile-self-exile-1'
  | 'exile-self-destroy-ship'
  // On-purchase triggers
  | 'on-purchase-to-hand-force-draw'
  | 'on-purchase-exile-1-or-2'
  // On-defeat-galaxy-row-target triggers (when this unit participates)
  | 'on-defeat-row-draw-1'
  | 'on-defeat-row-opp-discard-1'
  | 'on-defeat-row-force-1'
  | 'on-defeat-row-res-2'
  | 'on-defeat-row-exile-1';

export interface CardReward {
  resources?: number;
  force?: number;
  draw?: number;
  repair?: number;
  exileUpTo?: number;
  freeFactionPurchase?: boolean;
  summary: string;
}

export interface CardDef {
  id: string;
  name: string;
  affiliation: CardAffiliation;
  type: CardType;
  unique: boolean;
  cost: number;
  attack: number;
  resources: number;
  force: number;
  hp?: number; // Capital Ships only
  traits: CardTrait[];
  copiesInGalaxy: number; // 0 for starters / Outer Rim Pilots
  targetValue?: number; // Printed bounty/sabotage target in Galaxy Row (Units only)
  reward?: CardReward; // Printed reward when defeated in Galaxy Row
  effect: CardEffectId;
  /** Optional numeric params for choice-res-or-repair (e.g. Landing Craft 4/4, Transport 1/2, Nebulon-B 3/3) */
  choiceResources?: number;
  choiceRepair?: number;
  abilityText: string;
  imageUrl?: string;
}

export type BaseAbilityId =
  | 'none'
  | 'corellia-free-hand'
  | 'coruscant-scry'
  | 'death-star-laser'
  | 'endor-trooper-vehicle-atk'
  | 'neutral-play-draw-1'
  | 'reveal-exile-3'
  | 'reveal-force-4'
  | 'ord-mantell-neutral-bounty'
  | 'rodia-reveal-purge'
  | 'hoth-shield'
  | 'jedha-neutral-hand-exile'
  | 'mon-cala-free-hand'
  | 'sullust-first-buy-top'
  | 'tatooine-reveal-swap'
  | 'yavin4-discard-dmg';

export interface BaseDef {
  id: string;
  name: string;
  faction: Faction;
  hp: number;
  isStarting: boolean;
  isStarterPool: boolean; // True for the 5-base starter pool per faction
  abilityId: BaseAbilityId;
  abilityText: string;
  planetColor: string;
  planetSecondary: string;
  imageUrl?: string;
}

export interface CardInstance {
  uid: string;
  defId: string;
  damage: number; // Used on Capital Ships in play
  attacked: boolean; // Has this unit/ship attacked this turn?
  abilityUsed: boolean; // Has this card's once-per-turn activated ability been used?
  bonusAttack: number; // Temporary attack bonus this turn (Inquisitor, Lobot, B-Wing, etc.)
  exileAtEndOfTurn?: boolean; // Set by Grand Moff Tarkin and Jedha
}

export interface ActiveBaseState {
  defId: string;
  damage: number;
  abilityUsed: boolean;
  passiveUsedThisTurn: boolean;
}

export interface PlayerState {
  faction: Faction;
  name: string;
  isAI: boolean;
  deck: CardInstance[];
  hand: CardInstance[];
  inPlay: CardInstance[]; // Units played this turn
  capitalShips: CardInstance[]; // Persistent Capital Ships
  discard: CardInstance[];
  activeBase: ActiveBaseState | null;
  availableBaseIds: string[];
  destroyedBaseIds: string[]; // Own bases destroyed by the opponent
  pendingDiscardNextTurn: number; // Forced discards from opponent's cards (in Local 2P privacy mode)
  pendingYavin4FromDiscard: number; // Yavin 4 triggers tied to deferred discards
}

export interface TurnPool {
  resources: number;
  bonusAttack: number; // Non-card attack bonus if any
  nextBuyToTop: boolean;
  nextBuyToHand: boolean;
  baseAttackedThisTurn: boolean;
  /** Damage already prevented by Hoth Planetary Shield this turn (max 2 per turn across any damage source) */
  hothShieldUsedThisTurn: number;
  purchasedCountThisTurn: number;
}

export interface MatchSettings {
  basePool: 'full' | 'starter';
  basesToWin: 3 | 4;
  allowAttackNeutral: boolean;
}

export type RecoverFilter = 'trooper' | 'bounty-hunter' | 'unique-unit';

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
      rewardDraw?: number;
      rewardRepair?: number;
      sourceCardUid?: string;
      canCancel?: boolean;
      triggerYavin4For?: Faction;
    }
  | {
      type: 'choice-inquisitor';
      faction: Faction;
      cardUid: string;
      cardName: string;
      amount: 1 | 2;
    }
  | {
      type: 'choice-res-or-repair';
      faction: Faction;
      cardUid: string;
      cardName: string;
      resourcesAmount: number;
      repairAmount: number;
    }
  | {
      type: 'opponent-choice';
      faction: Faction; // The opponent who must choose!
      sourceFaction: Faction; // The active player who played B-Wing or Duros Spy
      cardUid: string;
      cardName: string;
      kind: 'b-wing' | 'duros-spy';
    }
  | {
      type: 'exile-cards';
      faction: Faction;
      maxCount: number;
      exactCount?: number;
      fromHand: boolean;
      fromDiscard: boolean;
      reason: string;
      drawOnExile?: number;
      sourceCardUid?: string;
      selfCardUidToExile?: string;
    }
  | {
      type: 'free-acquire';
      faction: Faction;
      allowedAffiliations: CardAffiliation[];
      destination: 'discard' | 'hand' | 'top-of-deck';
      exileAtEndOfTurn?: boolean;
      maxCost: number | null;
      sourceName: string;
      sourceCardUid?: string;
      canDefer?: boolean;
      reason: string;
    }
  | {
      type: 'coruscant-scry';
      faction: Faction;
      cards: CardInstance[];
    }
  | {
      type: 'reveal-galaxy-top';
      faction: Faction;
      card: CardInstance;
      sourceName: string;
      kind: 'scout-trooper' | 'tie-interceptor';
    }
  | {
      type: 'jerjerrod-scry';
      faction: Faction;
      card: CardInstance;
      canSwap: boolean;
    }
  | {
      type: 'peek-opponent-hand';
      faction: Faction;
      canPlaceOnTop: boolean;
      sourceName: string;
    }
  | {
      type: 'recover-discard';
      faction: Faction;
      filter: RecoverFilter;
      sourceName: string;
      sourceCardUid?: string;
      canDefer?: boolean;
      reason: string;
    }
  | {
      type: 'destroy-capital-ship';
      faction: Faction;
      sourceName: string;
      allowOppShips: boolean;
      allowEnemyGalaxyShips: boolean;
      allowAnyGalaxyShips: boolean;
      selfCardUidToExile?: string;
      sourceCardUid?: string;
      resourceCostToRefundOnCancel?: number;
      isBaseAbility?: boolean;
    }
  | {
      type: 'choose-damage-target';
      faction: Faction;
      damage: number;
      sourceName: string;
      selfCardUidToExile?: string;
    }
  | {
      type: 'jawa-buy-discard';
      faction: Faction;
      selfCardUidToExile: string;
    }
  | {
      type: 'exile-galaxy-row';
      faction: Faction;
      sourceName: string;
      sourceCardUid?: string;
      canDefer?: boolean;
    }
  | {
      type: 'tatooine-swap';
      faction: Faction;
      reason: string;
    };

export interface GameActionEvent {
  id: number;
  faction: Faction;
  kind: 'play' | 'attack' | 'discard' | 'base-trigger' | 'buy' | 'exile';
  title: string;
  detail: string;
  cardDefId?: string;
  baseDefId?: string;
  /** Enriched 2-card clash metadata for Combat Cutscene Pop-up */
  attackerCardDefIds?: string[];
  targetCardDefId?: string;
  targetBaseDefId?: string;
  damageDealt?: number;
  shieldBlocked?: number;
  targetHpBefore?: number;
  targetHpAfter?: number;
  targetMaxHp?: number;
  targetDestroyed?: boolean;
}

export interface BattleLogEntry {
  id: number;
  turn: number;
  faction: Faction | 'system';
  category: 'play' | 'buy' | 'combat' | 'force' | 'base' | 'system';
  text: string;
}

export interface StarWarsDeckState {
  version: number;
  seed: number;
  rngState: number;
  turn: number;
  activeFaction: Faction;
  /** -3 (Empire Max) .. 0 (Neutral) .. +3 (Rebel Max) */
  forceTrack: number;
  players: [PlayerState, PlayerState]; // [0] = Empire, [1] = Rebel
  galaxyDeck: CardInstance[];
  galaxyRow: CardInstance[];
  galaxyDiscard: CardInstance[];
  outerRimPilots: CardInstance[];
  exiled: CardInstance[];
  turnPool: TurnPool;
  prompt: PendingPrompt | null;
  pendingStartPrompts: PendingPrompt[];
  settings: MatchSettings;
  winner: Faction | null;
  winReason: string | null;
  log: BattleLogEntry[];
  recentEvents: GameActionEvent[];
  nextUid: number;
  nextLogId: number;
  nextEventId: number;
  /** True when the current player has not drawn hidden cards or modified random decks since turn start */
  canUndo: boolean;
}
