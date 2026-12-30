import { listNames } from '../../hub/words';
import { canBuild, canRavage, cardCost, getMaxCardPlays, getPlayerElements, landMatchesInvaderCard, meetsElementThreshold } from './engine/coreOps';
import { confirmPowerTarget, getPowerAvailability } from './engine/gameEngine';
import { ALL_POWERS, BLIGHT_CARDS, FEAR_CARDS } from './engine/powers';
import { SPIRITS, spiritInnates } from './engine/spirits';
import type { GameState, GrowthActionDef, InnatePowerDef, InvaderSubPhase, PendingInteraction, PlayerState } from './engine/types';
import { presenceReach, shortLandName } from './tableRules';

// What is happening and what to do about it, in words people use. Phones, laptops and the TV all say the same.

export interface Line { title: string; text: string }

export const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** The engine writes "A-8" where the map says "A8". */
export const plainLands = (text: string): string => text.replace(/\b[A-D]-\d\b/g, shortLandName);

// ---- Powers nobody has used yet ----

export function usablePowers(state: GameState, player: PlayerState): number {
  return player.played.filter(id => getPowerAvailability(state, player, 'card', id).canUse).length +
    spiritInnates(player.spiritId).filter(innate => getPowerAvailability(state, player, 'innate', innate.id).canUse).length;
}

export const isPowersPhase = (state: GameState): boolean => state.phase === 'fast_powers' || state.phase === 'slow_powers';

export function powersLeft(state: GameState): { player: PlayerState; count: number }[] {
  if (!isPowersPhase(state) || state.pending) return [];
  return state.players.map(player => ({ player, count: usablePowers(state, player) })).filter(left => left.count > 0);
}

/** Ending a powers phase ends it for everybody. Says who would lose something, or null. `mine`: the seat of this device. */
export function finishWarning(state: GameState, mine: string | null): string | null {
  const left = powersLeft(state);
  if (!left.length) return null;
  const says = left.map(({ player, count: n }) => `${player.id === mine ? 'You still have' : `${player.name} still has`} ${count(n, 'power')} to use.`);
  return [...says, state.players.length > 1 && 'This ends the phase for everybody.'].filter(Boolean).join(' ');
}

/** Whether this player can pay for one more card. */
export const canPlayMore = (state: GameState, player: PlayerState): boolean =>
  state.phase === 'spirit_phase' && player.growthDone && player.played.length < getMaxCardPlays(player) &&
  player.hand.some(id => ALL_POWERS[id] && cardCost(state, id) <= player.energy);

// ---- Cards that everybody works on together ----

/** The Fear card whose choices are open right now. The step on the track has already moved on by then. */
export function openFearCard(state: GameState): string | null {
  const p = state.pending;
  if (!p || state.phase !== 'invader_phase') return null;
  if (p.type === 'choose_fear_land') return p.fearCardId;
  const after = state.immigrationSlot ? 'immigration' : 'ravage';
  return state.invaderSubPhase === after && state.chokeAsked !== 'ravage' ? state.discardedFearCards.at(-1) ?? null : null;
}

/** The step to mark on a screen. While a step still asks something, the engine stands on the next one already. */
export function stepNow(state: GameState): InvaderSubPhase | null {
  const step = state.phase === 'invader_phase' ? state.invaderSubPhase : null;
  if (openFearCard(state)) return 'fear';
  return step === 'build' && state.pending && state.chokeAsked !== 'build' ? 'ravage' : step;
}

const STEPS: readonly InvaderSubPhase[] = ['blighted_island', 'fear', 'immigration', 'ravage', 'build', 'explore', 'advance'];

/** Whether this step is over for now. The cards stay where they are until the Invaders' turn ends. */
export function stepDone(state: GameState, step: InvaderSubPhase): boolean {
  const now = stepNow(state);
  return now !== null && STEPS.indexOf(now) > STEPS.indexOf(step);
}

/** What a Fear card does at a Terror Level. */
export function fearText(id: string, level: 1 | 2 | 3): string {
  const card = FEAR_CARDS[id];
  return card ? { 1: card.terror1, 2: card.terror2, 3: card.terror3 }[level] : '';
}

const BLIGHT_WORDS: Record<string, string> = {
  downward_spiral: 'At the start of every Invaders’ turn each spirit loses 1 Presence.',
  memory_fades_to_dust: 'At the start of every Invaders’ turn each spirit gives up a card for good or loses 1 Presence.',
};

