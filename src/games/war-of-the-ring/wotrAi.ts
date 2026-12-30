import { EVENT_CARD_BY_ID } from './cardsData';
import { COMPANIONS, REGIONS, REGION_BY_ID } from './mapData';
import {
  FP_NATIONS, FREE, SHADOW_NATIONS, TABLE, actionAdvancePolitics, actionAttack, actionDrawEventCard, actionHideFellowship, actionMoveArmy, actionMoveCharacters,
  actionMoveFellowship, actionMusterUnits, actionPlayEventCard, actionSeparateCompanion, actionSummonCharacter, actionVoiceOfSaruman, answerChoice, answersFor,
  armiesOf, attackParty, attackTargets, bestMarch, canAct, canDeclare, canMarch, canPassActionTurn, canPlayEventCardWithDie, canRestAgain, canSummonCharacter, changeFellowshipGuide,
  chooseDefence, combatChoice, combatHand, combatProblem, confirmHuntAllocation, continueOrEndBattle, declareFellowship, defenceOptions, discardExcessCard,
  distancesFrom, eliteCount, endFellowshipPhase, endFreeCard, endMarch, enterMordor, fellowshipWays, foundPlaces, gateInReach, getArmyUnitCount,
  getEligibleGuides, getEventCardPlayability, getHuntAllocationBounds, getMusterTargetsForNation, getShadowEyesInHuntBox, getUnusedDice, huntChoices, isHaven, layDieAside,
  nazgulInRegion, nazgulLeadership, onTable, otherSide, passActionTurn, placeFoundFellowship, politicsProblem, pressCosts, resolveHuntDamageChoice, searchOdds,
  separationTargets, submitCombatCard, useElvenRing, useStaff, voiceOfSaruman, type CharacterMove, type HuntChoiceId,
} from './wotrEngine';
import type { ActionDie, ArmyStack, CombatKey, CompanionId, FpNationId, NationId, Side, WotrState } from './types';

/*
 * The computer player, for both sides. It does one step at a time, and only knows what a person in that seat would:
 * it never looks at the dice to come, at the tiles or at the other hand.
 */

export function getAiActingSide(state: WotrState): Side | null {
  if (state.winner) return null;
  return (['fp', 'shadow'] as const).find((side) => state.players[side].isAi && canAct(state, side)) ?? null;
}

export function takeWotrAiStep(state: WotrState): WotrState {
  const side = getAiActingSide(state);
  if (!side) return state;
  if (state.pendingHandDiscardSide === side) {
    const hand = [...state.players[side].hand].sort((a, b) => cardWorth(state, a) - cardWorth(state, b));
    return discardExcessCard(state, side, hand[0]!);
  }
  if (state.pendingChoice) return answerChoice(state, choiceFor(state));
  if (state.phase === 'hunt_damage') return state.pendingTile ? useStaff(state, state.pendingTile.fromMordor || state.pendingTile.hits > 1) : resolveHuntDamageChoice(state, bearIt(state));
  if (state.phase === 'fellowship_found') return placeFoundFellowship(state, hidingPlace(state));
  if (state.phase === 'fellowship_phase') return fellowshipPhase(state);
  if (state.phase === 'hunt_allocation') return confirmHuntAllocation(state, eyesWanted(state));
  if (state.battle) return fight(state, side);
  return takeAction(state, side);
}

const units = getArmyUnitCount;
const gateDistance = (id: string): number => Math.min(distancesFrom(id).morannon ?? 99, distancesFrom(id).minas_morgul ?? 99);

// ---- The Fellowship ----

