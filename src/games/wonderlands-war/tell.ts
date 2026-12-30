import type { CountRow } from '../../hub/finalCount';
import { listNames, personOf, youFirst, type Person } from '../../hub/words';
import { CASTLE_TOWER_ART, FORGE_CHIP_ART, MADNESS_SHARD_ART, QUEST_BACK_ART, STARTING_BATTLE_ART, allyChipArt } from './assets';
import { ALLY_NAME, count, REGION_TEXT, rewardsText, UNLOCKS, wonderById, wonderText } from './data';
import { actorSeat, breakdown, hazardCost, pastHead, unitsInRegion } from './engine';
import type { BattleReport, Chip, Pending, Player, ReportRow, WonderState } from './types';

/* The game in plain words. Every line speaks to the one who holds the device. */

export interface View {
  game: WonderState;
  /** The seat whose things are on this screen, null for somebody who only watches. */
  me: number | null;
  /** Several people play on this device, so nobody is simply "you". */
  shared: boolean;
  /** This device has to do something now. */
  mine: boolean;
  /** The chosen cup, or the Head of the table. */
  picked: number | 'head' | null;
}

/** "You" is only clear on a device of one's own. */
export const youOf = ({ me, shared }: Pick<View, 'me' | 'shared'>): number | null => (shared ? null : me);
export const who = (player: Player, you: number | null): Person => personOf(player.name, player.id === you);

const capital = (text: string): string => text[0].toUpperCase() + text.slice(1);
const points = (n: number): string => count(n, 'point');

const TOKEN = /\{(\d+)(?:(s)|:([^|}]*)\|([^}]*))?\}/g;

/** Puts the names into a line of the log, see `who` in the engine. */
export function tell(line: string, players: readonly Player[], you: number | null): string {
  return line.replace(TOKEN, (_all, seat: string, whose: string | undefined, theirs: string | undefined, yours: string | undefined, at: number) => {
    const player = players[Number(seat)];
    const me = player?.id === you;
    if (theirs !== undefined) return me ? yours! : theirs;
    const { low, whose: own } = personOf(player?.name ?? 'Somebody', me);
    const word = whose ? own : low;
    return me && (at === 0 || /[.!?] $/.test(line.slice(0, at))) ? capital(word) : word;
  });
}

/** More than this nobody reads. */
const MOST_NEWS = 12;

/** What has happened since the last own step of this player, the newest first. */
export function newsFor({ game, me, shared }: Pick<View, 'game' | 'me' | 'shared'>): string[] {
  if (me === null) return game.log.length ? [tell(game.log[0], game.players, null)] : [];
  const news: string[] = [];
  for (const line of game.log) {
    const own = line.startsWith(`{${me}`);
    if ((own && news.length) || news.length >= MOST_NEWS) break;
    news.push(tell(line, game.players, youOf({ me, shared })));
    if (own) break;
  }
  return news;
}

/** The cups that this player can walk to without stopping at the Head of the table. */
export const cupsAhead = (game: WonderState): number[] =>
  game.plates.flatMap((plate, i) => (plate.card && !pastHead(game, game.players[game.active], i) ? [i] : []));

const shieldText = (player: Player, chip: Chip, units: number): string => {
  const cost = hazardCost(player, chip);
  const name = chip.kind === 'poison' ? 'Poison' : chip.madness === 2 ? 'Double Madness' : 'Madness';
  return cost >= units
    ? `${name}! It takes ${units === 1 ? 'your last unit' : `all ${units} units`} here, and you would be out. Block it with your shield?`
    : `${name}! It costs ${cost} of your ${units} units here. Block it with your shield? It works once in every battle.`;
};

