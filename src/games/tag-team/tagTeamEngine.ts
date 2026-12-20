import {
  generateCryptoSeed,
  nextStateRandom,
  resolveGameSeed,
  shuffleArray,
} from '../../hub/random';
import {
  ALL_FIGHT_CARDS,
  DRAGON_MAX_SCALES,
  FIGHTERS,
  GREEN_KNIGHT_TEMP_POWER,
  MILADY_INITIAL_SCHEMES,
  SCHEME_LABELS,
} from './fighters';
import {
  legalTreeMoves,
  TREE_BRANCH_LABEL,
  TREE_NODES,
  TreeAction,
} from './merlinTree';
import {
  ClashStep,
  ClashSummary,
  DeckSlot,
  FighterId,
  FighterRuntimeState,
  SchemeKind,
  TagTeamConfig,
  TagTeamLogEntry,
  TagTeamPlayerState,
  TagTeamState,
} from './types';

function cloneTagState(state: TagTeamState): TagTeamState {
  return structuredClone(state);
}

function addTagLog(
  state: TagTeamState,
  category: TagTeamLogEntry['category'],
  message: string
): void {
  state.log.unshift({
    id: `tt_${state.round}_${state.fightTurnIndex}_${state.log.length}`,
    round: state.round,
    category,
    message,
  });
  if (state.log.length > 160) state.log.length = 160;
}

function nextSlotUid(state: TagTeamState): string {
  state.nextUid += 1;
  return `slot_${state.nextUid}`;
}

function makeFighterRuntime(
  fighterId: FighterId,
  rng: () => number
): FighterRuntimeState {
  const def = FIGHTERS[fighterId];
  const base: FighterRuntimeState = {
    fighterId,
    hp: def.maxHp,
    maxHp: def.maxHp,
    power: def.startingPower,
    aflameTokens: 0,
    concentrationTokens: 0,
  };

  if (fighterId === 'bodvar') {
    base.rage = 0;
    base.isBear = false;
  } else if (fighterId === 'ching-shih') {
    base.ships = 0;
  } else if (fighterId === 'joan') {
    base.divineVoice = 0;
  } else if (fighterId === 'mephisto') {
    base.serpentSide = rng() < 0.5 ? 'white' : 'black';
  } else if (fighterId === 'milady') {
    base.schemeBag = shuffleArray(MILADY_INITIAL_SCHEMES, rng);
    base.plantedSchemes = [];
  } else if (fighterId === 'the-golem') {
    base.hasGolemToken = true;
  } else if (fighterId === 'the-wild-bunch') {
    base.hasSheriffToken = true;
  } else if (fighterId === 'the-fey-folk') {
    base.feySprites = [3, 4, 5];
    base.feySpirits = 1; // starts with 1 base Spirit; 3 sprites falling -> 4 total!
    base.hp = 12;
  } else if (fighterId === 'excalibur') {
    base.isBroken = false;
  } else if (fighterId === 'the-dragon') {
    base.scales = 0;
  } else if (fighterId === 'merlin') {
    base.treeMarkers = ['root'];
    base.treeActive = 0;
    base.treePool = 3;
  }

  return base;
}

export function createTagTeamGame(
  config: TagTeamConfig,
  customRng?: () => number
): TagTeamState {
  const seed = config.seed != null ? resolveGameSeed(config.seed) : generateCryptoSeed();
  const rngHolder = { seed, rng: seed >>> 0 };
  const rng = customRng ?? (() => nextStateRandom(rngHolder));
  let uidCounter = 0;
  const genUid = () => {
    uidCounter += 1;
    return `slot_${uidCounter}`;
  };

  const buildPlayer = (
    idx: 0 | 1,
    cfg: TagTeamConfig['players'][0]
  ): TagTeamPlayerState => {
    const f0 = makeFighterRuntime(cfg.fighterIds[0], rng);
    const f1 = makeFighterRuntime(cfg.fighterIds[1], rng);

    // Apply Partner starting Power bonus (Wild Bunch +1 Partner Power; Fey Folk Sprite #1 [3 HP] starts with +1 Partner Power!)
    const d0 = FIGHTERS[f0.fighterId];
    const d1 = FIGHTERS[f1.fighterId];
    if (d0.partnerStartingPowerBonus) f1.power += d0.partnerStartingPowerBonus;
    if (d1.partnerStartingPowerBonus) f0.power += d1.partnerStartingPowerBonus;
    if (f0.fighterId === 'the-fey-folk') f1.power += 1;
    if (f1.fighterId === 'the-fey-folk') f0.power += 1;

    // Build Starting Cards (1 copy of each fighter's starting card) + 18-card Build Deck
    const buildPool: string[] = [];
    const startingSlots: DeckSlot[] = [];

    for (const def of [d0, d1]) {
      let tookStart = false;
      for (const card of def.cards) {
        for (let c = 0; c < card.copies; c++) {
          if (card.isStartingCard && !tookStart) {
            tookStart = true;
            startingSlots.push({
              uid: genUid(),
              cardId: card.id,
              revealedEver: false,
            });
          } else {
            buildPool.push(card.id);
          }
        }
      }
    }

    return {
      id: `p_${idx + 1}`,
      name: cfg.name.trim() || `Player ${idx + 1}`,
      isAi: Boolean(cfg.isAi),
      fighters: [f0, f1],
      activeFighterIndex: 0,
      fightDeck: startingSlots,
      buildDeck: shuffleArray(buildPool, rng),
      buildOptions: [],
      buildLocked: false,
      pendingInstantBonus: null,
      doubleNextTurn: false,
      shangoSupplyAflame: 5,
      wongSupplyConcentration: 2,
    };
  };

  const state: TagTeamState = {
    seed: rngHolder.seed,
    rng: rngHolder.rng,
    round: 1,
    phase: 'fight',
    fightTurnIndex: 0,
    players: [
      buildPlayer(0, config.players[0]),
      buildPlayer(1, config.players[1]),
    ],
    lastClash: null,
    roundClashes: [],
    winnerIndex: null,
    winReason: null,
    autoFightReady: [false, false],
    log: [],
    nextUid: uidCounter,
    ...(config.arthursLegacy ? { arthursLegacy: true } : {}),
  };

  addTagLog(
    state,
    'system',
    `Match started! ${state.players[0].name} (${FIGHTERS[config.players[0].fighterIds[0]].name} & ${FIGHTERS[config.players[0].fighterIds[1]].name}) vs ${state.players[1].name} (${FIGHTERS[config.players[1].fighterIds[0]].name} & ${FIGHTERS[config.players[1].fighterIds[1]].name})!`
  );

  return state;
}

// Allow swapping starting 2 cards before Clash #1 of Round 1!
export function swapStartingOrder(
  state: TagTeamState,
  playerIndex: 0 | 1
): TagTeamState {
  if (state.round !== 1 || state.phase !== 'fight' || state.fightTurnIndex > 0) {
    return state;
  }
  const next = cloneTagState(state);
  const deck = next.players[playerIndex].fightDeck;
  if (deck.length === 2) {
    [deck[0], deck[1]] = [deck[1], deck[0]];
  }
  return next;
}

export function isFightRoundFinished(state: TagTeamState): boolean {
  if (state.phase !== 'fight') return false;
  const minLen = Math.min(
    state.players[0].fightDeck.length,
    state.players[1].fightDeck.length
  );
  return state.fightTurnIndex >= minLen;
}

function getFighterIdx(player: TagTeamPlayerState, fid: FighterId): 0 | 1 {
  return player.fighters[0].fighterId === fid ? 0 : 1;
}

function findSheriffHolder(state: TagTeamState): { side: 0 | 1; fIdx: 0 | 1 } | null {
  for (const s of [0, 1] as const) {
    for (const fi of [0, 1] as const) {
      if (state.players[s].fighters[fi].hasSheriffToken) {
        return { side: s, fIdx: fi };
      }
    }
  }
  return null;
}

function giveSheriffToken(
  state: TagTeamState,
  toSide: 0 | 1,
  toFIdx: 0 | 1
): void {
  for (const s of [0, 1] as const) {
    for (const fi of [0, 1] as const) {
      state.players[s].fighters[fi].hasSheriffToken = false;
    }
  }
  state.players[toSide].fighters[toFIdx].hasSheriffToken = true;
}

function cardIsBlock(cardId: string, flipped?: boolean): boolean {
  if (flipped) return false;
  const c = ALL_FIGHT_CARDS[cardId];
  return Boolean(c && c.tags.includes('block'));
}

function cardIsCancel(cardId: string): boolean {
  return cardId === 'brijit_black_rooster' || cardId === 'fey_entanglement';
}

interface PendingAttack {
  attackerSide: 0 | 1;
  attackerFighter: FighterRuntimeState;
  targetSide: 0 | 1;
  targetFIdx: 0 | 1;
  power: number;
  sourceCardId: string;
  /** Arthur's Legacy: cannot be Blocked or Deflected. */
  unblockable?: boolean;
  /** The Green Knight attacks after his HP loss, with the Temporary Power of his new space. */
  deferredGk?: boolean;
}

export function greenKnightTempPower(hp: number): number {
  return hp > 0 ? GREEN_KNIGHT_TEMP_POWER[hp] ?? 0 : 0;
}

/** Perceval's Knight Errant count: Perceval cards played this Round up to and including `uptoIdx`. */
export function percevalCardsPlayed(player: TagTeamPlayerState, uptoIdx: number): number {
  let n = 0;
  for (let i = 0; i <= uptoIdx && i < player.fightDeck.length; i++) {
    const slot = player.fightDeck[i];
    if (ALL_FIGHT_CARDS[slot.cardId]?.fighterId === 'perceval') n += slot.percevalValue ?? 1;
  }
  return n;
}

function getMerlin(player: TagTeamPlayerState): { f: FighterRuntimeState; idx: 0 | 1 } | null {
  const idx = player.fighters.findIndex((f) => f.fighterId === 'merlin');
  return idx === -1 ? null : { f: player.fighters[idx], idx: idx as 0 | 1 };
}

/** Moves Merlin's marker onto `nodeId`; at a Branch end, takes the next Pool marker (+1 Power). */
function moveTreeMarker(state: TagTeamState, side: 0 | 1, nodeId: string): void {
  const m = getMerlin(state.players[side]);
  if (!m || !m.f.treeMarkers || m.f.treeActive == null) return;
  const f = m.f;
  f.treeMarkers![f.treeActive!] = nodeId;
  const node = TREE_NODES[nodeId];
  let msg = `Merlin gains Ancient Knowledge: marker moves to ${describeNode(nodeId)}.`;
  if (node.end) {
    if ((f.treePool ?? 0) > 0) {
      f.treePool = (f.treePool ?? 0) - 1;
      f.treeMarkers!.push('root');
      f.treeActive = f.treeMarkers!.length - 1;
      f.power += 1;
      msg += ` Branch complete! Merlin gains 1 Power and a new Special marker starts on the Trees (${f.treePool} left in the Pool).`;
    } else {
      f.treeActive = null;
      msg += ' Branch complete! All 4 Special markers are placed.';
    }
  }
  addTagLog(state, 'bonus', msg);
}

function describeNode(nodeId: string): string {
  const n = TREE_NODES[nodeId];
  if (!n) return nodeId;
  const where = n.branch ? TREE_BRANCH_LABEL[n.branch] : n.id === 'up' ? 'the trunk' : 'the roots';
  return n.actions.length ? `${where} (${n.actions.map(describeAct).join(' + ')})` : where;
}

function describeAct(a: TreeAction): string {
  switch (a.kind) {
    case 'heal':
      return a.target === 'self' ? `Heal ${a.amount}` : `Partner Heals ${a.amount}`;
    case 'attack':
      return a.target === 'opp' ? 'Attack' : 'Attack Opponent’s Partner';
    case 'partnerAttack':
      return 'Partner Attacks';
    case 'direct':
      return a.target === 'opp' ? `${a.amount} Direct Damage` : `${a.amount} Direct Damage to Opponent’s Partner`;
    default:
      return a.kind[0].toUpperCase() + a.kind.slice(1);
  }
}

/** Simple, deterministic AI preference for Merlin's Tree: Attack > Direct Damage > Block > Heal. */
function aiPickTreeMove(options: string[]): string {
  const rank = (id: string): number => {
    const walk = (nid: string, depth: number): number => {
      const n = TREE_NODES[nid];
      let v = 0;
      for (const a of n.actions) {
        v += a.kind === 'attack' || a.kind === 'partnerAttack' ? 3 : a.kind === 'direct' ? 2.5 * a.amount : a.kind === 'block' || a.kind === 'deflect' || a.kind === 'cancel' ? 2 : 1.2 * (a as { amount?: number }).amount!;
      }
      return v / (depth + 1);
    };
    return walk(id, 0) + (TREE_NODES[id].branch === 'attack' ? 0.5 : TREE_NODES[id].branch === 'direct' ? 0.4 : 0);
  };
  return [...options].sort((a, b) => rank(b) - rank(a) || a.localeCompare(b))[0];
}

/**
 * Applies `count` Gain Ancient Knowledge moves for Merlin on `side`.
 * Forced moves happen at once; a real fork pauses the Fight for the human player
 * (AI seats choose immediately).
 */
function advanceKnowledge(state: TagTeamState, side: 0 | 1, count: number): void {
  let remaining = count;
  while (remaining > 0) {
    const m = getMerlin(state.players[side]);
    if (!m || m.f.treeActive == null) {
      if (m) addTagLog(state, 'bonus', 'Merlin can no longer Gain Ancient Knowledge.');
      return;
    }
    const options = legalTreeMoves(m.f.treeMarkers ?? [], m.f.treeActive);
    if (options.length === 0) return;
    if (options.length > 1 && !state.players[side].isAi) {
      state.pendingKnowledge = { side, fighterIdx: m.idx, remaining };
      return;
    }
    moveTreeMarker(state, side, options.length === 1 ? options[0] : aiPickTreeMove(options));
    remaining -= 1;
  }
  state.pendingKnowledge = null;
}

/** Merlin's player picks the space his Special marker advances onto. */
export function chooseKnowledgeMove(
  state: TagTeamState,
  side: 0 | 1,
  nodeId: string
): TagTeamState {
  const pend = state.pendingKnowledge;
  if (!pend || pend.side !== side) return state;
  const m = getMerlin(state.players[side]);
  if (!m) return state;
  if (!legalTreeMoves(m.f.treeMarkers ?? [], m.f.treeActive ?? null).includes(nodeId)) return state;
  const next = cloneTagState(state);
  next.pendingKnowledge = null;
  moveTreeMarker(next, side, nodeId);
  advanceKnowledge(next, side, pend.remaining - 1);
  return next;
}

