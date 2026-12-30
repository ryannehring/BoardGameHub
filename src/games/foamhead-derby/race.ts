import {
  BEFORE_FINISH_COL,
  BURN_COUNT,
  FINAL_STRETCH_START,
  FINISH_COL,
  FOLD_EDGES,
  MASCOT_IDS,
  START_COL,
  STARTING_LANE,
  STAR_COLS,
} from './data';
import { shuffleArray } from '../../hub/random';
import type {
  Beat,
  BeatKind,
  MascotId,
  RaceCard,
  RaceFacts,
  Runner,
  Runners,
  SideBetId,
} from './types';

/*
 * Pure Hot Streak race simulation. Shared by the engine, live odds board, and AI players.
 * Orientation: col 0 (back edge) -> col 2 (start) -> col 10..12 (final stretch) -> col 13 (finish).
 * Lanes: 0 (Mum/top), 1 (Dangle), 2 (Hurley), 3 (Gobbler/bottom).
 */

export const freshRunner = (id: MascotId): Runner => ({
  col: START_COL,
  lane: STARTING_LANE[id],
  down: false,
  backward: false,
  status: 'racing',
  dqReason: null,
  podiumPlace: null,
  payoutPlace: null,
  falls: 0,
});

export const freshRunners = (): Runners => ({
  mum: freshRunner('mum'),
  dangle: freshRunner('dangle'),
  hurley: freshRunner('hurley'),
  gobbler: freshRunner('gobbler'),
});

export const freshFacts = (): RaceFacts => ({
  backEdge: 0,
  foldLevel: 0,
  sideBetYes: false,
  twoFallen: false,
  twoAtFinish: false,
  anyDq: false,
  crawlFinalStretch: false,
  emptyFinalStretchOnWin: null,
  outOfBounds: false,
  twoSameSpace: false,
  knockedOut: false,
});

export const cloneRunners = (r: Runners): Runners => ({
  mum: { ...r.mum },
  dangle: { ...r.dangle },
  hurley: { ...r.hurley },
  gobbler: { ...r.gobbler },
});

export const isRacing = (r: Runner) => r.status === 'racing';

export function racingIds(runners: Runners): MascotId[] {
  return MASCOT_IDS.filter((id) => isRacing(runners[id]));
}

/** Race ends when at least 3 of 4 mascots have finished or been disqualified. */
export const isDecided = (runners: Runners): boolean => racingIds(runners).length <= 1;

/** Open podium slots sorted 1..4 (highest/best first). */
export function openPodiumSlots(runners: Runners): Array<1 | 2 | 3 | 4> {
  const taken = new Set<number>();
  for (const id of MASCOT_IDS) {
    if (runners[id].podiumPlace !== null) taken.add(runners[id].podiumPlace);
  }
  return ([1, 2, 3, 4] as const).filter((slot) => !taken.has(slot));
}

/** Podium order (1st..4th), with any still-racing mascots ranked by column ahead of remaining slots. */
export function raceOrder(runners: Runners): MascotId[] {
  return [...MASCOT_IDS].sort((a, b) => {
    const ra = runners[a];
    const rb = runners[b];
    if (ra.podiumPlace !== null && rb.podiumPlace !== null) return ra.podiumPlace - rb.podiumPlace;
    if (ra.podiumPlace !== null) return -1;
    if (rb.podiumPlace !== null) return 1;
    return rb.col - ra.col;
  });
}

