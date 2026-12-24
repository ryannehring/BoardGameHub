import { charName, displayAlive, isNightPhase, isTraveller, teamOf } from './scriptCore';
import { handPassed, votesNeeded, voteWeight } from './scriptEngine';
import { FACE } from './help';
import { countedSoFar } from './now';
import { isLast, person, stillHere, votes, winTitle, type Story } from './story';
import type { BotcGameState, CharacterTeam, PlayerState } from './types';

/* What the big clock shows: who sits where, where the hands point, and the words on its face. */

export interface Seat {
  player: PlayerState;
  /** Degrees, clockwise from the top */
  angle: number;
  dead: boolean;
  /** Dead, but with a vote left */
  ghost: boolean;
  /** About to die */
  block: boolean;
  hand: 'up' | 'down' | null;
  /** What a raised hand counts: 1, unless a Thief or a Bureaucrat has seen to it. */
  weight: number;
  /** The clock hand is at this seat right now. */
  here: boolean;
  glow: 'accuses' | 'accused' | 'speaks' | 'falls' | 'shows' | null;
  /** What this player says they are, or, when everything is over, what they were. */
  role: { face: string; name: string; team: CharacterTeam; real: boolean } | null;
  /** The match is over, and this character has been shown to everybody. */
  open: boolean;
}

export interface Face { icon?: string; big: string; small?: string; tone?: 'red' | 'green' | 'night' }

export interface Board {
  night: boolean;
  /** The first evening: people come to town, and then everybody gets a card. */
  opening: 'gather' | 'deal' | null;
  seats: Seat[];
  /** The short hand points at whoever accuses somebody. */
  hour: number | null;
  /** The long hand points at the accused, and then counts the votes. */
  minute: number | null;
  face: Face;
}

/** The end shows the Demon last: until then there is something to find out. */
export function revealOrder(s: BotcGameState): PlayerState[] {
  const rank = { traveller: 0, townsfolk: 1, outsider: 2, minion: 3, demon: 4 };
  return [...s.players].sort((a, b) => rank[teamOf(a.roleId)] - rank[teamOf(b.roleId)] || a.seatIndex - b.seatIndex);
}

/** How many characters are open by now. */
function openRoles(state: BotcGameState, story: Story | null): number {
  if (state.phase !== 'game_over') return 0;
  if (!story?.busy) return state.players.length;
  if (story.event?.kind !== 'victory' || story.step === 'hush' || story.step === 'winner') return 0;
  return story.step === 'done' ? state.players.length : Number(story.step.slice(5)) + 1;
}

