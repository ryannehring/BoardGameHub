import { listNames, youFirst } from '../../hub/words';
import { tired } from './run';
import { nextSpeaker } from './scriptAi';
import { byId, displayAlive, isNightPhase } from './scriptCore';
import { butcherToGo, dayOpen, handPassed, scriptCanVote, stillAwake, stillChoosing, voteWeight } from './scriptEngine';
import { atStake, captionOf, count, itTakes, lastDeed, person, votes, whyOver, winTitle, type Caption, type Story } from './story';
import type { BotcGameState, PlayerState, StoryKind } from './types';

export interface Now extends Caption {
  /** This player has something to do. */
  mine: boolean;
}

/** What the TV writes next to the day. */
export const stageName = (s: BotcGameState): string =>
  s.phase === 'game_over' ? 'The end' : s.v2 && !s.v2.ready ? 'Getting ready' : isNightPhase(s) ? 'Everybody sleeps' : s.phase === 'day_voting' ? (s.nomination?.exile ? 'Exile?' : 'A vote') : 'Talk!';

export const SCENE_NAME: Record<StoryKind, string> = {
  dusk: 'Night falls', dawn: 'Good morning', nominated: 'A nomination', counted: 'The result', execution: 'The execution',
  no_execution: 'Nobody dies', shot: 'A shot!', cursed: 'A curse', news: 'News', victory: 'The end',
};

export const dayName = (day: number, night: boolean) => `${night ? 'Night' : 'Day'} ${day}`;

/** People everybody is waiting for, when it is no secret whom. */
export function holdingUp(s: BotcGameState): PlayerState[] {
  if (s.v2?.early && stillAwake(s).length) return stillAwake(s);
  if (s.phase === 'night_info') return s.players.filter((p) => !p.isAI && !p.nightReady);
  const asked = byId(s, s.v2?.prompt?.to);
  if (asked && s.v2!.prompt!.public) return asked.isAI ? [] : [asked];
  if (s.phase === 'day_voting' && s.nomination?.counted === undefined && !s.v2?.prompt) return stillChoosing(s);
  return [];
}

/** The votes the hand has counted so far. */
export function countedSoFar(s: BotcGameState): number {
  return s.players.reduce((n, p) => n + (handPassed(s, p.id) && s.nomination!.votes[p.id] === 'yes' ? voteWeight(s, p) : 0), 0);
}

/** A hand that does not count as one would puzzle the whole room, so say who is behind it. Both are Travellers, so everybody knows them. */
function oddHands(s: BotcGameState, meId: string | null): string {
  return s.players
    .filter((p) => handPassed(s, p.id) && s.nomination!.votes[p.id] === 'yes' && voteWeight(s, p) !== 1)
    .map((p) => {
      const n = voteWeight(s, p);
      const who = n === 3 ? 'The Bureaucrat' : n === -1 ? 'The Thief' : 'The Thief and the Bureaucrat';
      return ` ${who} made ${person(s, p.id, meId).whose} vote count as ${n < 0 ? `−${-n}` : n}.`;
    })
    .join('');
}

/** Seats between the hand and this player. 0: it is there now. Null: it has passed, or is not moving yet. */
export function handDistance(s: BotcGameState, id: string): number | null {
  const nom = s.nomination;
  if (!nom || nom.counted === undefined || handPassed(s, id)) return null;
  return nom.clockOrder.indexOf(id) - nom.counted;
}

