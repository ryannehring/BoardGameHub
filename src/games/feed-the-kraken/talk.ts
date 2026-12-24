import { ROLE_META } from './data';
import { getAlivePlayers, getPlayer } from './engine';
import { COURSE, listNames } from './story';
import type { CourseKey, FeedTheKrakenState, PlayerState, Truth, Vote } from './types';

/*
 * This game is played by talking. Shy players get something to say, computer players answer for their
 * cards like everybody else (and lie like everybody else), and at the end the truth comes out.
 */

const big = (word: string) => word[0].toUpperCase() + word.slice(1);

/** Things to say, only from what everybody knows. Computer players are never asked: they can't answer. */
export function talkIdeas(state: FeedTheKrakenState, me: PlayerState): string[] {
  const player = (id: string | null | undefined) => (id && id !== me.id ? getPlayer(state, id) : undefined);
  /** Somebody to talk about. */
  const about = (id: string | null | undefined) => player(id)?.name;
  /** Somebody to talk to. */
  const to = (id: string | null | undefined) => {
    const p = player(id);
    return p && !p.isAi && !p.silenced ? p.name : undefined;
  };
  const last = state.playedNavHistory.at(-1);
  const [lt, nav] = [about(state.lieutenantId), about(state.navigatorId)];
  const cap = to(state.captainId);
  const now: (string | undefined | false | null)[] = [];
  if (state.phase === 'appoint_team') {
    now.push(
      cap && `${cap}, whom do you trust, and why?`,
      !me.offDuty && 'Pick me! I’m a sailor, I promise.',
      last && about(last.navigatorId) && last.card.color !== 'blue' && `Whoever trusts ${about(last.navigatorId)} after that must be mad!`,
      'Who wants to steer? Hands up! And why do you want it so much?'
    );
  } else if (state.phase === 'mutiny') {
    now.push(
      lt && nav && `Does anybody not trust ${lt} or ${nav}?`,
      cap && `${cap}, why did you pick those two?`,
      'I’m putting in a gun. Who’s with me?',
      'Save your guns! We will need them later.',
      'If this goes wrong, I know whom I will blame.'
    );
  } else if (state.phase.startsWith('nav_') || state.phase === 'emergency_navigator') {
    now.push(
      cap && `${cap}, what are you up to?`,
      to(state.navigatorId) && `${to(state.navigatorId)}, are both cards bad? Then jump!`,
      'I bet it will be red. Any other bets?',
      'Somebody is smiling. That is very suspicious!'
    );
  } else if (cap) now.push(`${cap}, think hard. We are all watching you.`);
  const before: typeof now = [];
  if (last) {
    const color = COURSE[last.card.color].name.toLowerCase();
    const mine = [last.captainId, last.lieutenantId, last.navigatorId].indexOf(me.id);
    before.push(
      to(last.navigatorId) && `${to(last.navigatorId)}, was your other card ${color}, too?`,
      to(last.captainId) && `${to(last.captainId)}, which two cards did you have?`,
      last.card.color !== 'blue' && to(last.lieutenantId) && `${to(last.lieutenantId)}, did you really have nothing better than ${color}?`,
      mine === 2 && 'I had no choice, both cards were bad!',
      (mine === 0 || mine === 1) && 'I put a blue one in the logbook. I swear!'
    );
  }
  const others = getAlivePlayers(state).filter((p) => p.id !== me.id && !p.isAi && !p.silenced);
  const someone = others[state.round % Math.max(1, others.length)]?.name;
  const always = [
    someone && `${someone}, look me in the eye and say: ‘I am a sailor.’`,
    'Who has been very quiet so far?',
    others.length > 1 && 'On three, everybody point at the cult leader. One, two, three!',
    'Somebody here is lying. And it’s not me!',
    'I know something. But I’m not telling.',
    'Raise your hand if you have lied today. Come on, be honest!',
    someone && `${someone}, why are you holding your phone like that?`,
    'Let’s all say our team at the same time. One, two, three!',
  ];
  // What fits right now comes first. Everyone starts somewhere else, or the whole sofa would read out the same sentence.
  const from = <T,>(list: T[], start: number) => list.map((_, i) => list[(i + start) % list.length]);
  const real = (list: typeof now) => list.filter((x): x is string => Boolean(x));
  return [...from(real(now), state.round + me.seatIndex), ...from(real(before), me.seatIndex), ...from(real(always), state.round * 2 + me.seatIndex)];
}

