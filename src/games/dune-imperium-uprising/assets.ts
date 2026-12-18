import type { LeaderId } from './types';

export type CardArtKey =
  | 'ornithopter'
  | 'sardaukar'
  | 'fremen'
  | 'heighliner'
  | 'bene-gesserit'
  | 'harvester'
  | 'landsraad'
  | 'spy-bazaar'
  | 'shield-wall-breach'
  | 'sietch-cavern'
  | 'signet-ring'
  | 'desert-battle'
  | 'research-dome'
  | 'choam-vault'
  | 'worm-rider'
  | 'deep-desert';

export const DIU_ASSETS = {
  hubCover: '/assets/hub/cover-dune-imperium-uprising.webp',
  tabletopBg: '/assets/dune-imperium-uprising/bg-tabletop.webp',
  boardArrakis: '/assets/dune-imperium-uprising/board-arrakis.webp',
} as const;

export const DIU_TOKEN_ASSETS = {
  sandworm: '/assets/dune-imperium-uprising/tokens/token-sandworm.webp',
  agent: '/assets/dune-imperium-uprising/tokens/token-agent.webp',
  spy: '/assets/dune-imperium-uprising/tokens/token-spy.webp',
  troop: '/assets/dune-imperium-uprising/tokens/token-troop.webp',
  spice: '/assets/dune-imperium-uprising/tokens/token-spice.webp',
  water: '/assets/dune-imperium-uprising/tokens/token-water.webp',
  solari: '/assets/dune-imperium-uprising/tokens/token-solari.webp',
  makerHooks: '/assets/dune-imperium-uprising/tokens/token-maker-hooks.webp',
} as const;

export const DIU_LEADER_ASSETS: Record<LeaderId, string> = {
  'muad-dib': '/assets/dune-imperium-uprising/leaders/leader-muad-dib.webp',
  'feyd-rautha': '/assets/dune-imperium-uprising/leaders/leader-feyd-rautha.webp',
  'lady-jessica': '/assets/dune-imperium-uprising/leaders/leader-lady-jessica.webp',
  'shaddam-iv': '/assets/dune-imperium-uprising/leaders/leader-shaddam-iv.webp',
  'princess-irulan': '/assets/dune-imperium-uprising/leaders/leader-princess-irulan.webp',
  'staban-tuek': '/assets/dune-imperium-uprising/leaders/leader-staban-tuek.webp',
  'gurney-halleck': '/assets/dune-imperium-uprising/leaders/leader-gurney-halleck.webp',
  'margot-fenring': '/assets/dune-imperium-uprising/leaders/leader-margot-fenring.webp',
};

export const DIU_CARD_ASSETS: Record<CardArtKey, string> = {
  ornithopter: '/assets/dune-imperium-uprising/cards/card-ornithopter.webp',
  sardaukar: '/assets/dune-imperium-uprising/cards/card-sardaukar.webp',
  fremen: '/assets/dune-imperium-uprising/cards/card-fremen.webp',
  heighliner: '/assets/dune-imperium-uprising/cards/card-heighliner.webp',
  'bene-gesserit': '/assets/dune-imperium-uprising/cards/card-bene-gesserit.webp',
  harvester: '/assets/dune-imperium-uprising/cards/card-harvester.webp',
  landsraad: '/assets/dune-imperium-uprising/cards/card-landsraad.webp',
  'spy-bazaar': '/assets/dune-imperium-uprising/cards/card-spy-bazaar.webp',
  'shield-wall-breach': '/assets/dune-imperium-uprising/cards/card-shield-wall-breach.webp',
  'sietch-cavern': '/assets/dune-imperium-uprising/cards/card-sietch-cavern.webp',
  'signet-ring': '/assets/dune-imperium-uprising/cards/card-signet-ring.webp',
  'desert-battle': '/assets/dune-imperium-uprising/cards/card-desert-battle.webp',
  'research-dome': '/assets/dune-imperium-uprising/cards/card-research-dome.webp',
  'choam-vault': '/assets/dune-imperium-uprising/cards/card-choam-vault.webp',
  'worm-rider': '/assets/dune-imperium-uprising/cards/card-worm-rider.webp',
  'deep-desert': '/assets/dune-imperium-uprising/cards/card-deep-desert.webp',
};