/** What is going on, and what this player does about it. `meId` is null on the TV. */
export function nowFor(s: BotcGameState, story: Story | null, meId: string | null, phones: boolean): Now {
  if (story?.held) return nowFor(story.before, null, meId, phones);
  if (story?.busy && story.event) return { mine: false, ...captionOf(story.event, story.step, s, meId, phones) };
  const me = byId(s, meId);
  const late = holdingUp(s).filter((p) => p.id !== meId);
  // At night no names: whoever takes long may have more to do than the others.
  const waiting = !late.length ? undefined
    : isNightPhase(s) || late.length > 3 ? `Waiting for ${late.length === 1 ? 'one player' : `${late.length} players`}.` : `Waiting for ${listNames(late.map((p) => p.name))}.`;
  const asked = s.v2?.prompt;
  const teller = asked?.to === 'st' ? 'The Storyteller is deciding something.' : undefined;
  const say = (mine: boolean, title: string, text?: string): Now => ({ mine, title, text });

  if (s.phase === 'game_over') {
    if (me && s.winner) {
      const won = me.alignment === s.winner;
      const thanks = lastDeed(s)?.byId === me.id ? 'Thanks to you! ' : '';
      return say(false, won ? 'You win!' : 'Your team lost this time', phones ? `${thanks}Now you may tell each other everything.` : won ? `${thanks}Well played!` : 'Better luck next time!');
    }
    return say(false, winTitle(s.winner), whyOver(s, null));
  }

  if (s.v2 && !s.v2.ready) return say(false, me ? 'One moment…' : 'The characters are being dealt out', me ? 'The Storyteller is dealing out the characters.' : 'Soon your phone tells you who you are. Don’t show it to anybody!');

  if (isNightPhase(s)) {
    // Everybody reads the same words, so a glance at a neighbor’s phone tells nothing.
    if (!me) {
      if (s.phase === 'night_info') return say(false, 'It is almost morning', `A message is waiting on every phone. Read it in secret! ${waiting ?? ''}`);
      if (late.length) return say(false, 'Everyone: look at your phone', `${s.day === 1 ? 'Find out who you are, then tap a name.' : 'Keep it secret, and tap something.'} Everybody does, so nobody stands out. ${waiting}`);
      // A Traveller, or the Storyteller, may have something to do before all the others.
      if (s.together && !s.v2?.early) return s.day === 1 ? say(false, 'Look at your phone: who are you?', 'Keep it secret!') : say(false, 'Everybody goes to sleep', 'Keep an eye on your own phone. It is about to wake you.');
      return say(false, 'The night goes on…', teller ?? 'Somebody may still be awake. Keep an eye on your own phone.');
    }
    if (s.phase === 'night_info') return me.nightReady ? say(false, 'The night is almost over', waiting ?? 'The sun is about to rise.') : say(true, phones ? 'A message for you' : 'The night is almost over', phones ? 'Read it when nobody is looking.' : 'Read your message first.');
    if (asked?.to === me.id) return say(true, s.together && s.v2!.early ? 'Psst! You are needed once more' : 'You wake up', 'Choose, and nobody else will know.');
    const early = s.v2?.early?.[me.id];
    if (early && !early.answer) return say(true, `Night ${s.day}`, 'Read your task in secret, then choose. Everybody does, so nobody stands out.');
    return say(false, 'Shh… the town is asleep', `${waiting ?? teller ?? 'The night goes on.'} ${phones ? 'Your phone calls you when there is something to do.' : ''}`.trim());
  }

  if (asked && asked.to !== 'st') {
    const p = person(s, asked.to, meId);
    if (asked.to === meId) return say(true, asked.title, asked.text);
    return say(false, asked.public ? `${p.name} ${p.has} to choose` : 'One moment…', asked.public ? asked.title : 'Somebody has to decide something.');
  }

  const nom = s.nomination;
  if (s.phase === 'day_voting' && nom) {
    const [a, b] = [person(s, nom.nominatorId, meId), person(s, nom.nomineeId, meId)];
    const so = countedSoFar(s);
    const price = itTakes(s, nom.votesRequired, meId, nom.exile ? null : s.onTheBlock);
    const question = nom.exile ? `Should ${b.low} go?` : `Should ${b.low} be executed?`;
    if (nom.counted !== undefined) {
      const far = me ? handDistance(s, me.id) : null;
      if (me && far !== null && far <= 2 && scriptCanVote(s, me).allowed) {
        const up = nom.votes[me.id] === 'yes';
        return say(true, far === 0 ? 'The hand is at your seat!' : 'The hand is almost there!', `${count(so)} of ${nom.votesRequired} so far. Your hand is ${up ? 'up' : 'down'}: last chance to change your mind.`);
      }
      const missed = s.players.filter((p) => nom.late?.includes(p.id) && handPassed(s, p.id)).map((p) => (p.id === meId ? 'You' : p.name));
      return say(false, `${votes(so)} so far`, `${so >= nom.votesRequired ? `That is enough! It took ${nom.votesRequired}.` : `It takes ${nom.votesRequired}${nom.exile ? '' : ` to have ${b.low} executed`}.`}${missed.length ? ` ${listNames(youFirst(missed))} did not vote in time.` : ''}${oddHands(s, meId)}`);
    }
    if (me) {
      const may = scriptCanVote(s, me);
      if (!may.allowed) return say(false, question, may.reason);
      const chosen = nom.votes[me.id];
      if (!chosen && nom.hurry) return say(true, 'Vote now!', `${question} Without an answer, you vote no.`);
      if (!chosen) return say(true, question, `${price}${!phones ? '' : b.me ? ' Defend yourself!' : a.me ? ' Tell the others why!' : ''}`);
      return say(false, chosen === 'yes' ? 'Your hand is up' : 'Your hand stays down', waiting ?? 'The clock hand is about to start.');
    }
    if (nom.hurry && late.length) {
      const names = listNames(late.map((p) => p.name));
      return say(false, `${names}, vote now!`, `${person(s, nom.hurry, meId).name} ${person(s, nom.hurry, meId).has} started the clock. No answer counts as no.`);
    }
    return say(false, question, `${a.name} ${nom.exile ? (nom.nominatorId === nom.nomineeId ? 'wants to leave' : `wants to send ${b.low} away`) : `nominated ${nom.nominatorId === nom.nomineeId ? 'themselves' : b.low}`}. Vote on your phone! ${price} ${waiting ?? 'The clock hand is about to start.'}`);
  }

  const block = s.onTheBlock && person(s, s.onTheBlock.playerId, meId);
  const stake = atStake(s);
  const wrong = stake && block ? ` If ${block.me ? 'you are' : 'that is'} not the Demon, evil most likely wins${stake.left === 3 ? '' : ' tonight'}.` : '';
  const danger = block && `${block.name} ${block.is} about to die with ${votes(s.onTheBlock!.votes)}.${wrong}`;
  // Alone with computer players, the day waits for this player as soon as the others have said what they had to say.
  const alone = Boolean(me) && !phones;
  const mine = alone && !nextSpeaker(s);
  if (s.executionOccurredToday) {
    const end = alone ? '“End the day”' : '“Ready for the night”';
    const butcher = butcherToGo(s);
    // Until they are ready for the night themselves
    if (butcher && !s.sleepy?.includes(butcher.id)) {
      return butcher.id === meId
        ? say(true, 'You may nominate once more', `That is what the Butcher can do. If you don’t want to, tap ${end}.`)
        : say(false, `${butcher.name} may nominate once more`, `They are the Butcher. Tap ${end} when you have talked enough.`);
    }
    return say(mine, 'The day is over', `Tap ${end} when you ${alone ? 'are ready' : 'have talked enough'}.`);
  }
  if (me && !displayAlive(s, me)) return say(mine, alone ? 'You are dead, but not out of the game' : 'You are dead, but keep talking!', danger ?? stake?.text ?? 'You can still help your team, and you have one last vote.');
  if (stake && !block) return say(mine, stake.title, stake.text);
  if (alone && !block) return say(mine, 'Who is the Demon?', mine ? 'Nominate somebody, or end the day.' : 'Listen to what the others say. Somebody is lying.');
  if (s.day === 1 && !block) return say(false, 'Talk to each other!', me ? 'Who are you, and what did you learn? You may lie.' : 'Who are you, and what did you learn? Anybody alive may nominate somebody.');
  return say(mine, block ? `${block.name} ${block.is} about to die` : 'Who is the Demon?', block ? `${votes(s.onTheBlock!.votes)}.${wrong || ' Whoever gets more today dies instead. With a tie, nobody does.'}` : 'Talk! And if you are sure, nominate somebody.');
}

