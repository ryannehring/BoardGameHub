import {
  generateCryptoSeed,
  nextStateRandom,
  resolveGameSeed,
  shuffleArray,
} from '../../hub/random';
import { distinctNames } from '../../hub/words';
import {
  ALL_FIGHT_CARDS,
  DRAGON_MAX_SCALES,
  FEY_FOLK,
  FIGHTERS,
  GREEN_KNIGHT_TEMP_POWER,
  MILADY_INITIAL_SCHEMES,
} from './fighters';
import {
  describeTreeActions,
  legalTreeMoves,
  TREE_BRANCH_LABEL,
  TREE_NODES,
  TreeAction,
} from './merlinTree';
import {
  ClashStep,
  ClashSummary,
  DeckSlot,
  FallenFighter,
  FighterId,
  FighterRuntimeState,
  RoundNews,
  SchemeKind,
  Standing,
  TagTeamConfig,
  TagTeamLogEntry,
  TagTeamPlayerState,
  TagTeamState,
} from './types';

type Side = 0 | 1;
const SIDES = [0, 1] as const;
const grid = (): Standing => [[0, 0], [0, 0]];
const otherOf = (side: Side): Side => (side === 0 ? 1 : 0);

/** The seventh Rage: the board has six paws, then the bear. */
export const BEAR_RAGE = 7;
/** Where the arrow on Maman Brijit's board leads. */
const BRIJIT_COMES_BACK_WITH = 4;
/** A device that is behind tells the turns it missed from here. Older turns lose their picture of the table. */
const TURNS_WITH_TABLE = 3;

function cloneTagState(state: TagTeamState): TagTeamState {
  return structuredClone(state);
}

function addTagLog(
  state: TagTeamState,
  category: TagTeamLogEntry['category'],
  message: string
): void {
  state.nextUid += 1;
  state.log.unshift({
    id: `tt_${state.nextUid}`,
    round: state.round,
    category,
    message,
    no: state.clashCount ?? 0,
  });
  if (state.log.length > 160) state.log.length = 160;
}

function nextSlotUid(state: TagTeamState): string {
  state.nextUid += 1;
  return `slot_${state.nextUid}`;
}

// ============================================================================
// WORDS
// ============================================================================

/** "the Golem", for the middle of a sentence. */
export const nameOf = (id: FighterId): string => FIGHTERS[id].name.replace(/^The /, 'the ');

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const PLURAL: readonly FighterId[] = ['the-fey-folk', 'the-wild-bunch'];

/** "Joan attacks", but "the Fey Folk attack". */
const does = (id: FighterId, verb: string): string => (PLURAL.includes(id) ? verb : `${verb}s`);
const has = (id: FighterId): string => (PLURAL.includes(id) ? 'have' : 'has');

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Card names such as "Berserk!" already end a sentence. */
const stop = (text: string): string => (/[!?.…”]$/.test(text) ? text : `${text}.`);

// ============================================================================
// SETUP
// ============================================================================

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
    base.divineVoice = -1;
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
    base.feyActive = null;
    base.feySpirits = 1; // One Spirit is there from the start; with the three who fall it makes four.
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
    idx: Side,
    cfg: TagTeamConfig['players'][0]
  ): TagTeamPlayerState => {
    const f0 = makeFighterRuntime(cfg.fighterIds[0], rng);
    const f1 = makeFighterRuntime(cfg.fighterIds[1], rng);

    const d0 = FIGHTERS[f0.fighterId];
    const d1 = FIGHTERS[f1.fighterId];
    if (d0.partnerStartingPowerBonus) f1.power += d0.partnerStartingPowerBonus;
    if (d1.partnerStartingPowerBonus) f0.power += d1.partnerStartingPowerBonus;

    // One starting card of each fighter; everything else is the Build deck.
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
    roundClashes: [],
    clashCount: 0,
    winnerIndex: null,
    winReason: null,
    autoFightReady: [false, false],
    log: [],
    nextUid: uidCounter,
    ...(config.arthursLegacy ? { arthursLegacy: true } : {}),
  };

  const team = (side: Side) =>
    `${state.players[side].name} (${state.players[side].fighters.map((f) => nameOf(f.fighterId)).join(' and ')})`;
  addTagLog(state, 'system', `${team(0)} against ${team(1)}.`);

  for (const side of SIDES) {
    for (const event of nextFey(state, side)) addTagLog(state, 'bonus', event.label);
  }

  return state;
}

