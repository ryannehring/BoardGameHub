import { Anchor, Building2, Compass, Crown, Users } from 'lucide-react';
import type { HotkeySpec } from '../../hub/CombatCutsceneShell';
import type { Place } from './components/PrActions';

export const PR_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '8'], label: 'Open a role card' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['P'], label: 'Look at the board while a pop-up is open' },
  { keys: ['C'], label: 'Pop-ups on or off' },
  { keys: ['Esc'], label: 'Close' },
  { keys: ['?'], label: 'This list' },
];

/** A phone shows one part of the table at a time. */
export type PrPhoneTab = 'roles' | 'market' | 'port' | 'island' | 'players';

export const PR_PHONE_TABS = [
  ['roles', 'Roles', Crown],
  ['market', 'Build', Building2],
  ['port', 'Port', Anchor],
  ['island', 'Island', Compass],
  ['players', 'Players', Users],
] as const satisfies readonly (readonly [PrPhoneTab, string, unknown])[];

/** On which page of the phone something has to be done. */
export const TAB_OF: Record<Place, PrPhoneTab> = { roles: 'roles', market: 'market', port: 'port', fields: 'island', estate: 'island' };

/** Each line stays long enough to be read. */
export const SETUP_LINE_MS = 1100;
const lines = (all: readonly (readonly [string, string])[]) => all.map(([id, label], i) => ({ id, label, delayMs: i * SETUP_LINE_MS }));
const ROLES = ['roles', 'The role cards are on the table'] as const;
const REST = [['estate', 'Everybody starts with a field'], ['port', 'The ships come into the port'], ['market', 'The buildings are on offer']] as const;
export const SETUP_WAVES = lines([...REST, ROLES]);
/** The role cards are all that a phone shows at first, so nobody has to look at an empty page. */
export const PHONE_SETUP_WAVES = lines([ROLES, ...REST]);
