import { useStory as usePlayback, type Step, type Story as Playback } from '../../hub/useStory';
import { listNames, personOf, type Person } from '../../hub/words';
import { byId, displayAlive, isTraveller, teamOf } from './scriptCore';
import type { Alignment, BotcGameState, StoryEvent, StoryKind } from './types';

/* How long each thing the town sees takes to tell, and the words for it. */

/** Scenes with a picture of their own. The others happen on the town square itself. */
export const isScene = (kind: StoryKind) => ['dawn', 'execution', 'shot', 'cursed'].includes(kind);

/** The event that follows right away, already known to the engine. */
const nextOf = (s: BotcGameState, e: StoryEvent) => s.story?.find((x) => x.id > e.id);
/** Everybody who has not died, as far as the town knows. Travellers don’t count. */
export const stillHere = (s: BotcGameState, dead: readonly string[] = deadNow(s)): number => s.players.filter((p) => !isTraveller(p) && !dead.includes(p.id)).length;
const deadNow = (s: BotcGameState) => s.players.filter((p) => !displayAlive(s, p)).map((p) => p.id);
/** With so few left, one wrong day ends the game. */
export const FEW = 4;
/** How many are left after this night, if it is the first morning with so few. */
function fewLeft(s: BotcGameState, e: StoryEvent): number | null {
  const left = stillHere(s, e.after.dead);
  const before = (s.story ?? []).filter((x) => x.kind === 'dawn' && x.id < e.id).at(-1);
  return left <= FEW && left > 2 && before && stillHere(s, before.after.dead) !== left ? left : null;
}
/** This death ends the game. Nobody says so before the final scene does. */
export const isLast = (s: BotcGameState, e: StoryEvent) => nextOf(s, e)?.kind === 'victory';

export function planScene(e: StoryEvent, s: BotcGameState, brisk = false): Step[] {
  const show = (name: string, ms: number): Step => ({ name, ms, shows: true });
  const steps = fullScene(e, s, show);
  if (!brisk) return steps;
  // Without the scenes: only how it ended, one line at a time.
  if (e.kind === 'dawn') return steps.filter((x) => x.shows).map((x) => ({ ...x, ms: 2600 }));
  if (e.kind === 'victory') return [show('done', 400)];
  return [{ ...steps[steps.length - 1], ms: 2600 }];
}

function fullScene(e: StoryEvent, s: BotcGameState, show: (name: string, ms: number) => Step): Step[] {
  switch (e.kind) {
    case 'dusk':
      // The very first evening: who lives here, and a card for everybody.
      if (e.day === 1) return [{ name: 'gather', ms: 2600 + 420 * s.players.length }, { name: 'deal', ms: 2800 + 260 * s.players.length }, show('fall', 4200)];
      return [show('fall', 4600)];
    case 'dawn': {
      const each = e.died.length + e.back.length > 2 ? 2900 : 4000;
      return [
        { name: 'sunrise', ms: 3000 },
        ...(e.day > 1 ? [{ name: 'hush', ms: 2400 }] : []),
        ...e.died.map((_, i) => show(`dead-${i}`, each)),
        ...e.back.map((_, i) => show(`back-${i}`, each)),
        ...(e.died.length + e.back.length ? [] : [show('peace', 4600)]),
        ...(fewLeft(s, e) && !isLast(s, e) ? [show('few', 5600)] : []),
      ];
    }
    case 'nominated': return e.byId ? [{ name: 'stand', ms: 2100 }, show('point', 3600)] : [show('point', 3600)];
    case 'counted':
      // Everybody has seen that it was enough. Only a close call needs a drum roll.
      return [...(e.result === 'block' || e.result === 'exiled' || e.result === 'unharmed' ? [] : [{ name: 'sum', ms: 2100 }]), show('verdict', 4300)];
    case 'execution':
      return [
        ...(e.cause === 'virgin' ? [{ name: 'virgin', ms: 3600 }] : [{ name: 'walk', ms: 3800 }]),
        { name: 'ask', ms: 3400 },
        show('fate', isLast(s, e) ? 2600 : 4600),
      ];
    // First time to look up, then to guess, and nobody says how it ends before the arrow is there.
    case 'shot': return [{ name: 'draw', ms: 3000 }, { name: 'aim', ms: 3800 }, { name: 'fly', ms: e.hit ? 1000 : 1500 }, show('hit', isLast(s, e) ? 3200 : 4300)];
    case 'cursed': return [{ name: 'curse', ms: 2600 }, show('dead', 3800)];
    case 'no_execution': return [show('show', 3600)];
    case 'news': return [show('show', 4600)];
    case 'victory':
      return [
        { name: 'hush', ms: 2800 },
        show('winner', 4200),
        ...s.players.map((_, i) => show(`role-${i}`, s.players.length > 9 ? 650 : 850)),
        show('done', 600),
      ];
  }
}

