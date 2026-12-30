import { LOCATION_IDS } from './data';
import type { BoardShot, FateGameState, StoryNews } from './types';

const KEPT = 8;

function boardNow(state: FateGameState): BoardShot {
  const places = LOCATION_IDS.map((id) => state.locations[id]);
  return {
    friends: places.map((p) => p.friendlyTroops),
    enemies: places.map((p) => p.shadowTroops),
    places: places.map((p) => (p.hasHaven ? 'h' : p.hasShadowStronghold ? 's' : '.')).join(''),
    heroes: Object.fromEntries(state.activeCharacterOrder.map((id) => [id, state.characters[id].location])),
    nazgul: [...state.nazgulRegions],
    eye: state.eyeRegion,
    hope: state.hope,
    threatStep: state.threatStep,
    shadowLeft: state.shadowCardsRemainingToDraw,
    objectives: state.objectives.map((o) => ({ ...o })),
  };
}

/** Writes down a big moment, with the map as it is right after it. */
export function note(state: FateGameState, news: StoryNews): void {
  const story = state.story ?? [];
  state.story = [...story, { ...news, id: (story.at(-1)?.id ?? 0) + 1, after: boardNow(state) }].slice(-KEPT);
}

/** The game with the map, Hope and the Threat of that moment. Hands and turns stay as they are. */
export function withBoard(state: FateGameState, shot: BoardShot): FateGameState {
  const locations = { ...state.locations };
  LOCATION_IDS.forEach((id, i) => {
    locations[id] = {
      ...locations[id], friendlyTroops: shot.friends[i], shadowTroops: shot.enemies[i],
      hasHaven: shot.places[i] === 'h', hasShadowStronghold: shot.places[i] === 's',
    };
  });
  const characters = { ...state.characters };
  for (const id of state.activeCharacterOrder) characters[id] = { ...characters[id], location: shot.heroes[id] ?? characters[id].location };
  return {
    ...state, locations, characters, nazgulRegions: shot.nazgul, eyeRegion: shot.eye, hope: shot.hope,
    threatStep: shot.threatStep, shadowCardsRemainingToDraw: shot.shadowLeft,
    ...(shot.objectives && { objectives: shot.objectives.map((o) => ({ ...o })) }),
  };
}