function faceOf(state: BotcGameState, story: Story | null, meId: string | null): Face {
  const e = story?.busy ? story.event : null;
  const who = (id: string | null | undefined) => person(state, id, meId);
  const n = (id: string | null | undefined) => who(id).name;
  if (!e) {
    const s = state;
    if (s.phase === 'game_over') return { icon: s.winner === 'good' ? '☀️' : '😈', big: winTitle(s.winner), tone: s.winner === 'good' ? 'green' : 'red' };
    if (isNightPhase(s)) return { icon: '🌙', big: `Night ${s.day}`, small: s.phase === 'night_info' ? 'almost over' : 'shh…', tone: 'night' };
    const nom = s.nomination;
    if (s.phase === 'day_voting' && nom) {
      if (nom.counted === undefined) return { icon: nom.exile ? '👋' : '⚖️', big: `${n(nom.nomineeId)}?`, small: `${votes(nom.votesRequired)} needed`, tone: 'red' };
      const so = countedSoFar(s);
      return { icon: '✋', big: String(so), small: `of ${nom.votesRequired} needed`, tone: so >= nom.votesRequired ? 'red' : undefined };
    }
    const alive = s.players.filter((p) => displayAlive(s, p)).length;
    if (s.executionOccurredToday) return { icon: '🌇', big: `Day ${s.day}`, small: 'is over' };
    if (s.onTheBlock) return { icon: '⚖️', big: n(s.onTheBlock.playerId), small: `about to die with ${votes(s.onTheBlock.votes)}`, tone: 'red' };
    return { icon: '☀️', big: `Day ${s.day}`, small: `${alive} alive. ${votes(votesNeeded(s))} to execute` };
  }
  const step = story!.step;
  switch (e.kind) {
    case 'dusk':
      if (step === 'gather') return { icon: '🏘️', big: 'Welcome!', small: `${state.players.length} people live here` };
      if (step === 'deal') return { icon: '🎭', big: 'Who is who?', small: 'It’s a secret' };
      return { icon: '🌙', big: `Night ${e.day}`, tone: 'night' };
    case 'dawn': {
      const at = Number(step.split('-')[1]);
      if (step.startsWith('dead-')) return { icon: '🕯️', big: n(e.died[at]), small: `${who(e.died[at]).is} dead`, tone: 'red' };
      if (step.startsWith('back-')) return { icon: '✨', big: n(e.back[at]), small: `${who(e.back[at]).is} alive again`, tone: 'green' };
      if (step === 'few') return { icon: '⏳', big: `Only ${stillHere(state, e.after.dead)}`, small: 'are left', tone: 'red' };
      if (step === 'peace') return { icon: '☀️', big: `Day ${e.day}`, small: e.day > 1 ? 'Nobody died' : 'Good morning!' };
      return { icon: '🌅', big: `Day ${e.day}` };
    }
    case 'nominated':
      if (step === 'stand') return { icon: '👉', big: n(e.byId), small: `${who(e.byId).me ? 'point' : 'points'} at…` };
      return { icon: e.exile ? '👋' : '⚖️', big: `${n(e.whoId)}?`, small: `${votes(e.needed)} needed`, tone: 'red' };
    case 'counted':
      if (step === 'sum') return { icon: '✋', big: String(e.votes), small: `of ${e.needed} needed` };
      switch (e.result) {
        case 'block': return { icon: '⚖️', big: n(e.whoId), small: `${who(e.whoId).is} about to die`, tone: 'red' };
        case 'tie': return { icon: '🤝', big: 'A tie!', small: 'Nobody is about to die' };
        case 'exiled': return { icon: '👋', big: n(e.whoId), small: `${who(e.whoId).is} sent away`, tone: 'red' };
        case 'unharmed': return { icon: '👋', big: n(e.whoId), small: `${who(e.whoId).is} sent away, but alive` };
        case 'stays': return { icon: '😌', big: n(e.whoId), small: 'may stay', tone: 'green' };
        default: return { icon: '😌', big: n(e.whoId), small: `${who(e.whoId).is} safe`, tone: 'green' };
      }
    case 'execution':
      if (step === 'ask') return { icon: '😈', big: '…?', small: 'Was it the Demon?', tone: 'red' };
      if (step !== 'fate') return { icon: '⚖️', big: n(e.whoId), small: `${who(e.whoId).is} executed`, tone: 'red' };
      if (e.outcome === 'lives') return { icon: '✨', big: n(e.whoId), small: 'can’t be killed?' };
      return isLast(state, e) ? { icon: '🕯️', big: '…' } : { icon: '🌇', big: `Day ${e.day}`, small: 'The game goes on' };
    case 'no_execution': return { icon: '🥱', big: 'Nobody', small: 'is executed today' };
    case 'shot':
      if (step === 'draw') return { icon: '🏹', big: n(e.byId), small: `${who(e.byId).me ? 'draw' : 'draws'} a weapon`, tone: 'red' };
      if (step !== 'hit') return { icon: '🏹', big: n(e.byId), small: `${who(e.byId).me ? 'aim' : 'aims'} at ${who(e.whoId).low}`, tone: 'red' };
      return e.hit ? { icon: '🏹', big: n(e.whoId), small: `${who(e.whoId).me ? 'drop' : 'drops'} dead`, tone: 'red' } : { icon: '🏹', big: 'Nothing', small: 'happens' };
    case 'cursed': return { icon: '🧿', big: n(e.whoId), small: step === 'dead' ? `${who(e.whoId).me ? 'drop' : 'drops'} dead` : 'Something is wrong…', tone: 'red' };
    case 'news': return { icon: '📣', big: 'News', small: n(e.whoId) };
    case 'victory': return step === 'hush' ? { icon: '🎭', big: 'The end', small: 'Who was who?' } : { icon: e.winner === 'good' ? '☀️' : '😈', big: winTitle(e.winner), tone: e.winner === 'good' ? 'green' : 'red' };
  }
}

