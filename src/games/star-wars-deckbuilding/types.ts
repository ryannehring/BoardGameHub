/** Seat key. 'empire' = first seat (players[0]), 'rebel' = second seat (players[1]). */
export type Faction = 'empire' | 'rebel';
/** The faction a seat plays. Original games use 'empire' / 'rebel' (same as the seat key). */
export type FactionId = 'empire' | 'rebel' | 'republic' | 'separatist' | 'mandalorian';
export type CardAffiliation = FactionId | 'neutral';
/** Product a card or base comes from. Missing = original edition. */
export type CardSet = 'og' | 'cw' | 'mando';
/** Which edition's neutral galaxy cards and Outer Rim Pilots are used. */
export type Edition = 'og' | 'cw';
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
  | 'Spy'
  | 'Sith'
  | 'Jedi'
  | 'Outcast';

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
  | 'on-defeat-row-exile-1'
  // Clone Wars / Mandalorian expansion effects (see expansionEngine.ts)
  | 'row-attack-atk-2'
  | 'reveal-top-may-discard'
  | 'other-trooper-repair-2'
  | 'other-trooper-atk-2'
  | 'aura-force-troopers-atk-1'
  | 'jedi-or-trooper-deal-2'
  | 'rex-unique-atk'
  | 'reveal-top-jedi-draw-else-discard'
  | 'ahsoka-reveal-swap'
  | 'reveal-top-fighter-trooper-atk-2'
  | 'cody-trooper-top'
  | 'reveal-top-jedi-trooper-draw'
  | 'while-force-atk-3'
  | 'padme-draw'
  | 'unit-to-deck-top'
  | 'obi-wan-reveal'
  | 'mace-reveal-atk'
  | 'exile-sep-row-draw-1'
  | 'nute-row-replace'
  | 'stap-row-force-1'
  | 'exiled-this-turn-atk-2'
  | 'exile-sep-row-ship-dmg-3'
  | 'wat-tambor-neutral-swap'
  | 'aura-unique-atk'
  | 'next-droid-to-top'
  | 'exile-sep-row-force-2'
  | 'trench-draw'
  | 'grievous-double-reward'
  | 'ventress-clear-neutrals'
  | 'dooku-exile-swap'
  | 'vulture-droid'
  | 'jar-jar'
  | 'protocol-droid-dig'
  | 'other-neutral-draw-1'
  | 'bh-in-row-atk-2'
  | 'force-next-neutral-discount-2'
  | 'spend-2-atk-2'
  | 'latts-razzi-bounty'
  | 'super-commando'
  | 'assassin-neutral-attack'
  | 'embo-neutral-atk'
  | 'exile-self-buy-discard-to-hand'
  | 'cad-bane-choose'
  | 'firespray-recover-neutral'
  | 'hondo-big-buy-draw'
  | 'consular-swap-top'
  | 'ship-next-buy-to-top'
  | 'exile-sep-row-repair-2'
  | 'buy-droid-from-exile'
  | 'aurore-defeated-exile'
  | 'aura-neutral-units-atk-1'
  | 'aura-troopers-atk-1'
  | 'foundling-next-to-hand'
  | 'paz-spend-atk'
  | 'swoop-buy-neutralize'
  | 'neutral-deal-2'
  | 'langskib-choose'
  | 'hunter-neutralize-atk'
  | 'axe-woves-neutralize'
  | 'protectorate-fighter'
  | 'hijacker-ship-attack'
  | 'koska-neutral-attack'
  | 'grogu-draw'
  | 'mando-bounty-discard'
  | 'dropship-reveal-5'
  | 'armorer-repair'
  | 'neutral-destroy-ship'
  | 'next-bh-trooper-to-hand'
  | 'bo-katan-recover'
  | 'neutral-draw-1';

