import {
  FINISH, HOUSE_CROWD, HOUSE_DECK, LONG_SHOT_IDS, MASCOT_IDS, TRICK_CROWD, TRICKS_PER_MASCOT, rumorSpec,
} from './data';
import { shuffleArray } from '../../hub/random';
import type { Beat, BeatKind, LongShotId, MascotId, MoveKind, RaceCard, RaceFacts, Rumor, Runner, Runners } from './types';

/* How cards move mascots. Pure: the engine, the odds board and the computer players all use it. */

export const freshRunner = (): Runner => ({ space: 0, down: false, backward: false, place: null, falls: 0 });

export const freshRunners = (): Runners => ({
  lefty: freshRunner(), conrad: freshRunner(), dolores: freshRunner(), fern: freshRunner(),
});

export const freshFacts = (): RaceFacts => ({ bonk: false, pileup: false, domino: false, overtime: 0, lead: null });

const cloneRunners = (r: Runners): Runners => ({
  lefty: { ...r.lefty }, conrad: { ...r.conrad }, dolores: { ...r.dolores }, fern: { ...r.fern },
});

export const isRacing = (r: Runner) => r.place === null;

const placed = (runners: Runners) => MASCOT_IDS.filter((id) => runners[id].place !== null).length;
const racing = (runners: Runners) => MASCOT_IDS.filter((id) => isRacing(runners[id]));

/** The race is over once first and second are known. */
export const isDecided = (runners: Runners) => placed(runners) >= 2;

/** Best to worst: finishers, then whoever got furthest. */
export function raceOrder(runners: Runners): MascotId[] {
  const rank = (id: MascotId) => {
    const r = runners[id];
    return r.place !== null ? 100 - r.place : r.space;
  };
  return [...MASCOT_IDS].sort((a, b) => rank(b) - rank(a));
}

export interface PlayedCard {
  runners: Runners;
  facts: RaceFacts;
  beats: Beat[];
}

class Playing {
  runners: Runners;
  facts: RaceFacts;
  beats: Beat[] = [];

  constructor(runners: Runners, facts: RaceFacts, private random: () => number) {
    this.runners = cloneRunners(runners);
    this.facts = { ...facts };
  }

  beat(kind: BeatKind, who: MascotId[]) {
    const after: Partial<Runners> = {};
    for (const id of who) after[id] = { ...this.runners[id] };
    this.beats.push({ kind, who, after });
  }

  racing() {
    return racing(this.runners);
  }

  topple(ids: MascotId[]) {
    const falling = ids.filter((id) => isRacing(this.runners[id]) && !this.runners[id].down);
    if (!falling.length) return 0;
    for (const id of falling) {
      this.runners[id].down = true;
      this.runners[id].falls += 1;
    }
    this.beat('fall', falling);
    this.checkPileup();
    return falling.length;
  }

  /** Falls over; a mascot already on the ground flops one space the way it is facing. */
  slip(ids: MascotId[]) {
    const down = ids.filter((id) => this.runners[id].down);
    const fell = this.topple(ids.filter((id) => !this.runners[id].down));
    if (down.length) this.move(down, 1, 'flop');
    return fell;
  }

  rise(ids: MascotId[], faceFront = false) {
    for (const id of ids) {
      this.runners[id].down = false;
      if (faceFront) this.runners[id].backward = false;
    }
    this.beat('rise', ids);
  }

