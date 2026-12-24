import { listNames, numberWord } from '../../hub/words';
import { MASCOTS, MASCOT_IDS, cardTitle } from './data';
import type { Step } from './playback';
import type { FlipRecord, MascotId, RaceCard, Runners } from './types';

/* What the stadium announcer says. The same flip always gets the same line, on every screen. */

export interface Callout {
  text: string;
  tone: 'plain' | 'good' | 'bad' | 'big';
  who: MascotId[];
  /** Counts the spaces out loud during a run. */
  count?: { at: number; of: number };
}

export const mascotNames = (ids: readonly MascotId[]) => listNames(ids.map((id) => MASCOTS[id].name));

type CardFace = Pick<RaceCard, 'move' | 'who' | 'steps'>;

/** Who a crowd card looks at: the ones still racing, the ones in front and the ones at the back. */
function fieldOf(runners: Runners) {
  const field = MASCOT_IDS.filter((id) => runners[id].place === null);
  const spaces = field.map((id) => runners[id].space);
  return {
    field,
    front: field.filter((id) => runners[id].space === Math.max(...spaces)),
    back: field.filter((id) => runners[id].space === Math.min(...spaces)),
  };
}

/** Why a card does nothing on this board, or null if it does something. */
export function whyNothing(card: Pick<RaceCard, 'move'>, runners: Runners): string | null {
  const { field, front, back } = fieldOf(runners);
  if (card.move === 'wave') return field.every((id) => runners[id].down) ? 'nobody is standing' : null;
  if (card.move !== 'swap') return null;
  if (front.length === field.length) return 'everybody is level';
  return front.length > 1 ? `${mascotNames(front)} share the lead` : back.length > 1 ? `${mascotNames(back)} share last place` : null;
}

const all = (n: number) => (n === 2 ? 'both' : `all ${numberWord(n).toLowerCase()}`);

/** What a card is about to do on this very board, for whoever decides about it or waits for it. `sprint`: runs are longer in overtime. */
export function liveText(card: CardFace, runners: Runners, sprint = 0): string {
  const steps = card.steps + (card.move === 'wave' ? 0 : sprint);
  const far = `${steps} ${steps === 1 ? 'space' : 'spaces'}`;
  if (card.who) {
    const { name } = MASCOTS[card.who];
    const r = runners[card.who];
    if (card.move === 'slip') return r.down ? `${name} is down already, and slides 1 space${r.backward ? ' the wrong way' : ''}.` : `${name} falls over.`;
    if (card.move === 'spin') return r.backward ? `${name} was dizzy, and faces the right way again.` : `${name} gets dizzy. The next run goes the wrong way.`;
    if (r.down) return `${name} is on the ground, and only gets up.`;
    if (r.backward) return `${name} is dizzy, and runs ${far} the wrong way!`;
    return `${name} runs ${far}${card.move === 'shove' ? ' and knocks over everyone on the way' : ''}.`;
  }
  const nothing = whyNothing(card, runners);
  if (nothing) return `Nothing happens: ${nothing}.`;
  const { field, front, back } = fieldOf(runners);
  const isDown = (id: MascotId) => runners[id].down;
  switch (card.move) {
    case 'wave': {
      const [lying, dizzy] = [field.filter(isDown), field.filter((id) => !isDown(id) && runners[id].backward)];
      return `Everyone${lying.length ? ' standing' : ''} moves 1 space.${dizzy.length ? ` ${mascotNames(dizzy)} ${dizzy.length > 1 ? 'are' : 'is'} dizzy and ${dizzy.length > 1 ? 'go' : 'goes'} the wrong way!` : ''}`;
    }
    case 'spill': {
      const [lying, up] = [front.filter(isDown), front.filter((id) => !isDown(id))];
      const slide = (ids: MascotId[]) => `${ids.length > 1 ? 'slide' : 'slides'} 1 space`;
      if (front.length === 1) return `${mascotNames(front)} is in front${up.length ? ', and falls over' : ', down already, and slides 1 space'}.`;
      const lead = front.length === field.length ? 'Nobody is ahead' : `${mascotNames(front)} share the lead`;
      if (!lying.length) return `${lead}, so ${all(up.length)} fall over!`;
      if (!up.length) return `${lead} and are down already: ${all(lying.length)} slide 1 space.`;
      return `${lead}: ${mascotNames(up)} ${up.length > 1 ? 'fall' : 'falls'} over, ${mascotNames(lying)} ${slide(lying)}.`;
    }
    case 'pep': {
      if (back.length === field.length) return `Nobody is behind, so ${all(back.length)} run ${far}!`;
      if (back.length > 1) return `${mascotNames(back)} share last place, and ${all(back.length)} run ${far}.`;
      const { down, backward } = runners[back[0]];
      return `${mascotNames(back)} is last${down ? ', gets up' : backward ? ', turns round' : ''} and runs ${far}.`;
    }
    default: return `${mascotNames([...front, ...back])} trade places!`;
  }
}

const pick = (lines: readonly string[], n: number) => lines[n % lines.length];

export function announce(flip: FlipRecord, step: Step): Callout {
  const { beat } = step;
  const who = beat?.who ?? (flip.card.who ? [flip.card.who] : []);
  const many = who.length > 1;
  const name = mascotNames(who);
  const say = (text: string, tone: Callout['tone'] = 'plain'): Callout => ({ text, tone, who });
  if (!beat) return say(cardTitle(flip.card));

  switch (beat.kind) {
    case 'hop': {
      const of = flip.beats.filter((b) => b.kind === 'hop').length;
      const wrong = who.some((id) => beat.after[id]!.backward);
      const text = flip.card.move === 'pep' ? `Last place, move! Go ${name}!` : many ? 'Everybody move!' : wrong ? `Wrong way, ${name}!` : `Go ${name}!`;
      return { ...say(text, wrong ? 'bad' : 'plain'), count: { at: step.hop, of } };
    }
    case 'flop': return say(`${name} ${many ? 'flop' : 'flops'} along the ground!`);
    case 'fall': return say(pick([
      `Down ${many ? 'go' : 'goes'} ${name}!`, `${name} ${many ? 'hit' : 'hits'} the turf!`, `Oof! ${name}!`,
    ], flip.seq), 'bad');
    case 'rise': return say(pick([`${name} ${many ? 'are' : 'is'} back up!`, `Up you get, ${name}!`], flip.seq), 'good');
    case 'spin': return beat.after[who[0]]?.backward
      ? say(`${name} is dizzy! Next run goes the wrong way.`, 'bad')
      : say(`${name} is facing the right way again!`, 'good');
    case 'recover': return say(`${name} ${many ? 'spot' : 'spots'} the finish line and ${many ? 'turn' : 'turns'} round.`);
    case 'bonk': return say(`Bonk! ${name} ${many ? 'find' : 'finds'} the back wall.`, 'bad');
    case 'swap': return say(`${name} trade places!`, 'big');
    case 'photo': return say('Photo finish!', 'big');
    case 'finish': {
      const place = beat.after[who[0]]?.place;
      return place === 1 ? say(`${name} wins!`, 'big') : say(`${name} takes ${place === 2 ? 'second' : place === 3 ? 'third' : 'fourth'}!`, 'good');
    }
    case 'dud': return say(`Nothing happens: ${whyNothing(flip.card, flip.before)}!`, 'bad');
    case 'overtime': return say('Out of cards! Overtime: everyone up, and every run is 1 longer.', 'big');
    case 'judges': return say('The judges have seen enough.', 'big');
  }
}