export interface CardReward {
  resources?: number;
  force?: number;
  draw?: number;
  repair?: number;
  exileUpTo?: number;
  /** "Exile N cards" (not "up to"): Gauntlet Dropship */
  exileExactly?: number;
  freeFactionPurchase?: boolean;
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
  targetValue?: number; // Printed attack that it takes in the galaxy row (units only)
  reward?: CardReward; // Printed reward when defeated in Galaxy Row
  effect: CardEffectId;
  /** Optional numeric params for choice-res-or-repair (e.g. Landing Craft 4/4, Transport 1/2, Nebulon-B 3/3) */
  choiceResources?: number;
  choiceRepair?: number;
  abilityText: string;
  imageUrl?: string;
  /** Product; missing = original edition */
  set?: CardSet;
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
  | 'yavin4-discard-dmg'
  // Clone Wars / Mandalorian bases
  | 'reveal-free-own-or-neutral-hand'
  | 'christophsis'
  | 'turn-start-reveal-may-discard'
  | 'kamino-trooper-recover'
  | 'naboo-ship-hp-2'
  | 'ryloth-reveal'
  | 'cato-neimoidia-reveal'
  | 'felucia-droid-atk-1'
  | 'geonosis-droid-buyback'
  | 'lola-sayu-reveal'
  | 'mygeeto-keep-resources'
  | 'nevarro-defeat-draw-1'
  | 'arvala-turn-start'
  | 'trask-reveal'
  | 'tython-reveal-neutralize'
  | 'kalevala-trooper-repair-1'
  | 'glavis-mando-discount-1';

export interface BaseDef {
  id: string;
  name: string;
  faction: FactionId;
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
  /** Extra attack only while attacking a galaxy-row target this turn (Fett's Firespray) */
  rowBonusAttack?: number;
}

export interface ActiveBaseState {
  defId: string;
  damage: number;
  abilityUsed: boolean;
  passiveUsedThisTurn: boolean;
  /** Lola Sayu: opponent's card held facedown under this base */
  underCards?: CardInstance[];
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
  /** The cards that ask for those discards, so that the question can name them. */
  pendingDiscardFrom?: string[];
  /** The computer plays for somebody who is away. The seat stays theirs. */
  standIn?: boolean;
  /** Personal exile pile (Clone Wars rules). Missing = shared `state.exiled` pile (original rules). */
  exile?: CardInstance[];
  /** Mygeeto: resources kept from the end of this player's last turn */
  carriedResources?: number;
  /** Aurore-class Freighter exiles owed by this (human) player at the start of their turn */
  pendingExileNextTurn?: number;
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
  // --- Expansion bookkeeping (all optional so older saves load unchanged) ---
  /** Cards the active player exiled this turn (Droideka) */
  exiledThisTurn?: number;
  /** Capital ship in play when this turn began (Admiral Trench) */
  hadShipAtStart?: boolean;
  /** MTT: next Droid purchased goes on top of the deck */
  nextDroidToTop?: number;
  /** Foundling / Razorcrest: next Bounty Hunter or Trooper purchased goes to hand */
  nextBhTrooperToHand?: number;
  /** Underworld Contact: discount on the next neutral card purchased */
  nextNeutralDiscount?: number;
  /** Nute Gunray: the next card(s) to leave the galaxy row get replaced from the exile pile */
  nuteReplace?: number;
  /** Trask: galaxy-row capital ship your units may attack this turn */
  traskTargetUid?: string | null;
  /** Kamino: first Trooper played this turn has triggered */
  firstTrooperPlayed?: boolean;
}

export interface MatchSettings {
  basePool: 'full' | 'starter';
  basesToWin: 3 | 4;
  allowAttackNeutral: boolean;
  /** Neutral galaxy deck + Outer Rim Pilots. Missing = original edition. */
  edition?: Edition;
  /** Faction played by each seat. Missing = Empire (first seat) vs Rebels (second seat). */
  factions?: { empire: FactionId; rebel: FactionId };
  /** Clone Wars optional rule: pay a neutral row card's cost to discard it */
  payOffNeutral?: boolean;
  /** Everybody sees their own cards on their own device, so a forced discard is asked at once. */
  ownScreens?: boolean;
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
      /** The cards of the opponent that ask for it */
      sourceName?: string;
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
      /** Gauntlet Starfighter: the purchased card goes to hand */
      toHand?: boolean;
      sourceName?: string;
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
    }
  | PickPrompt;

/** One choosable thing in a generic expansion prompt. */
export interface PickOption {
  id: string;
  label: string;
  /** Card shown for this option (row, hand, discard, exile, revealed...) */
  defId?: string;
  uid?: string;
  /** Short reason shown when the option is disabled */
  disabled?: string;
}

/** Generic choice used by the Clone Wars / Mandalorian content. */
export interface PickPrompt {
  type: 'pick';
  faction: Faction;
  /** Continuation handled by resolvePick in expansionEngine.ts */
  kind: string;
  title: string;
  reason: string;
  options: PickOption[];
  min: number;
  max: number;
  /** Label of the "choose nothing" button when min is 0 */
  skipLabel?: string;
  /** Cards shown for information only (revealed cards) */
  shownDefIds?: string[];
  sourceUid?: string;
  data?: Record<string, string | number | boolean | null | string[]>;
  /** Cards held aside while the prompt is open (revealed from a deck) */
  held?: CardInstance[];
}

export interface GameActionEvent {
  id: number;
  faction: Faction;
  kind: 'play' | 'attack' | 'discard' | 'base-trigger' | 'buy' | 'exile';
  title: string;
  detail: string;
  cardDefId?: string;
  baseDefId?: string;
  /** Every hit on a base, a ship or a row card tells who hit what, for the scene */
  attackerCardDefIds?: string[];
  /** A base did it: Death Star, Yavin 4, Rodia */
  attackerBaseDefId?: string;
  targetCardDefId?: string;
  targetBaseDefId?: string;
  damageDealt?: number;
  shieldBlocked?: number;
  targetHpBefore?: number;
  targetHpAfter?: number;
  targetMaxHp?: number;
  targetDestroyed?: boolean;
  /** It was a card in the galaxy row, not one that lay in front of somebody */
  targetInRow?: boolean;
  /** How many bases of that seat have fallen, this one included */
  basesLost?: number;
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
  /** The first log entry that is a move of the player on turn, after what happens by itself at the start */
  turnBegan?: number;
  recentEvents: GameActionEvent[];
  nextUid: number;
  nextLogId: number;
  nextEventId: number;
  /** True when the current player has not drawn hidden cards or modified random decks since turn start */
  canUndo: boolean;
}
