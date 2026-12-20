import { PRUSSIA, prussiaInvaderDeck, readPrussiaLevel } from './prussia';
import type { AdversaryChoice, GameState, InvaderCard, PrussiaLevel } from './types';

export type AdversaryId = 'prussia' | AdversaryChoice['id'];

export interface AdversaryLevelRules {
  difficulty: number;
  fear: readonly [number, number, number]; // Fear Cards in each Terror Level
  rule: string;
}

export interface AdversaryDef {
  id: AdversaryId;
  name: string;
  shortName: string;
  escalation: string;
  loss?: string;
  levels: readonly AdversaryLevelRules[];
}

/** Every Adversary this table knows. Level rules add up: level 3 also uses levels 1 and 2. */
export const ADVERSARIES: Record<AdversaryId, AdversaryDef> = {
  prussia: {
    id: 'prussia',
    name: 'Brandenburg-Prussia',
    shortName: 'Prussia',
    escalation: 'Land Rush: on each board with a Town or City, add a Town to a land without a Town.',
    levels: PRUSSIA.map(({ difficulty, fear, rule }) => ({ difficulty, fear, rule })),
  },
  england: {
    id: 'england',
    name: 'England',
    shortName: 'England',
    escalation: 'Building Boom: on each board with a Town or City, Build in the land with the most Towns and Cities.',
    loss: 'You lose if any land ever holds 7 or more Towns and Cities.',
    levels: [
      { difficulty: 1, fear: [3, 3, 3], rule: 'Stage II Escalation symbols cause an extra Build on every settled board.' },
      { difficulty: 3, fear: [3, 4, 3], rule: 'Invaders also Build in empty lands next to at least 2 Towns or Cities.' },
      { difficulty: 4, fear: [4, 4, 3], rule: 'Each board starts with an extra City in land 1 and an extra Town in land 2.' },
      { difficulty: 6, fear: [4, 5, 4], rule: 'After a card Ravages, it Builds once more at the start of the next Invader Phase. This ends when a Stage II card would do so.' },
      { difficulty: 7, fear: [4, 5, 5], rule: 'That extra Build lasts all game.' },
      { difficulty: 9, fear: [4, 5, 5], rule: 'Towns and Cities have +1 Health.' },
      { difficulty: 11, fear: [4, 5, 4], rule: 'Each Fear Card costs 1 more Fear per player. The extra Build happens twice when no Fear Card was resolved that Invader Phase.' },
    ],
  },
  sweden: {
    id: 'sweden',
    name: 'Sweden',
    shortName: 'Sweden',
    escalation: 'Swayed by the Invaders: in each land just Explored with at least as many Invaders as Dahan, 1 Dahan is replaced by a Town.',
    levels: [
      { difficulty: 1, fear: [3, 3, 3], rule: 'Stage II Escalation symbols turn Dahan into Towns where Invaders match their number.' },
      { difficulty: 2, fear: [3, 3, 3], rule: 'A Ravage that deals 6 or more Damage to the land adds 1 extra Blight.' },
      { difficulty: 3, fear: [3, 4, 3], rule: 'Each board starts with an extra City in land 4. The Blight there moves to land 5.' },
      { difficulty: 5, fear: [3, 4, 3], rule: 'Towns deal 3 Damage and Cities deal 5.' },
      { difficulty: 6, fear: [3, 4, 4], rule: 'The next Invader Card is discarded at setup. Each board gains a Town in the matching land with the fewest Invaders.' },
      { difficulty: 7, fear: [4, 4, 4], rule: 'When a Ravage adds Blight, a Town appears in an adjacent land without a Town or City.' },
      { difficulty: 8, fear: [4, 4, 5], rule: 'Each board starts with an extra Town and Blight in land 8.' },
    ],
  },
};

export const ADVERSARY_LIST = [ADVERSARIES.prussia, ADVERSARIES.england, ADVERSARIES.sweden];

export interface AdversaryInPlay {
  def: AdversaryDef;
  level: PrussiaLevel;
}

type HasAdversary = Pick<GameState, 'prussiaLevel' | 'adversary'>;

export function readAdversary(value: unknown): AdversaryChoice | null {
  const choice = value as Partial<AdversaryChoice> | null | undefined;
  const level = readPrussiaLevel(choice?.level);
  return level !== null && (choice?.id === 'england' || choice?.id === 'sweden') ? { id: choice.id, level } : null;
}

/** The Adversary in play. Saves and rooms from before England only carry `prussiaLevel`. */
export function adversaryInPlay(state: HasAdversary): AdversaryInPlay | null {
  if (state.adversary) return { def: ADVERSARIES[state.adversary.id], level: state.adversary.level };
  return state.prussiaLevel != null ? { def: ADVERSARIES.prussia, level: state.prussiaLevel } : null;
}

export function facing(state: HasAdversary, id: AdversaryId, minLevel = 0): boolean {
  const foe = adversaryInPlay(state);
  return foe !== null && foe.def.id === id && foe.level >= minLevel;
}

export function fearDeckSizes(state: HasAdversary): readonly [number, number, number] {
  const foe = adversaryInPlay(state);
  return foe ? foe.def.levels[foe.level].fear : [3, 3, 3];
}

export function adversaryInvaderDeck(deck: InvaderCard[], state: HasAdversary): InvaderCard[] {
  return state.adversary ? deck : prussiaInvaderDeck(deck, state.prussiaLevel ?? null);
}