/** True when a mascot's current live side bet condition has been triggered. */
export function evaluateSideBet(id: SideBetId, runners: Runners, facts: RaceFacts): boolean {
  switch (id) {
    case 'bottom2_gobbler':
      return runners.gobbler.payoutPlace !== null && runners.gobbler.payoutPlace >= 3;
    case 'bottom2_mum':
      return runners.mum.payoutPlace !== null && runners.mum.payoutPlace >= 3;
    case 'bottom2_hurley':
      return runners.hurley.payoutPlace !== null && runners.hurley.payoutPlace >= 3;
    case 'bottom2_dangle':
      return runners.dangle.payoutPlace !== null && runners.dangle.payoutPlace >= 3;
    case 'two_fallen':
      return facts.twoFallen;
    case 'two_at_finish':
      return facts.twoAtFinish;
    case 'any_dq':
      return facts.anyDq;
    case 'crawl_final_stretch':
      return facts.crawlFinalStretch;
    case 'empty_final_stretch_on_win':
      return facts.emptyFinalStretchOnWin === true;
    case 'out_of_bounds':
      return facts.outOfBounds;
    case 'two_same_space':
      return facts.twoSameSpace;
    case 'knocked_out':
      return facts.knockedOut;
  }
}

export interface PlayedCard {
  runners: Runners;
  facts: RaceFacts;
  beats: Beat[];
}

class RaceStepper {
  runners: Runners;
  facts: RaceFacts;
  beats: Beat[] = [];

  constructor(runners: Runners, facts: RaceFacts, private activeSideBet?: SideBetId) {
    this.runners = cloneRunners(runners);
    this.facts = { ...facts };
  }

  emit(kind: BeatKind, who: MascotId[], extra?: { backEdge?: number; detail?: string }) {
    const after: Partial<Runners> = {};
    for (const id of who) after[id] = { ...this.runners[id] };
    this.beats.push({ kind, who, after, ...extra });
  }

  awardFinish(id: MascotId) {
    const r = this.runners[id];
    if (!isRacing(r)) return;
    const slots = openPodiumSlots(this.runners);
    const place = slots[0];
    r.col = FINISH_COL;
    r.down = false;
    r.backward = false;
    r.status = 'finished';
    r.podiumPlace = place;
    r.payoutPlace = place;

    if (place === 1) {
      // Check final stretch (cols 10..12) among other racing mascots right as 1st place is won.
      const others = racingIds(this.runners);
      this.facts.emptyFinalStretchOnWin = others.every(
        (oid) => this.runners[oid].col < FINAL_STRETCH_START || this.runners[oid].col > BEFORE_FINISH_COL
      );
    }
    this.emit('finish', [id]);
    this.checkSideBetFlip();
  }

  /**
   * Disqualifies one or more mascots simultaneously.
   * Official rule p. 25: take the lowest open podium slots; simultaneous DQs share the lower payout.
   */
  awardDq(ids: MascotId[], reason: 'knockout' | 'oob') {
    const valid = ids.filter((id) => isRacing(this.runners[id]));
    if (!valid.length) return;
    if (reason === 'knockout' && racingIds(this.runners).filter((id) => this.runners[id].down).length >= 2) {
      this.facts.twoFallen = true;
    }
    const slots = openPodiumSlots(this.runners);
    const lowestSlots = slots.slice(slots.length - valid.length);
    const sharedPayout = Math.max(...lowestSlots) as 1 | 2 | 3 | 4;

    valid.forEach((id, idx) => {
      const r = this.runners[id];
      r.status = 'dq';
      r.dqReason = reason;
      r.podiumPlace = lowestSlots[idx];
      r.payoutPlace = sharedPayout;
    });
    this.facts.anyDq = true;
    if (reason === 'knockout') this.facts.knockedOut = true;
    if (reason === 'oob') this.facts.outOfBounds = true;
    this.emit(reason === 'knockout' ? 'dq_ko' : 'dq_oob', valid);
    this.checkSideBetFlip();
  }

  /** Stationary mascots sharing `(col, lane)` with the moving mascot fall down (or get KO DQed if already down). */
  resolveCollisions(mover: MascotId) {
    const m = this.runners[mover];
    if (!isRacing(m)) return;
    const hit = racingIds(this.runners).filter(
      (id) => id !== mover && this.runners[id].col === m.col && this.runners[id].lane === m.lane
    );
    if (!hit.length) return;
    const standing = hit.filter((id) => !this.runners[id].down);
    const alreadyDown = hit.filter((id) => this.runners[id].down);
    if (standing.length) {
      for (const id of standing) {
        this.runners[id].down = true;
        this.runners[id].falls += 1;
      }
      this.emit('collide', standing, { detail: mover });
      this.checkInstantFacts();
    }
    if (alreadyDown.length) {
      this.awardDq(alreadyDown, 'knockout');
    }
  }