/** The town after one event. Only what everybody can see changes here. */
export function applyEvent(state: BotcGameState, e: StoryEvent): BotcGameState {
  const { dead, ghosts, block, day, night } = e.after;
  return {
    ...state,
    day,
    phase: e.kind === 'victory' ? 'game_over' : night ? 'night_actions' : e.kind === 'nominated' ? 'day_voting' : 'day_discussion',
    onTheBlock: block,
    nomination: e.kind === 'nominated'
      ? { nominatorId: e.byId ?? '', nomineeId: e.whoId, votesRequired: e.needed, votes: {}, clockOrder: [], exile: e.exile }
      : null,
    players: state.players.map((p) => ({ ...p, alive: !dead.includes(p.id), hasGhostVote: !dead.includes(p.id) || ghosts.includes(p.id) })),
    v2: state.v2 && { ...state.v2, shown: null },
  };
}

// ---- Words ----

export interface Caption { title: string; text?: string }

export const person = (state: BotcGameState, id: string | null | undefined, meId: string | null): Person =>
  personOf(byId(state, id)?.name ?? 'The Storyteller', Boolean(id) && id === meId);

/** “It takes 4 votes.” And why it is more than before, when somebody else already has some. */
export function itTakes(s: BotcGameState, needed: number, meId: string | null, block = s.onTheBlock): string {
  const more = block && block.votes === needed - 1;
  return `It takes ${votes(needed)}${more ? ` to beat ${person(s, block.playerId, meId).whose} ${block.votes}` : ''}.`;
}

/** What is at stake when only a few are left. Null on all other days. */
export function atStake(s: BotcGameState, dead?: readonly string[]): (Caption & { text: string; left: number }) | null {
  const left = stillHere(s, dead);
  if (left > FEW || left < 3) return null;
  const guests = s.players.some((p) => isTraveller(p) && p.alive) ? ' Travellers don’t count.' : '';
  return left === 3
    ? { left, title: 'Only three are left!', text: `This is the last chance. If the Demon gets through this day, evil most likely wins.${guests}` }
    : { left, title: 'Only four are left!', text: `If the town executes the wrong one today, evil most likely wins tonight.${guests}` };
}

/** With a real minus sign: a Thief can turn a vote around. */
export const count = (n: number) => (n < 0 ? `−${-n}` : `${n}`);
export const votes = (n: number) => `${count(n)} ${Math.abs(n) === 1 ? 'vote' : 'votes'}`;
/** How a hand that does not count as one is written next to it. */
export const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

export const winTitle = (winner: Alignment | null) => `${winner === 'good' ? 'Good' : 'Evil'} wins!`;

