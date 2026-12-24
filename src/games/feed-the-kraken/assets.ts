export const FTK_ASSETS = {
  cover: '/assets/hub/cover-feed-the-kraken.webp',
  playmat: '/assets/feed-the-kraken/bg-tabletop.webp',
  boardHd: '/assets/feed-the-kraken/board-voyage-hd.webp',
  pieces: {
    ship: '/assets/feed-the-kraken/pieces/ship-instabil.webp',
    captain: '/assets/feed-the-kraken/pieces/badge-captain.webp',
    lieutenant: '/assets/feed-the-kraken/pieces/badge-lieutenant.webp',
    navigator: '/assets/feed-the-kraken/pieces/badge-navigator.webp',
    gun: '/assets/feed-the-kraken/pieces/token-gun.webp',
    offDuty: '/assets/feed-the-kraken/pieces/token-off-duty.webp',
    kraken: '/assets/feed-the-kraken/pieces/token-kraken.webp',
    flogging: '/assets/feed-the-kraken/pieces/token-flogging.webp',
    cabinSearch: '/assets/feed-the-kraken/pieces/token-cabin-search.webp',
  },
  cards: {
    sailor: '/assets/feed-the-kraken/cards/faction-sailor.webp',
    pirate: '/assets/feed-the-kraken/cards/faction-pirate.webp',
    cultLeader: '/assets/feed-the-kraken/cards/faction-cult-leader.webp',
    cultist: '/assets/feed-the-kraken/cards/faction-cultist.webp',
    navBlue: '/assets/feed-the-kraken/cards/nav-blue.webp',
    navRed: '/assets/feed-the-kraken/cards/nav-red.webp',
    navYellow: '/assets/feed-the-kraken/cards/nav-yellow.webp',
    ritual: '/assets/feed-the-kraken/cards/card-ritual.webp',
  },
} as const;

/** The picture of what happens on a space. */
export const SPACE_ICON = {
  cabin_search: FTK_ASSETS.pieces.cabinSearch,
  flogging: FTK_ASSETS.pieces.flogging,
  off_with_tongue: FTK_ASSETS.pieces.offDuty,
  feed_the_kraken: FTK_ASSETS.pieces.kraken,
} as const;