// Move HP step-by-step respecting official STOP spaces, Maman Brijit's double-KO/Resurrect, Fey Folk's 3-sprite tracks, and Health Track Icons!
function applyHpChangeWithTrack(
  fighter: FighterRuntimeState,
  partner: FighterRuntimeState,
  delta: number,
  notes: string[],
  onUnleashMilady: () => void
): void {
  if (delta === 0) return;
  // The Broken Blade can no longer Lose or Gain HP (Fighters' Guide p.4).
  if (fighter.isBroken) return;
  const def = FIGHTERS[fighter.fighterId];

  // Special case: The Fey Folk (3 separate sprites: [3, 4, 5] HP, no spill!)
  // Official Guide p.6: Sprite 1 (3 HP) & Sprite 2 (4 HP) top space = Partner +1 Power; Sprite 3 (5 HP) top space = Fey Folk +1 Power!
  if (fighter.fighterId === 'the-fey-folk' && fighter.feySprites) {
    const maxes = [3, 4, 5];
    const aliveIdx = fighter.feySprites.findIndex((hp) => hp > 0);
    if (delta < 0 && aliveIdx !== -1) {
      const dmg = -delta;
      const before = fighter.feySprites[aliveIdx];
      const after = Math.max(0, before - dmg);
      fighter.feySprites[aliveIdx] = after;
      if (after === 0 && before > 0) {
        fighter.feySpirits = Math.min(4, (fighter.feySpirits ?? 1) + 1);
        const nextIdx = aliveIdx + 1;
        if (nextIdx === 1) {
          partner.power += 1;
          notes.push(
            `Fey Sprite #1 became a Spirit (${fighter.feySpirits}/4)! Sprite #2 (4 HP) enters — Partner +1 Power!`
          );
        } else if (nextIdx === 2) {
          fighter.power += 1;
          notes.push(
            `Fey Sprite #2 became a Spirit (${fighter.feySpirits}/4)! Sprite #3 (5 HP) enters — Fey Folk +1 Power!`
          );
        } else {
          notes.push(
            `Final Fey Sprite became a Spirit (${fighter.feySpirits}/4 Spirits)!`
          );
        }
      }
    } else if (delta > 0 && aliveIdx !== -1) {
      // Heal ONLY the currently active living sprite (official rule: only active sprite can gain/lose HP)
      const before = fighter.feySprites[aliveIdx];
      const after = Math.min(maxes[aliveIdx], before + delta);
      fighter.feySprites[aliveIdx] = after;
      if (before < maxes[aliveIdx] && after === maxes[aliveIdx]) {
        if (aliveIdx <= 1) {
          partner.power += 1;
          notes.push(`Fey Sprite #${aliveIdx + 1} healed to full HP — Partner +1 Power!`);
        } else {
          fighter.power += 1;
          notes.push(`Fey Sprite #3 healed to full HP — Fey Folk +1 Power!`);
        }
      }
    }
    fighter.hp =
      fighter.feySprites[0] + fighter.feySprites[1] + fighter.feySprites[2];
    return;
  }

  // Already KO'd cannot heal
  if (fighter.hp <= 0 && delta > 0 && fighter.fighterId !== 'maman-brijit') {
    return;
  }

  const icons = fighter.isBear ? {} : def.healthTrackIcons;
  const minFloor = fighter.fighterId === 'maman-brijit' ? -2 : 0;
  const step = delta > 0 ? 1 : -1;
  const stepsTotal = Math.abs(delta);
  const triggeredIcons: string[] = [];

  for (let s = 0; s < stepsTotal; s++) {
    const nextHp = fighter.hp + step;
    if (nextHp > fighter.maxHp || nextHp < minFloor) break;
    fighter.hp = nextHp;

    const icon = icons[nextHp];
    if (icon === 'stop') {
      notes.push(`${def.name} hit a STOP space at ${nextHp} HP!`);
      break;
    } else if (icon) {
      triggeredIcons.push(icon);
    }
  }

  // Maman Brijit Immortal Resurrection: reaching -2 (past both KO spaces!) resurrects to 16 HP +1 Power!
  if (fighter.fighterId === 'maman-brijit' && fighter.hp <= -2) {
    fighter.hp = fighter.maxHp;
    fighter.power += 1;
    notes.push(
      `Maman Brijit overshot both KO spaces and RESURRECTED to ${fighter.maxHp} HP with +1 Power!`
    );
  }

  // Trigger all passed/landed Health Track icons simultaneously after movement!
  for (const icon of triggeredIcons) {
    if (icon === 'power_1') {
      fighter.power += 1;
      notes.push(`${def.name} Health Track triggered: +1 Power!`);
    } else if (icon === 'flip_serpent') {
      fighter.serpentSide = fighter.serpentSide === 'white' ? 'black' : 'white';
      notes.push(
        `Mephisto Health Track (8 HP) flipped Serpent Token to ${fighter.serpentSide.toUpperCase()}!`
      );
    } else if (icon === 'unleash_scheme') {
      notes.push(`Milady Health Track triggered: Unleash a Scheme!`);
      onUnleashMilady();
    }
  }
}

