import { adversaryInPlay, fearDeckSizes } from './engine/adversaries';
import { contestedLands, ritualLands } from './engine/baseBoxEffects';
import { buildingCount, cardCost } from './engine/coreOps';
import { SCENARIOS } from './engine/scenarios';
import type { GameState, GrowthActionDef, LandState, PowerCardDef, PresenceArea } from './engine/types';

// Short table wording for Oceans, Adversaries and Scenarios, shared by the desktop and phone screens.

export const ROMAN = { 1: 'I', 2: 'II', 3: 'III' } as const;

/** "A-4" stays as it is; "A-0" is the Ocean of board A. */
export function landName(id: string): string {
  return id.endsWith('-0') ? `Ocean ${id.slice(0, -2)}` : id;
}

export function shortLandName(id: string): string {
  return id.endsWith('-0') ? landName(id) : id.replace('-', '');
}

export function landKind(land: LandState, terrain: string): string {
  return land.isOcean ? 'Ocean' : `${terrain}${land.isCoastal ? ', coastal' : ''}`;
}

/** One step of Growth, in words somebody new understands. */
export function growthStepLabel(action: GrowthActionDef): string {
  switch (action.type) {
    case 'reclaim_all': return 'Take back all used cards';
    case 'reclaim_one': return 'Take back 1 used card';
    case 'gain_power': return 'Get a new card';
    case 'gain_energy': return `+${action.amount} Energy`;
    case 'extra_card_play': return 'Play 1 more card this turn';
    case 'presence_into_oceans': return 'Move 1 Presence into each Ocean';
    case 'presence_from_oceans': return 'Move 1 Presence out of each Ocean';
    case 'add_presence': return `Add 1 Presence, ${presenceReach(action)}`;
  }
}

/** A card as it works at this table. Blitz changes its cost and makes it Fast. */
export function cardAtTable(state: GameState, card: PowerCardDef): PowerCardDef {
  return state.scenario === 'blitz' ? { ...card, cost: cardCost(state, card.id), speed: 'fast' } : card;
}

export function terrorGoal(state: GameState): string {
  if (state.scenario === 'insurrection') {
    const players = state.players.length;
    if (state.terrorLevel === 1) return 'No victory is possible yet. Reach Terror Level II.';
    return state.terrorLevel === 2
      ? `Win when Towns and Cities outnumber the Dahan in no land. Now: ${contestedLands(state)}.`
      : `Win when Towns and Cities outnumber the Dahan in fewer than ${players} ${players === 1 ? 'land' : 'lands'}. Now: ${contestedLands(state)}.`;
  }
  return { 1: 'Remove every Invader to win.', 2: 'Remove every Town and City to win.', 3: 'Remove every City to win.' }[state.terrorLevel];
}

/** What an empty Fear Deck does. */
export function emptyFearDeck(state: GameState): string {
  if (state.scenario === 'terror') return 'The third Ritual of Terror wins. An empty Fear Deck does not.';
  if (state.scenario === 'insurrection') return 'When the Fear Deck runs out, the Dahan rise up: meet the Terror Level III goal then, or lose.';
  return 'An empty Fear Deck also wins.';
}

export function victoryText(state: GameState): string {
  if (state.scenario === 'insurrection') return `${SCENARIOS.insurrection.rules[2]} ${SCENARIOS.insurrection.rules[3]}`;
  if (state.scenario === 'terror') {
    return 'At Terror I, destroy every Invader. At Terror II, destroy every Town and City. At Terror III, destroy every City. Only the Ritual of Terror raises the Terror Level, and the third Ritual wins.';
  }
  const [first, second, third] = fearDeckSizes(state);
  return `At Terror I, destroy every Invader. After ${first} Fear cards, destroy every Town and City. After ${first + second}, destroy every City. Earn all ${first + second + third} Fear cards for an immediate victory.`;
}

/** Why the Ritual of Terror cannot happen now, or null when it can. */
export function ritualBlocker(state: GameState): string | null {
  if (ritualLands(state).length) return null;
  if (state.players.reduce((sum, player) => sum + player.energy, 0) < 3) return 'Needs 3 Energy between you.';
  return `Needs a land with ${3 * state.players.length} Dahan, 3 Presence${state.players.length > 1 ? ' and every Spirit' : ''}.`;
}

