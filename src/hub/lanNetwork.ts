import { cryptoFloat } from './random';
import { sanitizeRoomCode } from './lanSync';
import { getPublicUrl } from './publicUrl';

export type JackboxViewMode = 'screen' | 'phone' | 'storyteller';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generate a memorable 4-letter Jackbox-style room code (omitting I/O). */
export function generateShortRoomCode(): string {
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += CODE_ALPHABET[Math.floor(cryptoFloat() * CODE_ALPHABET.length)];
  }
  return out;
}

/** Prefixed alphanumeric room code, e.g. generateRoomCode('WW') → 'WWK7P2'. */
export function generateRoomCode(prefix = '', length = 4): string {
  let out = prefix;
  for (let i = 0; i < length; i++) {
    out += ROOM_CODE_ALPHABET[Math.floor(cryptoFloat() * ROOM_CODE_ALPHABET.length)];
  }
  return out;
}

/** Prefixed numeric room code, e.g. generateNumericRoomCode('HEG', 100, 900) → 'HEG437'. */
export function generateNumericRoomCode(prefix: string, min: number, span: number): string {
  return `${prefix}${min + Math.floor(cryptoFloat() * span)}`;
}

export function getViewModeFromUrl(): JackboxViewMode | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('view')?.trim().toLowerCase();
    if (raw === 'screen' || raw === 'phone' || raw === 'storyteller') return raw;
    return null;
  } catch {
    return null;
  }
}

export function setViewModeParam(view: JackboxViewMode | null): void {
  try {
    const url = new URL(window.location.href);
    if (view) url.searchParams.set('view', view);
    else url.searchParams.delete('view');
    window.history.replaceState({}, '', url.toString());
  } catch {
    // ignore
  }
}

export async function fetchLanAddresses(): Promise<string[]> {
  try {
    const res = await fetch('/api/network-info', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { addresses?: unknown };
    if (!Array.isArray(data.addresses)) return [];
    return data.addresses.filter((a): a is string => typeof a === 'string' && a.length > 0);
  } catch {
    return [];
  }
}

export function isLoopbackHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
}

/** Share only the routing parameters. Never propagate credentials or a fragment. */
export function buildRoomInviteUrl(source = window.location.href): string {
  const current = new URL(source, window.location.href);
  const url = new URL(getPublicUrl() ?? current.origin);
  url.pathname = current.pathname;
  for (const key of ['game', 'room', 'view']) {
    const value = current.searchParams.get(key);
    if (value) url.searchParams.set(key, value);
  }
  return url.href;
}

/** The public origin takes precedence over the TV's local Wi-Fi selection. */
export function buildJackboxJoinUrl(options: {
  gameType: string;
  roomId: string;
  /** null leaves the view out of the link, so each device picks its own layout. */
  view?: JackboxViewMode | null;
  lanHostOverride?: string | null;
}): string {
  const { gameType, roomId, view = 'phone', lanHostOverride } = options;
  const code = sanitizeRoomCode(roomId);
  try {
    const publicUrl = getPublicUrl();
    const url = new URL(publicUrl ?? window.location.origin);
    url.pathname = window.location.pathname;
    if (!publicUrl && lanHostOverride?.trim()) {
      const cleaned = lanHostOverride.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
      if (cleaned.includes(':')) {
        const [hostPart, portPart] = cleaned.split(':');
        url.hostname = hostPart;
        if (portPart) url.port = portPart;
      } else {
        url.hostname = cleaned;
      }
    }
    url.searchParams.set('game', gameType);
    url.searchParams.set('room', code);
    if (view) url.searchParams.set('view', view);
    else url.searchParams.delete('view');
    return url.toString();
  } catch {
    return `/?game=${encodeURIComponent(gameType)}&room=${encodeURIComponent(code)}${view ? `&view=${view}` : ''}`;
  }
}