  /** Checks side-bet conditions that flip to YES the instant they occur mid-card. */
  checkInstantFacts() {
    const active = racingIds(this.runners);
    if (active.filter((id) => this.runners[id].down).length >= 2) this.facts.twoFallen = true;
    if (active.filter((id) => this.runners[id].col === BEFORE_FINISH_COL).length >= 2) this.facts.twoAtFinish = true;
    this.checkSideBetFlip();
  }

  /** Checks end-of-card conditions for side bets that care about stopped/simultaneous states. */
  checkCardEndFacts() {
    const active = racingIds(this.runners);
    if (active.filter((id) => this.runners[id].down).length >= 2) this.facts.twoFallen = true;
    if (active.filter((id) => this.runners[id].col === BEFORE_FINISH_COL).length >= 2) this.facts.twoAtFinish = true;
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = this.runners[active[i]];
        const b = this.runners[active[j]];
        if (a.col === b.col && a.lane === b.lane) this.facts.twoSameSpace = true;
      }
    }
    this.checkSideBetFlip();
  }

  /** Checks if activeSideBet flipped from NO to YES. */
  checkSideBetFlip() {
    if (!this.activeSideBet || this.facts.sideBetYes) return;
    if (evaluateSideBet(this.activeSideBet, this.runners, this.facts)) {
      this.facts.sideBetYes = true;
      this.emit('sidebet_yes', []);
    }
  }

  /** When 3 of 4 mascots have finished or DQed, place the last remaining racer in the sole open slot. */
  finalizeIfDecided() {
    if (!isDecided(this.runners)) return;
    const last = racingIds(this.runners)[0];
    if (last) {
      const slot = openPodiumSlots(this.runners)[0];
      const r = this.runners[last];
      r.down = false;
      r.backward = false;
      r.status = 'finished';
      r.podiumPlace = slot;
      r.payoutPlace = slot;
      if (slot === 1 && this.facts.emptyFinalStretchOnWin === null) {
        this.facts.emptyFinalStretchOnWin = r.col < FINAL_STRETCH_START;
      }
      this.emit('finish', [last], { detail: 'last' });
      this.checkSideBetFlip();
    }
  }
}

/** Step a single mascot forward or backward `dist` spaces, checking collisions, OOB, and finish line on each step. */
function stepSingleMascot(stepper: RaceStepper, who: MascotId, dir: 1 | -1, dist: number) {
  const r = stepper.runners[who];
  for (let s = 0; s < dist; s++) {
    if (!isRacing(r)) return;
    const oldCol = r.col;
    const nextCol = oldCol + dir;
    if (nextCol < stepper.facts.backEdge) {
      if (r.down && (oldCol >= FINAL_STRETCH_START || nextCol >= FINAL_STRETCH_START)) {
        stepper.facts.crawlFinalStretch = true;
      }
      r.col = nextCol;
      stepper.awardDq([who], 'oob');
      return;
    }
    if (nextCol >= FINISH_COL) {
      if (r.down && (oldCol >= FINAL_STRETCH_START || FINISH_COL >= FINAL_STRETCH_START)) {
        stepper.facts.crawlFinalStretch = true;
      }
      stepper.awardFinish(who);
      return;
    }
    r.col = nextCol;
    if (r.down) {
      if (oldCol >= FINAL_STRETCH_START || nextCol >= FINAL_STRETCH_START) {
        stepper.facts.crawlFinalStretch = true;
      }
      stepper.emit('crawl', [who]);
    } else {
      stepper.emit('move', [who]);
    }
    stepper.checkInstantFacts();
    stepper.resolveCollisions(who);
    if (isDecided(stepper.runners)) return;
  }
}