export interface Claim { id: string; text: string }

/** A computer that puts guns in a bag owes the others a reason. */
function whyMutiny(state: FeedTheKrakenState, vote: Vote): Claim[] {
  const name = (id: string | null) => getPlayer(state, id)?.name ?? '';
  const rebels = Object.keys(vote.guns).map((id) => getPlayer(state, id)!).filter((p) => p.isAi && !p.sub && !p.overboard && !p.silenced);
  const wrong = (job: 'navigatorId' | 'captainId') => state.playedNavHistory.filter((h) => h[job] === vote[job] && h.card.color !== 'blue').at(-1)?.card.color;
  const [steered, led] = [wrong('navigatorId'), wrong('captainId')];
  const reasons = [
    steered && `The last time ${name(vote.navigatorId)} steered, the card was ${steered}. Not again!`,
    led && `${name(vote.captainId)} was captain when we got a ${led} card. That was enough for me.`,
    `${name(vote.lieutenantId)} and ${name(vote.navigatorId)} together? I had a bad feeling about that.`,
    'We needed somebody new. No hard feelings!',
  ].filter((r): r is string => Boolean(r));
  return rebels.slice(0, 2).map((p, i) => ({ id: p.id, text: p.id === state.captainId ? 'Now I will show you how it’s done!' : reasons[i] }));
}

/**
 * What the computer players say about the round before. Sailors tell the truth. The others only do when it
 * makes them look good.
 */
export function whatComputersSay(state: FeedTheKrakenState): Claim[] {
  if (state.phase !== 'appoint_team') return [];
  const vote = state.votes?.at(-1);
  if (vote?.won && vote.round === state.round) return whyMutiny(state, vote);
  const round = state.round - 1;
  const truth = (state.truths ?? []).filter((t) => t.round === round && t.played).at(-1);
  const says: Claim[] = [];
  const speaker = (id: string | null) => {
    const p = getPlayer(state, id);
    return p && p.isAi && !p.sub && !p.overboard && !p.silenced ? p : null;
  };
  if (truth) {
    const played = truth.played!.color;
    const officer = (id: string | null, cards: CourseKey[]) => {
      const p = speaker(id);
      if (!p || cards.length < 2) return;
      const [chosen, other] = cards.map((c) => c.color);
      const honest = p.faction === 'sailor' || chosen === 'blue';
      // The two officers never use the same words.
      const second = id === truth.lieutenantId;
      if (honest) {
        const text = chosen === other ? (second ? `Two ${chosen} cards. What was I to do?` : `I had two ${chosen} cards. There was nothing to choose.`)
          : chosen === 'blue' ? (second ? `Blue or ${other}? Easy. Blue went in.` : `I had blue and ${other}. Of course I put blue in.`)
          : other === 'blue' ? (second ? `I threw a blue one away. ${big(chosen)} was better from there.` : `I had blue as well, but ${chosen} was better from there.`)
          : second ? `${big(chosen)} and ${other}. I wish I had seen a blue one.` : `I had ${chosen} and ${other}, no blue at all.`;
        says.push({ id: p.id, text });
      } else if (played === chosen) says.push({ id: p.id, text: second ? `${big(chosen)} and ${chosen} again, I swear!` : `I had two ${chosen} cards. What could I do?` });
      else says.push({ id: p.id, text: second ? 'It wasn’t me. Mine was blue!' : 'Don’t look at me. I put a blue one in!' });
    };
    officer(truth.captainId, truth.captain);
    officer(truth.lieutenantId, truth.lieutenant);
    const nav = speaker(truth.navigatorId);
    if (nav) {
      const had = [truth.captain[0]?.color, truth.lieutenant[0]?.color].filter(Boolean);
      const other = had.length === 2 ? (had[0] === played ? had[1] : had[0]) : null;
      const honest = nav.faction === 'sailor' || played === 'blue';
      const text = other === null ? `There was only one card, and it was ${played}.`
        : honest ? (played === 'blue' ? 'Blue! You can all thank me later.' : other === played ? `Both cards were ${played}!` : `It was ${played} or ${other}. I took the better one.`)
        : `Both cards were ${played}. Ask the other two why!`;
      says.push({ id: nav.id, text });
    }
  }
  for (const p of state.players) {
    const found = speaker(p.id) && state.privateIntel[p.id]?.find((x) => x.kind === 'cabin_search' && x.round === round);
    const who = found && getPlayer(state, found.targetPlayerId);
    if (!who || who.overboard || !found.revealedFaction) continue;
    const team = p.faction === 'sailor' ? found.revealedFaction
      : found.revealedFaction === p.faction ? 'sailor' : found.revealedFaction === 'sailor' ? (p.faction === 'pirate' ? 'cult' : 'pirate') : found.revealedFaction;
    says.push({ id: p.id, text: `I have seen ${who.name}’s cabin. ${{ sailor: 'A sailor, you can trust them.', pirate: 'A pirate! Watch out!', cult: 'That one is in the cult!' }[team]}` });
  }
  // One voice each, the most interesting last.
  return says.filter((s, i) => !says.slice(i + 1).some((x) => x.id === s.id)).slice(-3);
}

