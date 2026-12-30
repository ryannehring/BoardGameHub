import { COALITION_NAME, REGION_NAME, borderEnds } from './data';
import type { Coalition, DiscardCode, EventCode, RegionId } from './types';

/*
 * The log names seats as tokens, so that every device can say "you" where others read a name:
 * {0} is the name, {0's} what belongs to it, {0 plays} name and verb, {0:plays} the verb alone.
 */

function yours(verb: string): string {
  if (verb === 'is') return 'are';
  if (verb === 'has') return 'have';
  return /(o|x|ch|sh|ss)es$/.test(verb) ? verb.slice(0, -2) : verb.replace(/s$/, '');
}

/** The sentence as `me` reads it; null for a screen that several people share, or that only watches. */
export function read(text: string, names: readonly string[], me: number | null): string {
  return text
    .replace(/\{(\d)('s|[ :][a-z]+)?\}/g, (_all, digit: string, more = '') => {
      const seat = Number(digit);
      const mine = seat === me;
      const name = mine ? 'you' : (names[seat] ?? 'Somebody');
      if (more === "'s") return mine ? 'your' : `${name}’s`;
      const verb = mine ? yours(more.slice(1)) : more.slice(1);
      return more[0] === ':' ? verb : verb ? `${name} ${verb}` : name;
    })
    .replace(/(^|[.!?] )y(?=ou(r|rs)?\b)/g, '$1Y');
}

export const rupees = (n: number): string => `${n} rupee${n === 1 ? '' : 's'}`;

export const SIDE: Record<Coalition, string> = {
  british: 'the British',
  russian: 'the Russians',
  afghan: 'the Afghans',
};

/** "a", "a and b", "a, b and c" */
export function listed(parts: string[]): string {
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** How one piece is told, and how several equal ones are, after their number. */
export type Part = [one: string, some: string];

/** Equal parts become one: "2 tribes and a road to Herat" */
export function counted(parts: Part[]): string {
  const tally = new Map<string, { n: number; some: string }>();
  for (const [one, some] of parts) tally.set(one, { n: (tally.get(one)?.n ?? 0) + 1, some });
  return listed([...tally].map(([one, { n, some }]) => (n === 1 ? one : `${n} ${some}`)));
}

export const armyPart = (coalition: Coalition): Part => [`1 ${COALITION_NAME[coalition]} army`, `${COALITION_NAME[coalition]} armies`];
export const roadPart = (coalition: Coalition): Part => [`1 ${COALITION_NAME[coalition]} road`, `${COALITION_NAME[coalition]} roads`];

export function roadName(border: string): string {
  const [a, b] = borderEnds(border);
  return `${REGION_NAME[a]} – ${REGION_NAME[b]}`;
}

/** The other end of a border, seen from a region it touches. */
export function acrossFrom(region: RegionId, border: string): string {
  return REGION_NAME[borderEnds(border).find((end) => end !== region) ?? region];
}

/** What a bought event means until the next check, for the player in front of whom it lies. */
export function markLine(code: EventCode, seat: number): string {
  switch (code) {
    case 'new-tactics':
      return `{${seat}'s} military cards act for free until the next Dominance Check.`;
    case 'koh-i-noor':
      return `Each of {${seat}'s} gifts gives 2 influence at the next Dominance Check.`;
    case 'courtly-manners':
      return `{${seat} does} not have to pay bribes until the next Dominance Check.`;
    case 'rumor':
      return `{${seat}'s} patriots give no influence at the next Dominance Check.`;
    case 'conflict-fatigue':
      return 'At the next Dominance Check a side is dominant with a lead of only 2 armies and roads.';
    case 'nationalism':
      return `{${seat}'s} tribes may move and battle like armies until the next Dominance Check.`;
    case 'nation-building':
      return `{${seat} may} build up to 6 pieces at once and {${seat}:pays} only for every second one, until the next Dominance Check.`;
    case 'pashtunwali-values':
      return 'The favored suit stays as it is until the next Dominance Check.';
    default:
      return '';
  }
}

/** The same for events that count for everybody. */
export const EFFECT_LINE: Partial<Record<DiscardCode, string>> = {
  'embarrassment-of-riches': 'Gifts give no influence at the next Dominance Check.',
  'disregard-for-customs': 'Nobody pays bribes until the next Dominance Check.',
};