/** Before the first turn of the match everybody may still say which of the two starting cards comes first. */
export function swapStartingOrder(
  state: TagTeamState,
  playerIndex: Side
): TagTeamState {
  if (state.round !== 1 || state.phase !== 'fight' || state.fightTurnIndex > 0 || state.roundClashes.length > 0) {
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

// ============================================================================
// SMALL HELPERS OF THE FIGHT
// ============================================================================

function getFighterIdx(player: TagTeamPlayerState, fid: FighterId): Side {
  return player.fighters[0].fighterId === fid ? 0 : 1;
}

function findSheriffHolder(state: TagTeamState): { side: Side; fIdx: Side } | null {
  for (const s of SIDES) {
    for (const fi of SIDES) {
      if (state.players[s].fighters[fi].hasSheriffToken) {
        return { side: s, fIdx: fi };
      }
    }
  }
  return null;
}

function giveSheriffToken(state: TagTeamState, toSide: Side, toFIdx: Side): void {
  for (const s of SIDES) {
    for (const fi of SIDES) {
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
  attackerSide: Side;
  attackerFighter: FighterRuntimeState;
  targetSide: Side;
  targetFIdx: Side;
  power: number;
  sourceCardId: string;
  /** What the number is made of when it is not simply the fighter's Power. */
  why?: string;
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

// ============================================================================
// CHOICES IN THE FIGHT: Merlin's Tree and the Fey Folk
// ============================================================================

/** Something that happened outside the cards, with who gets what. */
interface TurnEvent {
  label: string;
  badge: string;
  side: Side;
  fighterId: FighterId;
  power?: { fi: Side; delta: number };
}

function getMerlin(player: TagTeamPlayerState): { f: FighterRuntimeState; idx: Side } | null {
  const idx = player.fighters.findIndex((f) => f.fighterId === 'merlin');
  return idx === -1 ? null : { f: player.fighters[idx], idx: idx as Side };
}

function describeNode(nodeId: string): string {
  const n = TREE_NODES[nodeId];
  if (!n) return nodeId;
  const where = n.branch ? `the ${TREE_BRANCH_LABEL[n.branch]}` : n.id === 'up' ? 'the trunk' : 'the roots';
  return n.actions.length ? `${where}: ${describeTreeActions(n.actions)}` : where;
}

/** Moves Merlin's marker onto `nodeId`; at a Branch end, takes the next Pool marker (+1 Power). */
function moveTreeMarker(state: TagTeamState, side: Side, nodeId: string): TurnEvent[] {
  const m = getMerlin(state.players[side]);
  if (!m || !m.f.treeMarkers || m.f.treeActive == null) return [];
  const f = m.f;
  f.treeMarkers![f.treeActive!] = nodeId;
  const event: TurnEvent = {
    label: `Merlin’s marker moves to ${describeNode(nodeId)}.`,
    badge: 'Tree',
    side,
    fighterId: 'merlin',
  };
  if (TREE_NODES[nodeId].end) {
    if ((f.treePool ?? 0) > 0) {
      f.treePool = (f.treePool ?? 0) - 1;
      f.treeMarkers!.push('root');
      f.treeActive = f.treeMarkers!.length - 1;
      f.power += 1;
      event.power = { fi: m.idx, delta: 1 };
      event.label += ' That is the end of a branch: he gets 1 Power, and a new marker starts.';
    } else {
      f.treeActive = null;
      event.label += ' That was his last marker.';
    }
  }
  return [event];
}

/** Simple, deterministic AI preference for Merlin's Tree: Attack > Direct Damage > Block > Heal. */
function aiPickTreeMove(options: string[]): string {
  const rank = (id: string): number => {
    const n = TREE_NODES[id];
    let v = 0;
    for (const a of n.actions) {
      v += a.kind === 'attack' || a.kind === 'partnerAttack' ? 3 : a.kind === 'direct' ? 2.5 * a.amount : a.kind === 'heal' ? 1.2 * a.amount : 2;
    }
    return v + (n.branch === 'attack' ? 0.5 : n.branch === 'direct' ? 0.4 : 0);
  };
  return [...options].sort((a, b) => rank(b) - rank(a) || a.localeCompare(b))[0];
}

/**
 * Applies `steps` moves of Merlin's marker. Where only one way is open it goes there; at a real fork the
 * fight waits for the person who plays him (a computer player chooses at once).
 */
function advanceKnowledge(state: TagTeamState, side: Side, moves: number): TurnEvent[] {
  const events: TurnEvent[] = [];
  let remaining = moves;
  state.pendingKnowledge = null;
  while (remaining > 0) {
    const m = getMerlin(state.players[side]);
    if (!m) break;
    if (m.f.treeActive == null) {
      events.push({ label: 'All of Merlin’s markers have reached the end of a branch.', badge: 'Tree', side, fighterId: 'merlin' });
      break;
    }
    const options = legalTreeMoves(m.f.treeMarkers ?? [], m.f.treeActive);
    if (options.length === 0) break;
    if (options.length > 1 && !state.players[side].isAi) {
      state.pendingKnowledge = { side, fighterIdx: m.idx, remaining };
      break;
    }
    events.push(...moveTreeMarker(state, side, options.length === 1 ? options[0] : aiPickTreeMove(options)));
    remaining -= 1;
  }
  return events;
}

/** Merlin's player picks the space his Special marker advances onto. */
export function chooseKnowledgeMove(
  state: TagTeamState,
  side: Side,
  nodeId: string
): TagTeamState {
  const pend = state.pendingKnowledge;
  if (!pend || pend.side !== side) return state;
  const m = getMerlin(state.players[side]);
  if (!m) return state;
  if (!legalTreeMoves(m.f.treeMarkers ?? [], m.f.treeActive ?? null).includes(nodeId)) return state;
  const next = cloneTagState(state);
  const events = [
    ...moveTreeMarker(next, side, nodeId),
    ...advanceKnowledge(next, side, pend.remaining - 1),
  ];
  for (const e of events) addTagLog(next, 'bonus', e.label);
  return next;
}

/** Which of the Fey Folk is in the ring. In matches saved before they could be chosen, the first one standing. */
export function feyInRing(f: FighterRuntimeState): 0 | 1 | 2 | null {
  if (f.feyActive !== undefined) return f.feyActive;
  const first = (f.feySprites ?? []).findIndex((hp) => hp > 0);
  return first === -1 ? null : (first as 0 | 1 | 2);
}

/** Who of the Fey Folk may come into the ring now. */
export function feyOptions(f: FighterRuntimeState): (0 | 1 | 2)[] {
  if (f.fighterId !== 'the-fey-folk' || feyInRing(f) !== null) return [];
  return ([0, 1, 2] as const).filter((i) => (f.feySprites?.[i] ?? 0) > 0);
}

function feyEnters(state: TagTeamState, side: Side, i: 0 | 1 | 2): TurnEvent {
  const player = state.players[side];
  const fi = getFighterIdx(player, 'the-fey-folk');
  const who = FEY_FOLK[i];
  const gets: Side = who.gives === 'self' ? fi : otherOf(fi);
  player.fighters[fi].feyActive = i;
  player.fighters[gets].power += 1;
  const fighterId = player.fighters[gets].fighterId;
  return {
    label: `${capital(who.name)} comes into the ring with ${who.health} health, and ${nameOf(fighterId)} ${does(fighterId, 'get')} 1 Power.`,
    badge: '+1 Power',
    side,
    fighterId,
    power: { fi: gets, delta: 1 },
  };
}

/** Brings the next of the Fey Folk into the ring, or waits for the player if there is a choice. */
function nextFey(state: TagTeamState, side: Side): TurnEvent[] {
  const player = state.players[side];
  const fi = getFighterIdx(player, 'the-fey-folk');
  const options = feyOptions(player.fighters[fi]);
  if (options.length === 0) return [];
  if (options.length > 1 && !player.isAi) {
    state.pendingFey = { side, fighterIdx: fi };
    return [];
  }
  return [feyEnters(state, side, options[0])];
}

/** The player of the Fey Folk says who comes first, or next. */
export function chooseFey(state: TagTeamState, side: Side, i: 0 | 1 | 2): TagTeamState {
  const pend = state.pendingFey;
  if (!pend || pend.side !== side) return state;
  if (!feyOptions(state.players[side].fighters[pend.fighterIdx]).includes(i)) return state;
  const next = cloneTagState(state);
  next.pendingFey = null;
  addTagLog(next, 'bonus', feyEnters(next, side, i).label);
  return next;
}

/** The seat the fight waits for in the middle of a round, because its player has to choose something. */
export function seatToChoose(state: TagTeamState): Side | null {
  if (state.winnerIndex !== null) return null;
  return state.pendingFey?.side ?? state.pendingKnowledge?.side ?? null;
}

// ============================================================================
// THE HEALTH TRACK
// ============================================================================

type TrackEvent = 'stop' | 'power' | 'serpent' | 'scheme' | 'fey-fell' | 'fey-full' | 'past-the-end';

/** Moves a health marker space by space, with Stops, and then applies the icons it passed. */
function moveHealth(
  fighter: FighterRuntimeState,
  partner: FighterRuntimeState,
  delta: number
): TrackEvent[] {
  // The Broken Blade can no longer Lose or Gain HP (Fighters' Guide p.4).
  if (delta === 0 || fighter.isBroken) return [];

  if (fighter.fighterId === 'the-fey-folk' && fighter.feySprites) {
    const i = feyInRing(fighter);
    if (i === null) return [];
    const max = FEY_FOLK[i].health;
    const before = fighter.feySprites[i];
    const after = Math.max(0, Math.min(max, before + delta));
    fighter.feySprites[i] = after;
    fighter.hp = fighter.feySprites[0] + fighter.feySprites[1] + fighter.feySprites[2];
    if (after === 0 && before > 0) {
      fighter.feyActive = null;
      fighter.feySpirits = Math.min(4, (fighter.feySpirits ?? 1) + 1);
      return ['fey-fell'];
    }
    if (before < max && after === max) {
      (FEY_FOLK[i].gives === 'self' ? fighter : partner).power += 1;
      return ['fey-full'];
    }
    return [];
  }

  const isBrijit = fighter.fighterId === 'maman-brijit';
  if (fighter.hp <= 0 && delta > 0 && !isBrijit) return [];

  const icons = fighter.isBear ? {} : FIGHTERS[fighter.fighterId].healthTrackIcons;
  const lastSpace = isBrijit ? -2 : 0;
  const step = delta > 0 ? 1 : -1;
  const events: TrackEvent[] = [];
  const passed: TrackEvent[] = [];

  for (let left = Math.abs(delta); left > 0; left--) {
    const nextHp = fighter.hp + step;
    if (nextHp > fighter.maxHp || nextHp < lastSpace) break;
    fighter.hp = nextHp;
    const icon = icons[nextHp];
    if (icon === 'stop') {
      if (left > 1) events.push('stop');
      break;
    }
    if (icon === 'power_1') passed.push('power');
    else if (icon === 'flip_serpent') passed.push('serpent');
    else if (icon === 'unleash_scheme') passed.push('scheme');
  }

  for (const event of passed) {
    if (event === 'power') fighter.power += 1;
    if (event === 'serpent') fighter.serpentSide = fighter.serpentSide === 'white' ? 'black' : 'white';
  }
  if (isBrijit && fighter.hp <= -2) events.push('past-the-end');
  return [...events, ...passed];
}

/** The health that counts right now: for the Fey Folk that is only the one in the ring. */
function healthInRing(f: FighterRuntimeState): number {
  if (f.fighterId !== 'the-fey-folk' || !f.feySprites) return f.hp;
  const i = feyInRing(f);
  return i === null ? 0 : f.feySprites[i];
}

// ============================================================================
// ONE TURN
// ============================================================================

interface Change {
  side: Side;
  fi: Side;
  hp?: number;
  power?: number;
}

/** What a turn adds up before it is applied: everything on the two cards happens at once. */
interface Tally {
  direct: Standing;
  attack: Standing;
  heal: Standing;
  power: Standing;
}

const newTally = (): Tally => ({ direct: grid(), attack: grid(), heal: grid(), power: grid() });

/** Turns over the next pair of cards and works out everything it does. */
export function resolveNextClash(state: TagTeamState): TagTeamState {
  if (state.phase !== 'fight' || state.winnerIndex !== null) return state;
  if (seatToChoose(state) !== null || isFightRoundFinished(state)) return state;

  const next = cloneTagState(state);
  const idx = next.fightTurnIndex;
  const [p0, p1] = next.players;
  const slots = [p0.fightDeck[idx], p1.fightDeck[idx]] as const;
  if (!slots[0] || !slots[1]) return state;
  const no = (next.clashCount ?? 0) + 1;
  next.clashCount = no;

  slots[0].revealedEver = true;
  slots[1].revealedEver = true;
  const cards = [ALL_FIGHT_CARDS[slots[0].cardId], ALL_FIGHT_CARDS[slots[1].cardId]] as const;

  const at = (side: Side, fi: Side): FighterRuntimeState => next.players[side].fighters[fi];
  const aIdx: [Side, Side] = [
    getFighterIdx(p0, cards[0].fighterId),
    getFighterIdx(p1, cards[1].fighterId),
  ];
  const partIdx: [Side, Side] = [otherOf(aIdx[0]), otherOf(aIdx[1])];
  p0.activeFighterIndex = aIdx[0];
  p1.activeFighterIndex = aIdx[1];
  const activeF = [at(0, aIdx[0]), at(1, aIdx[1])] as const;
  const partnerF = [at(0, partIdx[0]), at(1, partIdx[1])] as const;

  // Everything that counts as it was at the start of the turn.
  const startPower: [number, number] = [activeF[0].power, activeF[1].power];
  const startPartnerPower: [number, number] = [partnerF[0].power, partnerF[1].power];
  const startSpirits: [number, number] = [activeF[0].feySpirits ?? 0, activeF[1].feySpirits ?? 0];
  const hadGolemAtStart = SIDES.map((s) => SIDES.map((fi) => Boolean(at(s, fi).hasGolemToken)));
  const timesToApply: [number, number] = [p0.doubleNextTurn ? 2 : 1, p1.doubleNextTurn ? 2 : 1];
  p0.doubleNextTurn = false;
  p1.doubleNextTurn = false;
  const brokenAtStart: [boolean, boolean] = [Boolean(activeF[0].isBroken), Boolean(activeF[1].isBroken)];
  const startScales: Standing = [
    [at(0, 0).scales ?? 0, at(0, 1).scales ?? 0],
    [at(1, 0).scales ?? 0, at(1, 1).scales ?? 0],
  ];
  const scaleGain = grid();
  const discardScales = [[false, false], [false, false]];
  const maskDown = grid();
  const sapRegen = [[false, false], [false, false]];
  const knowledgeGain: [number, number] = [0, 0];

  // --------------------------------------------------------------------------
  // Telling: every step says in plain words what happens, and shows the health and Power of all four after it.
  // --------------------------------------------------------------------------
  const real = (): { hp: Standing; power: Standing } => ({
    hp: [
      [Math.max(0, at(0, 0).hp), Math.max(0, at(0, 1).hp)],
      [Math.max(0, at(1, 0).hp), Math.max(0, at(1, 1).hp)],
    ],
    power: [
      [at(0, 0).power, at(0, 1).power],
      [at(1, 0).power, at(1, 1).power],
    ],
  });
  const steps: ClashStep[] = [];
  const changes: Change[][] = [];
  const tell = (step: Omit<ClashStep, 'id'>, ...change: Change[]) => {
    steps.push({ id: `${no}_${steps.length + 1}`, ...step, label: capital(step.label) });
    changes.push(change);
  };

  let shown = real();
  const { hp: preHp, power: prePower } = shown;
  let settled = 0;
  /**
   * Losses and heals of a turn count together, so the numbers of the single steps do not simply add up. This spreads
   * what has really changed over the steps told since the last time: nobody who fights on is ever shown without health.
   */
  const settle = () => {
    if (settled === steps.length) return;
    const now = real();
    const told = steps.slice(settled).map(() => ({ hp: grid(), power: grid() }));
    for (const what of ['hp', 'power'] as const) {
      for (const side of SIDES) {
        for (const fi of SIDES) {
          const moved = changes.slice(settled).map((list) =>
            list.reduce((sum, c) => sum + (c.side === side && c.fi === fi ? c[what] ?? 0 : 0), 0)
          );
          const from = shown[what][side][fi];
          const goal = now[what][side][fi];
          const floor = what === 'hp' && goal > 0 ? 1 : 0;
          const lost = moved.reduce((sum, d) => sum - Math.min(0, d), 0);
          const won = moved.reduce((sum, d) => sum + Math.max(0, d), 0);
          let value = from;
          let stillLost = lost;
          let stillWon = won;
          moved.forEach((d, i) => {
            if (d !== 0) {
              stillLost += Math.min(0, d);
              stillWon -= Math.max(0, d);
              const most = what === 'hp' ? Math.max(goal, at(side, fi).maxHp) : Infinity;
              value = Math.max(Math.min(value + d, goal + stillLost, most), goal - stillWon, floor);
            }
            told[i][what][side][fi] = value;
          });
          if (value !== goal) {
            // Changed by something without a number of its own, such as a Stop.
            const id = at(side, fi).fighterId;
            const named = steps.slice(settled).map((s) => s.targetFighterId).lastIndexOf(id);
            for (let i = named === -1 ? told.length - 1 : named; i < told.length; i++) told[i][what][side][fi] = goal;
          }
          if (what === 'hp' && lost > 0 && won > 0 && from - lost + won === goal) {
            const last = moved.reduce((found, d, i) => (d !== 0 ? i : found), 0);
            steps[settled + last].label += ` Together: ${from} − ${lost} + ${won} = ${goal}.`;
          }
          if (what === 'hp' && lost === 0 && goal - from < won && goal === at(side, fi).maxHp) {
            const id = at(side, fi).fighterId;
            const last = moved.reduce((found, d, i) => (d > 0 ? i : found), 0);
            steps[settled + last].label += ` ${capital(nameOf(id))} ${has(id)} full health ${goal === from ? 'already' : 'again'}.`;
          }
        }
      }
    }
    told.forEach((standing, i) => Object.assign(steps[settled + i], standing));
    settled = steps.length;
    shown = now;
  };

  const say = (
    kind: ClashStep['kind'],
    by: Side,
    to: { side: Side; fi: Side },
    badge: string,
    label: string,
    value: number | undefined,
    ...change: Change[]
  ) =>
    tell(
      {
        kind,
        actorSide: by,
        targetSide: to.side,
        actorFighterId: activeF[by].fighterId,
        targetFighterId: at(to.side, to.fi).fighterId,
        badge,
        label,
        ...(value === undefined ? {} : { value }),
      },
      ...change
    );
  const self = (side: Side) => ({ side, fi: aIdx[side] });
  const special = (by: Side, badge: string, label: string, to = self(by)) => say('special', by, to, badge, label, undefined);
  const nothing = (by: Side, label: string) => special(by, 'No effect', label);

  // --------------------------------------------------------------------------
  // What the cards add up. Nothing is applied before all of it is known.
  // --------------------------------------------------------------------------
  let tally = newTally();
  const attacks: PendingAttack[] = [];

  const hurt = (by: Side, side: Side, fi: Side, n: number, label?: string) => {
    tally.direct[side][fi] += n;
    const id = at(side, fi).fighterId;
    say('direct', by, { side, fi }, `−${n} health`, label ?? `${nameOf(id)} ${does(id, 'lose')} ${n} health.`, n, { side, fi, hp: -n });
  };
  const heal = (by: Side, side: Side, fi: Side, n: number, label?: string) => {
    if (n <= 0) return;
    tally.heal[side][fi] += n;
    const id = at(side, fi).fighterId;
    const from = activeF[by].fighterId;
    const text = from === id ? `${nameOf(id)} ${does(id, 'heal')} ${n}.` : `${nameOf(from)} ${does(from, 'heal')} ${nameOf(id)}: ${n} health.`;
    say('heal', by, { side, fi }, `+${n} health`, label ?? text, n, { side, fi, hp: n });
  };
  const gain = (by: Side, side: Side, fi: Side, n: number, label?: string) => {
    tally.power[side][fi] += n;
    const id = at(side, fi).fighterId;
    const text = `${nameOf(id)} ${does(id, n > 0 ? 'get' : 'lose')} ${Math.abs(n)} Power.`;
    say('power', by, { side, fi }, `${n > 0 ? '+' : '−'}${Math.abs(n)} Power`, label ?? text, Math.abs(n), { side, fi, power: n });
  };
  const givePower = (side: Side, from: Side, to: Side, n: number) => {
    tally.power[side][from] -= n;
    tally.power[side][to] += n;
    const a = at(side, from).fighterId;
    say('power', side, { side, fi: to }, `+${n} Power`, `${nameOf(a)} ${does(a, 'move')} ${n} Power to ${nameOf(at(side, to).fighterId)}.`, n,
      { side, fi: from, power: -n }, { side, fi: to, power: n });
  };
  const attack = (side: Side, target: Side, extra: Partial<PendingAttack> = {}) => {
    attacks.push({
      attackerSide: side,
      attackerFighter: activeF[side],
      targetSide: otherOf(side),
      targetFIdx: target,
      power: startPower[side],
      sourceCardId: cards[side].id,
      ...extra,
    });
  };
  const partnerAttack = (side: Side, extra: Partial<PendingAttack> = {}) =>
    attack(side, aIdx[otherOf(side)], { attackerFighter: partnerF[side], power: startPartnerPower[side], ...extra });

  // Merlin's Trees: the Actions under his markers are known at the start of the turn.
  const treeActs: [TreeAction[], TreeAction[]] = [[], []];
  for (const side of SIDES) {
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
  const treeHas = (side: Side, kind: TreeAction['kind']) => treeActs[side].some((a) => a.kind === kind);

  // The two cards turn over.
  tell({
    kind: 'reveal',
    actorSide: 'both',
    targetSide: 'both',
    badge: `Turn ${idx + 1}`,
    label: SIDES.map((s) => `${capital(nameOf(cards[s].fighterId))} ${does(cards[s].fighterId, 'play')} ${stop(cards[s].name)}`).join(' '),
  });
  for (const side of SIDES) {
    if (timesToApply[side] === 2) special(side, 'Twice', `Reanimation: ${cards[side].name} counts twice.`);
  }

  // Cards that cancel the other card (The Black Rooster, Entanglement, Merlin's Tree).
  const cancelled: [boolean, boolean] = [false, false];
  const cancel = (by: Side, label?: string) => {
    const opp = otherOf(by);
    cancelled[opp] = true;
    const id = activeF[by].fighterId;
    say('cancel', by, self(opp), 'Canceled', label ?? `${nameOf(id)} ${does(id, 'cancel')} ${cards[opp].name}: it does nothing.`, undefined);
  };
  const cancels = SIDES.map((s) => cardIsCancel(cards[s].id) || treeHas(s, 'cancel'));
  if (cancels[0]) cancel(0);
  if (cancels[1]) cancel(1);

  // Block kinds: plain Block, Deflect (back onto the opposing Active Fighter), or Excalibur's
  // Broken Unstable Aura (Deflect onto your own Partner).
  const blockKind: ('block' | 'deflect' | 'deflect_partner' | null)[] = [null, null];
  for (const side of SIDES) {
    if (cancelled[side]) continue;
    const cid = cards[side].id;
    if (cid === 'exc_unstable_aura' && brokenAtStart[side]) blockKind[side] = 'deflect_partner';
    else if (cid === 'exc_enchanted_scabbard' || treeHas(side, 'deflect')) blockKind[side] = 'deflect';
    else if (cardIsBlock(cid, slots[side].flipped) || treeHas(side, 'block')) blockKind[side] = 'block';
  }
  const hasBlock: [boolean, boolean] = [blockKind[0] !== null, blockKind[1] !== null];

  // Morgan's Deadly Diversion: if its Attack is not Blocked, the Opponent's card is Cancelled.
  for (const side of SIDES) {
    const opp = otherOf(side);
    if (cancelled[side] || cancelled[opp] || cards[side].id !== 'morgan_deadly_diversion' || hasBlock[opp]) continue;
    cancel(side, `Nobody blocks Morgan, so ${cards[opp].name} is canceled: it does nothing.`);
  }

  // Perceval's Knight Errant count (Quest for the Holy Grail counts 2, or 4 when doubled; 1 if Cancelled).
  for (const side of SIDES) {
    if (cards[side].fighterId !== 'perceval') continue;
    slots[side].percevalValue =
      cards[side].id === 'perceval_holy_grail' && !cancelled[side] ? 2 * timesToApply[side] : 1;
  }
  const percevalCount: [number, number] = [percevalCardsPlayed(p0, idx), percevalCardsPlayed(p1, idx)];

  /** The force of an attack, and what it is made of. */
  const forceOf = (atk: PendingAttack): { pw: number; why?: string } => {
    const f = atk.attackerFighter;
    if (f.fighterId === 'perceval') {
      const n = percevalCount[atk.attackerSide];
      return { pw: atk.power + n, why: `${atk.power} Power and ${count(n, 'Perceval card')} in this round` };
    }
    if (f.fighterId === 'the-green-knight' && !atk.deferredGk) {
      const extra = greenKnightTempPower(preHp[atk.attackerSide][getFighterIdx(next.players[atk.attackerSide], f.fighterId)]);
      if (extra > 0) return { pw: atk.power + extra, why: `${atk.power} Power and ${extra} for his low health` };
    }
    return { pw: atk.power, why: atk.why };
  };

  const gainDivineVoice = (side: Side) => {
    const joan = activeF[side];
    const step = ((joan.divineVoice ?? 0) + 1) % 4;
    joan.divineVoice = step;
    if (step === 1) gain(side, side, aIdx[side], 1, 'Joan’s Divine Voice reaches the purple cube: she gets 1 Power.');
    else if (step === 3) gain(side, side, partIdx[side], 1, `Joan’s Divine Voice reaches her partner: ${nameOf(partnerF[side].fighterId)} ${does(partnerF[side].fighterId, 'get')} 1 Power.`);
    else special(side, 'Voice', `Joan’s Divine Voice moves to a halo. The next step gives 1 Power${step === 0 ? '' : ' to her partner'}.`);
  };

  const gainShips = (side: Side, n: number) => {
    const f = activeF[side];
    f.ships = Math.min(20, (f.ships ?? 0) + n);
    special(side, `${f.ships} of 20 ships`, `${n === 1 ? 'A new ship' : `${n} new ships`}: Ching Shih has ${count(f.ships, 'ship')} now.`);
  };

  const gainRage = (side: Side) => {
    const f = activeF[side];
    f.rage = (f.rage ?? 0) + 1;
    special(side, `Rage ${Math.min(BEAR_RAGE, f.rage)} of ${BEAR_RAGE}`, `Bödvar gets 1 Rage: ${Math.min(BEAR_RAGE, f.rage)} of ${BEAR_RAGE}.`);
  };

  /** Shango's token. If the target does not burn yet, the fire on its partner goes out first (Fighters' Guide p.4). */
  const setAflame = (shangoSide: Side, targetSide: Side, targetFIdx: Side) => {
    const shango = next.players[shangoSide];
    const target = at(targetSide, targetFIdx);
    const partner = at(targetSide, otherOf(targetFIdx));
    let out = '';
    if (target.aflameTokens === 0 && partner.aflameTokens > 0) {
      shango.shangoSupplyAflame += partner.aflameTokens;
      partner.aflameTokens = 0;
      out = ` The fire on ${nameOf(partner.fighterId)} goes out.`;
    }
    if (shango.shangoSupplyAflame > 0) {
      shango.shangoSupplyAflame -= 1;
      target.aflameTokens += 1;
      special(shangoSide, `Aflame! ${target.aflameTokens} of 5`, `Shango sets ${nameOf(target.fighterId)} on fire: ${target.aflameTokens} of 5 Aflame! tokens.${out}`, { side: targetSide, fi: targetFIdx });
    }
  };

  // Poison takes half of what is left after everything else (Fighters' Guide p.9).
  const poisons: [number, number] = [0, 0];
  // Schemes that Milady's health track plays, after the cards.
  const trackSchemes: [number, number] = [0, 0];

  const plantScheme = (side: Side) => {
    const milady = next.players[side].fighters.find((f) => f.fighterId === 'milady');
    if (!milady?.schemeBag || !milady.plantedSchemes) return;
    const drawn = milady.schemeBag.shift();
    if (!drawn) {
      nothing(side, 'Milady has no Schemes left to hide.');
      return;
    }
    milady.plantedSchemes.push(drawn);
    special(side, `${milady.plantedSchemes.length} hidden`, `Milady hides a Scheme. She has ${milady.plantedSchemes.length} hidden now.`);
  };

  const playScheme = (side: Side, sink: PendingAttack[] = attacks, depth = 0) => {
    if (depth > 5) return;
    const mi = getFighterIdx(next.players[side], 'milady');
    const pi = otherOf(mi);
    const milady = at(side, mi);
    const partner = at(side, pi).fighterId;
    const opp = otherOf(side);
    const me = { side, fi: mi };
    const scheme = milady.plantedSchemes?.pop();
    if (!scheme) {
      say('special', side, me, 'No effect', 'Milady has no hidden Scheme to play.', undefined);
      return;
    }
    const foe = activeF[opp].fighterId;
    const what: Record<SchemeKind, string> = {
      attack_both: 'she attacks both fighters of the other team',
      attack_unleash: `she attacks ${nameOf(foe)} and plays one more Scheme`,
      partner_power_unleash: `${nameOf(partner)} ${does(partner, 'get')} 1 Power, and she plays one more Scheme`,
      partner_heal_6: `${nameOf(partner)} ${does(partner, 'heal')} 6`,
      self_power_2: 'she gets 2 Power',
      partner_power_2: `${nameOf(partner)} ${does(partner, 'get')} 2 Power`,
      poison_halve: `poison! At the end it takes half of the health that ${nameOf(foe)} still ${has(foe)}`,
      direct_4: 'all four fighters lose 1 health',
      both_power_1: `she and ${nameOf(partner)} get 1 Power each`,
    };
    const text = `Milady plays a Scheme: ${what[scheme]}.`;
    const strike = (target: Side) =>
      sink.push({
        attackerSide: side,
        attackerFighter: milady,
        targetSide: opp,
        targetFIdx: target,
        power: milady.power,
        sourceCardId: 'scheme',
      });
    switch (scheme) {
      case 'attack_both':
        say('special', side, me, 'Scheme', text, undefined);
        strike(aIdx[opp]);
        strike(partIdx[opp]);
        break;
      case 'attack_unleash':
        say('special', side, me, 'Scheme', text, undefined);
        strike(aIdx[opp]);
        playScheme(side, sink, depth + 1);
        break;
      case 'partner_power_unleash':
        gain(side, side, pi, 1, text);
        playScheme(side, sink, depth + 1);
        break;
      case 'partner_heal_6':
        heal(side, side, pi, 6, text);
        break;
      case 'self_power_2':
        gain(side, side, mi, 2, text);
        break;
      case 'partner_power_2':
        gain(side, side, pi, 2, text);
        break;
      case 'poison_halve':
        poisons[side] += 1;
        say('special', side, self(opp), 'Poison', text, undefined);
        break;
      case 'direct_4': {
        const all = SIDES.flatMap((s) => SIDES.map((fi) => ({ side: s, fi })));
        for (const { side: s, fi } of all) tally.direct[s][fi] += 1;
        tell(
          { kind: 'direct', actorSide: side, targetSide: 'both', actorFighterId: 'milady', badge: '−1 for all', value: 1, label: text },
          ...all.map((c) => ({ ...c, hp: -1 }))
        );
        break;
      }
      case 'both_power_1':
        tally.power[side][0] += 1;
        tally.power[side][1] += 1;
        say('power', side, me, '+1 Power each', text, 1, { side, fi: 0, power: 1 }, { side, fi: 1, power: 1 });
        break;
    }
  };

  /** Both partners get the same amount of Power. */
  const gainBoth = (side: Side, n: number) => {
    gain(side, side, aIdx[side], n);
    gain(side, side, partIdx[side], n);
  };

  // Fighters whose health nothing can change any more in this turn, and those who only cannot lose any.
  const untouched = new Set<FighterRuntimeState>();
  const losesNothing = new Set<FighterRuntimeState>();
  const twentyShips: [boolean, boolean] = [false, false];
  const allSpirits: [boolean, boolean] = [false, false];

  /** `again`: the second time, after the Golem's Reanimation. */
  const playCard = (side: Side, again: boolean) => {
    const opp = otherOf(side);
    const card = cards[side];
    const slot = slots[side];
    const me = activeF[side];
    const partner = partnerF[side];
    const foe = activeF[opp];
    const mine = aIdx[side];
    const mate = partIdx[side];
    const foeIdx = aIdx[opp];
    const foeMate = partIdx[opp];
    const power = startPower[side];
    let useTrees = false;

    switch (card.id) {
      // === BODVAR ===
      case 'bodvar_enrage':
        if (me.isBear) attack(side, foeIdx);
        else gainRage(side);
        break;
      case 'bodvar_berserk':
        attack(side, foeIdx);
        if (me.isBear) attack(side, foeMate);
        break;
      case 'bodvar_blood_ties':
        if (me.isBear) attack(side, foeIdx);
        else heal(side, side, mate, 2);
        break;
      case 'bodvar_spirit_trance':
        gain(side, side, mine, 2);
        break;

      // === CHING SHIH ===
      case 'ching_terror': {
        const ships = me.ships ?? 0;
        if (ships <= 7) attack(side, foeIdx);
        else if (ships <= 15) heal(side, side, mine, 2);
        else if (ships >= 20) {
          twentyShips[opp] = true;
          me.ships = 0;
          special(side, '20 ships!', '20 ships! Terror of the Seas takes both fighters of the other team down to 1 health.', self(opp));
        }
        gainShips(side, 1);
        break;
      }
      case 'ching_gunpowder_wine': {
        const ships = me.ships ?? 0;
        heal(side, side, mine, 3);
        if (ships >= 8 && ships <= 15) heal(side, side, mate, 3);
        break;
      }
      case 'ching_join_fleet':
        gainShips(side, 2);
        break;
      case 'ching_outmaneuvered':
        attack(side, foeIdx);
        gainShips(side, 1);
        break;
      case 'ching_raiding_party':
        if ((me.ships ?? 0) <= 7) gain(side, side, mate, 1);
        else nothing(side, 'Raiding Party only works with 7 ships or fewer.');
        break;
      case 'ching_revenge': {
        const ships = me.ships ?? 0;
        attack(side, foeIdx);
        if (ships >= 8 && ships <= 15) partnerAttack(side);
        break;
      }

      // === JOAN ===
      case 'joan_dieu':
        gainDivineVoice(side);
        break;
      case 'joan_divine_vision':
        heal(side, side, mine, 2);
        heal(side, side, mate, 2);
        break;
      case 'joan_hand_righteous':
        attack(side, foeIdx);
        gainDivineVoice(side);
        break;
      case 'joan_sword_michael':
        attack(side, foeIdx);
        break;

      // === MAMAN BRIJIT ===
      case 'brijit_chili_rum':
        hurt(side, side, mine, 1, 'The Chili Pepper Rum costs Maman Brijit 1 health.');
        attack(side, foeIdx);
        break;
      case 'brijit_sacrifice':
        hurt(side, side, mate, 1, `${nameOf(partner.fighterId)} ${does(partner.fighterId, 'lose')} 1 health for Maman Brijit.`);
        heal(side, side, mine, 4);
        break;
      case 'brijit_soul_embrace':
        hurt(side, side, mate, 1, `${nameOf(partner.fighterId)} ${does(partner.fighterId, 'lose')} 1 health for Maman Brijit.`);
        gain(side, side, mine, 1);
        break;

      // === MEPHISTO ===
      case 'mephisto_twin_serpents':
        if (me.serpentSide === 'black') attack(side, foeIdx);
        else gain(side, side, mine, 1, 'The white serpent: Mephisto gets 1 Power.');
        break;
      case 'mephisto_fury_damned':
        if (cards[opp].isStartingCard) hurt(side, opp, foeIdx, 4, `Fury of the Damned: ${cards[opp].name} is a starting card, so ${nameOf(foe.fighterId)} ${does(foe.fighterId, 'lose')} 4 health.`);
        else nothing(side, 'Fury of the Damned only works against a starting card.');
        break;
      case 'mephisto_serpent_pit':
        if (me.serpentSide === 'black') attack(side, foeIdx);
        else hurt(side, side, mine, 1, 'The white serpent bites Mephisto himself: 1 health.');
        break;
      case 'mephisto_serpent_void':
        heal(side, side, mine, me.serpentSide === 'white' ? 3 : 1, `The ${me.serpentSide} serpent: Mephisto heals ${me.serpentSide === 'white' ? 3 : 1}.`);
        break;

      case 'mephisto_drag_hell':
        special(side, 'Beware', 'Drag You to Hell: if Mephisto’s team would lose in this turn, it wins.');
        break;

      // === MILADY ===
      case 'milady_dressed':
        plantScheme(side);
        break;
      case 'milady_checkmate':
        playScheme(side);
        break;
      case 'milady_friends_close':
        if (power > 0) heal(side, side, mate, power);
        else nothing(side, 'Milady has 0 Power, so nobody heals.');
        break;
      case 'milady_licking_wounds':
        heal(side, side, mine, 2);
        break;
      case 'milady_stronger':
      case 'milady_stab_smile':
        attack(side, foeIdx);
        break;

      // === MORDRED ===
      case 'mordred_dark_power':
        if (power >= 8) attack(side, foeIdx);
        gain(side, side, mine, 1);
        break;

      // === SHANGO ===
      case 'shango_aflame':
        setAflame(side, opp, foeIdx);
        break;
      case 'shango_breath_fire':
        attack(side, foeIdx, withFlames(power, foe));
        break;
      case 'shango_cauterize':
        heal(side, side, mate, 3);
        break;
      case 'shango_lightning_strike':
        attack(side, foeIdx, withFlames(power, foe));
        attack(side, foeMate, withFlames(power, partnerF[opp]));
        attack(side, mate, { targetSide: side, ...withFlames(power, partner) });
        break;
      case 'shango_thunder_stone':
        if (startPartnerPower[side] > 0) givePower(side, mate, mine, 1);
        else nothing(side, `${nameOf(partner.fighterId)} ${has(partner.fighterId)} no Power to move.`);
        break;

      // === THE FEY FOLK ===
      case 'fey_legends':
        if (startSpirits[side] >= 4) {
          allSpirits[side] = true;
          special(side, 'All Spirits', 'All of the Fey Folk are Spirits, so All Legends Must Pass ends the match for them.');
        } else nothing(side, 'All Legends Must Pass: not all of the Fey Folk are Spirits yet, so they fight on.');
        break;
      case 'fey_fairy_ring':
        heal(side, side, mate, 2 * startSpirits[side], `Fairy Ring with ${count(startSpirits[side], 'Spirit')}: ${nameOf(partner.fighterId)} ${does(partner.fighterId, 'heal')} ${2 * startSpirits[side]}.`);
        break;
      case 'fey_spirit_storm':
        attack(side, foeIdx, {
          power: power + startSpirits[side],
          why: `${power} Power and ${count(startSpirits[side], 'Spirit')}`,
        });
        break;
      case 'fey_leshi':
        if (slot.flipped) gainBoth(side, 1);
        break;
      case 'fey_redcap':
        if (slot.flipped) {
          attack(side, foeIdx);
          partnerAttack(side);
        }
        break;
      case 'fey_green_man':
        if (slot.flipped) {
          heal(side, side, mine, 3);
          heal(side, side, mate, 3);
        }
        break;

      // === THE GOLEM ===
      case 'golem_protect':
        if (partner.hasGolemToken) attack(side, foeIdx);
        else {
          me.hasGolemToken = false;
          partner.hasGolemToken = true;
          special(side, 'Golem token', `The Golem gives its token to ${nameOf(partner.fighterId)}. From the next turn on it stops one attack.`, { side, fi: mate });
          hurt(side, side, mine, 3, 'That costs the Golem 3 health.');
        }
        break;
      case 'golem_fist_clay':
        attack(side, foeIdx);
        break;
      case 'golem_heal_wounded':
        heal(side, side, mate, 1);
        break;
      case 'golem_reanimation':
        next.players[side].doubleNextTurn = true;
        special(side, 'Next: twice', 'Reanimation: the next card of this team counts twice.');
        break;
      case 'golem_self_sacrifice':
        if (power > 0) givePower(side, mine, mate, 1);
        else nothing(side, 'The Golem has no Power to move.');
        break;

      // === THE WILD BUNCH ===
      case 'wild_corrupted_lawman': {
        const holder = findSheriffHolder(next);
        if (holder && holder.side === side && holder.fIdx === mine) {
          giveSheriffToken(next, opp, foeIdx);
          special(side, 'Sheriff token', `The Sheriff token goes to ${nameOf(foe.fighterId)}, and the Wild Bunch attack.`, self(opp));
          attack(side, foeIdx);
        } else if (holder && holder.side === opp) {
          gain(side, opp, holder.fIdx, 1);
          giveSheriffToken(next, side, mine);
          gain(side, side, mine, 1, 'The Wild Bunch take the Sheriff token back and get 1 Power.');
        } else nothing(side, 'Corrupted Lawman does nothing: the Sheriff token is with their own partner.');
        break;
      }
      case 'wild_hideout':
        heal(side, side, mine, 1);
        heal(side, side, mate, 1);
        break;
      case 'wild_keys_armory': {
        const holder = findSheriffHolder(next);
        if (holder) gain(side, holder.side, holder.fIdx, 2, `${nameOf(at(holder.side, holder.fIdx).fighterId)} ${has(at(holder.side, holder.fIdx).fighterId)} the Sheriff token and ${does(at(holder.side, holder.fIdx).fighterId, 'get')} 2 Power.`);
        giveSheriffToken(next, opp, foeIdx);
        special(side, 'Sheriff token', `The Sheriff token goes to ${nameOf(foe.fighterId)}.`, self(opp));
        break;
      }
      case 'wild_outlaw_doc':
        heal(side, side, mate, 3);
        break;
      case 'wild_gatling':
        if (me.hasSheriffToken) {
          attack(side, foeIdx);
          attack(side, foeMate);
        } else nothing(side, 'The Gatling Gun only works with the Sheriff token.');
        break;
      case 'wild_aint_talk':
        attack(side, foeMate);
        break;

      // === WONG FEI-HUNG ===
      case 'wong_harder_fall': {
        const supply = next.players[side];
        if (foe.concentrationTokens > 0) {
          foe.concentrationTokens -= 1;
          supply.wongSupplyConcentration += 1;
          special(side, 'Concentration', `Wong Fei-Hung takes his Concentration token back from ${nameOf(foe.fighterId)}.`, self(opp));
          attack(side, foeIdx, { power: startPower[opp], why: `the Power of ${nameOf(foe.fighterId)}` });
        } else if (supply.wongSupplyConcentration > 0) {
          supply.wongSupplyConcentration -= 1;
          foe.concentrationTokens += 1;
          special(side, 'Concentration', `Wong Fei-Hung puts a Concentration token on ${nameOf(foe.fighterId)}. Next time he attacks with that fighter’s own Power.`, self(opp));
        }
        break;
      }
      case 'wong_chi_focus':
        gain(side, side, mine, 1);
        heal(side, side, mate, 2);
        break;
      case 'wong_ging_bridge': {
        const n = Math.min(2, power);
        if (n > 0) givePower(side, mine, mate, n);
        else nothing(side, 'Wong Fei-Hung has no Power to move.');
        break;
      }
      case 'wong_tiger_fist':
        attack(side, foeIdx);
        break;

      // === ARTHUR'S LEGACY: EXCALIBUR ===
      case 'exc_sword_destiny':
        if (power >= 1) givePower(side, mine, mate, 1);
        else gain(side, side, mine, 1, 'Excalibur has no Power to move, so it gets 1 itself.');
        if (brokenAtStart[side]) hurtByTheBlade(side, 3);
        break;
      case 'exc_enchanted_scabbard':
      case 'exc_steel_on_steel':
        if (brokenAtStart[side]) hurtByTheBlade(side, 2);
        break;
      case 'exc_pendragons_wrath':
        partnerAttack(side);
        if (brokenAtStart[side]) hurtByTheBlade(side, 2);
        break;
      case 'exc_unleashed':
        hurt(side, side, mate, 2);
        if (brokenAtStart[side]) partnerAttack(side, { unblockable: true });
        break;
      case 'exc_unstable_aura':
        heal(side, side, mate, 3);
        break;
      case 'exc_what_should_not':
        // The Broken Blade can no longer be healed.
        if (brokenAtStart[side]) {
          hurt(side, side, mate, 2);
          hurt(side, opp, foeIdx, 2);
          hurt(side, opp, foeMate, 2);
        } else heal(side, side, mine, 1);
        break;

      // === ARTHUR'S LEGACY: MERLIN ===
      case 'merlin_master':
        knowledgeGain[side] += 1;
        useTrees = true;
        break;
      case 'merlin_dark_ritual':
        hurt(side, side, mine, 1);
        gain(side, side, mine, 1);
        break;
      case 'merlin_student':
        if (power + tally.power[side][mine] >= 1) {
          gain(side, side, mine, -1, 'Merlin gives up 1 Power to learn.');
          knowledgeGain[side] += 1;
        } else nothing(side, 'Merlin has no Power to give up, so he learns nothing.');
        break;
      case 'merlin_word_tongue':
      case 'merlin_standing_stones': {
        const payer = card.id === 'merlin_word_tongue' ? mine : mate;
        useTrees = (payer === mine ? power : startPartnerPower[side]) >= 1;
        const id = at(side, payer).fighterId;
        if (!useTrees) nothing(side, `${capital(nameOf(id))} ${has(id)} no Power to give up, so the Trees do nothing.`);
        else if (!again) gain(side, side, payer, -1, `${capital(nameOf(id))} ${does(id, 'give')} up 1 Power for the Trees.`);
        break;
      }

      // === ARTHUR'S LEGACY: MORGAN ===
      case 'morgan_eyes_see_all':
        if (cards[opp].isStartingCard) gain(side, side, mine, 1, `${cards[opp].name} is a starting card, so Morgan gets 1 Power.`);
        else nothing(side, 'My Eyes See All only works against a starting card.');
        break;
      case 'morgan_deadly_diversion':
        attack(side, foeIdx);
        break;

      // === ARTHUR'S LEGACY: PERCEVAL ===
      case 'perceval_questing_knight':
      case 'perceval_bleeding_lance':
        attack(side, foeIdx);
        break;
      case 'perceval_coup_de_grace': {
        const deck = next.players[side].fightDeck;
        const isMate = (i: number) => ALL_FIGHT_CARDS[deck[i]?.cardId]?.fighterId === partner.fighterId;
        if (idx >= 2 && isMate(idx - 1) && isMate(idx - 2)) {
          const left = (fi: Side) => (at(opp, fi).isBroken ? Infinity : preHp[opp][fi]);
          attack(side, left(foeMate) < left(foeIdx) ? foeMate : foeIdx);
        } else nothing(side, `Coup de Grâce does nothing: the 2 cards before it were not both ${nameOf(partner.fighterId)}’s.`);
        break;
      }
      case 'perceval_quest_begins':
        if (percevalCardsPlayed(next.players[side], idx - 1) === 0) attack(side, foeIdx);
        else heal(side, side, mine, 2);
        break;
      case 'perceval_vision_grail': {
        const all = SIDES.flatMap((s) => SIDES.map((fi) => ({ side: s, fi })));
        for (const { side: s, fi } of all) tally.power[s][fi] += 1;
        tell(
          { kind: 'power', actorSide: side, targetSide: 'both', actorFighterId: 'perceval', badge: '+1 Power for all', value: 1, label: 'Vision of the Grail: all four fighters get 1 Power.' },
          ...all.map((c) => ({ ...c, power: 1 }))
        );
        break;
      }
      case 'perceval_holy_grail':
        special(side, 'Counts as 2', 'Quest for the Holy Grail counts as 2 Perceval cards in this round.');
        break;

      // === ARTHUR'S LEGACY: THE DRAGON ===
      case 'dragon_hide_iron':
        gainScale(side);
        break;
      case 'dragon_dragonfire': {
        const scales = startScales[side][mine];
        attack(side, foeIdx, { power: power + scales, why: scales > 0 ? `${power} Power and ${count(scales, 'scale')}` : undefined });
        discardScales[side][mine] = true;
        break;
      }
      case 'dragon_soul_wyrm':
        gain(side, side, startScales[side][mine] === 0 ? mine : mate, 1);
        break;
      case 'dragon_tail_slash':
        attack(side, foeIdx);
        break;
      case 'dragon_under_wing':
        if (startScales[side][mine] > 0) heal(side, side, mate, startScales[side][mine]);
        else nothing(side, 'The Dragon has no scales, so nobody heals.');
        break;

      // === ARTHUR'S LEGACY: THE GREEN KNIGHT ===
      case 'gk_greenwood_sap':
        losesNothing.add(me);
        maskDown[side][mine] += 1;
        sapRegen[side][mine] = true;
        special(side, 'No loss', 'The Greenwood Sap: the Green Knight loses no health in this turn.');
        break;
      case 'gk_donning_mask':
        maskDown[side][mine] += 1;
        gainBoth(side, 1);
        break;
      case 'gk_might_greenwood':
        attack(side, foeIdx);
        break;
      case 'gk_mighty_battleaxe':
        hurt(side, side, mine, 2, 'The Battleaxe costs the Green Knight 2 health. After that he attacks.');
        attack(side, foeIdx, { deferredGk: true });
        break;

      default:
        break;
    }

    // Merlin's Trees: every Action under a Special marker counts as if it were printed on this card.
    if (useTrees && treeActs[side].length === 0) nothing(side, 'None of Merlin’s markers stands on an action yet, so the Trees do nothing.');
    for (const a of treeActs[side]) {
      if (a.kind === 'heal') heal(side, side, a.target === 'self' ? mine : mate, a.amount);
      else if (a.kind === 'attack') attack(side, a.target === 'opp' ? foeIdx : foeMate);
      else if (a.kind === 'partnerAttack') partnerAttack(side);
      else if (a.kind === 'direct') hurt(side, opp, a.target === 'opp' ? foeIdx : foeMate, a.amount);
    }
  };

  function withFlames(power: number, target: FighterRuntimeState): Partial<PendingAttack> {
    const n = target.aflameTokens;
    return { power: power + n, why: n > 0 ? `${power} Power and ${n} Aflame!` : undefined };
  }
  function hurtByTheBlade(side: Side, n: number) {
    const id = partnerF[side].fighterId;
    hurt(side, side, partIdx[side], n, `The Broken Blade also hurts ${nameOf(id)}: ${n} health.`);
  }
  function gainScale(side: Side) {
    scaleGain[side][aIdx[side]] += 1;
    special(side, '+1 scale', 'The Dragon grows a scale.');
  }

  for (const side of SIDES) {
    if (cancelled[side]) continue;
    for (let rep = 0; rep < timesToApply[side]; rep++) playCard(side, rep > 0);
  }

  // Cards that look at what the other card does. Those that attack come first.
  for (const side of SIDES) {
    const opp = otherOf(side);
    if (cancelled[side]) continue;
    if (cards[side].id === 'mordred_hidden_dagger') {
      if (attacks.some((a) => a.attackerSide === opp)) nothing(side, 'Hidden Dagger does nothing, because the other team attacks.');
      else for (let rep = 0; rep < timesToApply[side]; rep++) attack(side, aIdx[opp]);
    }
    if (cards[side].id === 'morgan_magical_mirror') {
      const n = Math.max(0, tally.power[opp][0]) + Math.max(0, tally.power[opp][1]);
      if (n === 0) nothing(side, 'The Magical Mirror does nothing, because the other team gets no Power.');
      else {
        for (let rep = 1; rep <= timesToApply[side]; rep++) {
          gain(side, side, aIdx[side], n, `Magical Mirror: the other team gets ${n} Power, so Morgan gets ${n}, too. Then she attacks.`);
          attack(side, aIdx[opp], { power: startPower[side] + n * rep });
        }
      }
    }
  }
  for (const side of SIDES) {
    const opp = otherOf(side);
    if (cancelled[side]) continue;
    if (cards[side].id === 'gk_green_chapel') {
      if (attacks.some((a) => a.attackerSide === opp && a.targetSide === side)) nothing(side, 'The Green Chapel does nothing, because the other team attacks.');
      else for (let rep = 0; rep < timesToApply[side]; rep++) heal(side, side, partIdx[side], 4, `Nobody attacks, so the Green Chapel heals ${nameOf(partnerF[side].fighterId)}: 4 health.`);
    }
    if (cards[side].id === 'gk_blow_for_blow') {
      if (attacks.some((a) => a.attackerSide === opp && a.attackerFighter === activeF[opp])) {
        special(side, 'Strikes back', 'A Blow for a Blow: first the Green Knight is hit, and then he strikes back.');
        for (let rep = 0; rep < timesToApply[side]; rep++) attack(side, aIdx[opp], { deferredGk: true });
      } else nothing(side, `The Green Knight only strikes back when ${nameOf(activeF[opp].fighterId)} ${does(activeF[opp].fighterId, 'attack')}.`);
    }
  }

  // --------------------------------------------------------------------------
  // Attacks and blocks
  // --------------------------------------------------------------------------
  const blockWorked: [boolean, boolean] = [false, false];
  const wasAttacked: [boolean, boolean] = [false, false];
  const powerBlocked: [number, number] = [0, 0];
  const bonusGiven = new Set<string>();
  const strikesLater: { atk: PendingAttack; side: Side; fi: Side }[] = [];

  /** An attack reaches somebody. The Golem's token or the Dragon's scales may still take it. */
  const land = (atk: PendingAttack, pw: number, side: Side, fi: Side, by: Side, actor: FighterId, text: string) => {
    const target = at(side, fi);
    const id = target.fighterId;
    const who = { actorSide: by, targetSide: side, actorFighterId: actor, targetFighterId: id, value: pw };
    if (hadGolemAtStart[side][fi] && target.hasGolemToken && id !== 'the-golem') {
      target.hasGolemToken = false;
      at(side, otherOf(fi)).hasGolemToken = true;
      tell({ kind: 'block', ...who, badge: 'Golem token', label: `${text}. The Golem’s token takes the attack for ${nameOf(id)} and goes back to the Golem.` });
      return;
    }
    if (atk.deferredGk) {
      strikesLater.push({ atk, side, fi });
      return;
    }
    let scales = 0;
    if (id === 'the-dragon' && !twentyShips[side]) {
      scales = Math.min(target.scales ?? 0, pw);
      target.scales = (target.scales ?? 0) - scales;
    }
    tally.attack[side][fi] += pw - scales;
    const rest = pw === 0 ? ', so nobody gets hurt.' : scales > 0 ? `. ${count(scales, 'scale')} of the Dragon ${scales === 1 ? 'stops' : 'stop'} ${scales} of it.` : '.';
    tell({ kind: 'attack', ...who, badge: `Attack ${pw}`, label: `${text}${rest}` }, { side, fi, hp: scales - pw });
  };

  const powerMoved = (side: Side, fi: Side) =>
    changes.slice(settled).reduce((sum, list) => sum + list.reduce((s, c) => s + (c.side === side && c.fi === fi ? c.power ?? 0 : 0), 0), 0);

  const resolveAttacks = (list: PendingAttack[]) => {
    for (const atk of list) {
      const from = atk.attackerSide;
      const to = atk.targetSide;
      const attacker = atk.attackerFighter.fighterId;
      const { pw, why } = forceOf(atk);
      const refSide = atk.sourceCardId === 'wong_harder_fall' ? to : from;
      const refFi = atk.sourceCardId === 'wong_harder_fall' ? atk.targetFIdx : getFighterIdx(next.players[from], attacker);
      const refStart = prePower[refSide][refFi];
      const moved = powerMoved(refSide, refFi);
      const powerShifted = !atk.deferredGk && Math.max(0, refStart + moved) !== refStart;
      const note = powerShifted
        ? why ? `${why}; Power at the start of the turn` : 'at the start of the turn'
        : why;
      const strike = `${capital(nameOf(attacker))} ${does(attacker, 'attack')} ${nameOf(at(to, atk.targetFIdx).fighterId)}${
        atk.deferredGk ? '' : ` with ${pw} Power${note ? ` (${note})` : ''}`
      }`;

      if (from !== to) {
        wasAttacked[to] = true;
        const block = atk.unblockable ? null : blockKind[to];
        if (block) {
          blockWorked[to] = true;
          powerBlocked[to] += atk.power;
          const blocker = activeF[to].fighterId;
          const stopped = `${strike}, but ${nameOf(blocker)} ${does(blocker, 'block')} it.`;
          const sendsOn = (side: Side, fi: Side, text: string) => {
            const id = at(side, fi).fighterId;
            say('block', to, self(to), 'Blocked', stopped, pw);
            land(atk, pw, side, fi, to, blocker, `${text} ${nameOf(id)}${atk.deferredGk ? '' : ` with ${pw} Power`}`);
          };
          if (block === 'deflect' && blockKind[from] === 'deflect') {
            say('block', to, self(to), 'Blocked', `${strike}. Both cards send attacks back, so nobody gets hurt.`, pw);
          } else if (block === 'deflect') sendsOn(from, aIdx[from], 'The attack goes back and hits');
          else if (block === 'deflect_partner') sendsOn(to, partIdx[to], 'The attack flies on and hits');
          else if (cards[to].id === 'brijit_you_are_mine') sendsOn(from, partIdx[from], 'You Are Mine sends the attack on. It hits');
          else say('block', to, self(to), 'Blocked', stopped, pw);
          continue;
        }
      }

      land(atk, pw, to, atk.targetFIdx, from, attacker, strike);

      // The bonus of an attack that got through: at most once a turn (rulebook p.15/18), also when the Golem's token took it.
      const key = `${from}:${atk.sourceCardId}`;
      if (bonusGiven.has(key)) continue;
      bonusGiven.add(key);
      const me = aIdx[from];
      if (atk.sourceCardId === 'dragon_tail_slash') gainScale(from);
      else if (atk.sourceCardId === 'gk_might_greenwood') maskDown[from][me] += 1;
      else if (atk.sourceCardId === 'joan_sword_michael') heal(from, from, me, startPower[from], `The attack got through, so Joan heals as much as she has Power: ${startPower[from]}.`);
      else if (atk.sourceCardId === 'shango_breath_fire') setAflame(from, to, atk.targetFIdx);
      else if (atk.sourceCardId === 'wild_gatling') hurt(from, from, me, 1, 'The Gatling Gun also costs the Wild Bunch 1 health.');
      else if (atk.sourceCardId === 'wong_tiger_fist' && startPower[from] > 0) givePower(from, me, partIdx[from], 1);
    }
  };

  resolveAttacks(attacks);

  // What a block gives when it stopped something, and cards that count on being attacked or blocked.
  const extraAttacks: PendingAttack[] = [];
  for (const side of SIDES) {
    if (cancelled[side]) continue;
    const opp = otherOf(side);
    const mine = aIdx[side];
    const mate = partIdx[side];
    const card = cards[side];
    const me = activeF[side];
    const name = nameOf(me.fighterId);

    if (blockWorked[side]) {
      switch (card.id) {
        case 'bodvar_rune_strength':
        case 'ching_spirited_defense':
        case 'exc_steel_on_steel':
          gain(side, side, mine, 1, `The block worked, so ${name} ${does(me.fighterId, 'get')} 1 Power.`);
          break;
        case 'bodvar_rune_transformation':
          gainRage(side);
          break;
        case 'ching_secret_harbor':
          gainShips(side, 3);
          break;
        case 'joan_holy_shield':
          gainDivineVoice(side);
          break;
        case 'mephisto_soul_siphon':
          heal(side, side, mine, powerBlocked[side], `The block worked, so Mephisto heals as much as the attack had Power: ${powerBlocked[side]}.`);
          break;
        case 'milady_so_predictable':
          playScheme(side, extraAttacks);
          break;
        case 'mordred_cloak':
          heal(side, side, mine, 3, 'The block worked, so Mordred heals 3.');
          break;
        case 'mordred_vicious_riposte':
          extraAttacks.push({
            attackerSide: side,
            attackerFighter: me,
            targetSide: opp,
            targetFIdx: aIdx[opp],
            power: startPower[side],
            sourceCardId: card.id,
          });
          special(side, 'Strikes back', 'The block worked, so Mordred strikes back.');
          break;
        case 'shango_wall_flame':
          gainBoth(side, 1);
          break;
        case 'fey_leshi':
        case 'fey_redcap':
        case 'fey_green_man':
          slots[side].flipped = true;
          special(side, 'Turned over', `The block worked, so ${card.name} turns over. From the next round on the card shows its other side.`);
          break;
        case 'wild_bribe':
          giveSheriffToken(next, side, mine);
          special(side, 'Sheriff token', 'The block worked, so the Wild Bunch take the Sheriff token.');
          break;
        case 'wong_ging_balance': {
          const change = startPartnerPower[side] - me.power;
          me.power = startPartnerPower[side];
          say('power', side, self(side), `${me.power} Power`, `The block worked, so Wong Fei-Hung now has as much Power as ${nameOf(partnerF[side].fighterId)}: ${me.power}.`, undefined, { ...self(side), power: change });
          break;
        }
        case 'morgan_channel_power':
          gain(side, side, mate, 1, `The block worked, so ${nameOf(partnerF[side].fighterId)} ${does(partnerF[side].fighterId, 'get')} 1 Power.`);
          break;
        case 'morgan_crowsclaw':
          heal(side, side, mate, 2, `The block worked, so ${nameOf(partnerF[side].fighterId)} ${does(partnerF[side].fighterId, 'heal')} 2.`);
          break;
        case 'morgan_enchantress': {
          const [a, b] = [activeF[opp], partnerF[opp]];
          const turnsOn = (from: FighterRuntimeState, target: Side, power: number) =>
            extraAttacks.push({ attackerSide: opp, attackerFighter: from, targetSide: opp, targetFIdx: target, power, sourceCardId: card.id });
          turnsOn(a, partIdx[opp], startPower[opp]);
          turnsOn(b, aIdx[opp], startPartnerPower[opp]);
          special(side, 'Bewitched', `The block worked, so ${nameOf(a.fighterId)} and ${nameOf(b.fighterId)} attack each other.`, self(opp));
          break;
        }
        case 'perceval_chivalry':
          heal(side, side, mine, percevalCount[side], `The block worked. Perceval heals 1 for each of his cards in this round: ${percevalCount[side]}.`);
          heal(side, side, mate, percevalCount[side]);
          break;
        case 'dragon_heart_mountain':
          gainScale(side);
          break;
      }
    } else if (card.id === 'morgan_enchantress') {
      hurt(side, side, mine, 3, 'There was nothing to block, so the Enchantress costs Morgan 3 health.');
    } else if (blockKind[side] === 'block' || blockKind[side] === 'deflect') {
      nothing(side, `Nobody attacked, so ${name} had nothing to block.`);
    }

    if (card.id === 'bodvar_spirit_trance' && wasAttacked[side]) {
      hurt(opp, side, mine, 2, 'Bödvar was attacked in his trance, so he loses 2 more health.');
    }
    if (card.id === 'milady_stab_smile' && wasAttacked[side]) playScheme(side, extraAttacks);
    if (card.id === 'milady_stronger' && blockWorked[opp]) {
      gain(side, side, mine, 1, 'Milady’s attack was blocked, so she gets 1 Power.');
    }
  }
  resolveAttacks(extraAttacks);

  // Cards that take what the other team would heal.
  for (const side of SIDES) {
    const card = cards[side];
    if (cancelled[side] || !['brijit_eternal_youth', 'morgan_spiral_life'].includes(card.id)) continue;
    const opp = otherOf(side);
    const n = tally.heal[opp][0] + tally.heal[opp][1];
    if (n === 0) {
      nothing(side, `${card.name} does nothing, because nobody on the other team heals.`);
      continue;
    }
    tally.heal[opp] = [0, 0];
    if (card.id === 'brijit_eternal_youth') {
      heal(side, side, aIdx[side], n, `Eternal Youth: the other team does not heal. Maman Brijit gets the ${n} health instead.`);
      gain(side, side, aIdx[side], 2);
    } else {
      heal(side, side, aIdx[side], n, `Spiral of Life: the other team does not heal. Morgan gets the ${n} health instead.`);
      heal(side, side, partIdx[side], n, `${capital(nameOf(partnerF[side].fighterId))} ${does(partnerF[side].fighterId, 'get')} ${n} health, too.`);
    }
  }

  // --------------------------------------------------------------------------
  // Now it counts: Power first, then health
  // --------------------------------------------------------------------------
  const everybody = SIDES.flatMap((side) => SIDES.map((fi) => ({ side, fi, f: at(side, fi) })));

  /** Something that comes from the fighter's own board and not from a card. */
  const board = (kind: ClashStep['kind'], side: Side, fi: Side, badge: string, label: string, ...change: Change[]) => {
    const id = at(side, fi).fighterId;
    tell({ kind, actorSide: side, targetSide: side, actorFighterId: id, targetFighterId: id, badge, label }, ...change);
  };

  /** Moves a health marker and tells what the track adds to it. */
  const applyHealth = (side: Side, fi: Side, delta: number) => {
    const f = at(side, fi);
    if (delta === 0 || untouched.has(f) || (delta < 0 && losesNothing.has(f))) return;
    const name = nameOf(f.fighterId);
    const fey = feyInRing(f);
    for (const event of moveHealth(f, at(side, otherOf(fi)), delta)) {
      if (event === 'stop') board('special', side, fi, 'Stop', `The hand on ${name}’s health track means stop: the marker goes no further in one go.`);
      if (event === 'power') board('power', side, fi, '+1 Power', `${name}’s health marker passes a purple cube: 1 Power more.`, { side, fi, power: 1 });
      if (event === 'serpent') board('special', side, fi, 'Serpent', `Mephisto’s health marker passes the serpent, so his token turns to the ${f.serpentSide} side.`);
      if (event === 'scheme') {
        trackSchemes[side] += 1;
        board('special', side, fi, 'Scheme', 'Milady’s health marker passes the sign for a Scheme.');
      }
      if (event === 'fey-fell' && fey !== null) board('special', side, fi, `${f.feySpirits} of 4 Spirits`, `${capital(FEY_FOLK[fey].name)} has no health left and becomes a Spirit.`);
      if (event === 'fey-full' && fey !== null) {
        const gets = FEY_FOLK[fey].gives === 'self' ? fi : otherOf(fi);
        board('power', side, gets, '+1 Power', `${capital(FEY_FOLK[fey].name)} has full health again, and ${nameOf(at(side, gets).fighterId)} ${does(at(side, gets).fighterId, 'get')} 1 Power.`, { side, fi: gets, power: 1 });
      }
      if (event === 'past-the-end') {
        untouched.add(f);
        board('special', side, fi, 'Past the end', 'Maman Brijit’s health marker goes past both KO spaces. She will come back to life at the end of this turn.');
      }
    }
  };

  const applyTally = () => {
    for (const { side, fi } of everybody) {
      applyHealth(side, fi, tally.heal[side][fi] - tally.attack[side][fi] - tally.direct[side][fi]);
    }
  };
  const applyPower = () => {
    for (const { side, fi, f } of everybody) f.power = Math.max(0, f.power + tally.power[side][fi]);
  };

  /** Schemes from Milady's health track come after the cards (Fighters' Guide p.8), and Poison after all of them (p.9). */
  const schemesFromTheTrack = () => {
    for (let wave = 0; wave < 3 && (trackSchemes[0] > 0 || trackSchemes[1] > 0); wave++) {
      tally = newTally();
      const list: PendingAttack[] = [];
      for (const side of SIDES) {
        const n = trackSchemes[side];
        trackSchemes[side] = 0;
        for (let k = 0; k < n; k++) playScheme(side, list);
      }
      resolveAttacks(list);
      applyPower();
      applyTally();
      settle();
    }
    for (const side of SIDES) {
      const opp = otherOf(side);
      const foe = activeF[opp];
      for (; poisons[side] > 0; poisons[side]--) {
        const n = Math.floor(healthInRing(foe) / 2);
        if (n < 1 || untouched.has(foe) || losesNothing.has(foe)) continue;
        say('direct', side, self(opp), `−${n} health`, `The Poison takes half of the health of ${nameOf(foe.fighterId)}: ${n}.`, n, { ...self(opp), hp: -n });
        applyHealth(opp, aIdx[opp], -n);
        settle();
      }
    }
  };

  applyPower();
  for (const { side, fi, f } of everybody) {
    if (f.fighterId !== 'bodvar' || f.isBear || (f.rage ?? 0) < BEAR_RAGE) continue;
    // In the turn he changes, no loss and no healing counts for him, from any source (Fighters' Guide p.3).
    const was = f.hp;
    f.isBear = true;
    f.maxHp = 15;
    f.power += 3;
    f.hp = Math.min(15, f.power);
    untouched.add(f);
    board('special', side, fi, 'The bear!', `${BEAR_RAGE} Rage: Bödvar becomes the bear! He gets 3 Power and starts again with ${f.hp} health. Nothing else touches his health in this turn.`, { side, fi, hp: f.hp - was, power: 3 });
  }
  for (const { side, fi, f } of everybody) {
    if (!twentyShips[side] || untouched.has(f)) continue;
    const n = healthInRing(f) - 1;
    if (n > 0 && !losesNothing.has(f)) {
      say('direct', otherOf(side), { side, fi }, `−${n} health`, `Terror of the Seas: ${nameOf(f.fighterId)} ${does(f.fighterId, 'lose')} ${n} health.`, n, { side, fi, hp: -n });
      applyHealth(side, fi, -n);
    }
    untouched.add(f);
  }
  applyTally();
  settle();
  schemesFromTheTrack();

  // The Greenwood Mask, then the attacks the Green Knight held back, then new and used scales.
  for (const { side, fi, f } of everybody) {
    if (maskDown[side][fi] === 0) continue;
    const was = f.hp;
    f.maxHp = Math.max(0, f.maxHp - maskDown[side][fi]);
    f.hp = sapRegen[side][fi] ? f.maxHp : Math.min(f.hp, f.maxHp);
    board(f.hp > was ? 'heal' : 'special', side, fi, `At most ${f.maxHp}`,
      `The Greenwood Mask moves down: the Green Knight can have at most ${f.maxHp} health now.${sapRegen[side][fi] ? ' The Sap heals him up to there.' : ''}`,
      { side, fi, hp: f.hp - was });
  }
  for (const { atk, side, fi } of strikesLater) {
    tally = newTally();
    const extra = greenKnightTempPower(atk.attackerFighter.hp);
    const pw = atk.power + extra;
    const gkFi = getFighterIdx(next.players[atk.attackerSide], 'the-green-knight');
    const gkShifted = prePower[atk.attackerSide][gkFi] !== at(atk.attackerSide, gkFi).power;
    const gkNote = extra > 0
      ? `${atk.power} Power${gkShifted ? ' at the start of the turn' : ''} and ${extra} for his low health`
      : gkShifted ? 'Power at the start of the turn' : '';
    land({ ...atk, deferredGk: false }, pw, side, fi, atk.attackerSide, 'the-green-knight',
      `Now the Green Knight attacks ${nameOf(at(side, fi).fighterId)} with ${pw} Power${gkNote ? ` (${gkNote})` : ''}`);
    applyTally();
  }
  for (const { side, fi, f } of everybody) {
    if (f.fighterId !== 'the-dragon') continue;
    if (discardScales[side][fi] && startScales[side][fi] > 0) board('special', side, fi, 'No scales', 'The fire uses up all scales of the Dragon.');
    f.scales = discardScales[side][fi] ? 0 : Math.min(DRAGON_MAX_SCALES, (f.scales ?? 0) + scaleGain[side][fi]);
  }
  settle();
  schemesFromTheTrack();

  // What a card does after everything else.
  let bothLeave = false;
  for (const side of SIDES) {
    if (cancelled[side]) continue;
    const opp = otherOf(side);
    const me = activeF[side];
    const foe = activeF[opp];
    const card = cards[side];
    if (card.id === 'mephisto_twin_serpents') {
      me.serpentSide = me.serpentSide === 'white' ? 'black' : 'white';
      special(side, 'Serpent', `Mephisto’s token turns to the ${me.serpentSide} serpent.`);
    }
    if (card.id === 'milady_licking_wounds') {
      if (me.hp >= 16) plantScheme(side);
      else nothing(side, 'Milady hides no Scheme: for that she needs at least 16 health.');
    }
    if (card.id === 'mordred_execution') {
      const hp = healthInRing(foe);
      const id = foe.fighterId;
      if (hp < 1 || hp > 4) nothing(side, hp > 4 ? `Execution does nothing, because ${nameOf(id)} ${has(id)} more than 4 health.` : `Execution does nothing to ${nameOf(id)}.`);
      else if (untouched.has(foe) || losesNothing.has(foe)) nothing(side, `Execution does nothing, because ${nameOf(id)} cannot lose health in this turn.`);
      else {
        say('direct', side, self(opp), `−${hp} health`, `Execution: ${nameOf(id)} ${has(id)} only ${hp} health left and ${does(id, 'lose')} all of it.`, hp, { ...self(opp), hp: -hp });
        applyHealth(opp, aIdx[opp], -hp);
      }
    }
    if (card.id === 'wong_crippling_touch') {
      bothLeave = true;
      special(side, 'Out of the match', `Crippling Touch takes both cards of this turn out of the match: ${cards[opp].name} and itself.`, self(opp));
    }
  }
  settle();
  schemesFromTheTrack();

  // Without the two cards the next ones move up, so the turn number stays.
  if (bothLeave) for (const p of next.players) p.fightDeck.splice(idx, 1);
  else next.fightTurnIndex += 1;

  // --------------------------------------------------------------------------
  // The end of the turn
  // --------------------------------------------------------------------------
  for (const { side, fi, f } of everybody) {
    if (f.fighterId === 'maman-brijit' && f.hp <= -2) {
      f.hp = BRIJIT_COMES_BACK_WITH;
      f.power += 1;
      board('heal', side, fi, `${f.hp} health`, `Maman Brijit comes back to life with ${f.hp} health and gets 1 Power.`, { side, fi, hp: f.hp, power: 1 });
    }
    if (f.fighterId === 'excalibur' && !f.isBroken && f.hp <= 0) {
      f.hp = 0;
      f.isBroken = true;
      board('special', side, fi, 'Broken', 'Excalibur breaks, but it is not out. From now on nothing changes its health, and its cards also do what stands under “broken”.');
    }
  }

  const fallenOf = (side: Side): FallenFighter[] =>
    next.players[side].fighters
      .flatMap(({ fighterId, aflameTokens, hp }): FallenFighter[] => {
        if (aflameTokens >= 5) return [{ side, fighterId, how: 'burned' }];
        if (fighterId === 'the-fey-folk') return allSpirits[side] ? [{ side, fighterId, how: 'spirits' }] : [];
        return fighterId !== 'excalibur' && hp <= 0 ? [{ side, fighterId, how: 'ko' }] : [];
      })
      .sort((a, b) => Number(b.how === 'burned') - Number(a.how === 'burned'));
  const fallen = [fallenOf(0), fallenOf(1)];
  const lost = fallen.map((list) => list.length > 0);
  if (lost[0] || lost[1]) {
    const dragged = SIDES.find((s) => lost[s] && !cancelled[s] && cards[s].id === 'mephisto_drag_hell');
    // Five Aflame! tokens decide even a double knockout: that team loses (Fighters' Guide p.4).
    const burned = SIDES.filter((s) => fallen[s].some((f) => f.how === 'burned'));
    const winner: Side | 'draw' =
      dragged !== undefined ? dragged
      : lost[0] !== lost[1] ? (lost[0] ? 1 : 0)
      : burned.length === 1 ? otherOf(burned[0])
      : 'draw';
    const loser = winner === 'draw' ? null : otherOf(winner);
    const out = loser === null ? [...fallen[0], ...fallen[1]] : [...fallen[dragged ?? loser], ...fallen[otherOf(dragged ?? loser)]];
    const blow = [...steps].reverse().find(
      (s) => (s.kind === 'attack' || s.kind === 'direct') && s.targetFighterId === out[0].fighterId && s.actorSide !== out[0].side
    );
    next.winnerIndex = winner;
    next.phase = 'game_over';
    next.outcome = {
      fallen: out,
      ...(out[0].how === 'ko' && blow?.actorFighterId ? { by: { side: otherOf(out[0].side), fighterId: blow.actorFighterId } } : {}),
      ...(dragged !== undefined ? { dragged: true } : {}),
    };
    next.winReason = tellEnd(next);
    const main = out[0];
    tell({
      kind: 'ko',
      actorSide: winner === 'draw' ? 'both' : winner,
      targetSide: winner === 'draw' ? 'both' : dragged !== undefined ? otherOf(dragged) : main.side,
      ...(winner === 'draw' || dragged !== undefined ? {} : { targetFighterId: main.fighterId }),
      badge: winner === 'draw' ? 'Both knocked out' : dragged !== undefined ? 'Turned around!' : main.how === 'burned' ? 'Burned' : main.how === 'spirits' ? 'All Spirits' : 'Knocked out',
      label: next.winReason,
    });
  } else {
    const events: TurnEvent[] = [];
    for (const side of SIDES) events.push(...nextFey(next, side));
    for (const side of SIDES) if (knowledgeGain[side] > 0) events.push(...advanceKnowledge(next, side, knowledgeGain[side]));
    for (const e of events) {
      const fi = getFighterIdx(next.players[e.side], e.fighterId);
      board(e.power ? 'power' : 'special', e.side, fi, e.badge, e.label, ...(e.power ? [{ side: e.side, fi: e.power.fi, power: e.power.delta }] : []));
    }
  }
  settle();

  const summary: ClashSummary = {
    no,
    before: {
      turn: idx,
      teams: state.players.map(({ fighters, activeFighterIndex, fightDeck, doubleNextTurn }) => ({ fighters, activeFighterIndex, fightDeck, doubleNextTurn })),
    },
    round: next.round,
    turnNumber: idx + 1,
    p1CardId: cards[0].id,
    p2CardId: cards[1].id,
    p1CardFlipped: state.players[0].fightDeck[idx].flipped,
    p2CardFlipped: state.players[1].fightDeck[idx].flipped,
    p1FighterId: cards[0].fighterId,
    p2FighterId: cards[1].fighterId,
    preHp,
    prePower,
    steps,
  };
  next.roundClashes.push(summary);
  for (const old of next.roundClashes.slice(0, -TURNS_WITH_TABLE)) delete old.before;

  const played = SIDES.map((s) => `${capital(nameOf(cards[s].fighterId))} (${cards[s].name})`);
  addTagLog(
    next,
    'clash',
    `Round ${next.round}, turn ${idx + 1}: ${played[0]} against ${nameOf(cards[1].fighterId)} (${cards[1].name}). ${steps.slice(1).filter((s) => s.kind !== 'ko').map((s) => s.label).join(' ')}`
  );
  if (next.winReason) addTagLog(next, 'ko', next.winReason);

  return next;
}

/** How the match ended, for the log. The end window says the same with "you" and "your". */
function tellEnd(state: TagTeamState): string {
  const { winnerIndex: winner, outcome, players } = state;
  const fallen = outcome?.fallen ?? [];
  if (winner === null || fallen.length === 0) return '';
  if (winner === 'draw') {
    const [a, b] = SIDES.map((s) => nameOf(fallen.find((f) => f.side === s)!.fighterId));
    return `A draw: ${a} and ${b} were knocked out in the same turn.`;
  }
  const name = players[winner].name;
  const [{ fighterId, how }] = fallen;
  if (outcome?.dragged) return `${name} wins! Mephisto’s team was about to lose, but Drag You to Hell turns that around.`;
  if (how === 'burned') {
    const both = fallen.some((f) => f.side === winner) ? 'Both teams lost a fighter in this turn, but burning decides: five' : 'Five';
    return `${name} wins! ${both} Aflame! tokens have burned ${nameOf(fighterId)}.`;
  }
  if (how === 'spirits') return `${name} wins! All of the Fey Folk are Spirits, and All Legends Must Pass ends the match.`;
  return `${name} wins! ${outcome?.by ? `${capital(nameOf(outcome.by.fighterId))} ${has(outcome.by.fighterId)} knocked out ${nameOf(fighterId)}` : `${capital(nameOf(fighterId))} ${PLURAL.includes(fighterId) ? 'are' : 'is'} knocked out`}.`;
}

// ============================================================================
// WHO IS READY: the first turn of a round and the Build step wait for everybody
// ============================================================================

/** What a tap on "turn over the next card" was meant for. The second half of a double tap finds another moment. */
export const fightMoment = (state: TagTeamState): string =>
  `${state.round}.${state.phase}.${state.clashCount ?? 0}`;

/** Between two rounds nobody should miss anything. The same goes for cards that turn over by themselves. */
export const waitsForAll = (state: TagTeamState): boolean =>
  state.roundClashes.length === 0 || isFightRoundFinished(state) || getAutoFightStatus(state).agreed;

function passGate(state: TagTeamState): TagTeamState {
  if (!SIDES.every((s) => state.players[s].isAi || state.ready?.[s])) return state;
  const next: TagTeamState = { ...state, ready: [false, false] };
  return isFightRoundFinished(next) ? enterBuildPhase(next) : resolveNextClash(next);
}

/** These seats are ready for what comes next in the fight: the next pair of cards, or the Build step. */
export function goOn(state: TagTeamState, sides: readonly Side[], moment: string): TagTeamState {
  if (state.phase !== 'fight' || state.winnerIndex !== null || seatToChoose(state) !== null) return state;
  if (moment !== fightMoment(state)) return state;
  if (!waitsForAll(state)) return resolveNextClash(state);
  const ready = SIDES.map((s) => sides.includes(s) || Boolean(state.ready?.[s])) as [boolean, boolean];
  return passGate({ ...state, ready });
}

// ============================================================================
// THE BUILD STEP
// ============================================================================

export function enterBuildPhase(state: TagTeamState): TagTeamState {
  if (state.phase !== 'fight' || state.winnerIndex !== null) return state;
  if (seatToChoose(state) !== null || !isFightRoundFinished(state)) return state;

  const next = cloneTagState(state);

  // Whoever cannot draw three cards ends the match: nobody wins (rulebook p.15).
  if (next.players.some((p) => p.buildDeck.length < 3)) {
    next.winnerIndex = 'draw';
    next.phase = 'game_over';
    next.outcome = { fallen: [] };
    next.winReason = 'A draw: there are no three new cards left to choose from, and all four fighters still stand.';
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
  addTagLog(next, 'system', `Round ${next.round} is over. Both players add one new card to their row.`);

  return computerBuilds(computerBuilds(next, 0), 1);
}

/** A computer seat chooses its new card, if it is its turn to choose. */
function computerBuilds(state: TagTeamState, side: Side): TagTeamState {
  const p = state.players[side];
  if (state.phase !== 'build' || !p.isAi || p.buildLocked || p.crowWaiting) return state;
  const pick = chooseAiBuildChoice(state, side);
  return pick ? commitBuildChoice(state, side, pick.cardId, pick.insertIndex) : state;
}

/** Crow's Eye: once the other player has picked, Morgan's player sees that card and draws 3. */
function revealCrowsEye(state: TagTeamState, morganSide: Side, seenCardId: string): void {
  const p = state.players[morganSide];
  if (!p.crowWaiting) return;
  p.crowWaiting = false;
  p.crowSeenCardId = seenCardId;
  p.buildOptions = p.buildDeck.splice(0, 3);
  addTagLog(state, 'system', `Crow’s Eye: ${state.players[otherOf(morganSide)].name} shows ${p.name} the new card. Then ${p.name} draws three.`);
}

export function commitBuildChoice(
  state: TagTeamState,
  playerIndex: Side,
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

  // The other two go to the bottom of the Build deck.
  const remaining = [...player.buildOptions];
  remaining.splice(optIdx, 1);
  player.buildDeck.push(...remaining);
  player.buildOptions = [];
  player.buildLocked = true;

  const other = otherOf(playerIndex);
  if (next.players[other].crowWaiting) revealCrowsEye(next, other, cardId);

  // An instant bonus is announced after both have added their card (rulebook p.15).
  const card = ALL_FIGHT_CARDS[cardId];
  if (card?.instantBonus) {
    player.pendingInstantBonus = {
      playerIndex,
      fighterId: card.fighterId,
      label: card.instantBonus.label,
      healSelf: card.instantBonus.healSelf,
    };
  }

  // The computer's Morgan picks as soon as the other player has shown the card.
  if (!next.players[other].buildLocked) return computerBuilds(next, other);

  next.round += 1;
  next.phase = 'fight';
  next.fightTurnIndex = 0;
  next.roundClashes = [];
  next.ready = [false, false];
  next.roundNews = [];
  for (const side of SIDES) {
    const p = next.players[side];
    const bonus = p.pendingInstantBonus;
    p.buildLocked = false;
    p.pendingInstantBonus = null;
    if (p.crowSeenCardId !== undefined) p.crowSeenCardId = null;
    if (!bonus) continue;
    const fi = getFighterIdx(p, bonus.fighterId);
    const f = p.fighters[fi];
    const was = { hp: f.hp, power: f.power };
    if (bonus.healSelf) moveHealth(f, p.fighters[otherOf(fi)], bonus.healSelf);
    next.roundNews.push({ side, fighterId: bonus.fighterId, health: f.hp - was.hp, power: f.power - was.power });
  }
  addTagLog(next, 'system', `Round ${next.round}: ${next.players[0].fightDeck.length} cards each.`);
  for (const news of next.roundNews) addTagLog(next, 'bonus', tellNews(news, `${next.players[news.side].name}’s`));
  return next;
}

/** The bonus of a new card. The card itself stays secret (rulebook p.15). */
export function tellNews({ fighterId, health, power }: RoundNews, whose: string): string {
  const gets = [health > 0 ? `${health} health` : '', power > 0 ? `${power} Power` : ''].filter(Boolean);
  return `${whose} new card has a bonus: ${nameOf(fighterId)} ${
    gets.length > 0 ? `${does(fighterId, 'get')} ${gets.join(' and ')}` : `would heal, but ${has(fighterId)} full health`
  }.`;
}

// ============================================================================
// SEATS: the computer stands in, somebody takes over, cards that turn over by themselves, once more
// ============================================================================

/** The computer plays for somebody who is away (`on`), or the person is back. Possible at any time. */
export function setStandIn(state: TagTeamState, side: Side, on: boolean): TagTeamState {
  const seat = state.players[side];
  if (state.winnerIndex !== null || (on ? seat.isAi : !seat.standIn)) return state;
  const next = cloneTagState(state);
  const p = next.players[side];
  p.isAi = on;
  if (on) p.standIn = true;
  else delete p.standIn;
  next.autoFightReady = [false, false];
  addTagLog(next, 'system', on ? `The computer plays for ${p.name} for now.` : `${p.name} is back.`);
  if (!on) return next;

  // Whatever the match was waiting for from this seat, the computer does now.
  const events: TurnEvent[] = [];
  if (next.pendingFey?.side === side) {
    next.pendingFey = null;
    events.push(...nextFey(next, side));
  }
  if (next.pendingKnowledge?.side === side) events.push(...advanceKnowledge(next, side, next.pendingKnowledge.remaining));
  for (const e of events) addTagLog(next, 'bonus', e.label);
  if (next.phase === 'build') return computerBuilds(next, side);
  // Only somebody else who is ready already may start the next turn, never the computer by itself.
  return next.ready?.[otherOf(side)] && seatToChoose(next) === null ? passGate(next) : next;
}

/** A person takes over a seat for good: from the computer, or from somebody who left. */
export function takeOverSeat(state: TagTeamState, side: Side, name: string): TagTeamState {
  const next = cloneTagState(state);
  const p = next.players[side];
  const was = p.name;
  p.isAi = false;
  delete p.standIn;
  p.name = distinctNames([next.players[otherOf(side)].name, name.trim() || was])[1];
  next.autoFightReady = [false, false];
  if (p.name !== was) addTagLog(next, 'system', `${p.name} plays for ${was} now.`);
  return next;
}

export interface AutoFightStatus {
  ready: [boolean, boolean];
  /** Every person at the table wants the cards to turn over by themselves. */
  agreed: boolean;
}

export function getAutoFightStatus(state: TagTeamState): AutoFightStatus {
  const ready: [boolean, boolean] = [Boolean(state.autoFightReady?.[0]), Boolean(state.autoFightReady?.[1])];
  const people = SIDES.filter((s) => !state.players[s].isAi);
  return { ready, agreed: people.length > 0 ? people.every((s) => ready[s]) : ready[0] || ready[1] };
}

/** These seats want the cards to turn over by themselves. One "no" is enough to stop it. */
export function setAutoFight(state: TagTeamState, sides: readonly Side[], on: boolean): TagTeamState {
  if (state.winnerIndex !== null) return state;
  return {
    ...state,
    autoFightReady: on
      ? (SIDES.map((s) => sides.includes(s) || Boolean(state.autoFightReady?.[s])) as [boolean, boolean])
      : [false, false],
  };
}

/** After the end: once every person at the table wants it, the same fighters start again. */
export function askRematch(state: TagTeamState, sides: readonly Side[], seed: number): TagTeamState {
  if (state.winnerIndex === null) return state;
  const rematch = SIDES.map((s) => sides.includes(s) || Boolean(state.rematch?.[s])) as [boolean, boolean];
  if (!SIDES.every((s) => state.players[s].isAi || rematch[s])) return { ...state, rematch };
  const config = (side: Side) => {
    const { name, isAi, fighters } = state.players[side];
    return { name, isAi, fighterIds: [fighters[0].fighterId, fighters[1].fighterId] as [FighterId, FighterId] };
  };
  const next = createTagTeamGame({ seed, arthursLegacy: state.arthursLegacy, players: [config(0), config(1)] });
  for (const s of SIDES) if (state.players[s].standIn) next.players[s].standIn = true;
  return next;
}

// ============================================================================
// THE COMPUTER PLAYER
// ============================================================================

export function chooseAiBuildChoice(
  state: TagTeamState,
  aiIndex: Side
): { cardId: string; insertIndex: number } | null {
  const ai = state.players[aiIndex];
  const opp = state.players[otherOf(aiIndex)];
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
