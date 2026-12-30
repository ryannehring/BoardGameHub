import type { CountRow } from '../../hub/finalCount';
import { listNames, personOf, youFirst, type Person } from '../../hub/words';
import { HANSA_ASSETS } from './assets';
import {
  ABILITY_META, BONUS_MARKER_META, CITY_BY_ID, EAST_WEST_BONUSES, FINISHED_SKILL_VP, PRIVILEGE_META, ROUTE_BY_ID,
  TARGET_COMPLETED_CITIES, TARGET_VP_END, cityName, pieceWord, roadName, skillValue, skillWords,
} from './data';
import {
  getActingPlayerId, getActivePlayer, getCityController, getClaimRouteOptions, getLargestConnectedNetwork, getPlayerBursaMax, getPlayerById, getPlayerLiberMax,
  isEastWestConnected, isRouteCompleteForPlayer, markersLeft, type ClaimChoice,
} from './engine';
import { MOST_RIVALS, pushPrice, type House, type MapHit, type Mode } from './map';
import type { BonusMarkerKind, FinalScoreBreakdown, HansaCutsceneEvent, HansaLogEntry, HansaPlayer, HansaState, PieceType } from './types';

/* The game in plain words. The phone, the laptop, the log and the help all take their sentences from here. */

export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
export const points = (n: number): string => plural(n, 'point');
const listOr = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`);
/** "a cube", "2 discs", "3 cubes and a disc" */
export const piecesWord = (cubes: number, discs: number): string => (
  listNames([[cubes, 'cube'] as const, [discs, 'disc'] as const].filter(([n]) => n > 0).map(([n, word]) => (n === 1 ? `a ${word}` : `${n} ${word}s`)))
);

const personIn = (state: HansaState, id: string, youId: string | null): Person => personOf(getPlayerById(state, id).name, id === youId);
/** Whose move this is: "Rose", or the computer that plays for Rose. */
const moverOf = (player: HansaPlayer, youId: string | null): { who: string; instead: string } => (
  player.standIn ? { who: 'The computer', instead: ` for ${personOf(player.name, player.id === youId).low}` } : { who: player.name, instead: '' }
);

// ---- What is going on, and what you do now ----

export interface Now {
  state: HansaState;
  /** The seat of this device, or null for somebody who only watches. */
  meId: string | null;
  /** This player has to decide something now, on this device. */
  mine: boolean;
  /** Several people play on this device, so nobody is simply "you". */
  shared?: boolean;
  mode?: Mode;
  piece?: PieceType;
  /** A piece is picked up and needs a house. */
  holding?: boolean;
  /** So many pieces have a new house already. */
  moved?: number;
  /** The final count has been told. */
  counted?: boolean;
}

export const fullRoads = (state: HansaState, playerId: string): string[] => Object.keys(state.routeSpaces).filter((id) => isRouteCompleteForPlayer(state, id, playerId));
export const usableMarkers = (player: HansaPlayer) => player.bonusMarkers.filter((m) => !m.used && m.kind !== 'extra-post');

/** Whose turn it is, and what this player does now. */
export function nowText(now: Now): string {
  const { state, meId, mine, shared, counted } = now;
  if (state.phase === 'game-over') {
    if (counted) return overText(state, shared ? null : meId);
    const reason = (state.endReason ?? '').trim();
    const ended = reason ? (/[.!?]$/.test(reason) ? reason : `${reason}.`) : 'The game is over.';
    return `${ended} Now the points are counted.`;
  }
  if (!mine) return `${meId === null ? 'You are watching. ' : ''}${othersText(now)}`;
  const text = state.pendingPrompt ? promptText(state) : turnText(now);
  const name = getPlayerById(state, getActingPlayerId(state)).name;
  return shared ? `${name}: ${text}` : !state.pendingPrompt && (now.mode ?? 'place') === 'place' ? `Your turn: ${text}` : text;
}

function turnText({ state, mode = 'place', piece = 'trader', holding, moved = 0 }: Now): string {
  const me = getActivePlayer(state);
  const { actionsRemaining: left } = state;
  if (mode === 'move' || mode === 'rivals') {
    const most = mode === 'move' ? getPlayerLiberMax(me) : MOST_RIVALS;
    if (holding) return 'Now tap a free house for it.';
    if (moved === 0) return `Tap ${mode === 'move' ? 'one of your pieces' : 'a piece of the others'} to pick it up. You can move ${most}.`;
    return moved < most ? `${moved} of ${most} moved. Tap another piece, or “Done”.` : 'All moved. Tap “Done”.';
  }
  if (mode === 'push') return 'Tap a piece of somebody else to push it off its road.';
  if (mode === 'claim') return 'Tap the green road that you want to claim.';
  if (mode === 'swap') return 'Tap a glowing city to swap two offices there.';
  const actions = left === 0 ? 'no actions left.' : `${plural(left, 'action')} left.`;
  if (left === 0) return `${actions} ${usableMarkers(me).length ? 'Use a marker, or end your turn.' : 'End your turn.'}`;
  const full = fullRoads(state, me.id);
  if (full.length) return `${actions} Claim ${full.length === 1 ? roadName(full[0]) : `one of your ${full.length} full roads`}!`;
  const stock = me.stockTraders + me.stockMerchants;
  if (me.supplyTraders + me.supplyMerchants === 0) {
    return `${actions} ${stock ? `Tap Income to get ${plural(Math.min(getPlayerBursaMax(me), stock), 'piece')}.` : 'All your pieces are on the map: move them.'}`;
  }
  return `${actions} Tap a house to put a ${pieceWord(me.supplyTraders === 0 ? 'merchant' : me.supplyMerchants === 0 ? 'trader' : piece)} there.`;
}

const MORE_FREE = ['', ', then one more for free', ', then two more for free'];
const lastClaim = (state: HansaState): string => (state.endAfterClaim ? ' Then the game ends.' : '');

/** Something else than an ordinary action waits for this player. The news under it say how it came about. */
function promptText(state: HansaState): string {
  const prompt = state.pendingPrompt!;
  if (prompt.kind === 'claim-route-reward') return `${roadName(prompt.routeId)} is yours. Choose what it brings.${lastClaim(state)}`;
  if (prompt.kind === 'place-replacement-bonus') return `Put the new marker “${BONUS_MARKER_META[prompt.markersToPlace[0].kind].title}” on a glowing road.`;
  const { remainingPieces: [piece, ...free], pushedWaits } = prompt;
  if (pushedWaits === false) return `Put ${free.length ? 'the first of your' : 'your'} free ${free.length ? 'pieces' : pieceWord(piece)} on a glowing road.`;
  return `Put your ${pieceWord(piece)} on a glowing road${MORE_FREE[free.length] ?? ''}.`;
}

/** Why somebody has to put a marker on the map. Nothing in the news says so. */
export function markerReason({ pendingPrompt: prompt }: HansaState): string | null {
  if (prompt?.kind !== 'place-replacement-bonus') return null;
  return prompt.markersToPlace.length === 1 ? 'You took a marker, so a new one comes. Then your turn ends.' : `You took markers, so ${prompt.markersToPlace.length} new ones come. Then your turn ends.`;
}

function othersText({ state, meId, shared }: Now): string {
  const youId = shared ? null : meId;
  const { pendingPrompt: prompt, actionsRemaining: left, players } = state;
  const { who, instead } = moverOf(getPlayerById(state, getActingPlayerId(state)), youId);
  const active = getActivePlayer(state);
  const nextIsYou = active.id !== youId && players[(state.activePlayerIndex + 1) % players.length].id === youId;
  if (prompt?.kind === 'claim-route-reward') return `${who} is choosing what ${instead ? 'the road' : roadName(prompt.routeId)} brings${instead}.${lastClaim(state)}`;
  if (prompt?.kind === 'place-replacement-bonus') return `${who} is placing a new marker${instead}.${nextIsYou ? ' You are next.' : ''}`;
  if (prompt) {
    const what = pieceWord(prompt.remainingPieces[0]);
    return `${who} is placing ${prompt.pushedWaits === false ? `a free ${what}` : `the pushed ${what}`}${instead}.${prompt.displacerPlayerId === youId ? ' Then you go on.' : ''}`;
  }
  const turn = active.standIn ? `The computer plays${instead}` : `${active.name}’s turn`;
  return `${turn}: ${left ? `${plural(left, 'action')} left` : 'no actions left'}.${nextIsYou ? ' You are next.' : ''}`;
}

/** "Hank won with 45 points, you have 32." */
function overText({ players, finalScores, winnerIds }: HansaState, youId: string | null): string {
  const total = (id: string) => finalScores?.find((s) => s.playerId === id)?.totalVp ?? 0;
  const names = youFirst(players.filter((p) => winnerIds.includes(p.id)).map((p) => (p.id === youId ? 'You' : p.name)));
  return `${listNames(names)} won with ${total(winnerIds[0])} points${youId && !winnerIds.includes(youId) ? `, you have ${total(youId)}` : ''}.`;
}

// ---- What has happened ----

/** "Hank put a cube on Stade–Hamburg." Lines without a player tell something that happened by itself. */
export function logText({ playerId, who, targetId, by, text }: HansaLogEntry, players: readonly HansaPlayer[], youId: string | null): string {
  if (!who) return text;
  const person = personOf(who, playerId === youId);
  const target = personOf(players.find((p) => p.id === targetId)?.name ?? '', targetId === youId);
  return `${by === 'computer' ? `The computer (for ${person.low})` : person.name} ${text.replace('{their}', target.whose).replace('{them}', target.low)}`;
}

const MOST_NEWS = 30;
const NEWS_FOR_WATCHERS = 12;

/** Everything from other players (and passive/stand-in events) since `playerId` last had a turn, newest first. */
export function newsFor({ log, players }: HansaState, playerId: string | null, youId: string | null): string[] {
  let start = log.length;
  const own = (i: number) => playerId !== null && log[i].turnOf === playerId;
  while (start > 0 && own(start - 1)) start--;
  while (start > 0 && !own(start - 1)) start--;
  const shown = log.slice(start).filter((_, i) => !own(start + i));
  return shown.slice(playerId === null ? -NEWS_FOR_WATCHERS : -MOST_NEWS).reverse().map((entry) => logText(entry, players, youId));
}

// ---- What a claimed road brings ----

export interface Words { title: string; text: string; image: string }

/** The city as it is after this choice. */
function withOffice(state: HansaState, playerId: string, { kind, cityId, pieceType = 'trader', slotIndex }: ClaimChoice): HansaState {
  const piece = { ownerId: playerId, pieceType };
  return kind === 'office'
    ? { ...state, cityOffices: { ...state.cityOffices, [cityId]: state.cityOffices[cityId].map((office, i) => (i === slotIndex ? piece : office)) } }
    : { ...state, cityAnnexes: { ...state.cityAnnexes, [cityId]: [...state.cityAnnexes[cityId], { ...piece, markerId: '' }] } };
}

function officeText(state: HansaState, playerId: string, choice: ClaimChoice): string {
  const { cityId, kind, vp, slotIndex } = choice;
  const after = withOffice(state, playerId, choice);
  const [before, ruler] = [getCityController(state, cityId), getCityController(after, cityId)];
  const reward = !state.eastWestWinners.includes(playerId) && isEastWestConnected(after, playerId) ? EAST_WEST_BONUSES[state.eastWestWinners.length] : 0;
  const last = kind === 'office' && slotIndex === state.cityOffices[cityId].length - 1 && state.completedCitiesCount + 1 >= TARGET_COMPLETED_CITIES;
  return [
    reward && `+${points(reward)} at once: it links Arnheim and Stendal.`,
    vp && kind === 'office' && `+${points(vp)} at once.`,
    ruler !== playerId ? `${getPlayerById(state, ruler!).name} still rules the city.`
      : before === playerId ? 'You rule this city already.'
      : before ? `Then you rule the city, not ${getPlayerById(state, before).name}.`
      : 'Then you rule the city: a point whenever somebody claims a road here.',
    kind === 'extra-office' && 'It uses your marker.',
    last && `That is the ${TARGET_COMPLETED_CITIES}th full city, so the game ends.`,
  ].filter(Boolean).join(' ');
}

function skillText(player: HansaPlayer, track: NonNullable<ClaimChoice['track']>): Words {
  const { name, maxSteps, pieceTypeOnDesk } = ABILITY_META[track];
  const level = player.desk[track];
  const [now, then, later] = [0, 1, 2].map((more) => skillValue(track, level + more));
  const brings = now === then ? `Still ${then}, but one more step makes it ${later}.` : {
    actions: 'One more action every turn, and one more right now.',
    privilegium: `You can open ${then} offices too.`,
    liber: `Move up to ${then} pieces with one action.`,
    bursa: `Get ${then === 'all' ? 'all your' : `up to ${then}`} pieces back with one Income.`,
    clavis: `At the end, ${then.slice(1)} points for each connected office.`,
  }[track];
  return {
    title: `${name}: ${now === then ? `a step from ${now} to ${later}` : `${now} → ${then}`}`,
    text: `${brings} And you get a ${pieceWord(pieceTypeOnDesk)}.${level + 1 === maxSteps && track !== 'clavis' ? ` The skill is finished then: ${FINISHED_SKILL_VP} points at the end.` : ''}`,
    image: HANSA_ASSETS.trackIcon(track),
  };
}

/** One thing that a road can bring, or why it cannot. */
export function choiceWords(state: HansaState, playerId: string, choice: ClaimChoice): Words {
  const player = getPlayerById(state, playerId);
  if (choice.kind === 'upgrade') {
    const words = skillText(player, choice.track!);
    return choice.ok ? words : { ...words, title: ABILITY_META[choice.track!].name, text: choice.reason! };
  }
  const image = (choice.pieceType === 'merchant' ? HANSA_ASSETS.discs : HANSA_ASSETS.cubes)[player.colorId];
  if (choice.kind === 'coellen') return { title: `Coellen, a disc for ${choice.vp} points`, text: choice.reason ?? 'They count at the end.', image };
  return { title: `${choice.kind === 'office' ? 'Office' : 'Extra office'} in ${cityName(choice.cityId)}`, text: choice.reason ?? officeText(state, playerId, choice), image };
}

export interface ClaimPreview {
  /** What can be chosen: "an office in Stade". */
  choices: string[];
  /** Why an office or a Coellen disc is not possible. */
  reasons: { city: string; label?: string; text: string }[];
  marker: BonusMarkerKind | null;
  /** So many points this player gets for ruling the cities at the road. */
  own: number;
  /** "Ben gets 1 point." */
  points: string | null;
  /** Why the game ends with this claim. */
  ends: string | null;
}

/** What claiming this road would bring, before it is claimed. */
export function claimPreview(state: HansaState, playerId: string, routeId: string, youId: string | null): ClaimPreview {
  const { from, to } = ROUTE_BY_ID[routeId];
  const options = getClaimRouteOptions(state, playerId, routeId, state.routeSpaces[routeId].flatMap((piece) => (piece ? [piece.pieceType] : [])));
  const good = options.filter((o) => o.ok);
  const offices = good.filter((o) => o.kind === 'office').map((o) => cityName(o.cityId));
  const things = [
    ...(offices.length ? [`an office in ${offices.join(' or ')}`] : []),
    ...good.filter((o) => o.kind === 'upgrade').map((o) => `a step in the skill “${ABILITY_META[o.track!].name}”`),
    ...(good.some((o) => o.kind === 'coellen') ? ['a disc in Coellen'] : []),
    ...(good.some((o) => o.kind === 'extra-office') ? ['an extra office'] : []),
  ];
  const reasons: ClaimPreview['reasons'] = options.filter((o) => o.kind === 'office' && !o.ok).map((o) => ({ city: cityName(o.cityId), text: o.reason! }));
  const coellenOptions = options.filter((o) => o.kind === 'coellen');
  if (coellenOptions.length > 0 && coellenOptions.every((o) => !o.ok)) {
    const open = coellenOptions.filter((o) => !state.coellenSlots[o.coellenIndex!].occupantPlayerId);
    const text = !open.length ? 'All Coellen disc spaces are taken.'
      : open.some((o) => o.reason?.startsWith('You need a disc')) ? 'You need a disc on this road.'
      : `You need the color ${listOr([...new Set(open.map((o) => PRIVILEGE_META[o.privilege!].label))])}. Improve “${ABILITY_META.privilegium.name}” in ${ABILITY_META.privilegium.cityName}.`;
    reasons.push({ city: 'Coellen', label: 'Coellen disc', text });
  }
  const got = new Map<string, number>();
  for (const id of [from, to].map((city) => getCityController(state, city))) if (id) got.set(id, (got.get(id) ?? 0) + 1);
  const people = [...got].map(([id, n]) => ({ ...personIn(state, id, youId), n, then: getPlayerById(state, id).vp + n })).sort((a, b) => Number(b.me) - Number(a.me));
  const winner = people.find((p) => p.then >= TARGET_VP_END);
  const marker = state.routeBonusMarkers[routeId]?.kind ?? null;
  return {
    choices: things,
    reasons,
    marker,
    own: got.get(playerId) ?? 0,
    points: people.length ? `${listNames(people.map((p, i) => `${i ? p.low : p.name} get${p.s} ${points(p.n)}`))}.` : null,
    ends: winner ? `${winner.name} ${winner.has} ${winner.then} points then, and the game ends.` : marker && markersLeft(state) === 0 ? 'No new marker is left after this one, so the game ends.' : null,
  };
}

/** The question before a claim that brings little, or that ends the game. */
export function claimWarning(state: HansaState, playerId: string, routeId: string, youId: string | null): { title: string; reasons: ClaimPreview['reasons']; text: string; yes: string } | null {
  const { choices, reasons, marker, own, points: who, ends } = claimPreview(state, playerId, routeId, youId);
  const takes = marker && `You take the marker “${BONUS_MARKER_META[marker].title}”.`;
  if (ends) return { title: 'This claim ends the game', reasons: [], text: [takes, who, ends, choices.length ? 'First you choose what the road brings.' : 'It brings no office and no skill.'].filter(Boolean).join(' '), yes: 'Claim' };
  if (choices.length) return null;
  const gets = [...(marker ? ['a marker'] : []), ...(own ? [points(own)] : [])];
  return {
    title: gets.length ? `Only ${listNames(gets)} for you` : 'This road brings you nothing yet',
    reasons, text: [takes, who, `All your pieces on ${roadName(routeId)} go back to your stock.`].filter(Boolean).join(' '), yes: 'Claim anyway',
  };
}

// ---- What a tap means, before it counts ----

export interface Ask { title: string; text: string; yes: string }

/** What is chosen on the map, and what it would do. */
export function askText(state: HansaState, hit: MapHit, piece: PieceType, youId: string | null): Ask | null {
  if (hit.kind !== 'house' && hit.kind !== 'road') return null;
  const { routeId } = hit;
  const title = roadName(routeId);
  const prompt = state.pendingPrompt;
  if (prompt?.kind === 'place-replacement-bonus') return { title, text: `“${BONUS_MARKER_META[prompt.markersToPlace[0].kind].title}” goes on this road.`, yes: 'Put it here' };
  if (prompt?.kind === 'displace-relocate') return { title, text: housesText(state, prompt.displacedPlayerId, routeId, youId), yes: `Put the ${pieceWord(prompt.remainingPieces[0])} here` };
  const me = getActivePlayer(state);
  if (hit.kind === 'road') {
    const { choices, marker, points: who, ends } = claimPreview(state, me.id, routeId, youId);
    const brings = [
      marker && `You get the marker “${BONUS_MARKER_META[marker].title}”.`,
      choices.length === 0 ? 'No office and no skill for you yet.' : choices.length === 1 ? `It ${marker ? 'also ' : ''}brings ${choices[0]}.` : `${marker ? 'And you' : 'Then you'} choose: ${listOr(choices)}.`,
      who, ends,
    ];
    return { title: `Claim ${title}?`, text: brings.filter(Boolean).join(' '), yes: 'Claim' };
  }
  const there = state.routeSpaces[routeId][hit.slotIndex];
  if (!there) return { title, text: housesText(state, me.id, routeId, youId), yes: `Place ${pieceWord(piece)}` };
  const price = pushPrice(there);
  const { whose } = personIn(state, there.ownerId, youId);
  return {
    title: `Push ${whose} ${pieceWord(there.pieceType)} off?`,
    text: `You pay ${price + 1} pieces: one goes here, ${price === 1 ? 'one goes' : 'two go'} back to your stock.`,
    yes: 'Push out',
  };
}

function housesText(state: HansaState, playerId: string, routeId: string, youId: string | null): string {
  const houses = state.routeSpaces[routeId];
  const own = houses.filter((p) => p?.ownerId === playerId).length + 1;
  const others = [...new Set(houses.flatMap((p) => (p && p.ownerId !== playerId ? [p.ownerId] : [])))].map((id) => personIn(state, id, youId).name);
  const marker = state.routeBonusMarkers[routeId];
  const tail = marker ? ` It has the marker “${BONUS_MARKER_META[marker.kind].title}”.` : '';
  if (own === houses.length) return `Then the road is full, and you can claim it.${tail}`;
  if (others.length) return `${listNames(others)} ${others.length > 1 ? 'are' : 'is'} on this road too.${tail}`;
  return `Then ${own} of its ${houses.length} houses ${own === 1 ? 'is' : 'are'} yours.${tail}`;
}

/** Why a tap on a house did nothing. */
export function whyNot(state: HansaState, playerId: string, { routeId, slotIndex }: House, mode: Mode): string {
  const there = state.routeSpaces[routeId]?.[slotIndex];
  const me = getPlayerById(state, playerId);
  if (state.pendingPrompt) return 'Only the glowing roads are possible.';
  if (mode === 'rivals') return there ? 'This marker moves the pieces of the others.' : 'First tap a piece of somebody else.';
  if (state.actionsRemaining < 1) return 'You have no actions left in this turn.';
  if (mode === 'move') return there && there.ownerId !== playerId ? 'You can only move your own pieces.' : 'First tap one of your own pieces.';
  if (mode === 'claim') return 'You can only claim a road when all its houses are yours.';
  if (mode === 'push') return !there ? 'Nobody is there. Tap a piece of somebody else.' : there.ownerId === playerId ? 'That piece is yours.' : `You need ${pushPrice(there) + 1} pieces for that. Tap Income first.`;
  if (there) return there.ownerId === playerId ? 'Your piece is there already.' : 'That house is taken. “Push out” can take it.';
  return me.supplyTraders + me.supplyMerchants === 0 ? 'You have nothing to place. Tap Income first.' : 'That is not possible now.';
}

// ---- The buttons for the actions ----

export interface ActionButton { id: Mode | 'income' | 'end'; label: string; sub: string; off?: boolean }

/** The five actions and the end of the turn. A button that is off says why. */
export function actionButtons(state: HansaState, player: HansaPlayer): ActionButton[] {
  const left = state.actionsRemaining;
  const ready = player.supplyTraders + player.supplyMerchants;
  const onRoads = Object.values(state.routeSpaces).flat().flatMap((piece) => (piece ? [piece] : []));
  const prices = onRoads.filter((p) => p.ownerId !== player.id).map(pushPrice);
  const own = onRoads.length - prices.length;
  const cheapest = Math.min(...prices);
  const stock = player.stockTraders + player.stockMerchants;
  const full = fullRoads(state, player.id).length;
  const button = (id: ActionButton['id'], label: string, sub: string, why: string | false): ActionButton => (
    left < 1 ? { id, label, sub: 'no actions', off: true } : { id, label, sub: why || sub, off: Boolean(why) }
  );
  return [
    button('place', 'Place', `${ready} ready`, ready < 1 && 'none ready'),
    button('push', 'Push out', `${cheapest + 1} pieces`, prices.length === 0 ? 'nobody there' : ready <= cheapest && `needs ${cheapest + 1} pieces`),
    button('move', 'Move', `up to ${getPlayerLiberMax(player)}`, own < 1 && 'none on roads'),
    button('income', 'Income', `take ${Math.min(getPlayerBursaMax(player), stock)}`, stock < 1 && 'stock is empty'),
    button('claim', 'Claim', full === 1 ? '1 full road' : `${full} full roads`, full < 1 && 'no full road'),
    { id: 'end', label: 'End turn', sub: left ? `${left} left` : 'all done' },
  ];
}

// ---- The big moments ----

export interface SceneWords { kicker: string; title: string; lines: string[]; badge?: { primary: string; secondary: string } }

/** The pop-up after a claimed road, or after somebody was pushed out. */
export function sceneText(event: HansaCutsceneEvent, state: HansaState, youId: string | null): SceneWords {
  const actor = personIn(state, event.actorPlayerId, youId);
  const road = roadName(event.routeId ?? '');
  if (event.kind === 'displaced') {
    const target = personIn(state, event.targetPlayerId!, youId);
    const piece = pieceWord(event.pushed ?? 'trader');
    const free = event.free ?? 0;
    return {
      kicker: 'Pushed out',
      title: `${actor.name} pushed ${target.whose} ${piece} off ${road}`,
      lines: [`${target.name} put${target.s} it on a road nearby${free ? `, and ${free === 1 ? 'one more piece' : 'two more pieces'} for free` : ''}.`],
    };
  }
  const { reward, marker, rulers = [] } = event;
  const got = new Map<string, string[]>();
  for (const { playerId, cityId } of rulers) got.set(playerId, [...(got.get(playerId) ?? []), cityName(cityId)]);
  const lines = [
    ...(reward?.kind === 'office' || reward?.kind === 'extra-office' ? [
      `${reward.kind === 'office' ? 'An office' : 'An extra office'} in ${cityName(reward.cityId)}${reward.coin ? `, and ${points(reward.coin)} for the gold coin` : ''}.`,
      ...(reward.rulesNow ? [`${actor.name} rule${actor.s} ${cityName(reward.cityId)} now.`] : []),
      ...(reward.full ? [`${cityName(reward.cityId)} is full.`] : []),
    ] : reward?.kind === 'upgrade' ? [`“${ABILITY_META[reward.track].name}” is better: now ${skillWords(reward.track, reward.level)}.`]
      : reward?.kind === 'none' ? ['No office and no skill this time.'] : []),
    ...(marker ? [`${actor.name} took the marker “${BONUS_MARKER_META[marker].title}”.`] : []),
    ...[...got].map(([id, cities]) => {
      const ruler = personIn(state, id, youId);
      return `${ruler.name} got ${points(cities.length)} for ruling ${listNames(cities)}.`;
    }),
  ];
  const kicker = 'A road is claimed';
  if (event.kind === 'east-west') {
    return { kicker, title: `${actor.name} linked Arnheim and Stendal!`, lines, badge: { primary: `+${event.vpDelta}`, secondary: 'points for the link' } };
  }
  if (event.kind === 'coellen') return { kicker, title: `${actor.name} put a disc in Coellen`, lines, badge: { primary: `+${event.vpDelta}`, secondary: 'points at the end' } };
  return { kicker, title: `${actor.name} claimed ${road}`, lines };
}

const NEAR_POINTS = 17;

/** Signs that the match is about to end. `id` changes with each new one. */
export function endNear(state: HansaState, youId: string | null): { id: string; text: string } | null {
  if (state.phase !== 'playing') return null;
  const close = state.players.filter((p) => p.vp >= NEAR_POINTS);
  const signs = [
    ...(markersLeft(state) === 0 ? [{ id: 'markers', text: 'No new markers are left. Whoever takes the next one from a road ends the game.' }] : []),
    ...(state.completedCitiesCount >= TARGET_COMPLETED_CITIES - 1 ? [{ id: 'cities', text: `${state.completedCitiesCount} cities are full. With one more, the game ends.` }] : []),
    ...close.map(({ id, vp }) => {
      const { name, has } = personIn(state, id, youId);
      return { id, text: `${name} ${has} ${vp} points. With ${TARGET_VP_END}, the game ends.` };
    }),
  ];
  return signs.length ? { id: signs.map((s) => s.id).join(), text: signs.map((s) => s.text).join(' ') } : null;
}

// ---- The final count ----

/** How the final count is told: what everybody has already, then one thing after the other. */
export function finalRows({ finalScores }: HansaState): CountRow[] {
  const each = (of: (score: FinalScoreBreakdown) => number) => Object.fromEntries((finalScores ?? []).map((s) => [s.playerId, of(s)]));
  return [
    { label: 'Points so far', note: 'From ruling cities, gold coins and the link from west to east.', image: HANSA_ASSETS.tokens.bonusNormal, points: each((s) => s.inGameVp) },
    { label: 'Finished skills', note: `${FINISHED_SKILL_VP} for each one, but not for Keys.`, image: HANSA_ASSETS.tokens.liber, points: each((s) => s.maxedTracksVp) },
    { label: 'Markers', note: '1, 3, 6, 10, 15 or 21: the more markers, the better.', image: HANSA_ASSETS.tokens.bonusGold, points: each((s) => s.bonusMarkersVp) },
    { label: 'Discs in Coellen', note: 'Each brings 7, 8, 9 or 11.', image: HANSA_ASSETS.discs.red, points: each((s) => s.coellenVp) },
    { label: 'Cities they rule', note: '2 for each one.', image: HANSA_ASSETS.tokens.privilegium, points: each((s) => s.controlledCitiesVp) },
    { label: 'Connected offices', note: 'Each brings as much as the Keys say: 1 to 4.', image: HANSA_ASSETS.tokens.clavis, points: each((s) => s.largestNetworkVp) },
  ];
}

/** Why somebody won although another player has as many points. */
export function tieText({ finalScores, winnerIds, players }: HansaState): string | undefined {
  const scores = finalScores ?? [];
  const best = Math.max(...scores.map((s) => s.totalVp));
  const equal = scores.filter((s) => s.totalVp === best);
  if (equal.length === winnerIds.length) return undefined;
  const steps = (id: string) => players.find((p) => p.id === id)!.desk.actions;
  return equal.some((s) => steps(s.playerId) !== steps(winnerIds[0])) ? 'A tie, and fewer steps in “Actions” decide it' : 'A tie, and more points for connected offices decide it';
}

// ---- What somebody has ----

/** "Rules 3 cities", "5 offices are connected: 10 points at the end" */
export function standing(state: HansaState, playerId: string): { rules: number; offices: number; bring: number } {
  const player = getPlayerById(state, playerId);
  const rules = Object.keys(CITY_BY_ID).filter((id) => getCityController(state, id) === playerId).length;
  const { offices } = getLargestConnectedNetwork(state, playerId);
  return { rules, offices, bring: offices * Number(skillValue('clavis', player.desk.clavis).slice(1)) };
}
