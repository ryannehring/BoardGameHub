import type { InvaderCard, PrussiaLevel } from './types';

// Printed adversary panel. The three Fear piles correspond to the Terror levels.
export const PRUSSIA = [
  { difficulty: 1, fear: [3, 3, 3], stageOne: 3, stageTwo: 4, rule: 'Land Rush adds a Town on each settled board when an Escalation symbol appears.' },
  { difficulty: 2, fear: [3, 3, 3], stageOne: 3, stageTwo: 4, rule: 'Each board starts with an extra Town in land 3.' },
  { difficulty: 4, fear: [3, 3, 3], stageOne: 3, stageTwo: 4, rule: 'A Stage III card arrives before Stage II.' },
  { difficulty: 6, fear: [3, 4, 3], stageOne: 2, stageTwo: 4, rule: 'Only two Stage I cards remain.' },
  { difficulty: 7, fear: [4, 4, 3], stageOne: 2, stageTwo: 3, rule: 'Only three Stage II cards remain.' },
  { difficulty: 9, fear: [4, 4, 3], stageOne: 1, stageTwo: 3, rule: 'Only one Stage I card remains.' },
  { difficulty: 10, fear: [4, 4, 4], stageOne: 0, stageTwo: 3, rule: 'The game opens with a Stage III Explore.' },
] as const;

export function readPrussiaLevel(value: unknown): PrussiaLevel | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < PRUSSIA.length
    ? value as PrussiaLevel
    : null;
}

export function prussiaInvaderDeck(deck: InvaderCard[], level: PrussiaLevel | null): InvaderCard[] {
  if (level === null || level < 2) return deck;
  const rules = PRUSSIA[level];
  const early = deck.filter(card => card.stage === 1).slice(PRUSSIA[0].stageOne - rules.stageOne);
  const middle = deck.filter(card => card.stage === 2).slice(PRUSSIA[0].stageTwo - rules.stageTwo);
  const late = deck.filter(card => card.stage === 3);
  const firstStageThree = late.pop()!;
  return [...early, firstStageThree, ...middle, ...late];
}
