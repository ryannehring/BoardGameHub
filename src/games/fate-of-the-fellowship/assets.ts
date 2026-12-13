import type { CharacterId, SymbolType, TroopFaction } from './types';

export const FOTF_ASSETS = {
  hubCover: '/assets/hub/cover-fate-of-the-fellowship.webp',
  playmat: '/assets/fate-of-the-fellowship/bg-tabletop.webp',
  board: '/assets/fate-of-the-fellowship/board-middle-earth.webp',
  cardBack: '/assets/fate-of-the-fellowship/cards/card-back.webp',
  minis: {
    gondor: '/assets/fate-of-the-fellowship/pieces/troop-gondor.webp',
    rohan: '/assets/fate-of-the-fellowship/pieces/troop-rohan.webp',
    elf: '/assets/fate-of-the-fellowship/pieces/troop-elf.webp',
    dwarf: '/assets/fate-of-the-fellowship/pieces/troop-dwarf.webp',
    shadow: '/assets/fate-of-the-fellowship/pieces/shadow-troop.webp',
    nazgul: '/assets/fate-of-the-fellowship/pieces/nazgul.webp',
    eye: '/assets/fate-of-the-fellowship/pieces/eye-of-sauron.webp',
    oneRing: '/assets/fate-of-the-fellowship/pieces/one-ring.webp',
    haven: '/assets/fate-of-the-fellowship/pieces/haven-shield.webp',
    stronghold: '/assets/fate-of-the-fellowship/pieces/shadow-stronghold.webp',
    hopeStar: '/assets/fate-of-the-fellowship/pieces/hope-star.webp',
    baradDur: '/assets/fate-of-the-fellowship/pieces/barad-dur.webp',
  },
  tokens: {
    friendship: '/assets/fate-of-the-fellowship/pieces/token-friendship.webp',
    valor: '/assets/fate-of-the-fellowship/pieces/token-valor.webp',
    cloak: '/assets/fate-of-the-fellowship/pieces/token-cloak.webp',
    ring: '/assets/fate-of-the-fellowship/pieces/token-ring.webp',
  } as Record<SymbolType, string>,
  portraits: {
    'frodo-sam': '/assets/fate-of-the-fellowship/heroes/frodo-sam.webp',
    gandalf: '/assets/fate-of-the-fellowship/heroes/gandalf.webp',
    aragorn: '/assets/fate-of-the-fellowship/heroes/aragorn.webp',
    legolas: '/assets/fate-of-the-fellowship/heroes/legolas.webp',
    gimli: '/assets/fate-of-the-fellowship/heroes/gimli.webp',
    boromir: '/assets/fate-of-the-fellowship/heroes/boromir.webp',
    'merry-pippin': '/assets/fate-of-the-fellowship/heroes/merry-pippin.webp',
    arwen: '/assets/fate-of-the-fellowship/heroes/arwen.webp',
    faramir: '/assets/fate-of-the-fellowship/heroes/faramir.webp',
    galadriel: '/assets/fate-of-the-fellowship/heroes/galadriel.webp',
    eomer: '/assets/fate-of-the-fellowship/heroes/eomer.webp',
    eowyn: '/assets/fate-of-the-fellowship/heroes/eowyn.webp',
    elrond: '/assets/fate-of-the-fellowship/heroes/elrond.webp',
  } as Record<CharacterId, string>,
} as const;

export function getFactionMiniAsset(faction: TroopFaction): string {
  return FOTF_ASSETS.minis[faction];
}