export function resolveNextClash(state: TagTeamState): TagTeamState {
  if (state.phase !== 'fight' || state.winnerIndex !== null) return state;
  if (state.pendingKnowledge) return state;
  if (isFightRoundFinished(state)) return state;

  const next = cloneTagState(state);
  const idx = next.fightTurnIndex;
  const p0 = next.players[0];
  const p1 = next.players[1];

  const slot0 = p0.fightDeck[idx];
  const slot1 = p1.fightDeck[idx];
  if (!slot0 || !slot1) return state;

  slot0.revealedEver = true;
  slot1.revealedEver = true;

  const c0 = ALL_FIGHT_CARDS[slot0.cardId];
  const c1 = ALL_FIGHT_CARDS[slot1.cardId];
  const cards = [c0, c1] as const;
  const slots = [slot0, slot1] as const;

  const aIdx: [0 | 1, 0 | 1] = [
    getFighterIdx(p0, c0.fighterId),
    getFighterIdx(p1, c1.fighterId),
  ];
  const partIdx: [0 | 1, 0 | 1] = [
    aIdx[0] === 0 ? 1 : 0,
    aIdx[1] === 0 ? 1 : 0,
  ];

  p0.activeFighterIndex = aIdx[0];
  p1.activeFighterIndex = aIdx[1];

  const activeF: [FighterRuntimeState, FighterRuntimeState] = [
    p0.fighters[aIdx[0]],
    p1.fighters[aIdx[1]],
  ];
  const partnerF: [FighterRuntimeState, FighterRuntimeState] = [
    p0.fighters[partIdx[0]],
    p1.fighters[partIdx[1]],
  ];

  // Snapshot start-of-turn Power, HP, Spirits, Golem Token shield, Reanimation flags
  const startPower: [number, number] = [activeF[0].power, activeF[1].power];
  const startPartnerPower: [number, number] = [
    partnerF[0].power,
    partnerF[1].power,
  ];
  const startSpirits: [number, number] = [
    activeF[0].feySpirits ?? 0,
    activeF[1].feySpirits ?? 0,
  ];
  const hadGolemAtStart: [[boolean, boolean], [boolean, boolean]] = [
    [Boolean(p0.fighters[0].hasGolemToken), Boolean(p0.fighters[1].hasGolemToken)],
    [Boolean(p1.fighters[0].hasGolemToken), Boolean(p1.fighters[1].hasGolemToken)],
  ];
  const timesToApply: [number, number] = [
    p0.doubleNextTurn ? 2 : 1,
    p1.doubleNextTurn ? 2 : 1,
  ];
  p0.doubleNextTurn = false;
  p1.doubleNextTurn = false;

  const preHp: [[number, number], [number, number]] = [
    [p0.fighters[0].hp, p0.fighters[1].hp],
    [p1.fighters[0].hp, p1.fighters[1].hp],
  ];
  const prePower: [[number, number], [number, number]] = [
    [p0.fighters[0].power, p0.fighters[1].power],
    [p1.fighters[0].power, p1.fighters[1].power],
  ];

  // --- Arthur's Legacy start-of-turn snapshots ---
  const brokenAtStart: [boolean, boolean] = [
    Boolean(activeF[0].isBroken),
    Boolean(activeF[1].isBroken),
  ];
  const startScales: [[number, number], [number, number]] = [
    [p0.fighters[0].scales ?? 0, p0.fighters[1].scales ?? 0],
    [p1.fighters[0].scales ?? 0, p1.fighters[1].scales ?? 0],
  ];
  const scalesLeft = structuredClone(startScales);
  const scaleGain: [[number, number], [number, number]] = [[0, 0], [0, 0]];
  const discardScales: [[boolean, boolean], [boolean, boolean]] = [[false, false], [false, false]];
  const maskDown: [[number, number], [number, number]] = [[0, 0], [0, 0]];
  const sapRegen: [[boolean, boolean], [boolean, boolean]] = [[false, false], [false, false]];
  const knowledgeGain: [number, number] = [0, 0];
  const hpLossIgnored = new Set<FighterRuntimeState>();
  const applyHpTurn = (
    f: FighterRuntimeState,
    partner: FighterRuntimeState,
    delta: number,
    n: string[],
    onUnleash: () => void
  ) => {
    if (delta < 0 && hpLossIgnored.has(f)) return;
    applyHpChangeWithTrack(f, partner, delta, n, onUnleash);
  };
  const fighterIdxOf = (side: 0 | 1, f: FighterRuntimeState): 0 | 1 =>
    next.players[side].fighters[0] === f ? 0 : 1;
  // Merlin's Trees: the Actions under his markers are known at the start of the turn.
  const treeActs: [TreeAction[], TreeAction[]] = [[], []];
  for (const side of [0, 1] as const) {
    const f = activeF[side];
    if (f.fighterId !== 'merlin') continue;
    const cid = cards[side].id;
    const activates =
      cid === 'merlin_master' ||
      (cid === 'merlin_word_tongue' && startPower[side] >= 1) ||
      (cid === 'merlin_standing_stones' && startPartnerPower[side] >= 1);
    if (activates) {
      treeActs[side] = (f.treeMarkers ?? []).flatMap((id) => TREE_NODES[id]?.actions ?? []);
    }
  }
  const treeHas = (side: 0 | 1, kind: TreeAction['kind']) =>
    treeActs[side].some((a) => a.kind === kind);

  const notes: string[] = [];
  const steps: ClashStep[] = [];
  let stepCounter = 0;
  const pushStep = (step: Omit<ClashStep, 'id'>) => {
    stepCounter += 1;
    steps.push({
      id: `r${next.round}_t${idx + 1}_s${stepCounter}`,
      ...step,
    });
  };

  // Step 0: Simultaneous card reveal
  pushStep({
    kind: 'reveal',
    actorSide: 'both',
    targetSide: 'both',
    badge: `TURN #${idx + 1}`,
    label: `${FIGHTERS[c0.fighterId].name} reveals ${c0.name} vs ${FIGHTERS[c1.fighterId].name}’s ${c1.name}!`,
    durationMs: 780,
  });

  if (timesToApply[0] === 2) {
    const msg = `${p0.name}’s Reanimation doubles ${c0.name}!`;
    notes.push(msg);
    pushStep({
      kind: 'special',
      actorSide: 0,
      targetSide: 0,
      actorFighterId: c0.fighterId,
      targetFighterId: c0.fighterId,
      badge: '×2 DOUBLE!',
      label: msg,
    });
  }
  if (timesToApply[1] === 2) {
    const msg = `${p1.name}’s Reanimation doubles ${c1.name}!`;
    notes.push(msg);
    pushStep({
      kind: 'special',
      actorSide: 1,
      targetSide: 1,
      actorFighterId: c1.fighterId,
      targetFighterId: c1.fighterId,
      badge: '×2 DOUBLE!',
      label: msg,
    });
  }

  // Step 1: Check Cancel cards (The Black Rooster / Entanglement)
  const cancelled: [boolean, boolean] = [false, false];
  const c0Cancels = cardIsCancel(c0.id) || treeHas(0, 'cancel');
  const c1Cancels = cardIsCancel(c1.id) || treeHas(1, 'cancel');
  if (c0Cancels) {
    cancelled[1] = true;
    const msg = `${FIGHTERS[c0.fighterId].name}’s ${c0.name} CANCELLED ${c1.name}!`;
    notes.push(msg);
    pushStep({
      kind: 'cancel',
      actorSide: 0,
      targetSide: 1,
      actorFighterId: c0.fighterId,
      targetFighterId: c1.fighterId,
      badge: 'CANCELLED!',
      label: msg,
    });
  }
  if (c1Cancels) {
    cancelled[0] = true;
    const msg = `${FIGHTERS[c1.fighterId].name}’s ${c1.name} CANCELLED ${c0.name}!`;
    notes.push(msg);
    pushStep({
      kind: 'cancel',
      actorSide: 1,
      targetSide: 0,
      actorFighterId: c1.fighterId,
      targetFighterId: c0.fighterId,
      badge: 'CANCELLED!',
      label: msg,
    });
  }

  // Track Fey Folk instant KO condition (All Legends Must Pass at 4 Spirits at start of turn)
  const feyKoTriggered: [boolean, boolean] = [false, false];

  // Accumulators
  const directDmg: [[number, number], [number, number]] = [
    [0, 0],
    [0, 0],
  ];
  const healAmt: [[number, number], [number, number]] = [
    [0, 0],
    [0, 0],
  ];
  const powerDelta: [[number, number], [number, number]] = [
    [0, 0],
    [0, 0],
  ];
  const ching20Override: [boolean, boolean] = [false, false]; // drops opp team to 1 HP!
  const attacks: PendingAttack[] = [];
  // Block kinds: plain Block, Deflect (back onto the opposing Active Fighter), or Excalibur's
  // Broken Unstable Aura (Deflect onto your own Partner).
  const blockKind: ('block' | 'deflect' | 'deflect_partner' | null)[] = [null, null];
  for (const side of [0, 1] as const) {
    if (cancelled[side]) continue;
    const cid = cards[side].id;
    if (cid === 'exc_unstable_aura' && brokenAtStart[side]) blockKind[side] = 'deflect_partner';
    else if (cid === 'exc_enchanted_scabbard' || treeHas(side, 'deflect')) blockKind[side] = 'deflect';
    else if (cardIsBlock(cid, slots[side].flipped) || treeHas(side, 'block')) blockKind[side] = 'block';
  }
  const hasBlock: [boolean, boolean] = [blockKind[0] !== null, blockKind[1] !== null];

  // Morgan's Deadly Diversion: if its Attack is not Blocked, the Opponent's card is Cancelled.
  for (const side of [0, 1] as const) {
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    if (cancelled[side] || cancelled[opp] || cards[side].id !== 'morgan_deadly_diversion') continue;
    if (hasBlock[opp]) continue;
    cancelled[opp] = true;
    const msg = `Deadly Diversion got through: ${cards[opp].name} is CANCELLED!`;
    notes.push(msg);
    pushStep({
      kind: 'cancel',
      actorSide: side,
      targetSide: opp,
      actorFighterId: activeF[side].fighterId,
      targetFighterId: activeF[opp].fighterId,
      badge: 'CANCELLED!',
      label: msg,
    });
  }

  // Perceval's Knight Errant count (Quest for the Holy Grail counts 2, or 4 when doubled; 1 if Cancelled).
  for (const side of [0, 1] as const) {
    if (cards[side].fighterId !== 'perceval') continue;
    slots[side].percevalValue =
      cards[side].id === 'perceval_holy_grail' && !cancelled[side] ? 2 * timesToApply[side] : 1;
  }
  const percevalCount: [number, number] = [
    percevalCardsPlayed(p0, idx),
    percevalCardsPlayed(p1, idx),
  ];
  const attackBonus = (atk: PendingAttack): number => {
    const f = atk.attackerFighter;
    if (f.fighterId === 'perceval') return percevalCount[atk.attackerSide];
    if (f.fighterId === 'the-green-knight' && !atk.deferredGk) {
      return greenKnightTempPower(preHp[atk.attackerSide][fighterIdxOf(atk.attackerSide, f)]);
    }
    return 0;
  };

  // Helper to advance Joan's 4-step Divine Voice loop
  const gainDivineVoice = (side: 0 | 1) => {
    const joan = activeF[side];
    const nextStep = ((joan.divineVoice ?? 0) + 1) % 4;
    joan.divineVoice = nextStep;
    if (nextStep === 1) {
      powerDelta[side][aIdx[side]] += 1;
      notes.push(`Joan’s Divine Voice (Step 1): Joan gains +1 Power!`);
    } else if (nextStep === 3) {
      powerDelta[side][partIdx[side]] += 1;
      notes.push(`Joan’s Divine Voice (Step 3): Partner gains +1 Power!`);
    } else {
      notes.push(`Joan advances Divine Voice (Step ${nextStep === 0 ? 4 : nextStep}).`);
    }
  };

  // Helper to place Aflame! token from Shango's supply
  // Official Guide p.4: If target has 0 Aflame!, return all Aflame! tokens from target's Partner back to Shango first!
  const applyAflame = (shangoSide: 0 | 1, targetSide: 0 | 1, targetFIdx: 0 | 1) => {
    const shangoPlayer = next.players[shangoSide];
    const tgt = next.players[targetSide].fighters[targetFIdx];
    const tgtPartner = next.players[targetSide].fighters[targetFIdx === 0 ? 1 : 0];
    if (tgt.aflameTokens === 0 && tgtPartner.aflameTokens > 0) {
      shangoPlayer.shangoSupplyAflame += tgtPartner.aflameTokens;
      notes.push(
        `Shango extinguished ${tgtPartner.aflameTokens} Aflame! token(s) on ${FIGHTERS[tgtPartner.fighterId].name} to ignite ${FIGHTERS[tgt.fighterId].name}!`
      );
      tgtPartner.aflameTokens = 0;
    }
    if (shangoPlayer.shangoSupplyAflame > 0) {
      shangoPlayer.shangoSupplyAflame -= 1;
      tgt.aflameTokens += 1;
      notes.push(
        `Shango placed an Aflame! token on ${FIGHTERS[tgt.fighterId].name} (${tgt.aflameTokens}/5)!`
      );
    }
  };

  // Poison tokens unleashed by Milady resolve AFTER all other HP changes (Official Guide p.9!)
  const pendingPoisons: [number, number] = [0, 0];
  const postStep6Schemes: [number, number] = [0, 0];

  // Helper for Milady Plant & Unleash Scheme
  const plantScheme = (side: 0 | 1) => {
    const milady = next.players[side].fighters.find(
      (f) => f.fighterId === 'milady'
    );
    if (!milady || !milady.schemeBag || !milady.plantedSchemes) return;
    if (milady.schemeBag.length > 0) {
      const drawn = milady.schemeBag.shift()!;
      milady.plantedSchemes.push(drawn);
      notes.push(
        `Milady planted a secret Scheme (${milady.plantedSchemes.length} planted).`
      );
    }
  };

  const unleashScheme = (side: 0 | 1, depth = 0, attackSink: PendingAttack[] = attacks) => {
    if (depth > 5) return;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const miladyIdx = getFighterIdx(next.players[side], 'milady');
    const milady = next.players[side].fighters[miladyIdx];
    const mPartnerIdx: 0 | 1 = miladyIdx === 0 ? 1 : 0;
    if (!milady.plantedSchemes || milady.plantedSchemes.length === 0) {
      notes.push(`Milady had no planted Schemes to unleash!`);
      return;
    }
    const scheme: SchemeKind = milady.plantedSchemes.pop()!;
    notes.push(`Milady UNLEASHED Scheme: ${SCHEME_LABELS[scheme]}!`);

    switch (scheme) {
      case 'attack_both':
        attackSink.push(
          {
            attackerSide: side,
            attackerFighter: milady,
            targetSide: opp,
            targetFIdx: aIdx[opp],
            power: milady.power,
            sourceCardId: 'scheme',
          },
          {
            attackerSide: side,
            attackerFighter: milady,
            targetSide: opp,
            targetFIdx: partIdx[opp],
            power: milady.power,
            sourceCardId: 'scheme',
          }
        );
        break;
      case 'partner_power_unleash':
        powerDelta[side][mPartnerIdx] += 1;
        unleashScheme(side, depth + 1, attackSink);
        break;
      case 'partner_heal_6':
        healAmt[side][mPartnerIdx] += 6;
        break;
      case 'self_power_2':
        powerDelta[side][miladyIdx] += 2;
        break;
      case 'partner_power_2':
        powerDelta[side][mPartnerIdx] += 2;
        break;
      case 'poison_halve':
        // Official Guide p.9: Poison resolves AFTER all other HP changes, rounded down (cannot KO at 1 HP!)
        pendingPoisons[side] += 1;
        break;
      case 'direct_4':
        // Official Guide p.9: ALL 4 Fighters take 1 Direct Damage!
        directDmg[0][0] += 1;
        directDmg[0][1] += 1;
        directDmg[1][0] += 1;
        directDmg[1][1] += 1;
        notes.push(`Milady’s Scheme dealt 1 Direct Damage to ALL 4 Fighters!`);
        break;
      case 'both_power_1':
        powerDelta[side][0] += 1;
        powerDelta[side][1] += 1;
        break;
      case 'attack_unleash':
        attackSink.push({
          attackerSide: side,
          attackerFighter: milady,
          targetSide: opp,
          targetFIdx: aIdx[opp],
          power: milady.power,
          sourceCardId: 'scheme',
        });
        unleashScheme(side, depth + 1, attackSink);
        break;
    }
  };

  // Step 2: Gather main non-conditional & primary Attack / Effect declarations for both sides
  const evaluatePrimarySide = (side: 0 | 1) => {
    if (cancelled[side]) return;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const card = cards[side];
    const slot = slots[side];
    const myF = activeF[side];
    const myP = partnerF[side];
    const oppF = activeF[opp];
    const myAi = aIdx[side];
    const myPi = partIdx[side];
    const oppAi = aIdx[opp];
    const oppPi = partIdx[opp];
    const myStartPwr = startPower[side];
    const myPartStartPwr = startPartnerPower[side];

    for (let rep = 0; rep < timesToApply[side]; rep++) {
      switch (card.id) {
        // === BODVAR ===
        case 'bodvar_enrage':
          if (myF.isBear) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else {
            myF.rage = (myF.rage ?? 0) + 1;
            notes.push(`Bödvar gained +1 Rage (${myF.rage}/8).`);
          }
          break;
        case 'bodvar_berserk':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          if (myF.isBear) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppPi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          }
          break;
        case 'bodvar_blood_ties':
          if (myF.isBear) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else {
            healAmt[side][myPi] += 2;
            notes.push(`Blood Ties heals Partner for 2 HP.`);
          }
          break;
        case 'bodvar_spirit_trance':
          powerDelta[side][myAi] += 2;
          notes.push(`Bödvar’s Spirit Trance: +2 Power!`);
          break;

        // === CHING SHIH ===
        case 'ching_terror': {
          const ships = myF.ships ?? 0;
          if (ships <= 7) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else if (ships <= 15) {
            healAmt[side][myAi] += 2;
            notes.push(`Terror of the Seas (8–15 Ships): Ching Shih heals 2 HP.`);
          } else if (ships >= 20) {
            ching20Override[opp] = true;
            myF.ships = 0;
            notes.push(
              `20 SHIPS! Terror of the Seas devastates BOTH Opponents down to 1 HP!`
            );
          }
          // THEN Gain 1 Ship
          myF.ships = Math.min(20, (myF.ships ?? 0) + 1);
          notes.push(`Ching Shih gained +1 Ship (${myF.ships}/20).`);
          break;
        }
        case 'ching_gunpowder_wine': {
          const ships = myF.ships ?? 0;
          healAmt[side][myAi] += 3;
          if (ships >= 8 && ships <= 15) {
            healAmt[side][myPi] += 3;
            notes.push(`Gunpowder Wine heals Ching Shih & Partner for 3 HP!`);
          } else {
            notes.push(`Gunpowder Wine heals Ching Shih for 3 HP.`);
          }
          break;
        }
        case 'ching_join_fleet':
          myF.ships = Math.min(20, (myF.ships ?? 0) + 2);
          notes.push(`Join the Fleet!: +2 Ships (${myF.ships}/20).`);
          break;
        case 'ching_outmaneuvered':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          myF.ships = Math.min(20, (myF.ships ?? 0) + 1);
          notes.push(`Outmaneuvered: +1 Ship (${myF.ships}/20).`);
          break;
        case 'ching_raiding_party':
          if ((myF.ships ?? 0) <= 7) {
            powerDelta[side][myPi] += 1;
            notes.push(`Raiding Party (0–7 Ships): Partner gains +1 Power!`);
          }
          break;
        case 'ching_revenge': {
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          const ships = myF.ships ?? 0;
          if (ships >= 8 && ships <= 15) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myP,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myPartStartPwr,
              sourceCardId: card.id,
            });
            notes.push(`Red Flag Fleet (8–15 Ships): Partner joins the Attack!`);
          }
          break;
        }

        // === JOAN ===
        case 'joan_dieu':
          gainDivineVoice(side);
          break;
        case 'joan_divine_vision':
          healAmt[side][myAi] += 2;
          healAmt[side][myPi] += 2;
          notes.push(`Divine Vision: Joan and Partner each heal 2 HP.`);
          break;
        case 'joan_hand_righteous':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          gainDivineVoice(side);
          break;
        case 'joan_sword_michael':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;

        // === MAMAN BRIJIT ===
        case 'brijit_chili_rum':
          directDmg[side][myAi] += 1;
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;
        case 'brijit_sacrifice':
          directDmg[side][myPi] += 1;
          healAmt[side][myAi] += 4;
          notes.push(`Sacrifice of Love: Partner takes 1 Direct Dmg; Maman Brijit heals 4 HP.`);
          break;
        case 'brijit_soul_embrace':
          directDmg[side][myPi] += 1;
          powerDelta[side][myAi] += 1;
          notes.push(`Soul Embrace: Partner takes 1 Direct Dmg; Maman Brijit gains +1 Power.`);
          break;

        // === MEPHISTO ===
        case 'mephisto_twin_serpents':
          if (myF.serpentSide === 'black') {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else {
            powerDelta[side][myAi] += 1;
            notes.push(`Twin Serpents (White): Mephisto gains +1 Power.`);
          }
          break;
        case 'mephisto_fury_damned':
          if (cards[opp].isStartingCard) {
            directDmg[opp][oppAi] += 4;
            notes.push(`Fury of the Damned caught Opponent’s Starting Card for 4 Direct Dmg!`);
          }
          break;
        case 'mephisto_serpent_pit':
          if (myF.serpentSide === 'black') {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else {
            directDmg[side][myAi] += 1;
            notes.push(`Serpent of the Pit (White): Mephisto takes 1 Direct Dmg.`);
          }
          break;
        case 'mephisto_serpent_void': {
          const h = myF.serpentSide === 'white' ? 3 : 1;
          healAmt[side][myAi] += h;
          notes.push(`Serpent of the Void (${myF.serpentSide}): Mephisto heals ${h} HP.`);
          break;
        }

        // === MILADY ===
        case 'milady_dressed':
          plantScheme(side);
          break;
        case 'milady_checkmate':
          unleashScheme(side);
          break;
        case 'milady_friends_close':
          healAmt[side][myPi] += myStartPwr;
          notes.push(`I Keep My Friends Close: Partner heals ${myStartPwr} HP.`);
          break;
        case 'milady_licking_wounds':
          healAmt[side][myAi] += 2;
          break;
        case 'milady_stronger':
        case 'milady_stab_smile':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;

        // === MORDRED ===
        case 'mordred_dark_power':
          if (myStartPwr >= 8) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          }
          powerDelta[side][myAi] += 1;
          notes.push(`Mordred’s Dark Power: +1 Power.`);
          break;

        // === SHANGO ===
        case 'shango_aflame':
          applyAflame(side, opp, oppAi);
          break;
        case 'shango_breath_fire':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr + oppF.aflameTokens,
            sourceCardId: card.id,
          });
          break;
        case 'shango_cauterize':
          healAmt[side][myPi] += 3;
          notes.push(`Cauterize heals Shango’s Partner for 3 HP.`);
          break;
        case 'shango_lightning_strike':
          attacks.push(
            {
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr + oppF.aflameTokens,
              sourceCardId: card.id,
            },
            {
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppPi,
              power: myStartPwr + partnerF[opp].aflameTokens,
              sourceCardId: card.id,
            },
            {
              attackerSide: side,
              attackerFighter: myF,
              targetSide: side,
              targetFIdx: myPi,
              power: myStartPwr + myP.aflameTokens,
              sourceCardId: card.id,
            }
          );
          notes.push(`Lightning Strike hits ALL other Fighters (including Partner)!`);
          break;
        case 'shango_thunder_stone': {
          const xfer = Math.min(1, startPartnerPower[side]);
          if (xfer > 0) {
            powerDelta[side][myPi] -= xfer;
            powerDelta[side][myAi] += xfer;
            notes.push(`Thunder Stone transferred 1 Power from Partner to Shango.`);
          }
          break;
        }

        // === THE FEY FOLK ===
        case 'fey_legends':
          if (startSpirits[side] >= 4) {
            feyKoTriggered[side] = true;
            notes.push(`All Legends Must Pass: All 4 Fey Folk are Spirits — KO!`);
          }
          break;
        case 'fey_fairy_ring': {
          const h = 2 * startSpirits[side];
          healAmt[side][myPi] += h;
          notes.push(`Fairy Ring heals Partner for ${h} HP (${startSpirits[side]} Spirits).`);
          break;
        }
        case 'fey_spirit_storm':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr + startSpirits[side],
            sourceCardId: card.id,
          });
          break;
        case 'fey_leshi':
          if (slot.flipped) {
            powerDelta[side][myAi] += 1;
            powerDelta[side][myPi] += 1;
            notes.push(`Summoned Leshi: Fey Folk and Partner each gain +1 Power!`);
          }
          break;
        case 'fey_redcap':
          if (slot.flipped) {
            attacks.push(
              {
                attackerSide: side,
                attackerFighter: myF,
                targetSide: opp,
                targetFIdx: oppAi,
                power: myStartPwr,
                sourceCardId: card.id,
              },
              {
                attackerSide: side,
                attackerFighter: myP,
                targetSide: opp,
                targetFIdx: oppAi,
                power: myPartStartPwr,
                sourceCardId: card.id,
              }
            );
            notes.push(`Summoned Redcap: Fey Folk AND Partner Attack!`);
          }
          break;
        case 'fey_green_man':
          if (slot.flipped) {
            healAmt[side][myAi] += 3;
            healAmt[side][myPi] += 3;
            notes.push(`Summoned Green Man: Fey Folk and Partner heal 3 HP!`);
          }
          break;

        // === THE GOLEM ===
        case 'golem_protect':
          if (myP.hasGolemToken) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else {
            myF.hasGolemToken = false;
            myP.hasGolemToken = true;
            directDmg[side][myAi] += 3;
            notes.push(
              `Protect the Innocent: Golem gives Presence token to Partner and takes 3 Direct Dmg.`
            );
          }
          break;
        case 'golem_fist_clay':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;
        case 'golem_heal_wounded':
          healAmt[side][myPi] += 1;
          notes.push(`Heal the Wounded: Partner heals 1 HP.`);
          break;
        case 'golem_reanimation':
          next.players[side].doubleNextTurn = true;
          notes.push(`Reanimation: Next turn’s card will trigger TWICE!`);
          break;
        case 'golem_self_sacrifice': {
          const xfer = Math.min(1, myStartPwr);
          if (xfer > 0) {
            powerDelta[side][myAi] -= xfer;
            powerDelta[side][myPi] += xfer;
            notes.push(`Self Sacrifice transferred 1 Power to Partner.`);
          }
          break;
        }

        // === THE WILD BUNCH ===
        case 'wild_corrupted_lawman': {
          const holder = findSheriffHolder(next);
          if (holder && holder.side === side && holder.fIdx === myAi) {
            giveSheriffToken(next, opp, oppAi);
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
            notes.push(`Corrupted Lawman passed Sheriff token to Opponent & Attacked!`);
          } else if (holder && holder.side === opp) {
            powerDelta[opp][holder.fIdx] += 1;
            giveSheriffToken(next, side, myAi);
            powerDelta[side][myAi] += 1;
            notes.push(`Corrupted Lawman reclaimed Sheriff token (+1 Power to both)!`);
          }
          break;
        }
        case 'wild_hideout':
          healAmt[side][myAi] += 1;
          healAmt[side][myPi] += 1;
          notes.push(`Back to the Hideout: Wild Bunch & Partner heal 1 HP.`);
          break;
        case 'wild_keys_armory': {
          const holder = findSheriffHolder(next);
          if (holder) {
            powerDelta[holder.side][holder.fIdx] += 2;
            const holderName = FIGHTERS[next.players[holder.side].fighters[holder.fIdx].fighterId].name;
            // Card text: "THEN give the token to your Opponent" — always the Wild Bunch's Opponent.
            giveSheriffToken(next, opp, oppAi);
            notes.push(
              `Keys to the Armory: ${holderName} (Sheriff) gains +2 Power! Sheriff token passed to ${FIGHTERS[activeF[opp].fighterId].name}.`
            );
          } else {
            giveSheriffToken(next, opp, oppAi);
          }
          break;
        }
        case 'wild_outlaw_doc':
          healAmt[side][myPi] += 3;
          notes.push(`Outlaw Doc heals Partner for 3 HP.`);
          break;
        case 'wild_gatling':
          if (myF.hasSheriffToken) {
            attacks.push(
              {
                attackerSide: side,
                attackerFighter: myF,
                targetSide: opp,
                targetFIdx: oppAi,
                power: myStartPwr,
                sourceCardId: card.id,
              },
              {
                attackerSide: side,
                attackerFighter: myF,
                targetSide: opp,
                targetFIdx: oppPi,
                power: myStartPwr,
                sourceCardId: card.id,
              }
            );
          } else {
            notes.push(`Gatling Gun misfired (Wild Bunch does not hold Sheriff token).`);
          }
          break;
        case 'wild_aint_talk':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppPi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;

        // === WONG FEI-HUNG ===
        case 'wong_harder_fall':
          if (oppF.concentrationTokens > 0) {
            oppF.concentrationTokens -= 1;
            next.players[side].wongSupplyConcentration += 1;
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: startPower[opp],
              sourceCardId: card.id,
            });
            notes.push(
              `...The Harder They Fall used Opponent’s own Power (${startPower[opp]})!`
            );
          } else if (next.players[side].wongSupplyConcentration > 0) {
            next.players[side].wongSupplyConcentration -= 1;
            oppF.concentrationTokens += 1;
            notes.push(`Wong placed a Concentration token on ${FIGHTERS[oppF.fighterId].name}.`);
          }
          break;
        case 'wong_chi_focus':
          powerDelta[side][myAi] += 1;
          healAmt[side][myPi] += 2;
          notes.push(`Chi Focus: Wong +1 Power, Partner heals 2 HP.`);
          break;
        case 'wong_ging_bridge': {
          const xfer = Math.min(2, myStartPwr);
          if (xfer > 0) {
            powerDelta[side][myAi] -= xfer;
            powerDelta[side][myPi] += xfer;
            notes.push(`Ging Bridge transferred ${xfer} Power to Partner.`);
          }
          break;
        }
        case 'wong_tiger_fist':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;

        // === ARTHUR'S LEGACY: EXCALIBUR ===
        case 'exc_sword_destiny':
          if (myStartPwr >= 1) {
            powerDelta[side][myAi] -= 1;
            powerDelta[side][myPi] += 1;
            notes.push(`Sword of Destiny transfers 1 Power to Partner.`);
          } else {
            powerDelta[side][myAi] += 1;
            notes.push(`Sword of Destiny: no Power to Transfer, so Excalibur gains 1 Power.`);
          }
          if (brokenAtStart[side]) {
            directDmg[side][myPi] += 3;
            notes.push(`When Broken: Partner also takes 3 Direct Damage.`);
          }
          break;
        case 'exc_enchanted_scabbard':
        case 'exc_steel_on_steel':
          if (brokenAtStart[side]) {
            directDmg[side][myPi] += 2;
            notes.push(`When Broken: Partner also takes 2 Direct Damage.`);
          }
          break;
        case 'exc_pendragons_wrath':
          attacks.push({
            attackerSide: side,
            attackerFighter: myP,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myPartStartPwr,
            sourceCardId: card.id,
          });
          notes.push(`Pendragon’s Wrath: Partner Attacks!`);
          if (brokenAtStart[side]) {
            directDmg[side][myPi] += 2;
            notes.push(`When Broken: Partner also takes 2 Direct Damage.`);
          }
          break;
        case 'exc_unleashed':
          directDmg[side][myPi] += 2;
          notes.push(`Unleashed!: Partner takes 2 Direct Damage.`);
          if (brokenAtStart[side]) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myP,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myPartStartPwr,
              sourceCardId: card.id,
              unblockable: true,
            });
            notes.push(`When Broken: Partner also performs an Unblockable Attack!`);
          }
          break;
        case 'exc_unstable_aura':
          healAmt[side][myPi] += 3;
          notes.push(`Unstable Aura: Partner Heals 3 HP.`);
          break;
        case 'exc_what_should_not':
          healAmt[side][myAi] += 1;
          if (brokenAtStart[side]) {
            directDmg[side][myPi] += 2;
            directDmg[opp][oppAi] += 2;
            directDmg[opp][oppPi] += 2;
            notes.push(`When Broken: All other Fighters take 2 Direct Damage!`);
          }
          break;

        // === ARTHUR'S LEGACY: MERLIN ===
        case 'merlin_master':
          knowledgeGain[side] += 1;
          break;
        case 'merlin_dark_ritual':
          directDmg[side][myAi] += 1;
          powerDelta[side][myAi] += 1;
          notes.push(`Dark Ritual: Merlin takes 1 Direct Damage and gains 1 Power.`);
          break;
        case 'merlin_student':
          if (myStartPwr + powerDelta[side][myAi] >= 1) {
            powerDelta[side][myAi] -= 1;
            knowledgeGain[side] += 1;
            notes.push(`Student of the Ancient Knowledge: Merlin loses 1 Power and gains 1 Ancient Knowledge.`);
          } else {
            notes.push(`Student of the Ancient Knowledge failed: Merlin has no Power to lose.`);
          }
          break;
        case 'merlin_standing_stones':
          if (startPartnerPower[side] >= 1) {
            if (rep === 0) powerDelta[side][myPi] -= 1;
          } else if (rep === 0) {
            notes.push(`The Standing Stones failed: Partner has no Power to lose.`);
          }
          break;
        case 'merlin_word_tongue':
          if (myStartPwr >= 1) {
            if (rep === 0) powerDelta[side][myAi] -= 1;
          } else if (rep === 0) {
            notes.push(`Word in the Forgotten Tongue failed: Merlin has no Power to lose.`);
          }
          break;

        // === ARTHUR'S LEGACY: MORGAN ===
        case 'morgan_eyes_see_all':
          if (cards[opp].isStartingCard) {
            powerDelta[side][myAi] += 1;
            notes.push(`My Eyes See All: Opponent played their Starting card, Morgan gains 1 Power.`);
          }
          break;
        case 'morgan_deadly_diversion':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;

        // === ARTHUR'S LEGACY: PERCEVAL ===
        case 'perceval_questing_knight':
        case 'perceval_bleeding_lance':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;
        case 'perceval_coup_de_grace': {
          const deck = next.players[side].fightDeck;
          const partnerId = myP.fighterId;
          const prevOk =
            idx >= 2 &&
            ALL_FIGHT_CARDS[deck[idx - 1]?.cardId]?.fighterId === partnerId &&
            ALL_FIGHT_CARDS[deck[idx - 2]?.cardId]?.fighterId === partnerId;
          if (prevOk) {
            const oppPlayer = next.players[opp];
            const hpA = oppPlayer.fighters[oppAi].isBroken ? Infinity : preHp[opp][oppAi];
            const hpP = oppPlayer.fighters[oppPi].isBroken ? Infinity : preHp[opp][oppPi];
            const tgt = hpP < hpA ? oppPi : oppAi;
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: tgt,
              power: myStartPwr,
              sourceCardId: card.id,
            });
            if (rep === 0) {
              notes.push(
                `Coup de Grâce: Perceval Attacks the Opponent with the lowest HP (${FIGHTERS[oppPlayer.fighters[tgt].fighterId].name}).`
              );
            }
          } else if (rep === 0) {
            notes.push(`Coup de Grâce: the 2 previous cards were not all Partner cards — no Attack.`);
          }
          break;
        }
        case 'perceval_quest_begins': {
          const firstThisRound = percevalCardsPlayed(next.players[side], idx - 1) === 0;
          if (firstThisRound) {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else {
            healAmt[side][myAi] += 2;
            notes.push(`The Quest Begins (not the first Perceval card): Perceval Heals 2 HP.`);
          }
          break;
        }
        case 'perceval_vision_grail':
          powerDelta[0][0] += 1;
          powerDelta[0][1] += 1;
          powerDelta[1][0] += 1;
          powerDelta[1][1] += 1;
          notes.push(`Vision of the Grail: All Fighters gain 1 Power.`);
          break;

        // === ARTHUR'S LEGACY: THE DRAGON ===
        case 'dragon_hide_iron':
          scaleGain[side][myAi] += 1;
          notes.push(`Hide of Iron: The Dragon gains 1 Scale.`);
          break;
        case 'dragon_dragonfire':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr + startScales[side][myAi],
            sourceCardId: card.id,
          });
          discardScales[side][myAi] = true;
          if (rep === 0) notes.push(`Dragonfire: +${startScales[side][myAi]} Attack Power from Scales, THEN all Scales are discarded.`);
          break;
        case 'dragon_soul_wyrm':
          if (startScales[side][myAi] === 0) {
            powerDelta[side][myAi] += 1;
            notes.push(`Soul of the Wyrm (0 Scales): The Dragon gains 1 Power.`);
          } else {
            powerDelta[side][myPi] += 1;
            notes.push(`Soul of the Wyrm (${startScales[side][myAi]} Scales): Partner gains 1 Power.`);
          }
          break;
        case 'dragon_tail_slash':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;
        case 'dragon_under_wing':
          if (startScales[side][myAi] > 0) {
            healAmt[side][myPi] += startScales[side][myAi];
            notes.push(`Under my Wing: Partner Heals ${startScales[side][myAi]} HP.`);
          }
          break;

        // === ARTHUR'S LEGACY: THE GREEN KNIGHT ===
        case 'gk_greenwood_sap':
          hpLossIgnored.add(myF);
          maskDown[side][myAi] += 1;
          sapRegen[side][myAi] = true;
          notes.push(`The Greenwood Sap: The Green Knight ignores all HP loss this turn.`);
          break;
        case 'gk_donning_mask':
          maskDown[side][myAi] += 1;
          powerDelta[side][myAi] += 1;
          powerDelta[side][myPi] += 1;
          notes.push(`Donning the Greenwood Mask: The Green Knight and Partner gain 1 Power.`);
          break;
        case 'gk_might_greenwood':
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
          });
          break;
        case 'gk_mighty_battleaxe':
          directDmg[side][myAi] += 2;
          attacks.push({
            attackerSide: side,
            attackerFighter: myF,
            targetSide: opp,
            targetFIdx: oppAi,
            power: myStartPwr,
            sourceCardId: card.id,
            deferredGk: true,
          });
          notes.push(`The Mighty Battleaxe: The Green Knight takes 2 Direct Damage, then Attacks from his new space.`);
          break;

        default:
          break;
      }

      // Merlin's Trees: perform every Action under a Special marker as if printed on this card.
      if (treeActs[side].length > 0) {
        for (const a of treeActs[side]) {
          if (a.kind === 'heal') {
            healAmt[side][a.target === 'self' ? myAi : myPi] += a.amount;
          } else if (a.kind === 'attack') {
            attacks.push({
              attackerSide: side,
              attackerFighter: myF,
              targetSide: opp,
              targetFIdx: a.target === 'opp' ? oppAi : oppPi,
              power: myStartPwr,
              sourceCardId: card.id,
            });
          } else if (a.kind === 'partnerAttack') {
            attacks.push({
              attackerSide: side,
              attackerFighter: myP,
              targetSide: opp,
              targetFIdx: oppAi,
              power: myPartStartPwr,
              sourceCardId: card.id,
            });
          } else if (a.kind === 'direct') {
            directDmg[opp][a.target === 'opp' ? oppAi : oppPi] += a.amount;
          }
        }
        if (rep === 0) {
          const marked = (myF.treeMarkers ?? [])
            .map((id) => TREE_NODES[id])
            .filter((n) => n && n.actions.length > 0)
            .map((n) => n.actions.map(describeAct).join(' + '));
          notes.push(
            marked.length
              ? `Merlin Activates the Trees: ${marked.join('; ')}.`
              : `Merlin Activates the Trees, but no marker is on an Action yet.`
          );
        }
      }
    }
  };

  // Helper that runs a side's primary effects and converts every resulting delta/note into animated ClashSteps
  const runPrimarySideWithSteps = (side: 0 | 1) => {
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const notesStart = notes.length;
    const snapD = structuredClone(directDmg);
    const snapH = structuredClone(healAmt);
    const snapP = structuredClone(powerDelta);
    const snapAtkCount = attacks.length;

    evaluatePrimarySide(side);

    const addedNotes = notes.slice(notesStart);
    const cardName = cards[side].name;
    const actorFid = activeF[side].fighterId;
    const actorName = FIGHTERS[actorFid].name;

    // Collect numeric deltas produced by this side's primary card effect
    const directEntries: { s: 0 | 1; fi: 0 | 1; amt: number }[] = [];
    const healEntries: { s: 0 | 1; fi: 0 | 1; amt: number }[] = [];
    const powerEntries: { s: 0 | 1; fi: 0 | 1; amt: number }[] = [];

    for (const s of [0, 1] as const) {
      for (const fi of [0, 1] as const) {
        const dd = directDmg[s][fi] - snapD[s][fi];
        if (dd > 0) directEntries.push({ s, fi, amt: dd });
        const dh = healAmt[s][fi] - snapH[s][fi];
        if (dh > 0) healEntries.push({ s, fi, amt: dh });
        const dp = powerDelta[s][fi] - snapP[s][fi];
        if (dp !== 0) powerEntries.push({ s, fi, amt: dp });
      }
    }

    // Track which notes we already used as labels so special notes aren't lost
    const usedNoteIdx = new Set<number>();
    const claimNote = (pred: (n: string) => boolean): string | null => {
      for (let i = 0; i < addedNotes.length; i++) {
        if (!usedNoteIdx.has(i) && pred(addedNotes[i])) {
          usedNoteIdx.add(i);
          return addedNotes[i];
        }
      }
      return null;
    };

    // Emit Direct Damage steps (collapse all-4-fighter scheme blast into one unified step)
    if (
      directEntries.length === 4 &&
      directEntries.every((e) => e.amt === directEntries[0].amt)
    ) {
      const lbl =
        claimNote((n) => n.toLowerCase().includes('direct')) ||
        `${actorName}’s ${cardName} dealt ${directEntries[0].amt} Direct Damage to ALL Fighters!`;
      pushStep({
        kind: 'direct',
        actorSide: side,
        targetSide: 'both',
        actorFighterId: actorFid,
        badge: `-${directEntries[0].amt} ALL`,
        value: directEntries[0].amt,
        hitsAll: true,
        label: lbl,
      });
    } else {
      for (const e of directEntries) {
        const tgtFid = next.players[e.s].fighters[e.fi].fighterId;
        const tgtName = FIGHTERS[tgtFid].name;
        const lbl =
          claimNote(
            (n) =>
              n.toLowerCase().includes('direct') ||
              n.toLowerCase().includes('dmg') ||
              n.includes(tgtName)
          ) || `${actorName}’s ${cardName} dealt ${e.amt} Direct Damage to ${tgtName}!`;
        pushStep({
          kind: 'direct',
          actorSide: side,
          targetSide: e.s,
          actorFighterId: actorFid,
          targetFighterId: tgtFid,
          badge: `-${e.amt} DIRECT`,
          value: e.amt,
          hpChange: { side: e.s, fighterIdx: e.fi, delta: -e.amt },
          label: lbl,
        });
      }
    }

    // Emit Heal steps
    for (const e of healEntries) {
      const tgtFid = next.players[e.s].fighters[e.fi].fighterId;
      const tgtName = FIGHTERS[tgtFid].name;
      const lbl =
        claimNote((n) => n.toLowerCase().includes('heal') || n.includes(tgtName)) ||
        `${actorName}’s ${cardName} healed ${tgtName} for +${e.amt} HP!`;
      pushStep({
        kind: 'heal',
        actorSide: side,
        targetSide: e.s,
        actorFighterId: actorFid,
        targetFighterId: tgtFid,
        badge: `+${e.amt} HP`,
        value: e.amt,
        hpChange: { side: e.s, fighterIdx: e.fi, delta: e.amt },
        label: lbl,
      });
    }

    // Emit Power steps
    for (const e of powerEntries) {
      const tgtFid = next.players[e.s].fighters[e.fi].fighterId;
      const tgtName = FIGHTERS[tgtFid].name;
      const lbl =
        claimNote((n) => n.toLowerCase().includes('power') || n.includes(tgtName)) ||
        `${actorName}’s ${cardName}: ${tgtName} ${e.amt > 0 ? `+${e.amt}` : e.amt} Power!`;
      pushStep({
        kind: 'power',
        actorSide: side,
        targetSide: e.s,
        actorFighterId: actorFid,
        targetFighterId: tgtFid,
        badge: e.amt > 0 ? `+${e.amt} PWR` : `${e.amt} PWR`,
        value: e.amt,
        powerChange: { side: e.s, fighterIdx: e.fi, delta: e.amt },
        label: lbl,
      });
    }

    // Emit remaining special notes (Rage, Ships, Aflame!, Schemes, Concentration, Sheriff, Golem Token, etc.)
    for (let i = 0; i < addedNotes.length; i++) {
      if (usedNoteIdx.has(i)) continue;
      const msg = addedNotes[i];
      const lower = msg.toLowerCase();
      const targetsOpp =
        lower.includes('aflame') ||
        lower.includes('concentration') ||
        lower.includes('terror of the seas') ||
        lower.includes('opponent') ||
        msg.includes(FIGHTERS[activeF[opp].fighterId].name);
      const tgtSide = targetsOpp ? opp : side;
      const tgtFid = targetsOpp ? activeF[opp].fighterId : actorFid;
      let badge = 'EFFECT';
      if (lower.includes('rage')) badge = '🐾 RAGE';
      else if (lower.includes('ship')) badge = '⛵ SHIPS';
      else if (lower.includes('aflame')) badge = '🔥 AFLAME!';
      else if (lower.includes('scheme')) badge = '🗡️ SCHEME';
      else if (lower.includes('divine voice')) badge = '✨ VOICE';
      else if (lower.includes('golem token')) badge = '🛡️ GOLEM';
      else if (lower.includes('sheriff')) badge = '⭐ SHERIFF';
      else if (lower.includes('concentration')) badge = '🌀 CONC.';
      else if (lower.includes('reanimation')) badge = '×2 NEXT';
      else if (lower.includes('serpent')) badge = '🐍 SERPENT';
      else if (lower.includes('spirits')) badge = '👻 SPIRITS';
      pushStep({
        kind: 'special',
        actorSide: side,
        targetSide: tgtSide,
        actorFighterId: actorFid,
        targetFighterId: tgtFid,
        badge,
        label: msg,
      });
    }

    // If a Block card was played with no attacks incoming yet, we'll let Attack/Block resolution show it!
    void snapAtkCount;
  };

  runPrimarySideWithSteps(0);
  runPrimarySideWithSteps(1);

  // Step 3: Conditional Attacks that depend on whether opponent Attacked (Hidden Dagger)
  for (const side of [0, 1] as const) {
    if (cancelled[side]) continue;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const oppHasAttack = attacks.some((a) => a.attackerSide === opp);

    if (cards[side].id === 'mordred_hidden_dagger' && !oppHasAttack) {
      for (let rep = 0; rep < timesToApply[side]; rep++) {
        attacks.push({
          attackerSide: side,
          attackerFighter: activeF[side],
          targetSide: opp,
          targetFIdx: aIdx[opp],
          power: startPower[side],
          sourceCardId: cards[side].id,
        });
      }
      const msg = `Hidden Dagger struck an unattacking foe!`;
      notes.push(msg);
      pushStep({
        kind: 'special',
        actorSide: side,
        targetSide: opp,
        actorFighterId: activeF[side].fighterId,
        targetFighterId: activeF[opp].fighterId,
        badge: '🗡️ AMBUSH!',
        label: msg,
      });
    }
  }

  // Step 3b (Arthur's Legacy): Magical Mirror, The Green Chapel, A Blow For a Blow.
  for (const side of [0, 1] as const) {
    if (cancelled[side]) continue;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const cid = cards[side].id;
    const myAi = aIdx[side];
    const actorFid = activeF[side].fighterId;
    if (cid === 'morgan_magical_mirror') {
      const gained = Math.max(0, powerDelta[opp][0]) + Math.max(0, powerDelta[opp][1]);
      if (gained > 0) {
        for (let rep = 0; rep < timesToApply[side]; rep++) {
          powerDelta[side][myAi] += gained;
          attacks.push({
            attackerSide: side,
            attackerFighter: activeF[side],
            targetSide: opp,
            targetFIdx: aIdx[opp],
            power: startPower[side] + gained * (rep + 1),
            sourceCardId: cid,
          });
        }
        const msg = `Magical Mirror: Opponents gained ${gained} Power, so Morgan gains ${gained} Power and Attacks with her new Power!`;
        notes.push(msg);
        pushStep({
          kind: 'power',
          actorSide: side,
          targetSide: side,
          actorFighterId: actorFid,
          targetFighterId: actorFid,
          badge: `+${gained} PWR`,
          value: gained,
          powerChange: { side, fighterIdx: myAi, delta: gained },
          label: msg,
        });
      }
    }
    if (cid === 'gk_green_chapel') {
      const oppAttacks = attacks.some((a) => a.attackerSide === opp && a.targetSide === side);
      if (!oppAttacks) {
        healAmt[side][partIdx[side]] += 4 * timesToApply[side];
        const msg = `The Green Chapel: no Opponent Attacked, so Partner Heals ${4 * timesToApply[side]} HP.`;
        notes.push(msg);
        pushStep({
          kind: 'heal',
          actorSide: side,
          targetSide: side,
          actorFighterId: actorFid,
          targetFighterId: partnerF[side].fighterId,
          badge: `+${4 * timesToApply[side]} HP`,
          value: 4 * timesToApply[side],
          hpChange: { side, fighterIdx: partIdx[side], delta: 4 * timesToApply[side] },
          label: msg,
        });
      }
    }
    if (cid === 'gk_blow_for_blow') {
      const oppActiveAttacked = attacks.some(
        (a) => a.attackerSide === opp && a.attackerFighter === activeF[opp]
      );
      if (oppActiveAttacked) {
        for (let rep = 0; rep < timesToApply[side]; rep++) {
          attacks.push({
            attackerSide: side,
            attackerFighter: activeF[side],
            targetSide: opp,
            targetFIdx: aIdx[opp],
            power: startPower[side],
            sourceCardId: cid,
            deferredGk: true,
          });
        }
        const msg = `A Blow For a Blow: The Green Knight takes the hit, then strikes back from his new space!`;
        notes.push(msg);
        pushStep({
          kind: 'special',
          actorSide: side,
          targetSide: opp,
          actorFighterId: actorFid,
          targetFighterId: activeF[opp].fighterId,
          badge: '🪓 COUNTER',
          label: msg,
        });
      }
    }
  }

  // Step 4: Resolve Blocks, Block Successes (including Vicious Riposte & You Are Mine!), and Attack Successes
  const blockSucceeded: [boolean, boolean] = [false, false];
  const blockedTotalPower: [number, number] = [0, 0];
  const finalAttackDmg: [[number, number], [number, number]] = [
    [0, 0],
    [0, 0],
  ];
  const sideWasAttacked: [boolean, boolean] = [false, false];
  const deferredHits: { atk: PendingAttack; side: 0 | 1; fIdx: 0 | 1 }[] = [];
  const successBonusDone = new Set<string>();

  // Lands an Attack's HP loss on a Fighter (Golem Token absorbs it; Green Knight's deferred
  // Attacks are held until after his HP loss).
  const landAttack = (
    atk: PendingAttack,
    pw: number,
    side: 0 | 1,
    fIdx: 0 | 1,
    dmgTarget: [[number, number], [number, number]],
    label: string,
    badge: string
  ) => {
    const tgt = next.players[side].fighters[fIdx];
    if (hadGolemAtStart[side][fIdx] && tgt.hasGolemToken && tgt.fighterId !== 'the-golem') {
      const golemIdx = getFighterIdx(next.players[side], 'the-golem');
      tgt.hasGolemToken = false;
      next.players[side].fighters[golemIdx].hasGolemToken = true;
      const msg = `The Golem Token protected ${FIGHTERS[tgt.fighterId].name} from the Attack and returned to The Golem!`;
      notes.push(msg);
      pushStep({
        kind: 'block',
        actorSide: atk.attackerSide,
        targetSide: side,
        actorFighterId: atk.attackerFighter.fighterId,
        targetFighterId: tgt.fighterId,
        badge: '🛡️ GOLEM SHIELD!',
        value: pw,
        label: msg,
      });
      return;
    }
    if (atk.deferredGk) {
      deferredHits.push({ atk, side, fIdx });
      return;
    }
    dmgTarget[side][fIdx] += pw;
    notes.push(label);
    pushStep({
      kind: 'attack',
      actorSide: atk.attackerSide,
      targetSide: side,
      actorFighterId: atk.attackerFighter.fighterId,
      targetFighterId: tgt.fighterId,
      badge,
      value: pw,
      hpChange: { side, fighterIdx: fIdx, delta: -pw },
      label,
    });
  };

  const resolveAttackList = (
    list: PendingAttack[],
    dmgTarget: [[number, number], [number, number]] = finalAttackDmg
  ) => {
    for (const atk of list) {
      const defSide = atk.targetSide;
      const isEnemyAttack = atk.attackerSide !== defSide;
      if (isEnemyAttack) sideWasAttacked[defSide] = true;
      const pw = atk.power + attackBonus(atk);
      const attackerName = FIGHTERS[atk.attackerFighter.fighterId].name;

      if (isEnemyAttack && hasBlock[defSide] && !atk.unblockable && blockKind[defSide] !== 'block') {
        // Arthur's Legacy Deflect: a Block that redirects the Attack (not Successful for the attacker).
        blockSucceeded[defSide] = true;
        blockedTotalPower[defSide] += atk.power;
        const defName = FIGHTERS[activeF[defSide].fighterId].name;
        const toPartner = blockKind[defSide] === 'deflect_partner';
        const tSide: 0 | 1 = toPartner ? defSide : atk.attackerSide;
        const tIdx: 0 | 1 = toPartner ? partIdx[defSide] : aIdx[atk.attackerSide];
        if (!toPartner && blockKind[tSide] === 'deflect') {
          const msg = `${defName} Deflected ${attackerName}’s Attack into another Deflect — the Attack is Blocked.`;
          notes.push(msg);
          pushStep({
            kind: 'block',
            actorSide: defSide,
            targetSide: defSide,
            actorFighterId: activeF[defSide].fighterId,
            targetFighterId: activeF[defSide].fighterId,
            badge: '🛡️ DEFLECT x2',
            value: pw,
            label: msg,
          });
          continue;
        }
        const tName = FIGHTERS[next.players[tSide].fighters[tIdx].fighterId].name;
        landAttack(
          atk,
          pw,
          tSide,
          tIdx,
          dmgTarget,
          `${defName} DEFLECTED ${attackerName}’s ${pw}-Power Attack onto ${tName}!`,
          `-${pw} DEFLECT`
        );
        continue;
      }

      if (isEnemyAttack && hasBlock[defSide] && !atk.unblockable) {
        blockSucceeded[defSide] = true;
        blockedTotalPower[defSide] += atk.power;

        // Maman Brijit's You Are Mine deflects blocked attacks onto Opponent's Partner!
        if (cards[defSide].id === 'brijit_you_are_mine') {
          const oppSide = atk.attackerSide;
          const deflectTargetIdx = partIdx[oppSide];
          const partnerFighter = next.players[oppSide].fighters[deflectTargetIdx];
          const deflectedShieldedByGolem =
            hadGolemAtStart[oppSide][deflectTargetIdx] &&
            partnerFighter.hasGolemToken &&
            partnerFighter.fighterId !== 'the-golem';

          pushStep({
            kind: 'block',
            actorSide: defSide,
            targetSide: defSide,
            actorFighterId: activeF[defSide].fighterId,
            targetFighterId: activeF[defSide].fighterId,
            badge: '🛡️ DEFLECT!',
            value: pw,
            label: `${FIGHTERS[activeF[defSide].fighterId].name} blocked ${FIGHTERS[atk.attackerFighter.fighterId].name}’s Attack with You Are Mine!`,
          });

          if (deflectedShieldedByGolem) {
            const golemIdx = getFighterIdx(next.players[oppSide], 'the-golem');
            partnerFighter.hasGolemToken = false;
            next.players[oppSide].fighters[golemIdx].hasGolemToken = true;
            const msg = `You Are Mine deflected ${pw} Attack damage onto ${FIGHTERS[partnerFighter.fighterId].name}, but The Golem Token absorbed it and returned to The Golem!`;
            notes.push(msg);
            pushStep({
              kind: 'block',
              actorSide: defSide,
              targetSide: oppSide,
              actorFighterId: activeF[defSide].fighterId,
              targetFighterId: partnerFighter.fighterId,
              badge: '🛡️ GOLEM SHIELD!',
              value: pw,
              label: msg,
            });
          } else if (atk.deferredGk) {
            deferredHits.push({ atk, side: oppSide, fIdx: deflectTargetIdx });
          } else {
            dmgTarget[oppSide][deflectTargetIdx] += pw;
            const msg = `You Are Mine deflected ${pw} Attack damage onto ${FIGHTERS[partnerFighter.fighterId].name}!`;
            notes.push(msg);
            pushStep({
              kind: 'attack',
              actorSide: defSide,
              targetSide: oppSide,
              actorFighterId: activeF[defSide].fighterId,
              targetFighterId: partnerFighter.fighterId,
              badge: `-${pw} DEFLECT`,
              value: pw,
              hpChange: { side: oppSide, fighterIdx: deflectTargetIdx, delta: -pw },
              label: msg,
            });
          }
        } else {
          const msg = `${FIGHTERS[activeF[defSide].fighterId].name} BLOCKED ${FIGHTERS[atk.attackerFighter.fighterId].name}’s ${pw}-dmg Attack!`;
          notes.push(msg);
          pushStep({
            kind: 'block',
            actorSide: defSide,
            targetSide: defSide,
            actorFighterId: activeF[defSide].fighterId,
            targetFighterId: activeF[defSide].fighterId,
            badge: `🛡️ BLOCKED ${pw}!`,
            value: pw,
            label: msg,
          });
        }
      } else {
        // Attack connects!
        // Official Golem Guide p.10: If Partner had Golem Token at start of turn, Partner takes 0 Attack dmg and token returns to Golem!
        const actualTargetFIdx = atk.targetFIdx;
        const tgtFighter = next.players[defSide].fighters[actualTargetFIdx];
        const shieldedByGolem =
          hadGolemAtStart[defSide][actualTargetFIdx] &&
          tgtFighter.hasGolemToken &&
          tgtFighter.fighterId !== 'the-golem';

        if (shieldedByGolem) {
          const golemIdx = getFighterIdx(next.players[defSide], 'the-golem');
          tgtFighter.hasGolemToken = false;
          next.players[defSide].fighters[golemIdx].hasGolemToken = true;
          const msg = `The Golem Token protected ${FIGHTERS[tgtFighter.fighterId].name} from ${pw} Attack damage and returned to The Golem!`;
          notes.push(msg);
          pushStep({
            kind: 'block',
            actorSide: atk.attackerSide,
            targetSide: defSide,
            actorFighterId: atk.attackerFighter.fighterId,
            targetFighterId: tgtFighter.fighterId,
            badge: '🛡️ GOLEM SHIELD!',
            value: pw,
            label: msg,
          });
        } else if (atk.deferredGk) {
          deferredHits.push({ atk, side: defSide, fIdx: actualTargetFIdx });
        } else {
          dmgTarget[defSide][actualTargetFIdx] += pw;
          const msg = `${FIGHTERS[atk.attackerFighter.fighterId].name} hit ${FIGHTERS[tgtFighter.fighterId].name} for ${pw} Attack damage!`;
          notes.push(msg);
          pushStep({
            kind: 'attack',
            actorSide: atk.attackerSide,
            targetSide: defSide,
            actorFighterId: atk.attackerFighter.fighterId,
            targetFighterId: tgtFighter.fighterId,
            badge: `-${pw} ATK`,
            value: pw,
            hpChange: { side: defSide, fighterIdx: actualTargetFIdx, delta: -pw },
            label: msg,
          });
        }

        // Attack Success bonuses still trigger even when Golem Token absorbed the HP loss (Official Guide p.10 FAQ!)
        // A card's Success bonus happens at most once per Turn (rulebook p.15/18).
        const s = atk.attackerSide;
        const bonusKey = `${s}:${atk.sourceCardId}`;
        if (successBonusDone.has(bonusKey)) continue;
        successBonusDone.add(bonusKey);
        if (atk.sourceCardId === 'dragon_tail_slash') {
          scaleGain[s][aIdx[s]] += 1;
          const msg = `Tail Slash Success: The Dragon gains 1 Scale!`;
          notes.push(msg);
          pushStep({
            kind: 'special',
            actorSide: s,
            targetSide: s,
            actorFighterId: activeF[s].fighterId,
            targetFighterId: activeF[s].fighterId,
            badge: '🐉 +1 SCALE',
            label: msg,
          });
        } else if (atk.sourceCardId === 'gk_might_greenwood') {
          maskDown[s][aIdx[s]] += 1;
          const msg = `The Might of the Greenwood Success: the Greenwood Mask moves down one space.`;
          notes.push(msg);
          pushStep({
            kind: 'special',
            actorSide: s,
            targetSide: s,
            actorFighterId: activeF[s].fighterId,
            targetFighterId: activeF[s].fighterId,
            badge: '🎭 MASK',
            label: msg,
          });
        } else if (atk.sourceCardId === 'joan_sword_michael') {
          healAmt[s][aIdx[s]] += startPower[s];
          const msg = `Sword of St. Michael healed Joan for ${startPower[s]} HP!`;
          notes.push(msg);
          pushStep({
            kind: 'heal',
            actorSide: s,
            targetSide: s,
            actorFighterId: activeF[s].fighterId,
            targetFighterId: activeF[s].fighterId,
            badge: `+${startPower[s]} HP`,
            value: startPower[s],
            hpChange: { side: s, fighterIdx: aIdx[s], delta: startPower[s] },
            label: msg,
          });
        } else if (atk.sourceCardId === 'shango_breath_fire') {
          const prevLen = notes.length;
          applyAflame(s, defSide, actualTargetFIdx);
          const msg =
            notes.slice(prevLen).join(' ') ||
            `Shango ignited ${FIGHTERS[tgtFighter.fighterId].name}!`;
          pushStep({
            kind: 'special',
            actorSide: s,
            targetSide: defSide,
            actorFighterId: activeF[s].fighterId,
            targetFighterId: tgtFighter.fighterId,
            badge: '🔥 AFLAME!',
            label: msg,
          });
        } else if (atk.sourceCardId === 'wild_gatling') {
          directDmg[s][aIdx[s]] += 1;
          pushStep({
            kind: 'direct',
            actorSide: s,
            targetSide: s,
            actorFighterId: activeF[s].fighterId,
            targetFighterId: activeF[s].fighterId,
            badge: '-1 RECOIL',
            value: 1,
            hpChange: { side: s, fighterIdx: aIdx[s], delta: -1 },
            label: `Gatling Gun recoil dealt 1 Direct Damage to The Wild Bunch!`,
          });
        } else if (atk.sourceCardId === 'wong_tiger_fist') {
          const xfer = Math.min(1, startPower[s]);
          if (xfer > 0) {
            powerDelta[s][aIdx[s]] -= xfer;
            powerDelta[s][partIdx[s]] += xfer;
            const msg = `Tiger Fist transferred 1 Power to Partner!`;
            notes.push(msg);
            pushStep({
              kind: 'power',
              actorSide: s,
              targetSide: s,
              actorFighterId: activeF[s].fighterId,
              targetFighterId: partnerF[s].fighterId,
              badge: '+1 PWR PARTNER',
              value: 1,
              powerChange: { side: s, fighterIdx: partIdx[s], delta: 1 },
              label: msg,
            });
          }
        }
      }
    }
  };

  resolveAttackList(attacks);

  // Trigger Block Success bonuses (max once per turn per official rule p.15!) & "If Attacked / If Blocked" effects
  const step4ExtraAttacks: PendingAttack[] = [];
  for (const side of [0, 1] as const) {
    if (cancelled[side]) continue;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const card = cards[side];
    const slot = slots[side];
    const myAi = aIdx[side];
    const myPi = partIdx[side];
    const actorFid = activeF[side].fighterId;

    if (blockSucceeded[side]) {
      switch (card.id) {
        case 'bodvar_rune_strength': {
          powerDelta[side][myAi] += 1;
          const msg = `Rune of Strength Success: Bödvar +1 Power!`;
          notes.push(msg);
          pushStep({
            kind: 'power',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: '+1 PWR',
            value: 1,
            powerChange: { side, fighterIdx: myAi, delta: 1 },
            label: msg,
          });
          break;
        }
        case 'bodvar_rune_transformation': {
          activeF[side].rage = (activeF[side].rage ?? 0) + 1;
          const msg = `Rune of Transformation Success: Bödvar +1 Rage (${activeF[side].rage}/8)!`;
          notes.push(msg);
          pushStep({
            kind: 'special',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: '🐾 +1 RAGE',
            label: msg,
          });
          break;
        }
        case 'ching_secret_harbor': {
          activeF[side].ships = Math.min(20, (activeF[side].ships ?? 0) + 3);
          const msg = `Secret Harbor Success: +3 Ships (${activeF[side].ships}/20)!`;
          notes.push(msg);
          pushStep({
            kind: 'special',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: '⛵ +3 SHIPS',
            label: msg,
          });
          break;
        }
        case 'ching_spirited_defense': {
          powerDelta[side][myAi] += 1;
          const msg = `Spirited Defense Success: Ching Shih +1 Power!`;
          notes.push(msg);
          pushStep({
            kind: 'power',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: '+1 PWR',
            value: 1,
            powerChange: { side, fighterIdx: myAi, delta: 1 },
            label: msg,
          });
          break;
        }
        case 'joan_holy_shield': {
          const prevLen = notes.length;
          gainDivineVoice(side);
          const msg = notes.slice(prevLen).join(' ') || `Joan advanced Divine Voice!`;
          pushStep({
            kind: 'special',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: '✨ VOICE',
            label: msg,
          });
          break;
        }
        case 'mephisto_soul_siphon': {
          healAmt[side][myAi] += blockedTotalPower[side];
          const msg = `Soul Siphon healed Mephisto for ${blockedTotalPower[side]} HP!`;
          notes.push(msg);
          pushStep({
            kind: 'heal',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: `+${blockedTotalPower[side]} HP`,
            value: blockedTotalPower[side],
            hpChange: { side, fighterIdx: myAi, delta: blockedTotalPower[side] },
            label: msg,
          });
          break;
        }
        case 'milady_so_predictable': {
          const prevLen = notes.length;
          unleashScheme(side, 0, step4ExtraAttacks);
          const msg = notes.slice(prevLen).join(' ') || `Milady unleashed a Scheme!`;
          pushStep({
            kind: 'special',
            actorSide: side,
            targetSide: opp,
            actorFighterId: actorFid,
            targetFighterId: activeF[opp].fighterId,
            badge: '🗡️ SCHEME!',
            label: msg,
          });
          break;
        }
        case 'mordred_cloak': {
          healAmt[side][myAi] += 3;
          const msg = `Cloak of Shadow Success: Mordred heals 3 HP!`;
          notes.push(msg);
          pushStep({
            kind: 'heal',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: '+3 HP',
            value: 3,
            hpChange: { side, fighterIdx: myAi, delta: 3 },
            label: msg,
          });
          break;
        }
        case 'mordred_vicious_riposte': {
          // Success: Attack — a real Attack, so Blocks, the Golem Token and Scales still apply.
          step4ExtraAttacks.push({
            attackerSide: side,
            attackerFighter: activeF[side],
            targetSide: opp,
            targetFIdx: aIdx[opp],
            power: startPower[side],
            sourceCardId: card.id,
          });
          const msg = `Vicious Riposte counter-attacks!`;
          notes.push(msg);
          pushStep({
            kind: 'special',
            actorSide: side,
            targetSide: opp,
            actorFighterId: actorFid,
            targetFighterId: activeF[opp].fighterId,
            badge: '⚔️ RIPOSTE',
            label: msg,
          });
          break;
        }
        case 'shango_wall_flame': {
          powerDelta[side][myAi] += 1;
          powerDelta[side][myPi] += 1;
          const msg = `Wall of Flame Success: Shango & Partner +1 Power!`;
          notes.push(msg);
          pushStep({
            kind: 'power',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: '+1 TEAM PWR',
            value: 1,
            hitsAll: true,
            label: msg,
          });
          break;
        }
        case 'fey_leshi':
        case 'fey_redcap':
        case 'fey_green_man': {
          slot.flipped = true;
          const msg = `${card.name} succeeded and FLIPPED permanently for the rest of the Fight!`;
          notes.push(msg);
          pushStep({
            kind: 'special',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: '🔄 FLIPPED!',
            label: msg,
          });
          break;
        }
        case 'wild_bribe': {
          giveSheriffToken(next, side, myAi);
          const msg = `Bribe Success: Wild Bunch took the Sheriff token!`;
          notes.push(msg);
          pushStep({
            kind: 'special',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: '⭐ SHERIFF!',
            label: msg,
          });
          break;
        }
        case 'wong_ging_balance': {
          activeF[side].power = startPartnerPower[side];
          const msg = `Ging Balance set Wong’s Power equal to Partner’s (${startPartnerPower[side]})!`;
          notes.push(msg);
          pushStep({
            kind: 'power',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: `PWR = ${startPartnerPower[side]}`,
            label: msg,
          });
          break;
        }

        // === Arthur's Legacy Block Successes ===
        case 'exc_steel_on_steel':
          powerDelta[side][myAi] += 1;
          pushStep({
            kind: 'power',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: '+1 PWR',
            value: 1,
            powerChange: { side, fighterIdx: myAi, delta: 1 },
            label: `Steel on Steel Success: Excalibur gains 1 Power!`,
          });
          notes.push(`Steel on Steel Success: Excalibur gains 1 Power!`);
          break;
        case 'morgan_channel_power':
          powerDelta[side][myPi] += 1;
          notes.push(`Channel Power Success: Partner gains 1 Power!`);
          pushStep({
            kind: 'power',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: partnerF[side].fighterId,
            badge: '+1 PWR PARTNER',
            value: 1,
            powerChange: { side, fighterIdx: myPi, delta: 1 },
            label: `Channel Power Success: Partner gains 1 Power!`,
          });
          break;
        case 'morgan_crowsclaw':
          healAmt[side][myPi] += 2;
          notes.push(`Crowsclaw Charm Success: Partner Heals 2 HP!`);
          pushStep({
            kind: 'heal',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: partnerF[side].fighterId,
            badge: '+2 HP',
            value: 2,
            hpChange: { side, fighterIdx: myPi, delta: 2 },
            label: `Crowsclaw Charm Success: Partner Heals 2 HP!`,
          });
          break;
        case 'morgan_enchantress': {
          const oA = aIdx[opp];
          const oP = partIdx[opp];
          const oppPl = next.players[opp];
          step4ExtraAttacks.push(
            {
              attackerSide: opp,
              attackerFighter: oppPl.fighters[oA],
              targetSide: opp,
              targetFIdx: oP,
              power: opp === 0 ? startPower[0] : startPower[1],
              sourceCardId: card.id,
            },
            {
              attackerSide: opp,
              attackerFighter: oppPl.fighters[oP],
              targetSide: opp,
              targetFIdx: oA,
              power: startPartnerPower[opp],
              sourceCardId: card.id,
            }
          );
          const msg = `The Enchantress Success: Morgan’s Opponents Attack each other!`;
          notes.push(msg);
          pushStep({
            kind: 'special',
            actorSide: side,
            targetSide: opp,
            actorFighterId: actorFid,
            targetFighterId: activeF[opp].fighterId,
            badge: '🔮 BEWITCHED',
            hitsAll: true,
            label: msg,
          });
          break;
        }
        case 'perceval_chivalry': {
          const n = percevalCount[side];
          healAmt[side][myAi] += n;
          healAmt[side][myPi] += n;
          const msg = `Act of Chivalry Success: Perceval and Partner each Heal ${n} HP (${n} Perceval card${n === 1 ? '' : 's'} this Round)!`;
          notes.push(msg);
          pushStep({
            kind: 'heal',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: `+${n} HP x2`,
            value: n,
            hitsAll: true,
            label: msg,
          });
          break;
        }
        case 'dragon_heart_mountain':
          scaleGain[side][myAi] += 1;
          notes.push(`In the Heart of the Mountain Success: The Dragon gains 1 Scale!`);
          pushStep({
            kind: 'special',
            actorSide: side,
            targetSide: side,
            actorFighterId: actorFid,
            targetFighterId: actorFid,
            badge: '🐉 +1 SCALE',
            label: `In the Heart of the Mountain Success: The Dragon gains 1 Scale!`,
          });
          break;
      }
    }
    if (card.id === 'morgan_enchantress' && !blockSucceeded[side]) {
      directDmg[side][myAi] += 3;
      const msg = `The Enchantress Failure: nothing to Block, Morgan takes 3 Direct Damage.`;
      notes.push(msg);
      pushStep({
        kind: 'direct',
        actorSide: side,
        targetSide: side,
        actorFighterId: actorFid,
        targetFighterId: actorFid,
        badge: '-3 DIRECT',
        value: 3,
        hpChange: { side, fighterIdx: myAi, delta: -3 },
        label: msg,
      });
    }

    // "If you are Attacked" / "If Blocked" cards
    if (card.id === 'bodvar_spirit_trance' && sideWasAttacked[side]) {
      directDmg[side][myAi] += 2;
      const msg = `Spirit Trance vulnerability: Bödvar takes 2 extra Direct Dmg!`;
      notes.push(msg);
      pushStep({
        kind: 'direct',
        actorSide: opp,
        targetSide: side,
        actorFighterId: activeF[opp].fighterId,
        targetFighterId: actorFid,
        badge: '-2 DIRECT',
        value: 2,
        hpChange: { side, fighterIdx: myAi, delta: -2 },
        label: msg,
      });
    }
    if (card.id === 'milady_stab_smile' && sideWasAttacked[side]) {
      const prevLen = notes.length;
      unleashScheme(side, 0, step4ExtraAttacks);
      const msg = notes.slice(prevLen).join(' ') || `Milady unleashed a Scheme!`;
      pushStep({
        kind: 'special',
        actorSide: side,
        targetSide: opp,
        actorFighterId: actorFid,
        targetFighterId: activeF[opp].fighterId,
        badge: '🗡️ SCHEME!',
        label: msg,
      });
    }
    if (card.id === 'milady_stronger' && blockSucceeded[opp]) {
      powerDelta[side][myAi] += 1;
      const msg = `What Doesn’t Kill You: Attack was blocked -> Milady +1 Power!`;
      notes.push(msg);
      pushStep({
        kind: 'power',
        actorSide: side,
        targetSide: side,
        actorFighterId: actorFid,
        targetFighterId: actorFid,
        badge: '+1 PWR',
        value: 1,
        powerChange: { side, fighterIdx: myAi, delta: 1 },
        label: msg,
      });
    }
  }

  // Resolve any Attacks triggered by Milady Schemes unleashed during Step 4!
  if (step4ExtraAttacks.length > 0) {
    resolveAttackList(step4ExtraAttacks);
  }

  // Step 5: Eternal Youth (Maman Brijit) steals enemy Heals!
  for (const side of [0, 1] as const) {
    if (cancelled[side]) continue;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    if (cards[side].id === 'brijit_eternal_youth') {
      const oppTotalHeal = healAmt[opp][0] + healAmt[opp][1];
      if (oppTotalHeal > 0) {
        healAmt[opp][0] = 0;
        healAmt[opp][1] = 0;
        healAmt[side][aIdx[side]] += oppTotalHeal;
        powerDelta[side][aIdx[side]] += 2;
        const msg = `Eternal Youth STOLE ${oppTotalHeal} Healing and gave Maman Brijit +2 Power!`;
        notes.push(msg);
        pushStep({
          kind: 'heal',
          actorSide: side,
          targetSide: side,
          actorFighterId: activeF[side].fighterId,
          targetFighterId: activeF[side].fighterId,
          badge: `STOLE +${oppTotalHeal} HP & +2 PWR`,
          value: oppTotalHeal,
          hpChange: { side, fighterIdx: aIdx[side], delta: oppTotalHeal },
          powerChange: { side, fighterIdx: aIdx[side], delta: 2 },
          label: msg,
        });
      }
    }
  }

  // Step 5b (Arthur's Legacy): Morgan's Spiral of Life takes the Opponents' Heals.
  for (const side of [0, 1] as const) {
    if (cancelled[side] || cards[side].id !== 'morgan_spiral_life') continue;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const oppTotalHeal = healAmt[opp][0] + healAmt[opp][1];
    if (oppTotalHeal <= 0) continue;
    healAmt[opp][0] = 0;
    healAmt[opp][1] = 0;
    healAmt[side][aIdx[side]] += oppTotalHeal;
    healAmt[side][partIdx[side]] += oppTotalHeal;
    const msg = `Spiral of Life: the Opponents’ ${oppTotalHeal} HP of Healing goes to Morgan and her Partner instead!`;
    notes.push(msg);
    pushStep({
      kind: 'heal',
      actorSide: side,
      targetSide: side,
      actorFighterId: activeF[side].fighterId,
      targetFighterId: activeF[side].fighterId,
      badge: `STOLE +${oppTotalHeal} HP`,
      value: oppTotalHeal,
      hitsAll: true,
      label: msg,
    });
  }

  // Check Bödvar -> Berserker Bear transformation (Official Guide p.3: ignores HP changes on transform turn, +3 Power, Bear HP = min(15, Power)!)
  const bodvarTransformedThisTurn: [[boolean, boolean], [boolean, boolean]] = [
    [false, false],
    [false, false],
  ];
  for (const side of [0, 1] as const) {
    for (const fi of [0, 1] as const) {
      const f = next.players[side].fighters[fi];
      if (f.fighterId === 'bodvar' && !f.isBear && (f.rage ?? 0) >= 8) {
        bodvarTransformedThisTurn[side][fi] = true;
      }
    }
  }

  // Step 6: Apply all Power Deltas and Net HP changes (with Health Track icons & STOP spaces!)
  for (const side of [0, 1] as const) {
    for (const fi of [0, 1] as const) {
      const f = next.players[side].fighters[fi];
      const p = next.players[side].fighters[fi === 0 ? 1 : 0];
      f.power = Math.max(0, f.power + powerDelta[side][fi]);

      // Bödvar transforming this turn ignores all HP losses/heals, gains +3 Power, and enters Bear with HP = min(15, Power)!
      if (bodvarTransformedThisTurn[side][fi]) {
        f.isBear = true;
        f.maxHp = 15;
        f.power += 3;
        f.hp = Math.min(15, f.power);
        const msg = `BÖDVAR TRANSFORMED INTO THE BERSERKER BEAR! (+3 Power -> ${f.power} Power, Bear HP = ${f.hp}/15, immune to HP changes this turn!)`;
        notes.push(msg);
        pushStep({
          kind: 'special',
          actorSide: side,
          targetSide: side,
          actorFighterId: f.fighterId,
          targetFighterId: f.fighterId,
          badge: '🐻 BERSERKER BEAR!',
          label: msg,
          durationMs: 1250,
        });
        continue;
      }

      if (ching20Override[side]) {
        // Official Ching Shih Guide p.12: Direct Damage equal to remaining HP - 1 (triggers Health Track icons; on Fey Folk only active sprite -> 1 HP!)
        const hpBefore = f.hp;
        if (f.fighterId === 'the-fey-folk' && f.feySprites) {
          const aliveIdx = f.feySprites.findIndex((hp) => hp > 0);
          if (aliveIdx !== -1 && f.feySprites[aliveIdx] > 1) {
            f.feySprites[aliveIdx] = 1;
            f.hp = f.feySprites[0] + f.feySprites[1] + f.feySprites[2];
          }
        } else if (f.hp > 1) {
          applyHpTurn(f, p, -(f.hp - 1), notes, () => {
            postStep6Schemes[side] += 1;
          });
        }
        const dealt = hpBefore - f.hp;
        if (dealt > 0) {
          pushStep({
            kind: 'direct',
            actorSide: side === 0 ? 1 : 0,
            targetSide: side,
            actorFighterId: 'ching-shih',
            targetFighterId: f.fighterId,
            badge: `⛵ -${dealt} (TO 1 HP!)`,
            value: dealt,
            hpChange: { side, fighterIdx: fi, delta: -dealt },
            label: `Terror of the Seas blasted ${FIGHTERS[f.fighterId].name} down to 1 HP!`,
          });
        }
        continue;
      }

      // The Dragon's Scales soak Attack HP loss first (1 per Scale), then are discarded.
      let atkDmg = finalAttackDmg[side][fi];
      if (f.fighterId === 'the-dragon' && atkDmg > 0 && scalesLeft[side][fi] > 0) {
        const used = Math.min(scalesLeft[side][fi], atkDmg);
        scalesLeft[side][fi] -= used;
        atkDmg -= used;
        const msg = `The Dragon’s Scales absorb ${used} HP of Attack damage (${used} Scale${used === 1 ? '' : 's'} discarded).`;
        notes.push(msg);
        pushStep({
          kind: 'block',
          actorSide: side,
          targetSide: side,
          actorFighterId: f.fighterId,
          targetFighterId: f.fighterId,
          badge: `🐉 -${used} SCALE${used === 1 ? '' : 'S'}`,
          value: used,
          hpChange: { side, fighterIdx: fi, delta: used },
          label: msg,
        });
      }
      const netDelta = healAmt[side][fi] - atkDmg - directDmg[side][fi];
      if (netDelta !== 0) {
        const prevNoteLen = notes.length;
        applyHpTurn(f, p, netDelta, notes, () => {
          postStep6Schemes[side] += 1;
        });
        for (const tn of notes.slice(prevNoteLen)) {
          const isPowerTrack = tn.toLowerCase().includes('power');
          const isStop = tn.toLowerCase().includes('stop');
          const isRes = tn.toLowerCase().includes('resurrect');
          pushStep({
            kind: isPowerTrack ? 'power' : isRes ? 'heal' : 'special',
            actorSide: side,
            targetSide: side,
            actorFighterId: f.fighterId,
            targetFighterId: f.fighterId,
            badge: isStop
              ? '✋ STOP!'
              : isRes
              ? '✨ RESURRECT!'
              : isPowerTrack
              ? '+1 TRACK PWR'
              : 'TRACK TRIGGER',
            label: tn,
          });
        }
      }
    }
  }

  // Step 6b: Resolve any Schemes unleashed by Milady's Health Track (HP 12, 8, 2) after card effects!
  for (let pass = 0; pass < 3; pass++) {
    if (postStep6Schemes[0] === 0 && postStep6Schemes[1] === 0) break;
    // Reset temporary accumulators for this Health-Track Scheme wave
    const waveDirect: [[number, number], [number, number]] = [[0, 0], [0, 0]];
    const waveHeal: [[number, number], [number, number]] = [[0, 0], [0, 0]];
    const wavePower: [[number, number], [number, number]] = [[0, 0], [0, 0]];
    const waveAtkDmg: [[number, number], [number, number]] = [[0, 0], [0, 0]];
    const waveAttacks: PendingAttack[] = [];

    // Temporarily snapshot accumulators, run unleashScheme, and diff!
    const snapD = structuredClone(directDmg);
    const snapH = structuredClone(healAmt);
    const snapP = structuredClone(powerDelta);
    const waveNoteStart = notes.length;

    for (const side of [0, 1] as const) {
      const count = postStep6Schemes[side];
      postStep6Schemes[side] = 0;
      for (let k = 0; k < count; k++) {
        unleashScheme(side, 0, waveAttacks);
      }
    }

    for (const wn of notes.slice(waveNoteStart)) {
      pushStep({
        kind: 'special',
        actorSide: 'both',
        targetSide: 'both',
        badge: '🗡️ SCHEME!',
        label: wn,
      });
    }

    for (const s of [0, 1] as const) {
      for (const fi of [0, 1] as const) {
        waveDirect[s][fi] = directDmg[s][fi] - snapD[s][fi];
        waveHeal[s][fi] = healAmt[s][fi] - snapH[s][fi];
        wavePower[s][fi] = powerDelta[s][fi] - snapP[s][fi];
      }
    }

    if (waveAttacks.length > 0) {
      resolveAttackList(waveAttacks, waveAtkDmg);
    }

    for (const s of [0, 1] as const) {
      for (const fi of [0, 1] as const) {
        const f = next.players[s].fighters[fi];
        const p = next.players[s].fighters[fi === 0 ? 1 : 0];
        if (wavePower[s][fi] !== 0) {
          f.power = Math.max(0, f.power + wavePower[s][fi]);
        }
        const net = waveHeal[s][fi] - waveAtkDmg[s][fi] - waveDirect[s][fi];
        if (net !== 0 && !bodvarTransformedThisTurn[s][fi] && !ching20Override[s]) {
          applyHpTurn(f, p, net, notes, () => {
            postStep6Schemes[s] += 1;
          });
        }
      }
    }
  }

  // Step 6c: Resolve Milady's Poison Tokens AFTER all other HP changes (rounded down, cannot KO!)
  for (const side of [0, 1] as const) {
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    for (let k = 0; k < pendingPoisons[side]; k++) {
      const oppActive = activeF[opp];
      if (oppActive.hp <= 1 || bodvarTransformedThisTurn[opp][aIdx[opp]]) continue;
      const halveDmg = Math.floor(oppActive.hp / 2);
      if (halveDmg > 0) {
        const msg = `Milady’s POISON halves ${FIGHTERS[oppActive.fighterId].name}’s HP (-${halveDmg} Direct Dmg)!`;
        notes.push(msg);
        pushStep({
          kind: 'direct',
          actorSide: side,
          targetSide: opp,
          actorFighterId: 'milady',
          targetFighterId: oppActive.fighterId,
          badge: `☠️ -${halveDmg} POISON`,
          value: halveDmg,
          hpChange: { side: opp, fighterIdx: aIdx[opp], delta: -halveDmg },
          label: msg,
        });
        applyHpTurn(oppActive, partnerF[opp], -halveDmg, notes, () => {
          postStep6Schemes[opp] += 1;
        });
      }
    }
  }

  // Step 6d (Arthur's Legacy): Scales, the Greenwood Mask, then the Green Knight's delayed Attacks.
  for (const side of [0, 1] as const) {
    for (const fi of [0, 1] as const) {
      const f = next.players[side].fighters[fi];
      if (f.fighterId === 'the-dragon') {
        f.scales = discardScales[side][fi]
          ? 0
          : Math.min(DRAGON_MAX_SCALES, scalesLeft[side][fi] + scaleGain[side][fi]);
        if (discardScales[side][fi]) notes.push(`Dragonfire: The Dragon discards all Scales.`);
      }
      if (f.fighterId === 'the-green-knight' && maskDown[side][fi] > 0) {
        f.maxHp = Math.max(0, f.maxHp - maskDown[side][fi]);
        if (sapRegen[side][fi]) {
          f.hp = f.maxHp;
        } else if (f.hp > f.maxHp) {
          f.hp = f.maxHp;
        }
        const msg = sapRegen[side][fi]
          ? `The Greenwood Sap: the Mask moves down to ${f.maxHp} and The Green Knight regenerates to ${f.hp} HP.`
          : `The Greenwood Mask moves down: The Green Knight’s Max HP is now ${f.maxHp}.`;
        notes.push(msg);
        pushStep({
          kind: sapRegen[side][fi] ? 'heal' : 'special',
          actorSide: side,
          targetSide: side,
          actorFighterId: f.fighterId,
          targetFighterId: f.fighterId,
          badge: `🎭 MAX ${f.maxHp}`,
          label: msg,
        });
      }
    }
  }
  for (const hit of deferredHits) {
    const gk = hit.atk.attackerFighter;
    const pw = hit.atk.power + greenKnightTempPower(gk.hp);
    const tgt = next.players[hit.side].fighters[hit.fIdx];
    let dmg = pw;
    if (tgt.fighterId === 'the-dragon' && scalesLeft[hit.side][hit.fIdx] > 0 && dmg > 0) {
      const used = Math.min(scalesLeft[hit.side][hit.fIdx], dmg);
      scalesLeft[hit.side][hit.fIdx] -= used;
      tgt.scales = Math.max(0, (tgt.scales ?? 0) - used);
      dmg -= used;
      notes.push(`The Dragon’s Scales absorb ${used} HP of the counter-Attack.`);
    }
    const msg = `${FIGHTERS[gk.fighterId].name} Attacks from ${gk.hp} HP with ${pw} Power (incl. +${greenKnightTempPower(gk.hp)} Temporary Power) — ${FIGHTERS[tgt.fighterId].name} loses ${dmg} HP!`;
    notes.push(msg);
    pushStep({
      kind: 'attack',
      actorSide: hit.atk.attackerSide,
      targetSide: hit.side,
      actorFighterId: gk.fighterId,
      targetFighterId: tgt.fighterId,
      badge: `-${dmg} ATK`,
      value: dmg,
      hpChange: { side: hit.side, fighterIdx: hit.fIdx, delta: -dmg },
      label: msg,
    });
    if (dmg > 0) {
      applyHpTurn(tgt, next.players[hit.side].fighters[hit.fIdx === 0 ? 1 : 0], -dmg, notes, () => {});
    }
  }

  // Step 7: Post-Resolution Effects ("THEN" & "After Opponent's card is resolved")
  const removeSlotSide: [boolean, boolean] = [false, false];

  for (const side of [0, 1] as const) {
    if (cancelled[side]) continue;
    const opp: 0 | 1 = side === 0 ? 1 : 0;
    const card = cards[side];
    const myF = activeF[side];
    const oppF = activeF[opp];

    if (card.id === 'mephisto_twin_serpents') {
      myF.serpentSide = myF.serpentSide === 'white' ? 'black' : 'white';
      const msg = `Twin Serpents flipped Serpent Token to ${myF.serpentSide.toUpperCase()}.`;
      notes.push(msg);
      pushStep({
        kind: 'special',
        actorSide: side,
        targetSide: side,
        actorFighterId: myF.fighterId,
        targetFighterId: myF.fighterId,
        badge: '🐍 FLIP',
        label: msg,
      });
    }
    if (card.id === 'milady_licking_wounds' && myF.hp >= 16) {
      const prevLen = notes.length;
      plantScheme(side);
      const msg = notes.slice(prevLen).join(' ') || `Milady planted a secret Scheme!`;
      pushStep({
        kind: 'special',
        actorSide: side,
        targetSide: side,
        actorFighterId: myF.fighterId,
        targetFighterId: myF.fighterId,
        badge: '🗡️ PLANTED',
        label: msg,
      });
    }
    if (card.id === 'mordred_execution' && oppF.hp > 0 && oppF.hp <= 4) {
      const killDmg = oppF.hp;
      applyHpTurn(
        oppF,
        partnerF[opp],
        -killDmg,
        notes,
        () => {}
      );
      const msg = `EXECUTION! Mordred dealt ${killDmg} Direct Damage to finish ${FIGHTERS[oppF.fighterId].name}!`;
      notes.push(msg);
      pushStep({
        kind: 'direct',
        actorSide: side,
        targetSide: opp,
        actorFighterId: myF.fighterId,
        targetFighterId: oppF.fighterId,
        badge: `⚔️ EXECUTE -${killDmg}`,
        value: killDmg,
        hpChange: { side: opp, fighterIdx: aIdx[opp], delta: -killDmg },
        label: msg,
      });
    }
    if (card.id === 'wong_crippling_touch') {
      removeSlotSide[0] = true;
      removeSlotSide[1] = true;
      const msg = `Crippling Touch permanently REMOVED ${cards[opp].name} and Crippling Touch from play!`;
      notes.push(msg);
      pushStep({
        kind: 'cancel',
        actorSide: side,
        targetSide: 'both',
        actorFighterId: myF.fighterId,
        targetFighterId: oppF.fighterId,
        badge: 'REMOVED!',
        label: msg,
      });
    }
  }

  // Remove cards if Crippling Touch triggered
  if (removeSlotSide[0] && removeSlotSide[1]) {
    p0.fightDeck.splice(idx, 1);
    p1.fightDeck.splice(idx, 1);
    // Do NOT increment fightTurnIndex because next card shifted into `idx`!
  } else {
    next.fightTurnIndex += 1;
  }

  // Excalibur Breaks instead of being KO'd (Fighters' Guide p.4).
  for (const side of [0, 1] as const) {
    for (const fi of [0, 1] as const) {
      const f = next.players[side].fighters[fi];
      if (f.fighterId === 'excalibur' && !f.isBroken && f.hp <= 0) {
        f.hp = 0;
        f.isBroken = true;
        const msg = `EXCALIBUR BREAKS! Flip to The Broken Blade — it can no longer gain or lose HP, and every ‘When Broken’ effect now applies.`;
        notes.push(msg);
        addTagLog(next, 'ko', msg);
        pushStep({
          kind: 'special',
          actorSide: side,
          targetSide: side,
          actorFighterId: f.fighterId,
          targetFighterId: f.fighterId,
          badge: '⚔️ BROKEN!',
          label: msg,
          durationMs: 1250,
        });
      }
    }
  }

  // Step 8: KO / Win Check (including Mephisto's Drag You to Hell!)
  const checkSideLost = (side: 0 | 1): string | null => {
    if (feyKoTriggered[side]) return 'All 4 Fey Folk became Spirits';
    for (const f of next.players[side].fighters) {
      if (f.aflameTokens >= 5) {
        return `${FIGHTERS[f.fighterId].name} was INCINERATED by 5 Aflame! tokens`;
      }
      if (f.fighterId === 'the-fey-folk') continue; // Fey Folk only KO via All Legends Must Pass
      if (f.fighterId === 'excalibur') continue; // Excalibur Breaks instead of being KO'd
      if (f.hp <= 0) {
        return `${FIGHTERS[f.fighterId].name} was Knocked Out`;
      }
    }
    return null;
  };

  const p0Loss = checkSideLost(0);
  const p1Loss = checkSideLost(1);

  const p0DragHell = !cancelled[0] && c0.id === 'mephisto_drag_hell';
  const p1DragHell = !cancelled[1] && c1.id === 'mephisto_drag_hell';

  if (p0Loss && p0DragHell) {
    next.winnerIndex = 0;
    next.phase = 'game_over';
    next.winReason = `DRAG YOU TO HELL! ${p0.name} would have lost (${p0Loss}), reversing defeat into an INSTANT VICTORY!`;
    addTagLog(next, 'ko', next.winReason);
    pushStep({
      kind: 'ko',
      actorSide: 0,
      targetSide: 1,
      badge: '🔥 DRAG TO HELL!',
      label: next.winReason,
    });
  } else if (p1Loss && p1DragHell) {
    next.winnerIndex = 1;
    next.phase = 'game_over';
    next.winReason = `DRAG YOU TO HELL! ${p1.name} would have lost (${p1Loss}), reversing defeat into an INSTANT VICTORY!`;
    addTagLog(next, 'ko', next.winReason);
    pushStep({
      kind: 'ko',
      actorSide: 1,
      targetSide: 0,
      badge: '🔥 DRAG TO HELL!',
      label: next.winReason,
    });
  } else if (p0Loss && p1Loss) {
    next.winnerIndex = 'draw';
    next.phase = 'game_over';
    next.winReason = `DOUBLE KO! ${p0Loss} AND ${p1Loss} on the exact same turn!`;
    addTagLog(next, 'ko', next.winReason);
    pushStep({
      kind: 'ko',
      actorSide: 'both',
      targetSide: 'both',
      badge: '💀 DOUBLE KO!',
      hitsAll: true,
      label: next.winReason,
    });
  } else if (p0Loss) {
    next.winnerIndex = 1;
    next.phase = 'game_over';
    next.winReason = `KNOCKOUT! ${p0Loss} — ${p1.name} wins the Fight!`;
    addTagLog(next, 'ko', next.winReason);
    pushStep({
      kind: 'ko',
      actorSide: 1,
      targetSide: 0,
      badge: '💀 KNOCKOUT!',
      label: next.winReason,
    });
  } else if (p1Loss) {
    next.winnerIndex = 0;
    next.phase = 'game_over';
    next.winReason = `KNOCKOUT! ${p1Loss} — ${p0.name} wins the Fight!`;
    addTagLog(next, 'ko', next.winReason);
    pushStep({
      kind: 'ko',
      actorSide: 0,
      targetSide: 1,
      badge: '💀 KNOCKOUT!',
      label: next.winReason,
    });
  }

  // If no combat effects happened after reveal (e.g. Block vs Block), add a clear conclusion step
  if (steps.length === 1) {
    pushStep({
      kind: 'special',
      actorSide: 'both',
      targetSide: 'both',
      badge: 'STANDOFF',
      label: 'Both fighters hold their guard — no effects triggered this turn.',
      durationMs: 720,
    });
  }

  const summary: ClashSummary = {
    round: next.round,
    turnNumber: idx + 1,
    p1CardId: c0.id,
    p2CardId: c1.id,
    p1CardFlipped: slot0.flipped,
    p2CardFlipped: slot1.flipped,
    p1FighterId: c0.fighterId,
    p2FighterId: c1.fighterId,
    notes: notes.length > 0 ? notes : ['No effect this turn.'],
    preHp,
    prePower,
    steps,
  };

  next.lastClash = summary;
  next.roundClashes.push(summary);

  // Merlin's Ancient Knowledge moves happen after the turn (THEN / Success timing).
  if (next.winnerIndex === null) {
    for (const side of [0, 1] as const) {
      if (knowledgeGain[side] > 0) advanceKnowledge(next, side, knowledgeGain[side]);
    }
  }

  addTagLog(
    next,
    'clash',
    `R${next.round} T${idx + 1}: ${FIGHTERS[c0.fighterId].name} (${c0.name}) vs ${FIGHTERS[c1.fighterId].name} (${c1.name}) — ${summary.notes.join(' ')}`
  );

  return next;
}