function fellowshipPhase(state: WotrState): WotrState {
  const f = state.fellowship;
  if (gateInReach(state)) return enterMordor(state);
  // Strider hides with any die: he guides when the Eye has found them.
  if (f.revealed && getEligibleGuides(state).includes('strider') && f.guideId !== 'strider') return changeFellowshipGuide(state, 'strider');
  if (canRestAgain(state)) return endFellowshipPhase(declareFellowship(state, f.regionId));
  if (canDeclare(state) && f.progress > 0) {
    const here = gateDistance(f.regionId);
    const rest = Object.entries(fellowshipWays(state, f.progress))
      .filter(([id, way]) => way.strongholds.length === 0 && gateDistance(id) < here)
      .map(([id, { steps }]) => {
        const haven = isHaven(state, id);
        const wakes = haven && !state.politics[REGION_BY_ID[id]!.nation!].active ? 2 : 0;
        return { id, worth: haven ? Math.min(3, f.corruption) + wakes - (f.progress - steps) : -9 };
      })
      .sort((a, b) => b.worth - a.worth)[0];
    if (rest && rest.worth >= 2) return endFellowshipPhase(declareFellowship(state, rest.id));
  }
  return endFellowshipPhase(state);
}

/** Close to Mordor, but not where a stronghold of the Shadow costs one more tile. */
const hidingPlace = (state: WotrState): string =>
  Object.entries(foundPlaces(state)).map(([id, way]) => ({ id, cost: way.strongholds.length * 3 + gateDistance(id) })).sort((a, b) => a.cost - b.cost)[0]!.id;

/** Cards first, then companions when it gets serious, and else the Ring. */
function bearIt(state: WotrState): HuntChoiceId {
  const choices = huntChoices(state);
  const { corruption, companions, mordorStep } = state.fellowship;
  const left = state.pendingHunt!.remainingDamage;
  const has = (id: HuntChoiceId) => choices.find((c) => c.id === id)?.id;
  if (left === 0) return has('ring')!;
  const serious = corruption + left >= 6 || left >= 2;
  return has(`card:${TABLE.axeAndBow}`) ?? has(`card:${TABLE.hornOfGondor}`)
    ?? (left > 2 ? has(`card:${TABLE.mithrilCoat}`) : undefined)
    ?? (corruption + left >= 4 ? has('hobbit') : undefined)
    ?? (corruption + left >= 9 && mordorStep === null ? has('gollum_reveal') : undefined)
    ?? (serious && companions.length > 0 ? (left > 2 ? has('guide') : has('random_companion')) ?? has('guide') : undefined)
    ?? has('ring') ?? choices[0]!.id;
}

function eyesWanted(state: WotrState): number {
  const { min, max } = getHuntAllocationBounds(state);
  const { mordorStep, progress, regionId } = state.fellowship;
  const wanted = mordorStep !== null ? (mordorStep >= 2 ? 3 : 2) : progress >= 4 || gateDistance(regionId) <= 4 ? 2 : 1;
  return Math.max(min, Math.min(max, wanted));
}

// ---- What a card makes somebody decide ----

function choiceFor(state: WotrState): string {
  const { cardId, options, memo = {} } = state.pendingChoice!;
  const { corruption } = state.fellowship;
  switch (cardId) {
    case TABLE.crebain: return getShadowEyesInHuntBox(state) > 1 ? 'use' : 'keep';
    case TABLE.balrog: return 'use';
    case TABLE.sorrow: return (options.find((o) => EVENT_CARD_BY_ID[o.id]) ?? options[0]!).id;
    case 'sh_character_13': {
      const { level } = COMPANIONS[memo.who as CompanionId];
      return corruption + level > 5 ? 'die' : 'bear';
    }
    case 'sh_character_14': return [...options].sort((a, b) => COMPANIONS[a.id as CompanionId].level - COMPANIONS[b.id as CompanionId].level)[0]!.id;
    // Stormcrow: a Regular from the biggest army hurts least.
    default: return [...options].sort((a, b) => giveUp(state, b) - giveUp(state, a))[0]!.id;
  }
}

const giveUp = (state: WotrState, { id, regionId }: { id: string; regionId?: string }): number =>
  units(regionId ? state.regions[regionId]!.army : null) + (id.endsWith(':regular') ? 3 : 0);

// ---- Battles ----