/** What a Blight card does, without the words of the rule book. */
export function blightText(id: string): string {
  const card = BLIGHT_CARDS[id];
  if (!card) return '';
  return BLIGHT_WORDS[id] ?? (card.ongoingText.startsWith('No ') ? card.immediateText : card.ongoingText);
}

/** The power card that a player is working on, also while it asks for more than its land. */
export function openPowerCard(state: GameState): string | null {
  const p = state.pending;
  if (!p || !('playerId' in p)) return null;
  if (p.type === 'target_power') return p.sourceKind === 'card' ? p.powerId : null;
  const title = 'title' in p ? p.title : '';
  const owner = state.players.find(player => player.id === p.playerId);
  return owner?.played.find(id => ALL_POWERS[id] && title.startsWith(ALL_POWERS[id].name)) ?? null;
}

/** What an innate power does with the elements this player has now. */
export function innateText(player: PlayerState, innate: InnatePowerDef): string {
  const met = innate.tiers.filter(tier => meetsElementThreshold(getPlayerElements(player), tier.elements)).map(tier => tier.description);
  // "Instead, 2 Damage" takes the place of the lines before it. "Instead, the limit is 3" only changes them.
  const from = met.reduce((start, text, at) => (/^Instead, (?!the )/.test(text) ? at : start), 0);
  return met.slice(from).map((text, at) => (at ? text : text.replace(/^Instead, (.)/, (_, first: string) => first.toUpperCase()))).join(' ');
}

/** What the power does that waits for its land or spirit. */
export function powerText(state: GameState, p: Extract<PendingInteraction, { type: 'target_power' }>): string {
  if (p.sourceKind === 'card') return ALL_POWERS[p.powerId]?.description ?? '';
  const player = state.players.find(({ id }) => id === p.playerId);
  const innate = player && spiritInnates(player.spiritId).find(({ id }) => id === p.powerId);
  return innate ? innateText(player, innate) : '';
}

// ---- The Invaders' turn ----

export const STEP_TITLE: Record<InvaderSubPhase, string> = {
  blighted_island: 'How is the island?',
  fear: 'Fear cards help you',
  immigration: 'Extra Build',
  ravage: 'Ravage: the Invaders attack',
  build: 'Build: Towns and Cities grow',
  explore: 'Explore: new Invaders arrive',
  advance: 'The Invader cards move on',
};

/** The lands this step hits, so that nobody waits for something that does not happen. */
function landsHit(state: GameState, step: 'ravage' | 'build' | 'immigration'): number {
  const card = { ravage: state.ravageCard, build: state.buildCard, immigration: state.immigrationCard ?? null }[step];
  return Object.values(state.lands).filter(land => landMatchesInvaderCard(land, card) &&
    (step === 'ravage' ? canRavage(land) : canBuild(state, land))).length;
}

/** What the next tap does in this step of the Invaders' turn. */
export function stepStory(state: GameState): string {
  const blight = state.isBlightedIsland && state.blightCardId ? BLIGHT_CARDS[state.blightCardId] : null;
  switch (state.invaderSubPhase) {
    case 'blighted_island':
      if (!blight) return 'It is still healthy, so nothing happens in this step.';
      return blight.ongoingText.startsWith('No ') ? 'It is blighted, but its card does nothing more now.' : `It is blighted. ${blightText(blight.id)}`;
    case 'fear': {
      if (state.scenario === 'terror') return 'Your Fear cards wait for the Ritual of Terror.';
      const cards = state.earnedFearCards.length;
      return !cards ? 'You earned no Fear card this turn. Go on to the attack.' : `You earned ${count(cards, 'Fear card')}. Turn ${cards === 1 ? 'it' : 'them'} over.`;
    }
    case 'immigration': return landsHit(state, 'immigration') ? 'The Invaders build one extra time in these lands.' : 'Nothing extra is built this turn.';
    case 'ravage':
      if (!state.ravageCard) return 'There is no attack yet: the Ravage space is still empty.';
      return landsHit(state, 'ravage') ? 'They attack in the lands marked R. 2 or more damage adds Blight, then the Dahan hit back.' : 'No land is attacked this time.';
    case 'build': return landsHit(state, 'build') ? 'A Town or a City is added in each land marked B.' : 'Nothing is built this time.';
    case 'explore': return state.invaderDeck.length ? 'A new card is turned over, and Explorers walk into lands of that kind.' : 'There is no Invader card left to turn over. If they explore now, you lose.';
    case 'advance': return 'Where they explored now, they build next turn and attack the turn after.';
    default: return '';
  }
}