export function enterBuildPhase(state: TagTeamState): TagTeamState {
  if (state.phase !== 'fight' || state.winnerIndex !== null) return state;
  if (state.pendingKnowledge) return state;
  if (!isFightRoundFinished(state)) return state;

  const next = cloneTagState(state);

  // Official rule (p.9): If a player cannot draw 3 cards from Build Deck -> Draw!
  if (
    next.players[0].buildDeck.length < 3 ||
    next.players[1].buildDeck.length < 3
  ) {
    next.winnerIndex = 'draw';
    next.phase = 'game_over';
    next.winReason =
      'DEPLETED BUILD DECK! Both Fighters are exhausted — the Fight is judged a Draw!';
    addTagLog(next, 'system', next.winReason);
    return next;
  }

  next.phase = 'build';
  for (const p of next.players) {
    p.buildLocked = false;
    p.pendingInstantBonus = null;
    p.doubleNextTurn = false;
    // Morgan's Crow's Eye: her player draws only after the other player has shown their pick.
    if (p.fighters.some((f) => f.fighterId === 'morgan')) {
      p.crowWaiting = true;
      p.crowSeenCardId = null;
      p.buildOptions = [];
    } else {
      p.buildOptions = p.buildDeck.splice(0, 3);
    }
  }

  addTagLog(
    next,
    'system',
    `--- Round ${next.round} BUILD! Step: Draft 1 of 3 cards and secretly slide it into your Fight Deck ---`
  );

  let result = next;
  for (const idx of [0, 1] as const) {
    if (
      result.phase === 'build' &&
      result.players[idx].isAi &&
      !result.players[idx].buildLocked &&
      !result.players[idx].crowWaiting
    ) {
      const pick = chooseAiBuildChoice(result, idx);
      if (pick) {
        result = commitBuildChoice(result, idx, pick.cardId, pick.insertIndex);
      }
    }
  }

  return result;
}