const FAVOURITES: Partial<Record<CombatKey, number>> = {
  ents_rage: 9, nameless_wood: 8, huorn_dark: 8, gift: 8, dark_lord: 8, durins_bane: 8, mumakil: 7, devilry_of_orthanc: 7, valour: 7, secret_fire: 7, anduril: 7, great_host: 6,
  daylight: 6, no_quarter: 6, charge: 6, sudden_strike: 6, mighty_attack: 6, we_come_to_kill: 6, brave_stand: 6, cruel_as_death: 6, foul_stench: 6, fateful_strike: 5,
  black_breath: 5, shield_wall: 5, advantageous_position: 5, desperate_battle: 4, deadly_strife: 4, they_are_terrible: 4, dread_and_despair: 4, relentless_assault: 4, onslaught: 4,
  confusion: 3, swarm_of_bats: 3, words_of_power: 3, daring_defiance: 3, blade_of_westernesse: 3, heroic_death: 1, scouts: 0,
};

function fight(state: WotrState, side: Side): WotrState {
  const b = state.battle!;
  const def = REGION_BY_ID[b.targetRegionId]!;
  const inBattle = (of: Side): ArmyStack | null => {
    const reg = state.regions[of === b.attackerSide ? b.fromRegionId : b.targetRegionId]!;
    return (of === b.attackerSide ? b.sortie : b.isSiege) ? reg.besiegedArmy : reg.army;
  };
  const own = units(inBattle(side));
  const enemy = units(inBattle(otherSide(side)));
  if (b.step === 'choose_cards') {
    const spare = state.players[side].hand.length > 3 ? 40 : def.vp > 0 || b.isSiege ? 30 : 15;
    const best = combatHand(state, side)
      .filter((id) => !combatProblem(state, side, EVENT_CARD_BY_ID[id]!.combat) && (cardWorth(state, id) <= spare || getEventCardPlayability(state, id).reason))
      .map((id) => ({ id, key: EVENT_CARD_BY_ID[id]!.combat }))
      .filter(({ key }) => (FAVOURITES[key] ?? 0) > 2 && !((key === 'desperate_battle' || key === 'deadly_strife') && own < enemy))
      .sort((x, y) => (FAVOURITES[y.key] ?? 0) - (FAVOURITES[x.key] ?? 0))[0];
    return best ? submitCombatCard(state, side, best.id, combatChoice(state, side, best.key)?.options[0]?.id) : submitCombatCard(state, side, 'none');
  }
  if (b.step === 'await_continue_or_retreat') {
    const costs = pressCosts(state);
    const go = b.noWayBack || costs === 'nothing' || own >= enemy;
    const pays = costs !== 'elite' || (own >= enemy + 2 && enemy <= 3);
    return continueOrEndBattle(state, go && own > 1 && pays ? 'press' : b.noWayBack ? 'press' : 'cease');
  }
  const options = defenceOptions(state);
  if (options.some((o) => o.id === 'walls') && enemy >= own - 1) return chooseDefence(state, 'walls');
  const away = options.filter((o) => o.regionId).sort((x, y) => units(state.regions[y.regionId!]!.army) - units(state.regions[x.regionId!]!.army))[0];
  return chooseDefence(state, away && own * 2 < enemy && def.vp === 0 ? away.id : 'field');
}

// ---- What a die can do ----

interface Idea {
  /** From 0, a wasted die, to about 100. */
  worth: number;
  go: () => WotrState;
}