/** The button that does it. */
export function stepAction(state: GameState): string {
  switch (state.invaderSubPhase) {
    case 'fear': return state.earnedFearCards.length && state.scenario !== 'terror' ? 'Turn the Fear card over' : 'Go on';
    case 'immigration': return landsHit(state, 'immigration') ? 'Let them build' : 'Go on';
    case 'ravage': return landsHit(state, 'ravage') ? 'Let them attack' : 'Go on';
    case 'build': return landsHit(state, 'build') ? 'Let them build' : 'Go on';
    case 'explore': return 'Turn the next card over';
    case 'advance': return 'Go on to slow powers';
    default: return 'Go on';
  }
}

// ---- Everybody's choices ----

/** "Rose ... is adding Presence": what somebody else is busy with. */
export function doing(p: PendingInteraction): string {
  switch (p.type) {
    case 'gain_power_deck': case 'gain_power_draft': return 'is choosing a new card';
    case 'forget_power': return 'has to give up a card';
    case 'place_presence': return 'is adding Presence';
    case 'reclaim_one': return 'is taking back a used card';
    case 'target_power': return `is using ${p.powerName}`;
    case 'destroy_presence': return 'has to give up 1 Presence';
    case 'assign_damage': return `is dealing damage in ${shortLandName(p.landId)}`;
    case 'push_tokens': return `is moving pieces out of ${shortLandName(p.sourceLandId)}`;
    case 'gather_tokens': return `is moving pieces into ${shortLandName(p.targetLandId)}`;
    case 'choose_elements': return 'is choosing an element';
    case 'repeat_power': return 'is choosing a card to use again';
    case 'choose_effect_land': return 'is choosing a land';
    default: return 'has something to choose';
  }
}

/** The player whose choice is open. A choice without an owner belongs to the whole table. */
export const ownerOf = (state: GameState): PlayerState | null => {
  const p = state.pending;
  return p && 'playerId' in p ? state.players.find(player => player.id === p.playerId) ?? null : null;
};

export interface Reader {
  /** The player this screen speaks to, or null for somebody who only looks on. */
  seat: string | null;
  /** One screen for several players: say who is meant. */
  shared: boolean;
}

/** The engine's reason for a loss names its cause first: "Downward Spiral: Rose must destroy 1 Presence." */
export const becauseOf = (reason: string): string => `Because of ${reason.split(':')[0]}.`;

/** " (2 of 2)" when a growth adds several Presence. Without it the second question looks like the first one again. */
function presenceStep(state: GameState, playerId: string): string {
  const player = state.players.find(({ id }) => id === playerId);
  const growth = player && !player.growthDone && SPIRITS[player.spiritId].growthOptions.find(({ id }) => id === player.chosenGrowthId);
  if (!growth) return '';
  const adds = (steps: GrowthActionDef[]) => steps.filter(({ type }) => type === 'add_presence').length;
  const all = adds(growth.actions);
  return all > 1 ? ` (${all - adds(player.remainingGrowthActions)} of ${all})` : '';
}

/** The open choice: what it is about, and what to tap for it. */
export function choiceLine(state: GameState, p: PendingInteraction): Line & { tap: string } {
  const fear = openFearCard(state);
  const card = fear ? { title: `Fear card: ${FEAR_CARDS[fear]?.name ?? ''}`, text: fearText(fear, state.terrorLevel) } : null;
  const land = 'Tap a glowing land.';
  switch (p.type) {
    case 'place_presence': return p.fromDestroyed
      ? { title: 'Add 1 Presence', text: `One of your lost pieces comes back, ${presenceReach(p)}.`, tap: land }
      : { title: `Add 1 Presence${presenceStep(state, p.playerId)}`, text: `It can go ${presenceReach(p)}.`, tap: 'Pick the row it comes from, then tap a glowing land.' };
    case 'target_power': return {
      title: p.powerName, text: powerText(state, p),
      tap: p.targetDef.targetType !== 'land' ? 'Choose a spirit.' : p.validLandIds.length ? land : 'No land is close enough. Tap Cancel and use something else.',
    };
    case 'push_tokens': return {
      title: `${card?.title ?? p.title} (${p.movedCount}/${p.maxCount})`, text: '',
      tap: `Move pieces out of ${shortLandName(p.sourceLandId)}: pick one, then tap the land it goes to.`,
    };
    case 'gather_tokens': return {
      title: `${card?.title ?? p.title} (${p.movedCount}/${p.maxCount})`, text: '',
      tap: `Bring pieces into ${shortLandName(p.targetLandId)}: tap the land they come from.`,
    };
    case 'blight_cascade': return {
      title: `Blight spreads from ${shortLandName(p.sourceLandId)}`,
      text: 'It was already blighted, so 1 more Blight goes to a neighbor. Best is a land without Blight and without Presence.', tap: land,
    };
    case 'destroy_presence': return { title: 'You lose 1 Presence', text: becauseOf(p.reason), tap: 'Tap the land where you can spare it.' };
    case 'prussia_land_rush': return { title: `The Invaders add a Town on board ${p.boardId}`, text: 'You choose where it goes.', tap: land };
    case 'choose_fear_land': return { title: `Fear card: ${FEAR_CARDS[p.fearCardId]?.name ?? p.title}`, text: fearText(p.fearCardId, p.terrorLevel) || p.description, tap: land };
    case 'choose_effect_land': return { ...(card ?? { title: p.title, text: plainLands(p.description) }), tap: land };
    default: return { ...(card ?? { title: 'title' in p ? plainLands(p.title) : 'Make your choice', text: '' }), tap: '' };
  }
}

