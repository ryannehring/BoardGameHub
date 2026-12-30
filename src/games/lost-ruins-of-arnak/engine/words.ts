import { listNames } from '../../../hub/words';
import { cardDef } from '../data/cards';
import { IDOL_REWARD, SITE_TILES } from '../data/board';
import type { Effect, ResBag, SiteState, TravelIcon } from '../types';
import { addBags, bagParts, describeBag, siteEffect, siteName } from './core';

/** "a plane", "2 boots", "a car and a ship". */
export function describeTravel(icons: readonly TravelIcon[]): string {
  return listNames([...new Set(icons)].map((icon) => {
    const n = icons.filter((i) => i === icon).length;
    return n === 1 ? `a ${icon}` : `${n} ${icon}s`;
  }));
}

function describeEffect(e: Effect): string {
  switch (e.k) {
    case 'draw': return `draw ${e.n} card${e.n === 1 ? '' : 's'}`;
    case 'exile': return 'exile a card';
    case 'useUp': return `use up a card${e.then.length ? ` to ${describeEffects(e.then)}` : ''}`;
    case 'pay': return `pay ${describeBag(e.r)} to ${describeEffects(e.then)}`;
    case 'payTravel': return `pay ${describeTravel(e.icons)} to ${describeEffects(e.then)}`;
    case 'choose': return e.options.map(describeEffects).join(' or ');
    case 'trade': return 'swap a tablet for an arrowhead or an arrowhead for a jewel';
    case 'refresh': return e.n === 1 ? 'make a used assistant ready again' : `make ${e.n} used assistants ready again`;
    case 'overcomeFree': return 'overcome a guardian without paying its price';
    case 'activate': return e.count === 2 ? 'get the rewards of 2 level-0 sites' : 'get the reward of a site';
    case 'gainCard': return `take an ${e.kind} for free`;
    case 'revealSite': return `get the reward of a hidden level-${e.level} site`;
    default: return '';
  }
}

/** What effects give, as the second half of a sentence: "draw 1 card and gain 1 coin". */
export function describeEffects(effects: readonly Effect[]): string {
  const bag = effects.reduce<ResBag>((sum, e) => (e.k === 'gain' ? addBags(sum, e.r) : sum), {});
  const gains = [...effects.filter((e) => e.k === 'fear').map(() => 'a Fear card'), ...bagParts(bag)];
  return listNames([
    ...effects.map(describeEffect).filter(Boolean),
    ...(gains.length ? [`gain ${listNames(gains)}`] : []),
  ]);
}

/** The choices of an assistant in one sentence: "Gain a coin or a plane for a way". */
export const either = (labels: readonly string[]): string =>
  labels.map((l, i) => (i ? `${l[0].toLowerCase()}${l.slice(1)}` : l)).join(' or ');

/** A card in the middle of a sentence. */
export function theCard(id: string): string {
  const def = cardDef(id);
  return def.kind === 'fear' ? 'a Fear card' : def.kind === 'item' || def.kind === 'artifact' ? `the ${def.name}` : def.name;
}

/** A site in the middle of a sentence. */
export const theSite = (site: SiteState): string =>
  site.level === 0 ? `the ${siteName(site)}` : `a level-${site.level} site`;

const sentence = (text: string): string => (text ? `${text[0].toUpperCase()}${text.slice(1)}.` : '');

/** What going to a site, or discovering it, brings. */
export function siteGives(site: SiteState): string {
  if (site.level === 0) return sentence(describeEffects(siteEffect(site)));
  if (site.tile) return SITE_TILES.find((t) => t.id === site.tile)?.text ?? '';
  const many = site.idols.length > 1;
  const now = site.idols[0] ? ` ${many ? 'The open one' : 'It'} also lets you ${describeEffects(IDOL_REWARD[site.idols[0]].effect)}.` : '';
  return `You take the idol${many ? 's' : ''} (3 points${many ? ' each' : ''}).${now} Then the site turns over, you get its reward, and a guardian wakes up.`;
}