/** The deed that ended the game, and who may be proud of it. */
export function lastDeed(s: BotcGameState): { byId: string; what: 'shot' | 'vote' } | null {
  if (s.winner !== 'good') return null;
  const told = s.story ?? [];
  const e = told.filter((x) => x.kind !== 'victory').at(-1);
  const wasDemon = (id: string) => teamOf(byId(s, id)!.roleId) === 'demon';
  if (e?.kind === 'shot' && e.hit && wasDemon(e.whoId)) return { byId: e.byId, what: 'shot' };
  if (e?.kind !== 'execution' || e.outcome !== 'dies' || !wasDemon(e.whoId)) return null;
  const accused = told.filter((x) => x.kind === 'nominated' && x.whoId === e.whoId && x.day === e.day).at(-1);
  return accused?.kind === 'nominated' && accused.byId && accused.byId !== e.whoId ? { byId: accused.byId, what: 'vote' } : null;
}

/** Why it is over, and thanks to whom. */
export function whyOver(s: BotcGameState, meId: string | null): string {
  const deed = lastDeed(s);
  if (!deed) return s.winReason ?? '';
  const p = personOf(byId(s, deed.byId)?.name ?? '', deed.byId === meId);
  const whose = p.me ? 'Your' : p.whose;
  return deed.what === 'shot' ? `${whose} arrow hit the Demon!` : `${p.name} pointed at the Demon, and the town believed ${p.me ? 'you' : 'them'}.`;
}

/** Nobody has died before this morning, so the town hears what being dead means. */
const firstDeath = (state: BotcGameState, e: StoryEvent) =>
  !state.story?.some((x) => x.id < e.id && x.after.dead.length > 0);

