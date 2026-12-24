import React from 'react';
import type { HowToCard } from '../../hub/partyCoach';
import { BOTC_ASSETS } from './assets';

const { tokens } = BOTC_ASSETS;

/** The whole game in four cards, for someone who scanned the code a minute ago. */
export const HOW_TO_PLAY: readonly HowToCard[] = [
  {
    title: 'Find the Demon!',
    text: 'One of you is secretly the Demon, with a helper or two. Everybody else is good. Only your phone knows who you are.',
    art: <span className="ct-howto"><img src={tokens.townsfolk} alt="" /><img src={tokens.demon} alt="" /><img src={tokens.minion} alt="" /></span>,
  },
  {
    title: 'At night',
    text: 'Everybody looks at their own phone and taps something. The Demon picks a victim, and others learn secrets.',
    art: <span className="ct-howto is-night"><i>🌙</i><i>📱</i><i>🤫</i></span>,
  },
  {
    title: 'By day, talk!',
    text: 'Say who you are and what you learned, or lie. Even dead players keep talking, and they have one last vote.',
    art: <span className="ct-howto is-day"><i>☀️</i><i>💬</i><i>👻</i></span>,
  },
  {
    title: 'Nominate and vote',
    text: 'Who is the Demon? Nominate somebody on your phone, and everybody votes. Execute the Demon, and good wins. With only two players left alive, evil wins.',
    art: <span className="ct-howto"><img src={tokens.gallows} alt="" /><i>✋</i><i>🕰️</i></span>,
  },
];