/** Crow's Eye: once the other player has picked, Morgan's player sees that card and draws 3. */
function revealCrowsEye(state: TagTeamState, morganSide: 0 | 1, seenCardId: string): void {
  const p = state.players[morganSide];
  if (!p.crowWaiting) return;
  p.crowWaiting = false;
  p.crowSeenCardId = seenCardId;
  p.buildOptions = p.buildDeck.splice(0, 3);
  const seen = ALL_FIGHT_CARDS[seenCardId];
  addTagLog(
    state,
    'system',
    `Crow’s Eye: ${state.players[morganSide === 0 ? 1 : 0].name} shows ${seen ? seen.name : 'their card'} to ${p.name}, who now draws 3 cards.`
  );
}

export function commitBuildChoice(
  state: TagTeamState,
  playerIndex: 0 | 1,
  cardId: string,
  insertIndex: number
): TagTeamState {
  if (state.phase !== 'build' || state.winnerIndex !== null) return state;
  const next = cloneTagState(state);
  const player = next.players[playerIndex];

  if (player.buildLocked) return state;
  const optIdx = player.buildOptions.indexOf(cardId);
  if (optIdx === -1) return state;

  const clampedInsert = Math.max(0, Math.min(player.fightDeck.length, insertIndex));
  player.fightDeck.splice(clampedInsert, 0, {
    uid: nextSlotUid(next),
    cardId,
    revealedEver: false,
  });

  // Remove the 1 picked copy from buildOptions (handling duplicates safely!) and return other 2 to bottom of buildDeck
  const remaining = [...player.buildOptions];
  remaining.splice(optIdx, 1);
  player.buildDeck.push(...remaining);
  player.buildOptions = [];
  player.buildLocked = true;

  // Morgan's Crow's Eye: the other player has picked and shows the card — Morgan's player may now draw.
  const otherIdx: 0 | 1 = playerIndex === 0 ? 1 : 0;
  if (next.players[otherIdx].crowWaiting) {
    revealCrowsEye(next, otherIdx, cardId);
  }

  // Store Instant Bonus to announce AFTER both players have locked in (Official Rule p.9!)
  const card = ALL_FIGHT_CARDS[cardId];
  if (card?.instantBonus) {
    player.pendingInstantBonus = {
      playerIndex,
      fighterId: card.fighterId,
      label: card.instantBonus.label,
      healSelf: card.instantBonus.healSelf,
    };
  }

  // Once BOTH players have locked in -> apply Instant Bonuses & start next Fight! round!
  if (next.players[0].buildLocked && next.players[1].buildLocked) {
    for (const side of [0, 1] as const) {
      const bonus = next.players[side].pendingInstantBonus;
      if (bonus) {
        const fIdx = getFighterIdx(next.players[side], bonus.fighterId);
        const f = next.players[side].fighters[fIdx];
        const p = next.players[side].fighters[fIdx === 0 ? 1 : 0];
        const bonusNotes: string[] = [];
        if (bonus.healSelf) {
          applyHpChangeWithTrack(f, p, bonus.healSelf, bonusNotes, () => {});
        }
        addTagLog(
          next,
          'bonus',
          `${next.players[side].name} announced an Instant Bonus: ${bonus.label}${
            bonusNotes.length ? ` (${bonusNotes.join(' ')})` : ''
          }`
        );
        next.players[side].pendingInstantBonus = null;
      }
    }

    next.round += 1;
    next.phase = 'fight';
    next.fightTurnIndex = 0;
    next.roundClashes = [];
    next.players[0].buildLocked = false;
    next.players[1].buildLocked = false;
    for (const p of next.players) {
      if (p.crowSeenCardId !== undefined) p.crowSeenCardId = null;
    }
    addTagLog(
      next,
      'system',
      `=== Round ${next.round} FIGHT! (${next.players[0].fightDeck.length} cards) ===`
    );
    return next;
  }

  // An AI Morgan picks as soon as the other player has shown their card.
  const other = next.players[otherIdx];
  if (other.isAi && !other.buildLocked && !other.crowWaiting && other.buildOptions.length > 0) {
    const pick = chooseAiBuildChoice(next, otherIdx);
    if (pick) return commitBuildChoice(next, otherIdx, pick.cardId, pick.insertIndex);
  }

  return next;
}