/** What this step says on the big screen. `phones`: the players have their own screens. */
export function captionOf(e: StoryEvent, step: string, state: BotcGameState, meId: string | null, phones: boolean): Caption {
  const who = (id: string | null | undefined) => person(state, id, meId);
  switch (e.kind) {
    case 'dusk':
      if (step === 'gather') return { title: 'Welcome to town!', text: `${state.players.length} people live here. One of them is the Demon.` };
      if (step === 'deal') return { title: 'Everybody gets a secret character', text: phones ? 'Good or evil? Only your own phone will tell you.' : 'Good or evil? The others will never tell you.' };
      if (e.day === 1) return { title: 'The first night', text: phones ? 'Everyone: look at your own phone, in secret. Who are you?' : meId ? 'The town is asleep. Now find out who you are.' : 'The town is asleep. Everybody finds out who they are.' };
      return { title: 'Night falls', text: phones ? 'Eyes on your own phone. No peeking at your neighbors!' : 'The town goes to sleep.' };
    case 'dawn': {
      if (step === 'sunrise') return { title: 'The sun rises…', text: `Day ${e.day}` };
      if (step === 'hush') return { title: 'What happened last night?' };
      if (step === 'few') return atStake(state, e.after.dead) ?? { title: `Day ${e.day}` };
      const at = Number(step.split('-')[1]);
      if (step.startsWith('dead-')) {
        const p = who(e.died[at]);
        const ghost = `${p.name} may still talk, still win${p.s} with ${p.me ? 'your' : 'their'} team, and ${p.has} one last vote.`;
        return { title: `${p.name} ${p.is} dead!`, text: firstDeath(state, e) ? ghost : `${p.me ? 'You' : 'They'} may still talk, and vote one last time.` };
      }
      if (step.startsWith('back-')) return { title: `${who(e.back[at]).name} ${who(e.back[at]).is} alive again!`, text: 'Somebody brought them back.' };
      if (e.day === 1) return { title: 'Good morning! Everybody is alive', text: 'Now talk: who are you, and what did you learn last night? You may lie.' };
      return { title: 'Nobody died last night!', text: 'Did somebody stop the Demon? Or did it want you to think so?' };
    }
    case 'nominated': {
      const [a, b] = [who(e.byId), who(e.whoId)];
      if (step === 'stand') return { title: `${a.name} point${a.s} at somebody…` };
      const self = e.byId === e.whoId;
      const whom = self ? (a.me ? 'yourself' : 'themselves') : b.low;
      if (e.exile) return { title: `${a.name} want${a.s} to send ${whom} away`, text: `Travellers are exiled, not executed. Everybody may vote, dead or alive. It takes ${votes(e.needed)}.` };
      return { title: `${a.name} nominate${a.s} ${whom}!`, text: `Should ${b.low} be executed? ${itTakes(state, e.needed, meId, e.after.block)}` };
    }
    case 'counted': {
      const p = who(e.whoId);
      if (step === 'sum') return { title: `${votes(e.votes)} against ${p.low}…`, text: `It takes ${e.needed}.` };
      switch (e.result) {
        case 'block': return { title: `${p.name} ${p.is} about to die!`, text: `Unless somebody else gets more than ${votes(e.votes)} today. With a tie, nobody dies.` };
        case 'tie': return { title: 'It’s a tie!', text: 'So for now, nobody is about to die.' };
        case 'exiled': return { title: `${p.name} ${p.is} sent away`, text: 'The Traveller dies.' };
        case 'unharmed': return { title: `${p.name} ${p.is} sent away, but does not die` };
        case 'stays': return { title: `${p.name} may stay`, text: e.votes ? `${e.needed - e.votes} too few.` : 'Nobody voted for it.' };
        default: return { title: `${p.name} ${p.is} safe`, text: e.votes ? `That was ${votes(Math.max(1, e.needed - e.votes))} short.` : 'Nobody voted.' };
      }
    }
    case 'execution': {
      const p = who(e.whoId);
      if (step === 'virgin') return { title: `${who(e.byId).name} ${who(e.byId).is} the Virgin!`, text: `${p.name} ${p.was} the first to nominate ${who(e.byId).me ? 'you' : 'them'}, and must die at once.` };
      if (step === 'walk') {
        const goat = e.insteadId ? `${p.name} ${p.is} the Scapegoat and take${p.s} the place of ${who(e.insteadId).low}.` : undefined;
        const title = e.cause === 'judge' ? `The Judge has spoken: ${p.name}` : e.cause === 'storyteller' ? `The Storyteller executes ${p.low}` : `The town has decided: ${p.name}`;
        return { title, text: goat ?? `${p.name} ${p.is} executed.` };
      }
      if (step === 'ask') return { title: `${p.me ? 'Were you' : `Was ${p.name}`} the Demon?`, text: 'If so, it all ends here…' };
      if (e.outcome === 'was_dead') return { title: `${p.name} ${p.was} dead already`, text: 'That is all for today.' };
      if (e.outcome === 'lives') return { title: `${p.name} ${p.does}n’t die!`, text: 'Something kept them alive. What could it be?' };
      if (isLast(state, e)) return { title: `${p.name} ${p.is} dead…` };
      return {
        title: 'The game goes on!',
        text: e.cause === 'virgin' ? `Only a Townsfolk or a Spy dies like that. What does it say about ${p.low}?` : `${p.name} ${p.is} dead, and nobody learns who ${p.me ? 'you were' : 'they were'}.`,
      };
    }
    case 'no_execution': return { title: 'Nobody is executed today', text: 'The town goes to bed with a bad feeling.' };
    case 'shot': {
      const [a, b] = [who(e.byId), who(e.whoId)];
      if (step === 'draw') return { title: e.gun === 'slayer' ? `${a.name}: “I am the Slayer!”` : `${a.name} ${a.is} the Gunslinger`, text: 'Look, everybody! Who is it going to be?' };
      if (step === 'aim') return { title: `${a.name} aim${a.s} at ${b.low}…`, text: e.gun === 'slayer' ? `If ${b.low} ${b.is} the Demon, it all ends now.` : `${b.name} voted yes.` };
      if (step === 'fly') return { title: e.gun === 'slayer' ? 'The arrow flies…' : 'A shot!' };
      if (e.hit) return { title: `${b.name} drop${b.s} dead!`, text: isLast(state, e) ? undefined : 'And the game goes on.' };
      return { title: 'Nothing happens', text: e.gun === 'slayer' ? `${b.me ? 'Are you' : `Is ${b.name}`} innocent? Or ${a.me ? 'are you' : `is ${a.name}`} no Slayer at all?` : `${b.name} ${b.is} still alive.` };
    }
    case 'cursed': {
      const [a, b] = [who(e.whoId), who(e.aboutId)];
      if (step === 'curse') return { title: `${a.name} nominate${a.s} ${b.low}, and suddenly…` };
      return { title: `${a.name} drop${a.s} dead!`, text: 'A Witch had cursed them. The vote goes on.' };
    }
    case 'news': return { title: e.title, text: e.text };
    case 'victory':
      if (step === 'hush') return { title: 'The game is over', text: 'Who was who?' };
      return { title: winTitle(e.winner), text: whyOver(state, meId) || e.reason };
  }
}

