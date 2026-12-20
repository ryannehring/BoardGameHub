import type { CharacterTeam } from './types';

export const BOTC_ASSETS = {
  cover: '/assets/hub/cover-blood-on-the-clocktower.webp',
  bgTabletop: '/assets/blood-on-the-clocktower/bg-tabletop.webp',
  townSquareBoard: '/assets/blood-on-the-clocktower/town-square-board.webp',
  tokens: {
    townsfolk: '/assets/blood-on-the-clocktower/tokens/token-townsfolk.webp',
    outsider: '/assets/blood-on-the-clocktower/tokens/token-outsider.webp',
    minion: '/assets/blood-on-the-clocktower/tokens/token-minion.webp',
    demon: '/assets/blood-on-the-clocktower/tokens/token-demon.webp',
    traveller: '/assets/blood-on-the-clocktower/tokens/token-traveller.webp',
    shroud: '/assets/blood-on-the-clocktower/tokens/token-shroud.webp',
    ghostVote: '/assets/blood-on-the-clocktower/tokens/token-ghost-vote.webp',
    gallows: '/assets/blood-on-the-clocktower/tokens/token-gallows.webp',
    storyteller: '/assets/blood-on-the-clocktower/tokens/token-storyteller.webp',
  },
} as const;

export function getTeamTokenAsset(team: CharacterTeam): string {
  return BOTC_ASSETS.tokens[team];
}