/** What it costs to let Blight spread to this land, or null when the land can take it. `me`: the seat of the reader. */
export function blightCosts(state: GameState, landId: string, me: string | null): string | null {
  const land = state.lands[landId];
  if (!land || land.preventBlight) return null;
  const names = state.players.filter(player => (land.presence[player.id] ?? 0) > 0).map(player => (player.id === me ? 'You' : player.name));
  return [
    names.length > 0 && `${listNames(names)} ${names.length > 1 || names[0] === 'You' ? 'lose' : 'loses'} 1 Presence there.`,
    land.blight > 0 && 'It was blighted already, so the Blight spreads once more.',
  ].filter(Boolean).join(' ') || null;
}

/** The power would change nothing in this land, and still be used up. */
export function isWasted(state: GameState, landId: string): boolean {
  if (state.pending?.type !== 'target_power') return false;
  const after = confirmPowerTarget(state, landId);
  const what = ({ lands, players, blightPool, fearPool, earnedFearCards, winner, turn }: GameState) => JSON.stringify([
    lands, players.map(player => ({ ...player, resolvedPowers: 0, repeatableCards: 0, slowAsFastUsed: 0, flexSpeedUsed: 0, madeFast: 0 })), blightPool, fearPool, earnedFearCards, winner, turn,
  ]);
  return after !== state && !after.pending && what(after) === what(state);
}

/** The one line that is always in sight: what is happening, and what the reader does now. */
export function guideLine(state: GameState, { seat, shared }: Reader): Line {
  const p = state.pending;
  const me = state.players.find(player => player.id === seat) ?? null;
  if (state.winner) return state.winner === 'spirits'
    ? { title: 'You saved the island', text: 'The Invaders are beaten.' }
    : { title: 'The island is lost', text: 'The Invaders were stronger this time.' };

  if (p) {
    const owner = ownerOf(state);
    const line = choiceLine(state, p);
    const text = [line.tap, line.text].filter(Boolean).join(' ');
    if (owner && owner.id !== seat && !shared) return {
      title: `${owner.name} ${doing(p)}`,
      text: (p.type === 'target_power' && powerText(state, p)) || (me ? 'You can read your own cards meanwhile.' : ''),
    };
    if (!me && !shared) return { title: line.title, text: 'The players choose together.' };
    return { title: owner && shared ? `${owner.name}: ${line.title}` : line.title, text };
  }

  if (state.phase === 'spirit_phase') {
    const busy = state.players.filter(player => !player.readyForNextPhase && player.id !== seat);
    if (!me) return { title: 'The spirits grow and play cards', text: busy.length ? `Still busy: ${listNames(busy.map(player => player.name))}.` : '' };
    const who = shared ? `${me.name}: ` : '';
    if (!me.growthDone) return { title: who ? `${who}choose how to grow` : 'Choose how to grow', text: 'Pick one of these, then tap the green button.' };
    if (!me.readyForNextPhase) {
      const plays = Math.max(0, getMaxCardPlays(me) - me.played.length);
      return {
        title: who ? `${who}play cards` : 'Play cards',
        text: !plays ? 'You have played all the cards you may this turn. Tap the green button.'
          : canPlayMore(state, me) ? `You can play ${count(plays, me.played.length ? 'more card' : 'card')} and have ${me.energy} Energy. Tap a card to read it.`
          : me.hand.length ? 'Not enough Energy for another card. Tap the green button.' : 'Your hand is empty. Tap the green button.',
      };
    }
    return {
      title: who ? `${me.name} is done` : 'You are done',
      text: busy.length === 1 ? `Waiting for ${busy[0].name}, who is still ${busy[0].growthDone ? 'playing cards' : 'growing'}.` : `Waiting for ${listNames(busy.map(player => player.name))}.`,
    };
  }

  if (isPowersPhase(state)) {
    const fast = state.phase === 'fast_powers';
    const title = fast ? 'Fast powers' : 'Slow powers';
    const when = fast ? 'before the Invaders act' : 'before the turn ends';
    const left = powersLeft(state);
    if (!left.length) return { title, text: `${state.players.length === 1 ? 'You have no' : 'Nobody has a'} ${fast ? 'fast' : 'slow'} power left.${me ? ` Go on to the ${fast ? 'Invaders’ turn' : 'next turn'}.` : ''}` };
    if (shared) return { title, text: `${listNames(left.map(({ player, count: n }) => `${player.name} has ${count(n, 'power')}`))} to use, ${when}.` };
    const own = left.find(({ player }) => player.id === seat);
    return own
      ? { title, text: own.count === 1 ? `1 of your powers is ready. Use it now, ${when}.` : `${own.count} of your powers are ready. Use them now, ${when}.` }
      : { title: me ? 'You are done' : title, text: left.map(({ player, count: n }) => `${player.name} still has ${count(n, 'power')} to use.`).join(' ') };
  }

  return state.invaderSubPhase ? { title: STEP_TITLE[state.invaderSubPhase], text: stepStory(state) } : { title: 'Spirit Island', text: '' };
}