/** Plays one racing card against the current track state. */
export function playCard(
  runners: Runners,
  facts: RaceFacts,
  card: Pick<RaceCard, 'kind' | 'who' | 'steps' | 'swerve'>,
  activeSideBet?: SideBetId
): PlayedCard {
  const stepper = new RaceStepper(runners, facts, activeSideBet);
  const { who } = card;

  if (who) {
    const r = stepper.runners[who];
    if (!isRacing(r)) {
      stepper.emit('dud', [who]);
    } else if (card.kind === 'fall') {
      if (r.down) stepper.awardDq([who], 'knockout');
      else {
        r.down = true;
        r.falls += 1;
        stepper.emit('fall', [who]);
        stepper.checkInstantFacts();
      }
    } else if (card.kind === 'turn') {
      r.backward = !r.backward;
      stepper.emit('turn', [who]);
    } else if (card.kind === 'recover_move') {
      if (r.down || r.backward) {
        r.down = false;
        r.backward = false;
        stepper.emit('recover', [who]);
      }
      // Always faces forward after recover, so steps > 0 moves toward finish.
      stepSingleMascot(stepper, who, 1, Math.abs(card.steps));
    } else if (card.kind === 'star') {
      const dir: 1 | -1 = r.backward ? -1 : 1;
      const target =
        dir === 1
          ? STAR_COLS.find((c) => c > r.col)
          : [...STAR_COLS].reverse().find((c) => c < r.col && c >= stepper.facts.backEdge);
      if (target === undefined) {
        stepper.emit('dud', [who]);
      } else {
        const dist = r.down ? 1 : Math.abs(target - r.col);
        stepSingleMascot(stepper, who, dir, dist);
      }
    } else if (card.kind === 'move') {
      const baseDir: 1 | -1 = card.steps >= 0 ? 1 : -1;
      const dir: 1 | -1 = (baseDir * (r.backward ? -1 : 1)) as 1 | -1;
      const dist = r.down ? 1 : Math.abs(card.steps);
      stepSingleMascot(stepper, who, dir, dist);

      // Swerve occurs only if the mascot is still racing (crossing finish line before swerving avoids DQ).
      if (card.swerve && isRacing(r) && !isDecided(stepper.runners)) {
        // On right-to-left mat facing finish: left is +1 lane (down), right is -1 lane (up). Flips when turned around.
        const laneDelta = (card.swerve === 'left' ? 1 : -1) * (r.backward ? -1 : 1);
        const nextLane = r.lane + laneDelta;
        r.lane = nextLane;
        if (nextLane < 0 || nextLane > 3) {
          stepper.awardDq([who], 'oob');
        } else {
          stepper.emit('swerve', [who]);
          stepper.checkInstantFacts();
          stepper.resolveCollisions(who);
        }
      }
    }
  } else {
    // Green multi-cards: affect ALL active mascots simultaneously, NO collisions, NO finishing.
    const active = racingIds(stepper.runners);
    if (!active.length) {
      stepper.emit('dud', []);
    } else {
      if (card.kind === 'green_recover_move') {
        const recovering = active.filter((id) => stepper.runners[id].down || stepper.runners[id].backward);
        if (recovering.length) {
          for (const id of recovering) {
            stepper.runners[id].down = false;
            stepper.runners[id].backward = false;
          }
          stepper.emit('recover', recovering);
        }
      }
      // Determine direction & distance for each mascot before stepping simultaneously.
      const baseDir: 1 | -1 = card.steps >= 0 ? 1 : -1;
      const plan = new Map<MascotId, { dir: 1 | -1; left: number }>();
      let maxSteps = 0;
      for (const id of active) {
        const r = stepper.runners[id];
        const dir = (baseDir * (r.backward ? -1 : 1)) as 1 | -1;
        const dist = r.down ? 1 : Math.abs(card.steps);
        plan.set(id, { dir, left: dist });
        if (dist > maxSteps) maxSteps = dist;
      }

      for (let s = 0; s < maxSteps; s++) {
        const moved: MascotId[] = [];
        const crawled: MascotId[] = [];
        const oobBatch: MascotId[] = [];

        for (const id of active) {
          const r = stepper.runners[id];
          const p = plan.get(id)!;
          if (!isRacing(r) || p.left <= 0) continue;
          p.left -= 1;
          const oldCol = r.col;
          const nextCol = oldCol + p.dir;
          if (p.dir === 1 && oldCol >= BEFORE_FINISH_COL) {
            // Cannot cross finish line on a green multi-card; use as much of the move as possible up to col 12.
            continue;
          }
          if (nextCol < stepper.facts.backEdge) {
            if (r.down && (oldCol >= FINAL_STRETCH_START || nextCol >= FINAL_STRETCH_START)) {
              stepper.facts.crawlFinalStretch = true;
            }
            r.col = nextCol;
            oobBatch.push(id);
            continue;
          }
          r.col = nextCol;
          if (r.down) {
            if (oldCol >= FINAL_STRETCH_START || nextCol >= FINAL_STRETCH_START) {
              stepper.facts.crawlFinalStretch = true;
            }
            crawled.push(id);
          } else {
            moved.push(id);
          }
        }
        if (moved.length) stepper.emit('move', moved);
        if (crawled.length) stepper.emit('crawl', crawled);
        if (oobBatch.length) stepper.awardDq(oobBatch, 'oob');
        stepper.checkInstantFacts();
        if (isDecided(stepper.runners)) break;
      }
    }
  }

  stepper.checkCardEndFacts();
  stepper.finalizeIfDecided();
  stepper.checkSideBetFlip();

  return { runners: stepper.runners, facts: stepper.facts, beats: stepper.beats };
}

