import { listNames } from '../../hub/words';
import { getDistribution } from './data';
import { TEAM_WORDS } from './help';
import { inMyWords, madeUp } from './scriptAi';
import { charName, displayAlive, effective, isTraveller, shownAlignment, teamOf } from './scriptCore';
import type { BotcGameState, CharacterId, PlayerState } from './types';

/* This game is played by talking. Shy players get something to say, and only from what everybody knows. */

export function talkIdeas(s: BotcGameState, me: PlayerState): string[] {
  const others = s.players.filter((p) => p.id !== me.id);
  /** Somebody who can answer. */
  const people = others.filter((p) => !p.isAI);
  const at = <T,>(list: readonly T[], salt = 0): T | undefined => list[(s.day * 3 + me.seatIndex + salt) % Math.max(1, list.length)];
  const quiet = people.filter((p) => !p.publicClaim);
  const lines: (string | false | undefined)[] = [];
  const nom = s.nomination;
  if (nom) {
    const [a, b] = [others.find((p) => p.id === nom.nominatorId), others.find((p) => p.id === nom.nomineeId)];
    if (nom.nomineeId === me.id) {
      return [
        'Wait! I am on your side, and I can prove it.',
        a && !a.isAI ? `${a.name}, why me? What are you hiding?` : 'Why me? What did I do?',
        'Ask me anything. I have nothing to hide!',
        'If you are wrong, the Demon wins a day.',
      ];
    }
    lines.push(
      nom.nominatorId === me.id && b && `I say it’s ${b.name}. Just think about their story!`,
      nom.nominatorId === me.id && 'Vote yes with me! If I am wrong, you may blame me.',
      a && !a.isAI && `${a.name}, why ${b?.name}?`,
      b && !b.isAI && `${b.name}, defend yourself! Who are you?`,
      b && `Who trusts ${b.name}? Say why!`,
      b && `Who else could it be, if not ${b.name}?`,
      nom.nominatorId !== me.id && 'If we are wrong, the Demon wins a day.'
    );
    return lines.filter((x): x is string => Boolean(x));
  } else {
    const last = [...(s.story ?? [])].reverse().find((e) => e.kind === 'dawn');
    const died = last?.kind === 'dawn' ? others.filter((p) => last.died.includes(p.id)) : [];
    const claims = new Map<CharacterId, PlayerState[]>();
    for (const p of s.players) if (p.publicClaim && !isTraveller(p)) claims.set(p.publicClaim, [...(claims.get(p.publicClaim) ?? []), p]);
    const clash = [...claims].find(([, who]) => who.length > 1);
    const village = s.players.filter((p) => !isTraveller(p)).length;
    const usual = getDistribution(village).outsiders;
    const outsiders = s.players.filter((p) => p.publicClaim && teamOf(p.publicClaim) === 'outsider');
    const block = others.find((p) => p.id === s.onTheBlock?.playerId);
    lines.push(
      block && !block.isAI && `${block.name}, any last words?`,
      block && `Is ${block.name} really our best guess? Who would be better?`,
      clash && `${listNames(clash[1].map((p) => (p.id === me.id ? 'I' : p.name)))} all say they are the ${charName(clash[0])}. Somebody is lying!`,
      died.length > 0 && `Why would the Demon want ${died[0].name} dead? What did they know?`,
      died.length > 0 && !died[0].isAI && `${died[0].name}, you are dead now, so tell us: who were you?`,
      s.day > 1 && last?.kind === 'dawn' && !died.length && 'Nobody died last night. Does anybody know why?',
      s.day === 1 && 'Let’s go around the table: who are you, and what did you learn?',
      at(quiet) && `${at(quiet)!.name}, who are you? You have not told us yet.`,
      at(people, 1) && `I’ll tell you who I am if you tell me first, ${at(people, 1)!.name}.`,
      s.day > 1 && outsiders.length > usual && `With ${village} players there ${usual === 1 ? 'is' : 'are'} usually ${usual} ${usual === 1 ? TEAM_WORDS.outsider.one : TEAM_WORDS.outsider.many}. We have ${outsiders.length}. Is somebody lying?`
    );
  }
  lines.push(
    'Whom do you all trust, and why?',
    'Who has been very quiet today?',
    'On three, everybody point at the Demon. One, two, three!',
    'I know something. But I’m not saying it in front of the Demon.'
  );
  return lines.filter((x): x is string => Boolean(x));
}

/** What somebody could whisper to one other player. It is their own secret, so it may be true or not. */
export function whisperIdeas(s: BotcGameState, me: PlayerState, to: PlayerState): string[] {
  const evil = shownAlignment(me) === 'evil';
  const info = me.nightInbox.filter((m) => m.title === 'Minion info' || m.title === 'Demon info').at(-1);
  const mate = evil && Boolean(info?.highlightPlayerIds?.includes(to.id));
  // Evil players keep to the story they tell everybody else.
  const cover = me.publicClaim ?? (evil ? info?.revealCharacterIds?.[0] : me.perceivedRoleId);
  const who = cover && !isTraveller(me) ? charName(cover) : null;
  const others = s.players.filter((p) => p.id !== me.id && p.id !== to.id && displayAlive(s, p));
  const suspect = others.find((p) => p.id === s.onTheBlock?.playerId) ?? others[(s.day * 5 + me.seatIndex * 3) % Math.max(1, others.length)];
  const dead = !displayAlive(s, me);
  const lines: (string | false | null | undefined)[] = mate
    ? [
        // Nothing a neighbor could catch at a glance.
        'Who do you say you are?',
        who && `I say I’m the ${who}. Say something else!`,
        suspect && `Let’s talk about ${suspect.name} today.`,
        'Act as if you don’t trust me.',
      ]
    : [
        who && (dead ? `I’m dead, so I have nothing to hide: I’m the ${who}.` : `I’m the ${who}. Keep it to yourself!`),
        'Who are you really? I won’t tell anybody.',
        suspect && `I don’t trust ${suspect.name}. Do you?`,
        suspect && `Vote against ${suspect.name} with me?`,
        'I know something. What do you know?',
      ];
  return lines.filter((x): x is string => Boolean(x));
}

/**
 * What this player could tell the town as this character: what they really learned if they are who they say,
 * and otherwise a story that sounds just like it.
 */
export function storyFor(s: BotcGameState, me: PlayerState, claim: CharacterId): string | null {
  const honest = claim === effective(me) && shownAlignment(me) === 'good';
  const told = honest ? [...me.nightInbox].reverse().find((m) => m.title === charName(claim)) : madeUp(s, me, claim);
  return told ? `Night ${told.night}: ${inMyWords(told.body)}` : null;
}
