import { sanitizeRoomCode } from './lanSync';

export type JackboxViewMode = 'screen' | 'phone' | 'storyteller';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Generate a memorable 4-letter Jackbox-style room code (omitting I/O). */
export function generateShortRoomCode(): string {
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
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
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

/**
 * Builds a shareable URL that phones on the same Wi-Fi can open directly.
 * If the TV host opened http://localhost:5173, swaps localhost for the detected
 * LAN IPv4 address (or user-selected override).
 */
export function buildJackboxJoinUrl(options: {
  gameType: string;
  roomId: string;
  view?: JackboxViewMode;
  lanHostOverride?: string | null;
}): string {
  const { gameType, roomId, view = 'phone', lanHostOverride } = options;
  const code = sanitizeRoomCode(roomId);
  try {
    const url = new URL(window.location.origin + window.location.pathname);
    if (lanHostOverride && lanHostOverride.trim()) {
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
    url.searchParams.set('view', view);
    return url.toString();
  } catch {
    return `/?game=${encodeURIComponent(gameType)}&room=${encodeURIComponent(code)}&view=${view}`;
  }
}