export interface Tip { id: string; title: string; text: string }

/** What helps somebody who does this for the first time. `seat`: the player who reads it. */
export function firstTimeTip(state: GameState, seat: string | null): Tip | null {
  const me = state.players.find(player => player.id === seat);
  const p = state.pending;
  if (!me || state.winner) return null;
  if (p) return p.type === 'place_presence' && p.playerId === me.id && !p.fromDestroyed
    ? { id: 'presence', title: 'Your Presence', text: 'The piece leaves a row on your spirit board. What was hidden under it counts from now on: more Energy or more cards each turn.' } : null;
  if (state.phase === 'spirit_phase') return !me.growthDone
    ? { id: 'grow', title: 'How to grow', text: 'You get everything that stands on the one you pick. For the first turn, adding Presence is a good start: your cards reach further and you get stronger.' }
    : me.readyForNextPhase ? null
    : { id: 'cards', title: 'Your cards', text: 'The gold number is the price in Energy. A red bird works before the Invaders act, a blue turtle after them. A played card is used up until you take it back.' };
  if (isPowersPhase(state)) return usablePowers(state, me) ? { id: 'powers', title: 'Using a power', text: [
    'Tap Use on a card, then a land that glows, or the spirit it helps.',
    state.players.length > 1 && 'There is no fixed order, so talk about it.',
    landsHit(state, 'ravage') > 0 && 'Help the lands marked R first: they are attacked next.',
  ].filter(Boolean).join(' ') } : null;
  if (state.invaderSubPhase === 'ravage' && landsHit(state, 'ravage')) return { id: 'ravage', title: 'How they attack', text: 'In each land marked R, an Explorer deals 1 damage, a Town 2 and a City 3. Dahan who survive hit back with 2 each.' };
  const blight = Object.values(state.lands).reduce((sum, land) => sum + land.blight, 0);
  if (state.invaderSubPhase === 'build' && blight > state.boards.length) return { id: 'blight', title: 'Blight stays', text: 'Only a few cards take it away. When a land with Blight gets more, it spreads to a neighbor too, so protect those lands first.' };
  return null;
}

/** Whether the table waits for this player. */
export function hasToAct(state: GameState, seat: string | null): boolean {
  const me = state.players.find(player => player.id === seat);
  if (!me || state.winner) return false;
  if (state.pending) return (ownerOf(state) ?? me).id === seat;
  return state.phase === 'spirit_phase' ? !me.readyForNextPhase : isPowersPhase(state) && usablePowers(state, me) > 0;
}

/** The seat that everybody waits for while its device is gone, or null. */
export function heldUpBy(state: GameState, away: ReadonlySet<string>): string | null {
  if (state.winner) return null;
  const busy = state.pending ? [ownerOf(state)].filter(player => player !== null)
    : state.phase === 'spirit_phase' ? state.players.filter(player => !player.readyForNextPhase)
    : powersLeft(state).map(({ player }) => player);
  return busy.length > 0 && busy.every(player => away.has(player.id)) ? busy[0].id : null;
}