function takeAction(state: WotrState, side: Side): WotrState {
  if (state.freeCard) {
    const card = best(state.players.fp.hand.filter((id) => id.startsWith('fp_character') && getEventCardPlayability(state, id).playable), (id) => cardWorth(state, id));
    const played = card && cardWorth(state, card) > 20 ? actionPlayEventCard(state, FREE, card, answersFor(state, FREE, card)) : state;
    return played === state ? endFreeCard(state) : played;
  }
  if (state.secondMarch) {
    const { dieId } = state.secondMarch;
    const next = tryAll(state, marches(state, side, state.dice.find((d) => d.id === dieId)!).filter((idea) => idea.worth > 10));
    return next === state ? endMarch(state) : next;
  }
  const dice = getUnusedDice(state, side).filter((d, i, all) => all.findIndex((x) => x.face === d.face) === i);
  const ideas = dice.flatMap((die) => {
    // A Will of the West can do everything: it goes last.
    const spare = die.face === 'will_of_the_west' ? 12 : 0;
    return [...ideasFor(state, side, die), ...cards(state, side, die)].map((idea) => ({ ...idea, worth: idea.worth - spare }));
  });
  const top = Math.max(0, ...ideas.map((idea) => idea.worth));
  const ring = state.rings.find((r) => r.owner === side);
  if (ring && !state.ringUsedThisTurn) {
    const lost = side === 'fp' && state.fellowship.revealed;
    const die = dice.find((d) => d.face !== 'character' && d.face !== 'will_of_the_west') ?? dice[0]!;
    if (side === 'fp' ? (lost || !state.fellowship.revealed) && top < (lost ? 70 : 12) && die.face !== 'character' : top < 12 && die.face !== 'army') {
      ideas.push({ worth: lost ? 75 : 13, go: () => useElvenRing(state, ring.id, die.id, side === 'fp' ? 'character' : 'army') });
    }
  }
  if (canPassActionTurn(state) && top < 30) ideas.push({ worth: 30, go: () => passActionTurn(state) });
  const next = tryAll(state, ideas);
  return next === state ? layDieAside(state, getUnusedDice(state, side)[0]!.id) : next;
}

/** The best idea that the rules allow. */
function tryAll(state: WotrState, ideas: readonly Idea[]): WotrState {
  for (const idea of [...ideas].filter((i) => i.worth > 0).sort((a, b) => b.worth - a.worth)) {
    const next = idea.go();
    if (next !== state) return next;
  }
  return state;
}

function best<T>(list: readonly T[], worth: (item: T) => number): T | undefined {
  return list.length === 0 ? undefined : [...list].sort((a, b) => worth(b) - worth(a))[0];
}

function ideasFor(state: WotrState, side: Side, die: ActionDie): Idea[] {
  const { face, id } = die;
  const ideas: Idea[] = [...(side === 'fp' ? fellowshipIdeas(state, die) : nazgulIdeas(state, die)), ...marches(state, side, die), ...attacks(state, side, die)];
  for (const who of side === 'fp' ? (['aragorn', 'gandalf_white'] as const) : (['witch_king', 'saruman', 'mouth_of_sauron'] as const)) {
    const { validRegionIds } = canSummonCharacter(state, who);
    if (validRegionIds.length > 0) ideas.push({ worth: 95, go: () => actionSummonCharacter(state, id, who, best(validRegionIds, (r) => units(state.regions[r]!.army))!) });
  }
  for (const nation of side === 'fp' ? FP_NATIONS : SHADOW_NATIONS) {
    if (politicsProblem(state, nation, face) !== null) continue;
    const { step } = state.politics[nation];
    const urgent = side === 'shadow' ? 78 - step * 3 : (danger(state, nation) > 0 ? 42 : 24) + (step === 1 ? 6 : 0);
    ideas.push({ worth: urgent, go: () => actionAdvancePolitics(state, id, nation) });
  }
  ideas.push(...musters(state, side, die));
  if (face === 'event' || face === 'will_of_the_west') {
    const { hand, strategyDeck, characterDeck } = state.players[side];
    const kind = characterDeck.length >= strategyDeck.length ? 'character' : 'strategy';
    ideas.push({ worth: hand.length < 6 ? 26 - hand.length * 2 : 2, go: () => actionDrawEventCard(state, id, kind) });
  }
  return ideas;
}

/** How close the enemy is to the cities of a nation. */
function danger(state: WotrState, nation: NationId): number {
  return REGIONS.filter((r) => r.nation === nation && r.vp > 0 && state.regions[r.id]!.control === state.politics[nation].side)
    .reduce((n, r) => n + threat(state, r.id), 0);
}