/** What the chosen cup gives, and what it costs. */
function cupText(game: WonderState, player: Player, plate: number): string {
  const { card, poison } = game.plates[plate];
  if (!card) return '';
  if (pastHead(game, player, plate)) {
    return 'This cup stands past the Head of the table. Go there first: new cups come, and you roll for shards (1 to 3, each minus 1 point).';
  }
  const gives = rewardsText(card.fixed);
  const all = [...card.fixed, ...(card.choice?.flat() ?? [])];
  const printed = Math.max(0, ...all.map((reward) => (reward.kind === 'supporters' ? reward.n : 0)));
  const skill = printed ? UNLOCKS.find(({ id }) => id === 'banner' && player.unlocks.includes(id)) : undefined;
  const wanted = printed + (skill ? 1 : 0);
  return [
    card.choice ? `You get ${gives}, and one of these two.`
      : card.corrupt ? `You get ${gives}. ${capital(rewardsText(card.corrupt))} as well? Then you roll for shards (1 to 3, each minus 1 point).`
      : `This cup gives you ${gives}.`,
    skill ? `Your skill ${skill.name} brings 1 more supporter.` : '',
    wanted > player.supporterSupply ? (player.supporterSupply ? `You have only ${player.supporterSupply} left to place.` : 'You have no supporters left to place.') : '',
    !poison ? '' : player.faction === 'jabberwock' ? 'It is your own poison: you take it back.' : 'It is poisoned: a Poison chip goes into your bag, and costs you a unit when you draw it.',
  ].filter(Boolean).join(' ');
}

/** "You have 9, Max leads with 12." */
function standing(game: WonderState, seat: number, you: number | null): string {
  const battle = game.battle!;
  const strength = (id: number) => battle.strength[id] ?? 0;
  const me = who(game.players[seat], you);
  const rivals = battle.participants.filter((id) => id !== seat && !battle.busted.includes(id));
  const best = Math.max(0, ...rivals.map(strength));
  const first = rivals.filter((id) => strength(id) === best);
  const names = listNames(first.map((id) => who(game.players[id], you).low));
  const many = first.length > 1;
  const mine = strength(seat);
  if (!first.length) return `${me.name} ${me.has} ${mine}.`;
  if (mine > best) return `${me.name} ${me.me ? 'lead' : 'leads'} with ${mine}, ${names} ${many ? 'have' : 'has'} ${best}.`;
  if (mine === best) return `${me.name} and ${names} have ${mine}.`;
  return first.every((id) => battle.halted.includes(id))
    ? `${me.name} ${me.has} ${mine}, ${names} stopped at ${best}.`
    : `${me.name} ${me.has} ${mine}, ${names} ${many ? 'lead' : 'leads'} with ${best}.`;
}

/** What the next Madness chip would do to this fighter. */
function dangerText(player: Player, units: number): string {
  const hasPoison = player.bag.some((chip) => chip.kind === 'poison');
  if (!player.bag.some((chip) => chip.kind === 'madness')) return hasPoison ? 'No Madness is left in the bag. Poison costs 1 unit.' : 'No Madness is left in the bag.';
  const cost = hazardCost(player, { kind: 'madness', madness: 1 });
  return cost >= units ? `The next Madness would take ${units === 1 ? 'your last unit' : 'your last units'}.` : `The next Madness costs ${cost} of your ${units} units.`;
}

/** What somebody else is doing right now, after "Max is". */
function doing({ game }: View, pending: Pending | null): string {
  switch (pending?.kind) {
    case 'poison': return 'poisoning a cup';
    case 'supporters': return `placing ${count(pending.left, 'supporter')}`;
    case 'figure': return `placing ${wonderText(pending.wonderId)}`;
    case 'castle': return 'building a castle';
    case 'unlock': return 'choosing a new skill';
    case 'wonder': return 'choosing a Wonderlandian';
    case 'quest': return 'choosing a secret quest';
    case 'ally': return 'choosing another helper';
    case 'cheshire': return 'deciding who gets a shard';
    case 'shield': return `deciding whether the shield blocks the ${pending.chip.kind === 'poison' ? 'Poison' : 'Madness'}`;
    case 'soldier': return 'deciding what the card soldier does';
    case 'award': return `choosing between ${points(valueOf(game))} and a castle`;
    case 'forge': return 'deciding whether to forge a chip';
  }
  if (game.phase === 'venture') return 'choosing a region for the leader';
  if (game.phase === 'wager') return `betting who will win ${REGION_TEXT[game.battle!.region]}`;
  if (game.phase === 'battle') return 'deciding: draw or stop';
  return 'choosing a cup of tea';
}

export const valueOf = (game: WonderState): number => (game.battle ? game.tiles[game.battle.region]?.[game.round - 1] ?? 0 : 0);

