import { getPrintedLayout, rightCornerLand } from './printedLayouts';
import type { BoardId, ScenarioId } from './types';

export interface ScenarioDef {
  id: ScenarioId;
  name: string;
  difficulty: number;
  summary: string;
  rules: string[];
}

export const SCENARIOS: Record<ScenarioId, ScenarioDef> = {
  blitz: {
    id: 'blitz',
    name: 'Blitz',
    difficulty: 0,
    summary: 'Every Power is Fast, and the Invaders start a step ahead.',
    rules: [
      'All Powers are Fast.',
      'A Power that is already Fast, or that an effect makes Fast, costs 1 less Energy. Innate Powers and free cards give 1 Energy instead.',
      'Each time the Invaders Explore, each board gains 1 more Explorer in a land they Explored.',
      'A Blighted Island card holds 1 less Blight per board.',
      'Setup: 1 more Blight per board in the pool. The Invaders Explore, Build, then Explore again before turn 1.',
    ],
  },
  heart: {
    id: 'heart',
    name: "Guard the Isle's Heart",
    difficulty: 0,
    summary: 'Keep Towns and Cities out of the Inner lands.',
    rules: [
      'After turn 1 you lose as soon as an Inner land holds a Town or City.',
      'Setup: all Towns are removed. Each Inner land gains 1 Explorer and 1 Presence from the Spirit of that board.',
      'Setup: each Spirit also draws 1 Minor and 1 Major Power.',
    ],
  },
  terror: {
    id: 'terror',
    name: 'Rituals of Terror',
    difficulty: 3,
    summary: 'Only the Ritual of Terror raises the Terror Level.',
    rules: [
      'Fear Cards do not raise the Terror Level and are not resolved in the Invader Phase.',
      'In a Fast or Slow Powers phase you may perform the Ritual in a land with Presence of every Spirit and 3 Dahan per player. Together, spend 3 Energy and destroy 3 Presence there.',
      'The Ritual raises the Terror Level, or wins the game the third time. Then resolve every earned Fear Card, and Push all Dahan from that land as evenly as possible.',
      'The Fear Deck holds every Fear Card. When it is empty, no more are earned.',
    ],
  },
  insurrection: {
    id: 'insurrection',
    name: 'Dahan Insurrection',
    difficulty: 4,
    summary: 'The Dahan rise up. Help them outnumber the Invaders.',
    rules: [
      'After an effect moves Dahan, each Dahan that moved deals 1 Damage in the land where it ended.',
      'After an effect destroys a City, 1 Town arrives in the nearest land with Dahan. For a destroyed Town, 1 Explorer arrives.',
      'You win at Terror Level II when Towns and Cities outnumber the Dahan in no land, and at Terror Level III when they do so in fewer lands than there are players.',
      'When the Fear Deck runs out, the Dahan strike in every land as after a Ravage. Meet the Terror Level III goal then, or lose.',
      'You lose when fewer than 2 Dahan per player are left.',
    ],
  },
};

export const SCENARIO_LIST = [SCENARIOS.blitz, SCENARIOS.heart, SCENARIOS.terror, SCENARIOS.insurrection];

export function readScenario(value: unknown): ScenarioId | null {
  return typeof value === 'string' && Object.hasOwn(SCENARIOS, value) ? value as ScenarioId : null;
}

/** The Inner land of each board in Guard the Isle's Heart, in board order. */
export function innerLands(boardIds: BoardId[]): string[] {
  const { placements } = getPrintedLayout(boardIds);
  return placements.map(({ boardId }, slot) => {
    if (boardIds.length <= 2) return `${boardId}-7`;
    const corner = boardIds.length === 3 || slot % 2 === 0;
    return `${boardId}-${corner ? rightCornerLand(boardId) : 8}`;
  });
}
