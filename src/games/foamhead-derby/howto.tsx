import React from 'react';
import type { HowToCard } from '../../hub/partyCoach';
import { DERBY_ART, mascotArt } from './assets';
import { RaceCardFace } from './pieces';

/** The whole game in four cards, for someone who scanned the code a minute ago. */
export const HOW_TO_PLAY: readonly HowToCard[] = [
  {
    title: 'Bet on a mascot',
    text: 'Take turns grabbing betting slips. If your mascot wins the race you get paid. Second place pays a little.',
    art: <span className="fd-howto-row">{(['lefty', 'conrad', 'dolores', 'fern'] as const).map((id) => <img key={id} src={mascotArt(id)} alt="" />)}</span>,
  },
  {
    title: 'Cheat a little',
    text: 'You hold a few secret cards. Sneak one into the deck to help your mascot, or to trip up someone else’s.',
    art: <span className="fd-howto-row"><RaceCardFace card={{ move: 'slip', who: 'conrad', steps: 0 }} brief /><img src={DERBY_ART.envelope} alt="" /></span>,
  },
  {
    title: 'Flip and hold your breath',
    text: 'Take turns flipping the deck. Each card makes a mascot run, trip or get dizzy. The first two over the line count.',
    art: <span className="fd-howto-row"><RaceCardFace card={{ move: 'run', who: 'fern', steps: 7 }} brief /><img src={mascotArt('fern', 'runa')} alt="" /></span>,
  },
  {
    title: 'Catch the cheats, get rich',
    text: 'After the race, guess who sneaked in what. Then the bets pay out. There are three races, the last one counts double, and the most money wins.',
    art: <span className="fd-howto-row"><img src={DERBY_ART.binoculars} alt="" /><img src={mascotArt('dolores', 'cheer')} alt="" /><img src={DERBY_ART.coin} alt="" /></span>,
  },
];