/** What this player does now, without a name in front. */
function myTurn(view: View, player: Player): string {
  const { game, picked } = view;
  const { pending, battle } = game;
  const units = battle ? unitsInRegion(player, battle.region) : 0;
  const strength = battle?.strength[player.id] ?? 0;
  switch (pending?.kind) {
    case 'poison': return typeof picked === 'number'
      ? `Poison ${game.plates[picked].card?.label}? Whoever else takes this cup gets a Poison chip. It costs a unit when it is drawn.`
      : 'First you poison a cup: tap one that a rival would like to take.';
    case 'supporters':
      return pending.split && pending.left > 1
        ? `Place your ${pending.left} supporters. You may spread them: choose how many, then tap a region.`
        : pending.left > 1 ? `Place your ${pending.left} supporters: tap the region where they will fight.` : 'Place your supporter: tap the region where it will fight.';
    case 'figure': {
      const wonder = wonderById(pending.wonderId);
      return player.wonderReserve.includes(pending.wonderId)
        ? `Your ${wonder?.name} is back, strength ${wonder?.strength}: tap the region where he will fight now.`
        : `${capital(wonderText(pending.wonderId))} joins you, strength ${wonder?.strength}: tap the region where he will fight.`;
    }
    case 'castle': return `Build a castle: tap a region. It brings ${points(player.castleValue)} at the end, and 2 strength when you fight there.`;
    case 'unlock': return 'Choose a new skill. You keep it for the whole game.';
    case 'wonder': return 'A Wonderlandian joins you. Choose one of these.';
    case 'quest': return 'Keep one of these two secret quests. The part in a battle and the part at the end bring 3 points each, both together 9.';
    case 'ally': return 'That helper has run out. Choose another one.';
    case 'cheshire': return `You rolled ${count(game.lastRoll?.n ?? 2, 'shard')}. Hand one to somebody else?`;
    case 'shield': return shieldText(player, pending.chip, units);
    case 'soldier': return 'A card soldier! Count it double, or put a used chip back into your bag?';
    case 'award': {
      const rivals = battle!.participants.filter((id) => id !== player.id && !battle!.busted.includes(id) && (battle!.strength[id] ?? 0) === strength);
      const castle = `or build a castle: ${player.castleValue} at the end, and 2 strength here`;
      return battle!.tied && rivals.length
        ? `A tie with ${listNames(rivals.map((id) => game.players[id].name))}. Take ${points(valueOf(game))}, ${castle}?`
        : `Nobody else is here. Take ${points(valueOf(game))}, ${castle}?`;
    }
    case 'forge':
      return `${pending.source === 'track' ? `${strength} is a gold space` : 'You drew a forge chip'}: tap a chip to forge it. It leaves your bag for good, and you choose what you get for it.`;
  }
  if (game.phase === 'venture') {
    return `${player.teaCards >= 4 ? 'You have your four cups.' : 'No cups are left.'} Now send your leader to a region: ${player.leaderStrength} strength for you there.`;
  }
  if (game.phase === 'wager') return `You do not fight for ${REGION_TEXT[battle!.region]}. Who will win? Right: a weak ally chip for your bag. Wrong: 1 shard, minus 1 point.`;
  if (game.phase === 'battle') {
    if (!player.bag.length) return `Your bag is empty: you stop at ${strength}.`;
    return `Draw a chip or stop? ${standing(game, player.id, youOf(view))} ${dangerText(player, units)}`;
  }
  if (picked === 'head') return 'At the Head of the table new cups come, but you roll for shards: 1 to 3, and each costs a point. Then you take any cup.';
  if (picked !== null) return cupText(game, player, picked);
  if (player.hatterFree) return 'The table is full again. Take any cup: you do not walk to it.';
  const nth = `This is cup ${player.teaCards + 1} of 4.`;
  if (game.log.slice(0, 2).some((line) => line.startsWith(`{${player.id}} rolled`))) return `Now take any cup. ${nth}`;
  if (player.pos < 0) return `Take any cup. ${nth}`;
  if (!cupsAhead(game).length) return 'No cup is left on your way. Go to the Head of the table.';
  return `Take a cup ahead of you. ${nth}`;
}