export interface AutoFightStatus {
  ready: [boolean, boolean];
  humanIndices: (0 | 1)[];
  readyCount: number;
  requiredCount: number;
  agreed: boolean;
}

/**
 * Computes multiplayer Auto-Fight consensus:
 * Every non-AI (human) player must have Auto-Fight toggled ON for Auto-Fight to engage.
 * Persists across Build! -> Fight! transitions so completing Build auto-rolls into the Fight Arena!
 */
export function getAutoFightStatus(state: TagTeamState): AutoFightStatus {
  const ready: [boolean, boolean] = [
    Boolean(state.autoFightReady?.[0]),
    Boolean(state.autoFightReady?.[1]),
  ];
  const humanIndices: (0 | 1)[] = [];
  if (!state.players[0].isAi) humanIndices.push(0);
  if (!state.players[1].isAi) humanIndices.push(1);
  const requiredCount = humanIndices.length;
  const readyCount = humanIndices.filter((idx) => ready[idx]).length;
  const agreed =
    requiredCount > 0 ? readyCount === requiredCount : ready[0] || ready[1];
  return { ready, humanIndices, readyCount, requiredCount, agreed };
}

export function toggleAutoFightReady(
  state: TagTeamState,
  playerIndex: 0 | 1,
  forceValue?: boolean
): TagTeamState {
  if (state.winnerIndex !== null) return state;
  const next = cloneTagState(state);
  const current: [boolean, boolean] = [
    Boolean(next.autoFightReady?.[0]),
    Boolean(next.autoFightReady?.[1]),
  ];
  current[playerIndex] =
    forceValue !== undefined ? forceValue : !current[playerIndex];
  next.autoFightReady = current;
  return next;
}

