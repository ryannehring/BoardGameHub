import type React from 'react';

export interface GameAppProps {
  initialRoomCode: string | null;
  onBackHome: () => void;
}

export interface GameModule {
  /** URL & LAN room identifier, e.g. "spirit-island", "tag-team", "toy-battle" */
  id: string;
  name: string;
  shortBadge: string;
  category: string;
  playersLabel: string;
  description: string;
  features: string[];
  ctaLabel: string;
  turnLabel: 'Turn' | 'Round';
  playersSeparator: string;
  maxPlayers: number;
  titleColor: string;
  badgeBg: string;
  badgeColor: string;
  cardBorder: string;
  cardGradient: string;
  ctaClass: 'btn-primary' | 'btn-accent' | 'btn-success';
  icon: React.ComponentType<{ size?: number }>;
  Component: React.ComponentType<GameAppProps>;
}
