import type { Badge, DieFace, LeaderId, Side, TerrainKind, UnitKind } from './hothEngine';

const BASE = '/assets/hoth';

export const HOTH_TABLE_IMG = `${BASE}/bg-tabletop.webp`;
export const HOTH_COVER_IMG = '/assets/hub/cover_hoth.webp';
export const HOTH_CARD_BACK_IMG = `${BASE}/cards/card-back-command.webp`;
export const HOTH_MEDAL_IMG = `${BASE}/token_medal.webp`;
export const HOTH_REF_TERRAIN_IMG = `${BASE}/ref_terrain.webp`;
export const HOTH_REF_UNITS_IMG = `${BASE}/ref_units.webp`;

/** How many figures the pictures of a unit go up to. */
const MOST_FIGURES: Record<UnitKind, number> = { atat: 1, artillery: 1, probe: 2, echo: 4, speeder: 4, snowtrooper: 4 };

/** The unit as it stands on the table, with this many figures left. */
export const getHothUnitMiniImage = (kind: UnitKind, figures: number): string =>
  `${BASE}/units/${kind}_${Math.max(1, Math.min(MOST_FIGURES[kind], Math.round(figures)))}.webp`;

export const getHothCardImage = (side: Side, cardId: string): string =>
  `${BASE}/cards/${side === 'rebel' ? 'reb' : 'imp'}_${cardId}.webp`;

export const HOTH_TERRAIN_IMG: Partial<Record<TerrainKind, string>> = {
  crevasse: `${BASE}/terrain_crevasse.webp`,
  serac: `${BASE}/terrain_serac.webp`,
  rocks: `${BASE}/terrain_rocks.webp`,
  trench: `${BASE}/terrain_trench.webp`,
  ridge: `${BASE}/terrain_ridge.webp`,
  wreckage: `${BASE}/terrain_wreckage.webp`,
  building: `${BASE}/terrain_building.webp`,
};

export const HOTH_STRUCT_IMG: Record<'ion' | 'shield', string> = {
  ion: `${BASE}/struct_ion.webp`,
  shield: `${BASE}/struct_shield.webp`,
};

export const HOTH_EMBLEM_IMG: Record<Side, string> = {
  rebel: `${BASE}/emblem_rebel.webp`,
  empire: `${BASE}/emblem_empire.webp`,
};

export const HOTH_BADGE_IMG: Record<Badge, string> = {
  scout: `${BASE}/badge_scout.webp`,
  elite: `${BASE}/badge_elite.webp`,
  shock: `${BASE}/badge_shock.webp`,
  eweb: `${BASE}/badge_eweb.webp`,
};

export const HOTH_DIE_FACE_IMG: Record<DieFace, string> = {
  infantry: `${BASE}/die_infantry.webp`,
  vehicle: `${BASE}/die_heavy.webp`,
  blast: `${BASE}/die_star.webp`,
  retreat: `${BASE}/die_retreat.webp`,
  miss: `${BASE}/die_miss.webp`,
};

let held: HTMLImageElement[] = [];

/** The dice and the units a fight can leave, loaded before the first one: a scene must not wait for its pictures. */
export function loadFightPictures(): void {
  if (held.length) return;
  const units = (Object.keys(MOST_FIGURES) as UnitKind[]).flatMap((kind) => Array.from({ length: MOST_FIGURES[kind] }, (_, i) => getHothUnitMiniImage(kind, i + 1)));
  held = [...Object.values(HOTH_DIE_FACE_IMG), ...units].map((src) => Object.assign(new Image(), { src }));
}

const missing = new Set<HTMLImageElement | SVGImageElement>();

/** Pictures that did not arrive because the phone had no connection: the browser never asks for them again by itself. */
export function askAgainForPictures(): () => void {
  const note = ({ target }: Event) => {
    if (target instanceof HTMLImageElement || target instanceof SVGImageElement) missing.add(target);
  };
  const again = () => {
    const pictures = [...missing];
    missing.clear();
    for (const picture of pictures) {
      const name = picture instanceof SVGImageElement ? 'href' : 'src';
      picture.setAttribute(name, picture.getAttribute(name) ?? '');
    }
  };
  again();
  document.addEventListener('error', note, true);
  window.addEventListener('online', again);
  return () => {
    document.removeEventListener('error', note, true);
    window.removeEventListener('online', again);
  };
}

export const HOTH_LEADER_IMG: Record<LeaderId, string> = {
  leia: `${BASE}/leaders/leia.webp`,
  luke: `${BASE}/leaders/luke.webp`,
  han: `${BASE}/leaders/han.webp`,
  piett: `${BASE}/leaders/piett.webp`,
  vader: `${BASE}/leaders/vader.webp`,
  veers: `${BASE}/leaders/veers.webp`,
};

const INSIDE = 'A unit that goes in stops there and does not fire in this turn. It blocks the view. Attackers roll 1 die fewer, vehicles 2 dice fewer.';

/** What the ground does, for somebody who taps a hex. */
export const TERRAIN_WORDS: Record<TerrainKind, { name: string; text: string }> = {
  open: { name: 'Open snow', text: 'No cover here, and nothing in the way.' },
  ridge: { name: 'Ice ridge', text: 'It blocks the view. Whoever fires up at a unit on it rolls 1 die fewer. Too steep for an AT-AT.' },
  rocks: { name: 'Rocks', text: INSIDE },
  crevasse: { name: 'Crevasse', text: 'Only Snowspeeders can cross it. Everybody can fire across it.' },
  serac: { name: 'Ice tower', text: 'Nobody can go in, and nobody can see past it.' },
  trench: { name: 'Trench', text: 'Attackers roll 1 die fewer against infantry in here, and the infantry ignores 1 purple arrow.' },
  building: { name: 'Building', text: `${INSIDE} An AT-AT or Snowspeeders in it roll 2 dice fewer, too.` },
  wreckage: { name: 'Wreckage', text: `${INSIDE} An AT-AT or Snowspeeders in it roll 2 dice fewer, too.` },
};

/** What a badge on a unit means. */
export const BADGE_WORDS: Record<Badge, { name: string; text: string }> = {
  shock: { name: 'Assault', text: 'When it fires at a unit next to it and clears the hex, it may move in and fire once more. Once per turn.' },
  eweb: { name: 'E-Web', text: 'If it did not move, dice that missed are rolled a second time.' },
  scout: { name: 'Scout', text: 'While it stands on a ridge and sees a target, your other units roll 1 more die against that target.' },
  elite: { name: 'Elite', text: 'Elite Troopers walk 2 hexes and still fire. An Elite Snowspeeder unit starts with 4 figures.' },
};