/** What everybody reads once most people are ready for the night. `lastCall`: seconds that are left, when they are being counted. */
export function dayEnds(s: BotcGameState, away: ReadonlySet<string>, lastCall: number | null): Caption | null {
  if (lastCall === 0) return { title: 'Night is falling…' };
  if (lastCall !== null) {
    const last = !s.onTheBlock && atStake(s)?.left === 3;
    return { title: `Last call! Night falls in ${lastCall}`, text: last ? 'Nobody is about to die! If the Demon gets through this day, evil most likely wins.' : 'Do you still want to nominate somebody? Now is the time.' };
  }
  if (!dayOpen(s) || !tired(s, away).enough) return null;
  if (nextSpeaker(s)) return { title: 'Listen to the others first', text: 'When they are done, night falls.' };
  return { title: 'The day is ending…', text: s.executionOccurredToday ? 'Night is about to fall.' : 'This is the last chance to nominate somebody.' };
}

/** Most people have read their message. `sunrise`: seconds until the others find theirs in the morning. */
export function nightEnds(s: BotcGameState, meId: string | null, sunrise: number | null): Now | null {
  if (sunrise === null || s.phase !== 'night_info') return null;
  const late = holdingUp(s);
  if (late.some((p) => p.id === meId)) return { mine: true, title: 'A message for you', text: `Read it when nobody is looking. The sun rises ${sunrise ? `in ${sunrise}` : 'now'}.` };
  const one = late.length === 1;
  return {
    mine: false, title: sunrise ? `The sun rises in ${sunrise}` : 'The sun is rising…',
    text: `${listNames(late.map((p) => p.name))}, read your ${one ? 'message' : 'messages'}! Or read ${one ? 'it' : 'them'} in the morning: ${one ? 'it stays' : 'they stay'} on your ${one ? 'phone' : 'phones'}.`,
  };
}

