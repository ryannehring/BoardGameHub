import { LOCATIONS } from './data';
import type { LocationId, TroopFaction } from './types';

/** One figure on the map. The engine only counts them, but on the screen each has to walk to its new place. */
export interface Figure { id: string; at: LocationId; look: TroopFaction | 'shadow' }

const way = (a: LocationId, b: LocationId) => Math.hypot(LOCATIONS[a].x - LOCATIONS[b].x, LOCATIONS[a].y - LOCATIONS[b].y);

/**
 * Which figure stands where now. Whoever is missing at one place and new at another is the same figure and walks
 * there, from the nearest place first. The others have fallen, or are new.
 */
export function moveFigures(before: readonly Figure[], counts: Readonly<Partial<Record<LocationId, number>>>, name: string, lookAt: (place: LocationId) => Figure['look']): Figure[] {
  const missing = new Map((Object.entries(counts) as [LocationId, number][]).filter(([, n]) => n > 0));
  const stay: Figure[] = [];
  const loose: Figure[] = [];
  for (const figure of before) {
    const wanted = missing.get(figure.at) ?? 0;
    if (wanted > 0) {
      stay.push(figure);
      missing.set(figure.at, wanted - 1);
    } else loose.push(figure);
  }
  let last = before.reduce((n, f) => Math.max(n, Number(f.id.slice(name.length))), 0);
  for (const [place, wanted] of missing) {
    for (let i = 0; i < wanted; i++) {
      loose.sort((a, b) => way(a.at, place) - way(b.at, place));
      const walks = loose.shift();
      stay.push(walks ? { ...walks, at: place } : { id: `${name}${++last}`, at: place, look: lookAt(place) });
    }
  }
  return stay;
}