  /** Moves everyone listed one space at a time, side by side, so ties at the line are real ties. */
  move(ids: MascotId[], steps: number, kind: 'hop' | 'flop' = 'hop', onStep?: () => void) {
    for (let step = 0; step < steps; step++) {
      const moving = ids.filter((id) => isRacing(this.runners[id]) && (kind === 'flop' || !this.runners[id].down));
      if (!moving.length) return;
      const walled = moving.filter((id) => this.runners[id].backward && this.runners[id].space === 0);
      const free = moving.filter((id) => !walled.includes(id));
      for (const id of free) this.runners[id].space += this.runners[id].backward ? -1 : 1;
      if (free.length) this.beat(kind, free);
      this.bonk(walled);
      this.cross(moving.filter((id) => this.runners[id].space >= FINISH));
      onStep?.();
      if (isDecided(this.runners)) return;
    }
    if (kind === 'flop') return;
    // A dizzy mascot runs the wrong way once, then works out where the finish is.
    const dizzy = ids.filter((id) => isRacing(this.runners[id]) && this.runners[id].backward);
    if (!dizzy.length) return;
    for (const id of dizzy) this.runners[id].backward = false;
    this.beat('recover', dizzy);
  }

  /** Ran the wrong way into the back wall: sits down hard, and at least knows where it is now. */
  private bonk(ids: MascotId[]) {
    if (!ids.length) return;
    for (const id of ids) {
      if (!this.runners[id].down) this.runners[id].falls += 1;
      this.runners[id].down = true;
      this.runners[id].backward = false;
    }
    this.facts.bonk = true;
    this.beat('bonk', ids);
    this.checkPileup();
  }

  private checkPileup() {
    if (this.racing().filter((id) => this.runners[id].down).length >= 3) this.facts.pileup = true;
  }