const threat = (state: WotrState, id: string): number => {
  const enemy = otherSide(REGION_BY_ID[id]!.nativeSide ?? 'shadow');
  const near = distancesFrom(id);
  return armiesOf(state, enemy).reduce((n, at) => n + (near[at]! <= 2 ? units(state.regions[at]!.army) * (3 - near[at]!) : 0), 0);
};

function fellowshipIdeas(state: WotrState, die: ActionDie): Idea[] {
  const f = state.fellowship;
  const ideas: Idea[] = [];
  const character = die.face === 'character' || die.face === 'will_of_the_west';
  if (f.revealed) return character || f.guideId === 'strider' ? [{ worth: 88, go: () => actionHideFellowship(state, die.id) }] : ideas;
  if (!character) return ideas;
  const { chance } = searchOdds(state);
  ideas.push({ worth: f.mordorStep !== null ? 74 : 70 - chance * (6 + 4 * f.corruption), go: () => actionMoveFellowship(state, die.id) });
  if (f.mordorStep !== null || f.companions.length < 3) return ideas;
  for (const who of f.companions) {
    const to = separationTargets(state, [who]);
    const crown = who === 'strider' && state.companions.aragorn.status === 'available' ? to.find((id) => ['minas_tirith', 'pelargir', 'dol_amroth'].includes(id) && state.regions[id]!.control === 'fp') : undefined;
    const wakes = who === 'strider' || who === 'gandalf_grey' ? undefined : to.find((id) => wakesUp(state, who, id));
    if (crown) ideas.push({ worth: 80, go: () => actionSeparateCompanion(state, die.id, who, crown) });
    else if (wakes) ideas.push({ worth: 52 + danger(state, REGION_BY_ID[wakes]!.nation!) / 4, go: () => actionSeparateCompanion(state, die.id, who, wakes) });
  }
  return ideas;
}

function wakesUp(state: WotrState, who: CompanionId, id: string): boolean {
  const { nation, settlement } = REGION_BY_ID[id]!;
  const own: Partial<Record<CompanionId, NationId>> = { legolas: 'elves', gimli: 'dwarves', boromir: 'gondor' };
  return Boolean(nation && (settlement === 'city' || settlement === 'stronghold') && state.regions[id]!.control === 'fp' && !state.politics[nation].active &&
    (!own[who] || own[who] === nation) && danger(state, nation) > 0);
}

/** One Nazgûl searches where the Fellowship was last seen, and the others lead the big armies. */
function nazgulIdeas(state: WotrState, die: ActionDie): Idea[] {
  if (die.face !== 'character') return [];
  const plan: CharacterMove[] = [];
  const add = (move: CharacterMove | undefined) => {
    if (move && actionMoveCharacters(state, die.id, [...plan, move]) !== state) plan.push(move);
  };
  const spare = (id: string) => {
    const { army, loneNazgul } = state.regions[id]!;
    return loneNazgul + (army?.side === 'shadow' ? Math.max(0, army.nazgul - 1) : 0) - plan.filter((m) => m.from === id).length;
  };
  const from = (goal: string) => REGIONS.map((r) => r.id).find((id) => id !== goal && id !== at && spare(id) > 0);
  const at = state.fellowship.regionId;
  const hunts = state.fellowship.mordorStep === null && nazgulInRegion(state, at) === 0 ? from(at) : undefined;
  if (hunts) add({ who: 'nazgul', from: hunts, to: at });
  const leaderless = armiesOf(state, 'shadow').filter((id) => {
    const army = state.regions[id]!.army!;
    return army.nazgul + army.minions.length === 0 && units(army) >= 4;
  }).sort((a, b) => units(state.regions[b]!.army) - units(state.regions[a]!.army));
  for (const id of leaderless) {
    const start = from(id);
    if (start) add({ who: 'nazgul', from: start, to: id });
  }
  return plan.length > 0 ? [{ worth: (plan.some((m) => m.to === at) ? 34 : 18) + plan.length * 4, go: () => actionMoveCharacters(state, die.id, plan) }] : [];
}