/** Whose turn it is, and what the one who holds this device does now. */
export function turnText(view: View): string {
  const { game, me, shared, mine } = view;
  const { players, pending, battle, phase } = game;
  const you = youOf(view);
  if (phase === 'report' && game.report) return reportTitle(game.report, players, you);
  const actor = actorSeat(game);
  if (actor === null) {
    if (!battle) return 'The war goes on.';
    if (battle.participants.length === 1) {
      const lone = who(players[battle.participants[0]], you);
      return `${lone.name} ${lone.me ? 'are' : 'is'} alone in ${REGION_TEXT[battle.region]}, ${points(valueOf(game))}, and ${lone.me ? 'draw' : 'draws'} a first chip.`;
    }
    return `The battle for ${REGION_TEXT[battle.region]}, ${points(valueOf(game))}: everybody draws a first chip.`;
  }
  const player = players[actor];
  if (mine) {
    const text = myTurn(view, player);
    return shared ? `${player.name}: ${text[0].toLowerCase()}${text.slice(1)}` : /^(Take|Draw)/.test(text) ? `Your turn. ${text}` : text;
  }
  const now = `${player.standIn ? 'The computer' : player.name} is ${doing(view, pending)}${player.standIn ? ` for ${player.id === me ? 'you' : player.name}` : ''}.`;
  if (shared) return now;
  if (me === null) return `You are watching. ${now}`;
  if (battle && phase === 'battle') {
    if (battle.busted.includes(me)) return `You are out of this battle. ${now}`;
    if (battle.participants.includes(me)) return `${now} ${standing(game, me, you)}`;
    const bet = game.wagers[me];
    return bet >= 0 ? `${now} You bet on ${players[bet].name}.` : now;
  }
  return phase === 'tea' && nextInTea(game) === me ? `${now} You are next.` : now;
}

function nextInTea({ players, active }: WonderState): number | null {
  for (let step = 1; step < players.length; step += 1) {
    const player = players[(active + step) % players.length];
    if (!player.ventured) return player.id;
  }
  return null;
}

// ---- What came of a battle ----

export function reportTitle({ winner, tied, rows, region }: BattleReport, players: readonly Player[], you: number | null): string {
  if (tied) return `A tie for ${REGION_TEXT[region]}!`;
  if (winner === null) return `Nobody wins ${REGION_TEXT[region]}.`;
  const { name, me } = who(players[winner], you);
  return rows.length === 1 ? `${name} ${me ? 'are' : 'is'} alone in ${REGION_TEXT[region]}.` : `${name} ${me ? 'win' : 'wins'} ${REGION_TEXT[region]}!`;
}

/** "8 points and a castle". */
export const gainText = ({ out, points: n, castle }: ReportRow): string =>
  out ? 'Out: no units left' : n ? `${points(n)}${castle ? ' and a castle' : ''}` : castle ? 'A castle' : 'Nothing this time';

export function betText({ seat, pick, right, text }: BattleReport['bets'][number], players: readonly Player[], you: number | null): string {
  const better = who(players[seat], you);
  return `${better.name} bet on ${who(players[pick], you).low}${right === null ? '' : right ? ': right' : ': wrong'}. ${capital(text)}.`;
}

/** Long enough to read it twice. */
export function reportMs(report: BattleReport): number {
  const words = report.rows.reduce((n, row) => n + 7 + row.extras.join(' ').split(' ').length, 8) + report.bets.length * 12 + report.after.length * 2;
  return Math.min(16_000, Math.max(7000, 2000 + 200 * words));
}

// ---- Rounds ----

/** What goes across the table when a tea party or a war begins. */
export function momentOf(game: WonderState, war: boolean, you: number | null): { id: string; title: string; text: string } {
  const id = `${war ? 'war' : 'tea'}-${game.round}`;
  if (war) {
    const most = (game.mostShards ?? []).map((seat) => who(game.players[seat], you));
    const extra = !most.length ? ''
      : ` ${listNames(youFirst(most.map(({ name }) => name)))} had the most shards: 1 more Madness${most.length > 1 ? ' each' : ''}, but half of these shards are gone.`;
    return { id, title: 'The war begins!', text: `${game.battle ? `The first battle is for ${REGION_TEXT[game.battle.region]}. ` : ''}Every bag has 1 more Madness chip.${extra}` };
  }
  const { name, me } = who(game.players[game.active], you);
  const begins = `${name} ${me ? 'begin' : 'begins'}`;
  if (game.round === 1) return { id, title: 'The tea party begins!', text: `${begins}. Everybody takes four cups, and then there is war.` };
  return {
    id,
    title: game.round === 3 ? 'Round 3, the last one!' : 'Round 2: tea again!',
    text: `${begins}, with the fewest points.${game.round === 3 ? ' After this war the points are counted.' : ''}`,
  };
}

