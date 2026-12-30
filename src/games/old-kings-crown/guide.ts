import type { GameGuide } from '../../hub/tableCoach';
import { ASSET_BASE } from './data';

/** The game in a minute, for whoever plays it for the first time. */
export const OKC_GUIDE: GameGuide = {
  name: 'The Old King’s Crown',
  cards: [
    { title: 'Who gets the crown?', text: 'The old king is dead, and each of you wants his crown. After a few years, whoever has the most Influence (the gold seals) wins. Most of it comes from won battles.', image: `${ASSET_BASE}/cover.webp` },
    { title: 'Spring: a secret bid', text: 'Each of you offers one hand card, face down. The strongest bid chooses first: take a Kingdom card, which helps you every year, or steal one from a rival. If you like none, your card comes back.', image: `${ASSET_BASE}/sliced/kingdom_cards/8.webp` },
    { title: 'Spring: get ready to fight', text: 'Set your Herald on a place you hope to win: it brings 1 more Influence there. Then lay one hidden card in each of the three regions, and add supporters. Each one is 1 strength.', image: `${ASSET_BASE}/tokens/meeple-herald.webp` },
    { title: 'Summer: three battles', text: 'Region by region, the cards are turned over. Some let you change something. Then Deadly cards kill all rival cards, and the highest strength wins. The winner takes one of the two places there.', image: `${ASSET_BASE}/tokens/token-clash-marker.webp` },
    { title: 'Autumn: votes and Lore', text: 'Send one card to a council, where its votes help you later. Send another one on a journey: the card is lost, but it brings Lore. Lore buys the best cards of your people.', image: `${ASSET_BASE}/tokens/token-lore.webp` },
    { title: 'How to read a card', text: 'The big number is its strength. Under your hand cards, the hammer shows votes and the scroll shows Lore. Tap a card to read what it can do.', image: `${ASSET_BASE}/sliced/nobility_cards/10.webp` },
  ],
};