function musters(state: WotrState, side: Side, die: ActionDie): Idea[] {
  if (!['muster', 'muster_army', 'will_of_the_west'].includes(die.face)) return [];
  const ideas: Idea[] = [];
  for (const nation of side === 'fp' ? FP_NATIONS : SHADOW_NATIONS) {
    const worth = (id: string) => (side === 'fp' ? threat(state, id) * 2 + REGION_BY_ID[id]!.vp * 3 : 12 - Math.min(10, bestDistance(state, id))) + (units(state.regions[id]!.army) > 0 ? 2 : 0);
    const elite = best(getMusterTargetsForNation(state, nation, 'elite').filter((id) => units(state.regions[id]!.army) < 9), worth);
    if (elite) ideas.push({ worth: 38 + Math.min(20, worth(elite)), go: () => actionMusterUnits(state, die.id, [{ nation, kind: 'elite', regionId: elite }]) });
    const places = getMusterTargetsForNation(state, nation, 'regular').sort((a, b) => worth(b) - worth(a)).slice(0, state.reserves[nation].regular);
    if (places[0]) ideas.push({ worth: 36 + Math.min(20, worth(places[0])), go: () => actionMusterUnits(state, die.id, places.slice(0, 2).map((regionId) => ({ nation, kind: 'regular', regionId }))) });
  }
  if (side === 'shadow') {
    const nest = best(getMusterTargetsForNation(state, 'sauron', 'leader'), (id) => units(state.regions[id]!.army));
    if (nest && REGIONS.reduce((n, r) => n + nazgulInRegion(state, r.id), 0) < 5) ideas.push({ worth: 40, go: () => actionMusterUnits(state, die.id, [{ nation: 'sauron', kind: 'leader', regionId: nest }, ...(getMusterTargetsForNation(state, 'isengard')[0] ? [{ nation: 'isengard' as const, kind: 'regular' as const, regionId: getMusterTargetsForNation(state, 'isengard')[0]! }] : [])]) });
    const { recruit, upgrade } = voiceOfSaruman(state);
    if (die.face !== 'will_of_the_west') {
      if (upgrade === 2) ideas.push({ worth: 52, go: () => actionVoiceOfSaruman(state, die.id, 'upgrade') });
      if (recruit.length > 1) ideas.push({ worth: 40 + recruit.length * 4, go: () => actionVoiceOfSaruman(state, die.id, 'recruit') });
    }
  }
  return ideas;
}

const bestDistance = (state: WotrState, from: string): number =>
  Math.min(99, ...REGIONS.filter((r) => r.vp > 0 && r.nativeSide === 'fp' && state.regions[r.id]!.control === 'fp').map((r) => distancesFrom(from)[r.id] ?? 99));

function marches(state: WotrState, side: Side, die: ActionDie): Idea[] {
  const ideas: Idea[] = [];
  for (const from of armiesOf(state, side)) {
    const army = state.regions[from]!.army!;
    if (state.regions[from]!.besiegedArmy || units(army) < 2) continue;
    const home = REGION_BY_ID[from]!;
    if (side === 'fp') {
      // Friends in need next door, if home is safe.
      if (home.vp > 0 && threat(state, from) > 0) continue;
      const to = best(home.neighbors.filter((n) => REGION_BY_ID[n]!.vp > 0 && state.regions[n]!.control === 'fp' && threat(state, n) > 4 && canMarch(state, from, n, die.face)), (n) => threat(state, n));
      if (to) ideas.push({ worth: 22 + units(army), go: () => actionMoveArmy(state, die.id, from, to) });
      continue;
    }
    // Somebody stays in a place that counts if the enemy is near.
    const stays = home.vp > 0 && armiesOf(state, 'fp').some((id) => distancesFrom(from)[id]! <= 2);
    const way = bestMarch(state, side, from, home.neighbors.filter((n) => canMarch(state, from, n, die.face, stays)));
    if (way.worth > 0) ideas.push({ worth: Math.min(66, 24 + way.worth * 3 + units(army)), go: () => actionMoveArmy(state, die.id, from, way.id, stays) });
  }
  return ideas;
}