// ---- The end ----

const each = (game: WonderState, of: (seat: number) => number): Record<string, number> => Object.fromEntries(game.players.map(({ id }) => [String(id), of(id)]));

/** How the final count is told. The secret quests come last. Every row is a part of the total. */
export function finalRows(game: WonderState, you: number | null): CountRow[] {
  const { players } = game;
  const gifts = (seat: number) => players[seat].earned?.gifts ?? 0;
  const forge = (seat: number) => players[seat].earned?.forge ?? 0;
  const score = (seat: number) => breakdown(game, seat);
  const note = (of: (player: Player) => string) => players.flatMap((player) => (of(player) ? [`${who(player, you).name} ${of(player)}`] : [])).join(', ');
  const castleNote = note(({ castles, castleValue }) => (castles.length ? `${castles.length} × ${castleValue}` : ''));
  return [
    { label: 'Battles', note: 'The points of every region, and half of them for second place.', image: STARTING_BATTLE_ART, points: each(game, (seat) => players[seat].vp - gifts(seat) - forge(seat)) },
    { label: 'Extra points', note: 'What roses and Wonderlandians brought in the battles.', image: allyChipArt('rose', 'strong'), points: each(game, gifts) },
    { label: 'Forged chips', note: '4 points for one chip, and more for roses or Keen forge.', image: FORGE_CHIP_ART, points: each(game, forge) },
    { label: 'Shards', note: 'Each one costs a point.', image: MADNESS_SHARD_ART, points: each(game, (seat) => -score(seat).shards) },
    { label: 'Castles', note: castleNote ? `${castleNote}.` : 'Nobody built a castle.', image: CASTLE_TOWER_ART, points: each(game, (seat) => score(seat).castles * score(seat).castleValue) },
    { label: 'Secret quests', note: '3 points for the part in a battle or at the end, 9 for both.', image: QUEST_BACK_ART, points: each(game, (seat) => score(seat).quests) },
  ];
}

/** Who has won, and why, when points alone do not say it. */
export function winnersOf(game: WonderState): { winners: string[]; reason?: string } {
  const first = game.ranking[0];
  if (!first) return { winners: [] };
  const tied = game.ranking.filter(({ total }) => total === first.total).map(({ seat }) => game.players[seat]);
  const best = game.players[first.seat];
  const same = tied.filter(({ shards, castles }) => shards === best.shards && castles.length === best.castles.length);
  const leastShards = tied.filter(({ shards }) => shards === best.shards);
  const reason = tied.length === same.length ? undefined
    : leastShards.length === same.length ? 'A tie, and fewer shards decide it'
    : leastShards.length < tied.length ? 'A tie, and fewer shards and more castles decide it'
    : 'A tie, and more castles decide it';
  return { winners: same.map(({ id }) => String(id)), reason };
}

/** "Rose won with 41 points. You came second with 38." */
export function overText(game: WonderState, you: number | null): string {
  const { winners } = winnersOf(game);
  const totals = game.ranking;
  const names = listNames(winners.map((id) => who(game.players[Number(id)], you).name));
  const mine = you !== null && !winners.includes(String(you)) ? totals.find(({ seat }) => seat === you) : undefined;
  return `${names} won with ${points(totals[0]?.total ?? 0)}.${mine ? ` You have ${mine.total}.` : ''}`;
}

/** "2, +1 for Sharper service" is in the log. This is what a chip itself says. */
export function chipText(chip: Chip): string {
  if (chip.kind === 'madness') return chip.madness === 2 ? 'Double Madness' : 'Madness';
  if (chip.kind === 'poison') return 'Poison';
  if (chip.kind === 'ally' && chip.ally) return `${ALLY_NAME[chip.ally]}, ${chip.tier}: ${chip.strength}`;
  return `${chip.name}: ${chip.strength}`;
}