// ---- When it is over ----

/** What happened in secret in this round, for the end. */
export function secretsOf(state: FeedTheKrakenState, round: number, meId: string | null): string[] {
  const name = (id: string | null | undefined) => (id === meId ? 'You' : getPlayer(state, id)?.name ?? 'Somebody');
  const low = (id: string | null | undefined) => (id === meId ? 'you' : name(id));
  const out: string[] = [];
  for (const p of state.players) {
    for (const x of [...(state.privateIntel[p.id] ?? [])].reverse()) {
      if (x.round !== round) continue;
      const leads = p.initialRole === 'cult_leader';
      if (x.kind === 'cabin_search' && x.revealedRole) out.push(`${name(p.id)} found out that ${low(x.targetPlayerId)} ${x.targetPlayerId === meId ? 'were' : 'was'} a ${ROLE_META[x.revealedRole].name.toLowerCase()}.`);
      else if (x.kind === 'conversion' && leads) out.push(`${name(x.targetPlayerId)} joined the cult.`);
      else if (x.kind === 'cult_search') out.push(`The cult leader looked into the cabins (${x.detail}).`);
      else if (x.kind === 'guns_stash' && leads) out.push(`The cult leader hid guns: ${x.detail}`);
      else if (x.kind === 'telescope' && x.cards?.[0]) out.push(`${name(p.id)} saw a ${x.cards[0].color} card in the telescope and ${/threw/.test(x.detail) ? 'threw it away' : 'left it'}.`);
      else if (x.kind === 'mermaid' && x.cards?.length) out.push(`The mermaid showed ${low(p.id)} ${listNames(x.cards.map((c) => c.color))}.`);
    }
  }
  const guesses = (state.guesses ?? []).filter((g) => g.round === round).sort((a, b) => Number(b.by === meId) - Number(a.by === meId));
  const leader = state.players.find((p) => p.initialRole === 'cult_leader');
  if (guesses.length) out.push(`Who leads the cult? ${guesses.map((g) => `${name(g.by)} tapped ${low(g.who)}${g.who === leader?.id ? ' ✓' : ''}`).join(', ')}.`);
  return out;
}

/** The voyage as it really was, round by round. */
export function truthOf(state: FeedTheKrakenState, meId: string | null): { round: number; turns: Truth[]; notes: string[] }[] {
  const rounds = [...new Set((state.truths ?? []).map((t) => t.round))];
  return rounds.map((round) => ({ round, turns: state.truths!.filter((t) => t.round === round), notes: secretsOf(state, round, meId) }));
}