// Tactical AI for 1-player vs Bot mode
export function chooseAiBuildChoice(
  state: TagTeamState,
  aiIndex: 0 | 1
): { cardId: string; insertIndex: number } | null {
  const ai = state.players[aiIndex];
  const opp = state.players[aiIndex === 0 ? 1 : 0];
  if (ai.buildOptions.length === 0) return null;

  let bestScore = -999;
  let bestChoice = { cardId: ai.buildOptions[0], insertIndex: ai.fightDeck.length };

  for (const cid of ai.buildOptions) {
    const card = ALL_FIGHT_CARDS[cid];
    if (!card) continue;
    const isBlock = card.tags.includes('block');
    const isAttack = card.tags.includes('attack');
    const isCancel = card.tags.includes('cancel');
    const isPower = card.tags.includes('power');
    const isHeal = card.tags.includes('heal');

    for (let slot = 0; slot <= ai.fightDeck.length; slot++) {
      let score = 0;
      if (card.instantBonus) score += 2.5;
      if (isPower && slot === 0) score += 2.5;
      if (isHeal && ai.fighters.some((f) => f.hp < f.maxHp - 3)) score += 2.2;
      if (isCancel) score += 2.0;

      const oppSlot = opp.fightDeck[slot];
      if (oppSlot && oppSlot.revealedEver) {
        const oppCard = ALL_FIGHT_CARDS[oppSlot.cardId];
        if (oppCard) {
          if (isBlock && oppCard.tags.includes('attack')) score += 4.5;
          if (isAttack && !oppCard.tags.includes('block')) score += 2.5;
          if (card.id === 'mephisto_fury_damned' && oppCard.isStartingCard) {
            score += 8.0;
          }
          if (card.id === 'brijit_eternal_youth' && oppCard.tags.includes('heal')) {
            score += 7.0;
          }
          if (card.id === 'mordred_hidden_dagger' && !oppCard.tags.includes('attack')) {
            score += 4.5;
          }
        }
      }

      score += slot * 0.04;
      if (score > bestScore) {
        bestScore = score;
        bestChoice = { cardId: cid, insertIndex: slot };
      }
    }
  }

  return bestChoice;
}