  private cross(ids: MascotId[]) {
    if (!ids.length) return;
    let order = ids;
    if (ids.length > 1) {
      this.beat('photo', ids);
      order = [...ids];
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    for (const id of order) this.finish(id);
  }

  finish(id: MascotId) {
    const place = placed(this.runners) + 1;
    this.runners[id].place = place;
    if (place === 1) {
      const chasing = this.racing().map((other) => this.runners[other].space);
      this.facts.lead = chasing.length ? this.runners[id].space - Math.max(...chasing) : null;
    }
    this.beat('finish', [id]);
  }
}

/** Plays one card. `sprint` is added to every run, which is how overtime ends races. */
export function playCard(
  runners: Runners, facts: RaceFacts, card: Pick<RaceCard, 'move' | 'who' | 'steps'>, random: () => number, sprint = 0
): PlayedCard {
  const play = new Playing(runners, facts, random);
  const { who } = card;
  let fell = 0;

  if (who) {
    const mine = play.runners[who];
    if (card.move === 'slip') play.slip([who]);
    else if (card.move === 'spin') {
      mine.backward = !mine.backward;
      play.beat('spin', [who]);
    } else if (mine.down) play.rise([who]);
    else if (card.move === 'run') play.move([who], card.steps + sprint);
    else if (card.move === 'shove') {
      play.move([who], card.steps + sprint, 'hop', () => {
        if (!isRacing(mine)) return;
        fell += play.topple(play.racing().filter((id) => id !== who && play.runners[id].space === mine.space));
      });
    }
  } else {
    const field = play.racing();
    const spaces = field.map((id) => play.runners[id].space);
    const front = field.filter((id) => play.runners[id].space === Math.max(...spaces));
    const back = field.filter((id) => play.runners[id].space === Math.min(...spaces));
    if (card.move === 'wave') {
      const standing = field.filter((id) => !play.runners[id].down);
      if (standing.length) play.move(standing, 1);
      else play.beat('dud', []);
    } else if (card.move === 'spill') {
      fell += play.slip(front);
    } else if (card.move === 'pep') {
      if (back.some((id) => play.runners[id].down || play.runners[id].backward)) play.rise(back, true);
      play.move(back, card.steps + sprint);
    } else if (card.move === 'swap') {
      if (front.length === 1 && back.length === 1 && front[0] !== back[0]) {
        const [a, b] = [play.runners[front[0]], play.runners[back[0]]];
        [a.space, b.space] = [b.space, a.space];
        play.beat('swap', [front[0], back[0]]);
      } else play.beat('dud', []);
    }
  }
  if (fell >= 2) play.facts.domino = true;

  return { runners: play.runners, facts: play.facts, beats: play.beats };
}

/** The deck ran out: everyone up and facing front, and every run gets longer. */
export function startOvertime(runners: Runners, facts: RaceFacts): PlayedCard {
  const play = new Playing(runners, facts, () => 0);
  play.facts.overtime += 1;
  const field = play.racing();
  for (const id of field) {
    play.runners[id].down = false;
    play.runners[id].backward = false;
  }
  play.beat('overtime', field);
  return { runners: play.runners, facts: play.facts, beats: play.beats };
}

/** Still no result after three overtimes: whoever got furthest wins, and ties are drawn. */
export function judgeRace(runners: Runners, facts: RaceFacts, random: () => number): PlayedCard {
  const play = new Playing(runners, facts, random);
  const field = play.racing();
  play.beat('judges', field);
  const draw = new Map(field.map((id) => [id, random()]));
  field.sort((a, b) => play.runners[b].space - play.runners[a].space || draw.get(b)! - draw.get(a)!);
  for (const id of field) {
    if (placed(play.runners) < 2) play.finish(id);
  }
  return { runners: play.runners, facts: play.facts, beats: play.beats };
}

export const MAX_OVERTIMES = 3;

export function longShotHits(runners: Runners, facts: RaceFacts, flips: number): LongShotId[] {
  const winner = MASCOT_IDS.find((id) => runners[id].place === 1);
  const hit: Record<LongShotId, boolean> = {
    bonk: facts.bonk,
    photo: facts.lead !== null && facts.lead <= 1,
    muddy: Boolean(winner && runners[winner].falls > 0),
    clean: Boolean(winner && runners[winner].falls === 0),
    pileup: facts.pileup,
    domino: facts.domino,
    blowout: facts.lead !== null && facts.lead >= 6,
    stuck: MASCOT_IDS.some((id) => runners[id].space <= 1),
    alldown: MASCOT_IDS.every((id) => runners[id].falls > 0),
    quick: flips <= 13,
    marathon: flips >= 25,
  };
  return LONG_SHOT_IDS.filter((id) => hit[id]);
}

type CardFace = Pick<RaceCard, 'move' | 'who' | 'steps'>;

/** Cards for a mascot that has finished are out of the deck: nobody has to flip a card that does nothing. */
export const dropFinished = <T extends { who: MascotId | null }>(deck: readonly T[], runners: Runners) =>
  deck.filter((card) => !card.who || isRacing(runners[card.who]));

/** How many of the known cards sit in the top part of the deck with the sneaked ones. */
const TOP_HOUSE_CARDS = 12;

/** Sneaked cards go near the top, so most of them turn up before the race is over. */
export function stackDeck<T>(house: readonly T[], sneaked: readonly T[], random: () => number): T[] {
  const known = shuffleArray(house, random);
  const top = shuffleArray([...known.slice(0, TOP_HOUSE_CARDS), ...sneaked], random);
  return [...top, ...known.slice(TOP_HOUSE_CARDS)];
}

const crowdSteps = (move: MoveKind) => (move === 'pep' ? 3 : move === 'wave' ? 1 : 0);

/** The cards everybody knows about, with the extra ones from this race's rumors. */
export function houseCards(news: readonly Rumor[] = []): CardFace[] {
  return [
    ...MASCOT_IDS.flatMap((who) => HOUSE_DECK[who].map(([move, steps]) => ({ move, steps, who }))),
    ...news.map((rumor) => ({ move: rumorSpec(rumor)[0], steps: rumorSpec(rumor)[1], who: rumor.mascot })),
    ...HOUSE_CROWD.map((move) => ({ move, steps: crowdSteps(move), who: null })),
  ];
}

export function trickCards(): CardFace[] {
  return [
    ...MASCOT_IDS.flatMap((who) => TRICKS_PER_MASCOT.map(([move, steps]) => ({ move, steps, who }))),
    ...TRICK_CROWD.map((move) => ({ move, steps: crowdSteps(move), who: null })),
  ];
}