function attacks(state: WotrState, side: Side, die: ActionDie): Idea[] {
  const ideas: Idea[] = [];
  for (const from of armiesOf(state, side)) {
    const party = attackParty(state, side, from)?.going;
    if (!party || units(party) < 2) continue;
    for (const to of attackTargets(state, side, from)) {
      const reg = state.regions[to]!;
      const enemy = [reg.army, reg.besiegedArmy].find((a) => a?.side === otherSide(side))!;
      const edge = units(party) + Math.min(3, nazgulLeadership(party)) / 2 - units(enemy) * (to === from ? 1.4 : 1) - eliteCount(enemy) * 0.6;
      const { vp } = REGION_BY_ID[to]!;
      const goal = reg.control === otherSide(side) ? vp : 0;
      if (edge > (goal > 0 ? 0 : 1)) ideas.push({ worth: Math.min(82, 34 + edge * 4 + goal * 8), go: () => actionAttack(state, die.id, from, to) });
    }
  }
  return ideas;
}

// ---- Cards ----

function cards(state: WotrState, side: Side, die: ActionDie): Idea[] {
  return state.players[side].hand.filter((id) => canPlayEventCardWithDie(state, die, id))
    .map((id) => ({ worth: cardWorth(state, id), go: () => actionPlayEventCard(state, die.id, id, answersFor(state, die.id, id)) }));
}

