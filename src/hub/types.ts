import type React from 'react';

export interface GameAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

export type GameGenreGroup = 'euro' | 'deckbuilder' | 'tactical' | 'coop' | 'party';

export interface GameModule {
  /** URL & LAN room identifier, e.g. "spirit-island", "tag-team", "toy-battle" */
  id: string;
  name: string;
  shortBadge: string;
  category: string;
  /** Optional grouping for Home Screen filter tabs */
  genreGroup?: GameGenreGroup;
  /** Optional local WebP artwork banner displayed on the Home Screen shelf */
  coverImage?: string;
  /** Concise note on how the game is built (engine/art/shared hub usage) */
  architectureSummary?: string;
  playersLabel: string;
  description: string;
  features: string[];
  ctaLabel: string;
  turnLabel: 'Turn' | 'Round' | 'Race' | 'Day';
  playersSeparator: string;
  maxPlayers: number;
  /** How the game is best held on a phone. Defaults to 'portrait'; 'landscape' asks players to turn the phone. */
  phoneOrientation?: 'landscape' | 'portrait';
  titleColor: string;
  badgeBg: string;
  badgeColor: string;
  cardBorder: string;
  cardGradient: string;
  ctaClass: 'btn-primary' | 'btn-accent' | 'btn-success';
  icon: React.ComponentType<{ size?: number }>;
  Component: React.ComponentType<GameAppProps>;
}