/** What has happened to somebody while the computer played for them. */
export function whileAway(s: BotcGameState, me: PlayerState): string[] {
  const told = s.story ?? [];
  const missed = told.filter((e) => e.id >= (me.subSince ?? Infinity));
  if (!missed.length) return [];
  const before = told.filter((e) => e.id < missed[0].id).at(-1);
  const names = (yes: boolean) => [...new Set(missed.flatMap((e) => (e.kind === 'counted' && !e.exile && e.voters.includes(me.id) === yes && !e.after.dead.includes(me.id) ? [person(s, e.whoId, me.id).low] : [])))];
  const [yes, no] = [names(true), names(false)];
  const died = !before?.after.dead.includes(me.id) && missed.some((e) => e.after.dead.includes(me.id));
  return [
    ...(yes.length || no.length ? [`It voted ${[yes.length && `yes on ${listNames(yes)}`, no.length && `no on ${listNames(no)}`].filter(Boolean).join(', and ')}.`] : []),
    ...(died ? ['You have died in the meantime, but you still win or lose with your team.'] : []),
    ...(!displayAlive(s, me) && me.hasGhostVote ? ['Your last vote is still there. Only you can use it.'] : []),
  ];
}

/** Shown on a phone while the TV has the story. It tells nobody more than the TV does, but whoever it is about hears it here, too. */
export function lookUpText(story: Story, meId: string): string {
  const { event: e, step } = story;
  switch (e?.kind) {
    case 'dusk': return step === 'deal' ? 'Everybody gets a secret character.' : 'The game begins!';
    case 'dawn': return step.startsWith('dead-') && e.died[Number(step.slice(5))] === meId ? 'It was you! You did not survive the night.' : 'Who has survived the night?';
    case 'nominated': return e.byId === meId ? 'You point at somebody!' : step === 'point' && e.whoId === meId ? 'They mean YOU!' : 'Somebody is being accused.';
    case 'counted': return 'The votes are in.';
    case 'execution': return step !== 'virgin' && e.whoId === meId ? 'It’s your execution!' : 'An execution!';
    case 'no_execution': return 'The day is over.';
    case 'shot': return e.byId === meId ? 'You draw your weapon!' : step !== 'draw' && e.whoId === meId ? 'They aim at YOU!' : 'Somebody has drawn a weapon!';
    case 'victory': return 'Who was who?';
    default: return 'Something is happening in town.';
  }
}