/** What a card is worth right now, on the same scale as the other ideas. */
function cardWorth(state: WotrState, id: string): number {
  const f = state.fellowship;
  const { corruption, guideId, companions, revealed } = f;
  const inFellowship = (who: CompanionId) => companions.includes(who);
  const war = (nation: NationId) => state.politics[nation].step === 0;
  const helps = (nation: FpNationId) => 30 + Math.min(20, danger(state, nation) / 2);
  const near = (ids: readonly string[]) => Object.values(state.companions).some((c) => c.status === 'on_map' && ids.some((to) => distancesFrom(c.regionId!)[to]! <= COMPANIONS[c.id].level));
  const besieged = (side: Side) => armiesOf(state, side).filter((at) => state.regions[at]!.besiegedArmy).length;
  const biggest = (side: Side) => Math.max(0, ...armiesOf(state, side).map((at) => units(state.regions[at]!.army)));
  switch (id) {
    case 'fp_strategy_01': return 46;
    case 'fp_strategy_02': return danger(state, 'elves') > 6 ? 44 : 14;
    case 'fp_strategy_03': return 8;
    case 'fp_strategy_04': return !war('dwarves') && near(['erebor', 'ered_luin']) ? 44 : 4;
    case 'fp_strategy_05': return 30 + biggest('shadow') * 2;
    case 'fp_strategy_06': return 42;
    case 'fp_strategy_07': return !war('north') && near(['the_shire', 'bree']) ? 34 : 4;
    case 'fp_strategy_08': return 46;
    case 'fp_strategy_09': return 44;
    case 'fp_strategy_10': return 48;
    case 'fp_strategy_11': return danger(state, 'gondor') > 6 ? 50 : 12;
    case 'fp_strategy_12': return 4;
    case 'fp_strategy_13': return helps('gondor');
    case 'fp_strategy_14': case 'fp_strategy_18': return helps('gondor');
    case 'fp_strategy_16': case 'fp_strategy_23': return helps('rohan');
    case 'fp_strategy_15': case 'fp_strategy_21': case 'fp_strategy_24': return helps('elves') + 6;
    case 'fp_strategy_17': case 'fp_strategy_19': case 'fp_strategy_20': return helps('north') + 2;
    case 'fp_strategy_22': return helps('dwarves');
    case 'fp_character_01': case 'fp_character_02': return 40;
    case 'fp_character_03': return 58;
    case 'fp_character_04': return 50;
    case 'fp_character_05': return 52;
    case 'fp_character_06': return inFellowship('gimli') || inFellowship('legolas') ? 46 : 2;
    case 'fp_character_07': return inFellowship('boromir') ? 46 : 2;
    case 'fp_character_08': return inFellowship('gandalf_grey') ? 60 : 2;
    case 'fp_character_09': return corruption < 2 ? 5 : 30 + corruption * (guideId === 'strider' ? 8 : 5);
    case 'fp_character_10': return guideId === 'gollum' ? 72 : corruption * 9;
    case 'fp_character_12': return corruption === 0 ? 1 : 20 + corruption * 6;
    case 'fp_character_11': return corruption >= 3 && companions.length > 3 ? 34 : 6;
    case 'fp_character_13': return 8;
    case 'fp_character_14': return 44;
    case 'fp_character_15': case 'fp_character_16': return inFellowship('strider') && companions.length > 3 ? 40 : 10;
    case 'fp_character_17': return near(['dale', 'erebor', 'woodland_realm']) ? 42 : 8;
    case 'fp_character_18': return 40;
    case 'fp_character_19': case 'fp_character_20': case 'fp_character_21': return 62;
    case 'fp_character_22': return 46;
    case 'fp_character_23': return 44;
    case 'fp_character_24': return 44;

    case 'sh_strategy_01': return 40;
    case 'sh_strategy_02': case 'sh_character_20': return 74;
    case 'sh_strategy_03': return 48;
    case 'sh_strategy_04': return 58;
    case 'sh_strategy_05': return 26;
    case 'sh_strategy_06': return 44;
    case 'sh_strategy_07': case 'sh_strategy_08': return 36;
    case 'sh_strategy_09': return 48;
    case 'sh_strategy_10': return war('southrons') && units(state.regions.umbar!.army) > 2 ? 58 : 30;
    case 'sh_strategy_11': return 50;
    case 'sh_strategy_12': return 30;
    case 'sh_strategy_13': case 'sh_strategy_14': return 40;
    case 'sh_strategy_15': return 48;
    case 'sh_strategy_16': return 62;
    case 'sh_strategy_17': return 54;
    case 'sh_strategy_18': return 64;
    case 'sh_strategy_19': return 50;
    case 'sh_strategy_20': return 54;
    case 'sh_strategy_21': case 'sh_strategy_23': case 'sh_strategy_24': return 58;
    case 'sh_strategy_22': return 40;
    case 'sh_character_01': case 'sh_character_03': return 64;
    case 'sh_character_02': case 'sh_character_04': return 56;
    case 'sh_character_05': case 'sh_character_07': return 56;
    case 'sh_character_06': return 60;
    case 'sh_character_08': return 50;
    case 'sh_character_09': return guideId === 'gollum' ? 30 : 56;
    case 'sh_character_10': return f.progress > 1 ? 54 : 30;
    case 'sh_character_11': return 24 + f.progress * 3;
    case 'sh_character_12': return revealed ? 62 : 24;
    case 'sh_character_13': case 'sh_character_14': return revealed ? 50 : 20;
    case 'sh_character_15': return companions.length > 2 ? 40 : 8;
    case 'sh_character_16': return 42;
    case 'sh_character_17': return 20;
    case 'sh_character_18': return f.progress > 3 || f.mordorStep !== null ? 36 : 14;
    case 'sh_character_19': return 48;
    case 'sh_character_21': return 38;
    case 'sh_character_22': return state.politics.rohan.active || onTable(state, 'shadow', id) ? 1 : 34;
    case 'sh_character_23': return besieged('shadow') > 0 ? 40 : 32;
    case 'sh_character_24': return 50;
    default: return 20;
  }
}