/** Everything on the board. `speaker`: whoever is telling the town something right now. `grimoire`: the Storyteller sees who everybody is. */
export function boardOf(state: BotcGameState, story: Story | null, meId: string | null, speaker?: string | null, grimoire = false): Board {
  if (story?.held) return boardOf(story.before, null, meId, null, grimoire);
  const busy = Boolean(story?.busy);
  const e = busy ? story!.event : null;
  const s = busy ? story!.shown : state;
  const step = story?.step ?? '';
  const n = s.players.length;
  const step1 = 360 / n;
  const angleOf = (id: string | null | undefined): number | null => {
    const at = s.players.findIndex((p) => p.id === id);
    return at < 0 ? null : at * step1;
  };
  // While the result is read out, the hands stay up.
  const nom = e?.kind === 'counted' ? story!.before.nomination : e?.kind === 'nominated' ? s.nomination ?? null : e ? null : s.nomination;
  const accuser = e?.kind === 'nominated' ? e.byId : nom?.nominatorId ?? null;
  const accused = e?.kind === 'nominated' ? (step === 'stand' ? null : e.whoId) : e?.kind === 'counted' ? e.whoId : nom?.nomineeId ?? null;
  const counting = e?.kind !== 'nominated' && nom?.counted !== undefined ? nom : null;
  const target = angleOf(accused);
  const open = openRoles(state, story);
  const order = open ? revealOrder(state) : [];
  const falls = e?.kind === 'dawn' ? (step.startsWith('dead-') ? e.died[Number(step.slice(5))] : null)
    : e?.kind === 'execution' && e.outcome === 'dies' && step === 'fate' ? e.whoId
    : e?.kind === 'shot' && e.hit && step === 'hit' ? e.whoId
    : e?.kind === 'cursed' && step === 'dead' ? e.whoId : null;
  const block = e?.kind === 'counted' && step === 'sum' ? story!.before.onTheBlock : s.onTheBlock;
  const opening = e?.kind === 'dusk' && (step === 'gather' || step === 'deal') ? step : null;
  return {
    night: isNightPhase(s) && s.phase !== 'game_over' && !opening,
    opening,
    hour: angleOf(accuser),
    minute: target === null ? null : counting ? target + Math.min(counting.counted! + 1, n) * step1 : target,
    face: faceOf(state, story, meId),
    seats: s.players.map((p, i) => {
      const dead = !displayAlive(s, p);
      const at = order.findIndex((x) => x.id === p.id);
      const real = grimoire || (at >= 0 && at < open);
      const role = real ? state.players.find((x) => x.id === p.id)!.roleId : p.publicClaim;
      const passed = e?.kind === 'counted' || (counting && handPassed({ ...s, nomination: counting }, p.id));
      const up = e?.kind === 'counted' ? e.voters.includes(p.id) : counting?.votes[p.id] === 'yes';
      return {
        player: p,
        angle: i * step1,
        dead,
        ghost: dead && p.hasGhostVote && !open,
        block: block?.playerId === p.id,
        hand: passed ? (up ? 'up' : 'down') : null,
        weight: passed && up && nom ? voteWeight({ ...(e ? story!.before : s), nomination: nom }, p) : 1,
        here: Boolean(counting && !e && counting.clockOrder[counting.counted!] === p.id),
        glow: p.id === falls ? 'falls' : !grimoire && real && at === open - 1 && busy ? 'shows' : p.id === accused ? 'accused' : p.id === accuser ? 'accuses' : p.id === speaker ? 'speaks' : null,
        role: role ? { face: FACE[role], name: charName(role), team: teamOf(role), real: real || isTraveller(p) } : null,
        open: real && !grimoire,
      };
    }),
  };
}