/** Fold the yellow mat bar forward to the next solid white line, DQ stragglers, reshuffle & burn 3 cards. */
export function foldAndReshuffle(
  runners: Runners,
  facts: RaceFacts,
  flipped: readonly RaceCard[],
  burned: readonly RaceCard[],
  activeSideBet: SideBetId | undefined,
  random: () => number
): { runners: Runners; facts: RaceFacts; beats: Beat[]; deck: RaceCard[]; flipped: RaceCard[]; burned: RaceCard[] } {
  const stepper = new RaceStepper(runners, facts, activeSideBet);
  if (stepper.facts.foldLevel < FOLD_EDGES.length - 1) {
    const nextLevel = stepper.facts.foldLevel + 1;
    stepper.facts.foldLevel = nextLevel;
    stepper.facts.backEdge = FOLD_EDGES[nextLevel];

    stepper.emit('fold', [], { backEdge: stepper.facts.backEdge });
    const underMat = racingIds(stepper.runners).filter((id) => stepper.runners[id].col < stepper.facts.backEdge);
    if (underMat.length) {
      stepper.awardDq(underMat, 'oob');
    }
  }
  stepper.checkCardEndFacts();
  stepper.finalizeIfDecided();
  stepper.checkSideBetFlip();

  if (isDecided(stepper.runners)) {
    return {
      runners: stepper.runners,
      facts: stepper.facts,
      beats: stepper.beats,
      deck: [],
      flipped: [...flipped],
      burned: [...burned],
    };
  }

  const combined = shuffleArray([...flipped, ...burned], random);
  const nextBurned = combined.slice(0, BURN_COUNT);
  const nextDeck = combined.slice(BURN_COUNT);
  stepper.emit('reshuffle', [], { detail: `${nextBurned.length}` });

  return {
    runners: stepper.runners,
    facts: stepper.facts,
    beats: stepper.beats,
    deck: nextDeck,
    flipped: [],
    burned: nextBurned,
  };
}
