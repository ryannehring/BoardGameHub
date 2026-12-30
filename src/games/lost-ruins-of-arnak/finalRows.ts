import type { CountPlayer, CountRow } from '../../hub/finalCount';
import { listNames, youFirst } from '../../hub/words';
import { ARNAK_DELUXE_ASSETS } from './arnakCutoutAssets';
import { IDOL_BACK_URL, PLAYER_COLOR_HEX, RIVAL_BACK_URL, cardImageUrl, guardianUrl, researchTokenUrl, templeTileUrl } from './assets';
import { scorePlayer, scoreRival, soloOutcome } from './engine/arnakEngine';
import type { ArnakState, ScoreBreakdown } from './types';

const RIVAL = 'rival';

const KINDS: { key: keyof ScoreBreakdown; label: string; note: string; image: string }[] = [
  { key: 'cards', label: 'Cards', note: 'The points printed on them', image: cardImageUrl('automobile') },
  { key: 'idols', label: 'Idols', note: '3 for each one, and the points on empty idol slots', image: IDOL_BACK_URL },
  { key: 'guardians', label: 'Guardians', note: '5 for each one that was overcome', image: guardianUrl('g1303') },
  { key: 'temple', label: 'Temple tiles', note: 'Bought at the Lost Temple', image: templeTileUrl(11) },
  { key: 'fear', label: 'Fear', note: 'Minus 1 for each Fear card', image: cardImageUrl('fear') },
  { key: 'research', label: 'Research', note: 'How high the magnifying glass and the notebook came', image: researchTokenUrl('red', 'glass') },
];

/** The final score in the order in which it is told, and who won it why. `me` is the seat of this device, or null. */
export function finalRows(state: ArnakState, me: number | null): { players: CountPlayer[]; rows: CountRow[]; winners: string[]; reason?: string } {
  const seats = state.players.map((p, i) => ({
    id: p.id,
    name: i === me ? 'You' : p.name,
    color: PLAYER_COLOR_HEX[p.color],
    image: ARNAK_DELUXE_ASSETS.archaeologists[p.color],
    order: p.templeOrder,
    score: state.finalScores?.[i] ?? scorePlayer(p, state),
  }));
  const rival = scoreRival(state);
  if (rival) seats.push({ id: RIVAL, name: 'The rival', color: '#9aa3ad', image: RIVAL_BACK_URL, order: state.rival!.templeOrder, score: rival });

  const outcome = rival && soloOutcome({ ...seats[0].score, templeOrder: seats[0].order }, { ...rival, templeOrder: seats[1].order });
  const winners = !outcome
    ? state.winners.map((i) => state.players[i].id)
    : outcome === 'won' ? [seats[0].id] : outcome === 'lost' ? [RIVAL] : [seats[0].id, RIVAL];

  const winner = seats.find((s) => s.id === winners[0])!;
  const tied = winners.length === 1 ? seats.filter((s) => s !== winner && s.score.total === winner.score.total) : [];
  const others = youFirst(tied.map((s) => s.name));
  const byTemple = tied.some((s) => s.order !== winner.order);
  const reason = others.length
    ? `${listNames(others)} ${others.length > 1 || others[0] === 'You' ? 'have' : 'has'} as many, but ${winner.name.replace(/^(You|The)/, (w) => w.toLowerCase())} ${byTemple ? 'reached the Lost Temple first' : 'got more points for research'}`
    : undefined;

  const fearCounts = new Map<string, number>();
  if (state.roundNote?.round === 6) {
    for (const f of state.roundNote.fear) {
      const name = seats[f.player].name;
      fearCounts.set(name, (fearCounts.get(name) ?? 0) + 1);
    }
  }
  const scared = youFirst([...fearCounts.keys()]);
  const endFear = !scared.length ? ''
    : scared.length === 1
      ? `. ${scared[0]} got ${fearCounts.get(scared[0]) === 1 ? 'one' : fearCounts.get(scared[0])} just now, beside a guardian`
      : scared.every((name) => fearCounts.get(name) === 1)
        ? `. ${listNames(scared)} got one just now, beside a guardian`
        : `. ${listNames(scared.map((name) => `${name} (${fearCounts.get(name)})`))} got Fear just now, beside a guardian`;
  const fearNote = `${state.players.some((p) => p.fearTiles) ? ', minus 2 for each Fear tile' : ''}${endFear}`;
  return {
    players: seats.map(({ id, name, color, image }) => ({ id, name: id === RIVAL ? name : state.players.find((p) => p.id === id)!.name, color, image })),
    rows: KINDS.map(({ key, label, note, image }) => ({
      label,
      note: key === 'fear' ? note + fearNote : note,
      image,
      points: Object.fromEntries(seats.map((s) => [s.id, s.score[key]])),
    })),
    winners,
    reason,
  };
}