/** One line for whoever was not looking. Null: not worth repeating. `told`: what this screen has shown so far. */
export function recapOf(e: StoryEvent, state: BotcGameState, meId: string | null, told: readonly StoryEvent[] = state.story ?? []): string | null {
  const who = (id: string | null | undefined) => person(state, id, meId);
  const names = (ids: string[]) => listNames(ids.map((id) => who(id).name));
  switch (e.kind) {
    case 'dawn': {
      if (!e.died.length && !e.back.length) return e.day > 1 ? `Nobody died in night ${e.day}.` : null;
      const was = e.died.length > 1 || who(e.died[0]).me ? 'were' : 'was';
      const back = e.back.length ? ` ${names(e.back)} came back to life.` : '';
      return `${e.died.length ? `${names(e.died)} ${was} found dead in the morning.` : ''}${back}`.trim();
    }
    case 'counted': {
      const p = who(e.whoId);
      // Only one player at a time is about to die.
      const later = e.result === 'block' && told.find((x) => x.kind === 'counted' && x.id > e.id && x.day === e.day && (x.result === 'block' || x.result === 'tie'));
      if (later && later.kind === 'counted') return `${p.name} got ${votes(e.votes)}, but then ${who(later.whoId).low} got ${later.result === 'tie' ? 'just as many' : 'more'}.`;
      if (e.result === 'tie') return `${p.name} got ${votes(e.votes)}, too. With a tie, nobody dies.`;
      const end = { block: `${p.is} about to die`, safe: `${p.is} safe`, exiled: `${p.was} exiled`, unharmed: `${p.was} exiled but live${p.s}`, stays: 'may stay' }[e.result];
      return `${p.name} got ${votes(e.votes)} and ${end}.`;
    }
    case 'execution': {
      const p = who(e.whoId);
      return e.outcome === 'dies' ? `${p.name} ${p.was} executed.` : `${p.name} ${p.was} executed, but ${e.outcome === 'lives' ? 'did not die' : `${p.was} dead already`}.`;
    }
    case 'no_execution': return 'Nobody was executed.';
    case 'shot': return `${who(e.byId).name} shot ${who(e.whoId).low}. ${e.hit ? `${who(e.whoId).name} died.` : 'Nothing happened.'}`;
    case 'cursed': return `${who(e.whoId).name} died of a Witch’s curse.`;
    case 'news': return `${e.title}.`;
    default: return null;
  }
}

// ---- Playback ----

export type Story = Playback<BotcGameState, StoryEvent>;

/** The first evening, before it gets dark. */
export const isOpening = (story: Story | null): boolean => Boolean(story?.busy && story.event?.kind === 'dusk' && story.step !== 'fall');

/** `fromStart`: this screen was there before the match began. A phone that has slept through the first night does not see it again. */
export const useStory = (
  state: BotcGameState | null, { brisk, fromStart, hold }: { brisk: boolean; fromStart: boolean; hold: boolean }, onStep?: (event: StoryEvent, step: string, ms: number) => void
): Story | null =>
  usePlayback<BotcGameState, StoryEvent>(state, { steps: (e, s) => planScene(e, s, brisk), apply: applyEvent, onStep, fromStart: fromStart && state?.story?.length === 1, hold });
