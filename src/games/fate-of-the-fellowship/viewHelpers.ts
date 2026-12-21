import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import { generateRoomCode } from '../../hub/lanNetwork';
import { FOTF_ASSETS } from './assets';
import { getPresetFellowship } from './data';
import type {
  BattleDieFace,
  CharacterId,
  FateAction,
  GameMode,
  SearchDieFace,
} from './types';

export const BATTLE_DIE_IMAGES: Record<BattleDieFace, string> = {
  rout: FOTF_ASSETS.tokens.valor,
  exchange: FOTF_ASSETS.minis.shadow,
  overrun: FOTF_ASSETS.minis.stronghold,
  nazgul: FOTF_ASSETS.minis.nazgul,
};

export const SEARCH_DIE_IMAGES: Record<SearchDieFace, string> = {
  slip: FOTF_ASSETS.tokens.cloak,
  weary: FOTF_ASSETS.minis.oneRing,
  exposed: FOTF_ASSETS.minis.eye,
  recall: FOTF_ASSETS.minis.nazgul,
};

export const HOTKEYS: HotkeySpec[] = [
  { keys: ['1–9'], label: 'Select hand card / switch hero / trigger quick action' },
  { keys: ['Arrows', 'Tab'], label: 'Cycle legal board locations (golden focus ring)' },
  { keys: ['Enter'], label: 'Confirm focused location / advance phase / continue cutscene' },
  { keys: ['Esc'], label: 'Cancel targeting → Close modal/inspector → Return from Peek Board' },
  { keys: ['P'], label: 'Peek Board during Battle, Search, or Event cutscenes' },
  { keys: ['H'], label: 'Toggle bottom Hand & Tokens dock' },
  { keys: ['L'], label: 'Toggle Chronicle log drawer' },
  { keys: ['G'], label: 'Open Rules, Heroes & Objectives Guide' },
  { keys: ['I'], label: 'Inspect focused Middle-earth location' },
  { keys: ['+', '-', '0'], label: 'Zoom map in / out / reset camera' },
  { keys: ['?'], label: 'Toggle Keyboard Hotkeys guide' },
];

export type TargetingMode =
  | null
  | { kind: 'travel' }
  | { kind: 'ability'; characterId: CharacterId }
  | { kind: 'event'; playerIndex: number; cardUid: string; eventId: NonNullable<FateAction extends never ? never : string> };

export interface SetupSeatDraft {
  name: string;
  isAi: boolean;
  characterIds: CharacterId[];
}

export function makeDefaultSeats(mode: GameMode, playerCount: number): SetupSeatDraft[] {
  const count = mode === 'solo' ? 1 : Math.max(2, Math.min(4, playerCount));
  const preset = getPresetFellowship(count);
  return preset.map((cids, idx) => ({
    name: idx === 0 ? 'Ring-bearer' : `Companion ${idx + 1}`,
    isAi: mode === 'coop' && idx > 0,
    characterIds: [...cids],
  }));
}

// A fresh code per room, so two groups never collide on the same room.
export function randomRoomCode(): string {
  return generateRoomCode('FOTF');
}
