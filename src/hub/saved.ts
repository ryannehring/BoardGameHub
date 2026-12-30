/** Small things this device remembers between visits. */
export function readSaved(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSaved(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private browsing: the choice lasts until the page closes.
  }
}

/*
 * A match on this device is known by its seed, but a seed can be dealt again. So every match gets a number as well,
 * and a match that is kept keeps its number.
 */
const DEALS = 'bgh.deals';
let deal = 0;
export const thisDeal = () => deal;
export function dealAnew() {
  deal = Number(readSaved(DEALS) ?? 0) + 1;
  writeSaved(DEALS, String(deal));
}
export function dealAgain(kept = 0) {
  deal = kept;
}

/** The name this device last played under, so nobody types it again for the next game. */
export const savedPlayerName = () => readSaved('bgh.playerName') ?? '';
export const savePlayerName = (name: string) => {
  if (name.trim()) writeSaved('bgh.playerName', name.trim());
};