export interface TableBadge { name: string; value: string; title: string }

/** One badge each for the Adversary and the Scenario in play. */
export function tableBadges(state: GameState): TableBadge[] {
  const badges: TableBadge[] = [];
  const foe = adversaryInPlay(state);
  if (foe) badges.push({ name: foe.def.shortName, value: `L${foe.level}`, title: `Adversary: ${foe.def.name}, Level ${foe.level}` });
  switch (state.scenario) {
    case 'blitz': badges.push({ name: 'Blitz', value: 'Fast', title: 'Scenario: Blitz. Every Power is Fast.' }); break;
    case 'heart': {
      const inner = state.innerLandIds ?? [];
      const held = inner.filter(id => buildingCount(state.lands[id]) === 0).length;
      badges.push({ name: 'Heart', value: `${held}/${inner.length}`, title: `Scenario: Guard the Isle's Heart. ${held} of ${inner.length} Inner lands are free of Towns and Cities (${inner.join(', ')}).` });
      break;
    }
    case 'terror': badges.push({ name: 'Rituals', value: `${state.rituals ?? 0}/3`, title: `Scenario: Rituals of Terror. ${state.rituals ?? 0} of 3 Rituals performed.` }); break;
    case 'insurrection': {
      const lands = contestedLands(state);
      badges.push({ name: 'Uprising', value: String(lands), title: `Scenario: Dahan Insurrection. Towns and Cities outnumber the Dahan in ${lands} ${lands === 1 ? 'land' : 'lands'}.` });
    }
  }
  return badges;
}

export interface RulesInPlay { title: string; rules: string[] }

export function rulesInPlay(state: GameState): RulesInPlay[] {
  const sections: RulesInPlay[] = [];
  const foe = adversaryInPlay(state);
  if (foe) {
    sections.push({
      title: `${foe.def.name}, Level ${foe.level}`,
      rules: [...(foe.def.loss ? [foe.def.loss] : []), `Escalation. ${foe.def.escalation}`,
        ...foe.def.levels.slice(1, foe.level + 1).map(level => level.rule)],
    });
  }
  if (state.scenario) {
    const scenario = SCENARIOS[state.scenario];
    sections.push({
      title: `Scenario: ${scenario.name}`,
      rules: state.innerLandIds ? [`Inner ${state.innerLandIds.length === 1 ? 'land' : 'lands'}: ${state.innerLandIds.join(', ')}.`, ...scenario.rules] : scenario.rules,
    });
  }
  return sections;
}

/** Where a new Presence may go: "up to 2 lands away, where Dahan live". */
export function presenceReach({ range, into, terrainFilter = [] }: { range: number; into?: PresenceArea; terrainFilter?: string[] }): string {
  if (into === 'ocean') return 'in any Ocean';
  return [
    range === 0 ? 'where you are already' : `up to ${range} ${range === 1 ? 'land' : 'lands'} away`,
    into === 'coastal' && 'on the coast', into === 'dahan' && 'where Dahan live', into === 'dahan_or_invaders' && 'where Dahan or Invaders are',
    terrainFilter.length > 0 && `${terrainFilter.map(kind => kind[0].toUpperCase() + kind.slice(1)).join(' or ')} only`,
  ].filter(Boolean).join(', ');
}

/** Branch & Claw effects on a land that last until the end of the turn. */
export function landEffects(land: LandState): string[] {
  return [
    land.skipRavage && 'No Ravage this turn',
    land.skipBuild && 'No Build this turn',
    land.skipExplore && 'No Explore this turn',
    land.ravageBecomesBuild && 'Ravage becomes a Build',
    land.ravageTurnedBy && 'Ravage hits adjacent Invaders',
    land.mistsBy && 'New Invaders may be Pushed',
    land.dread && 'Fear from Powers here also adds Defend',
    land.portents && `Next destroyed Invader: +${land.portents} Fear`,
    land.dahanHealthBonus && `Dahan +${land.dahanHealthBonus} Health`,
  ].filter((label): label is string => Boolean(label));
}
