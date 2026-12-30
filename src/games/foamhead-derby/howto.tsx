import React from 'react';
import type { HowToCard } from '../../hub/partyCoach';
import type { TvTutorialLegendItem, TvTutorialSlide } from '../../hub/TvTutorial';
import { DERBY_ART, cardArt, mascotArt } from './assets';
import { MASCOT_IDS } from './data';

/** Short four-card summary for lobby & phone setup screens. */
export const HOW_TO_PLAY: readonly HowToCard[] = [
  {
    title: 'Check the deck & bet',
    text: 'Look at the face-up cards and the YES/NO side bet, then snake-draft tickets. Play Safe for steady cash or Risky for big swings.',
    art: (
      <span className="fd-howto-row">
        {MASCOT_IDS.map((id) => (
          <img key={id} src={mascotArt(id)} alt="" />
        ))}
      </span>
    ),
  },
  {
    title: 'Sneak in 1 card',
    text: 'Secretly add 1 card from your hand (2 in a 2-player game) into the 18-card racing deck to help your bet or sabotage rivals.',
    art: (
      <span className="fd-howto-row">
        <img src={cardArt('hurley-swerve2')} alt="" />
        <img src={DERBY_ART.envelope} alt="" />
      </span>
    ),
  },
  {
    title: 'Burn 3, then race!',
    text: 'Burn 3 cards face down (“3, 2, 1… GO!”), then flip cards one by one. Watch out for swerves, collisions, knockouts, and folding the mat!',
    art: (
      <span className="fd-howto-row">
        <img src={cardArt('green-rec2')} alt="" />
        <img src={cardArt('gobbler-fall')} alt="" />
      </span>
    ),
  },
  {
    title: 'Cash out over 3 races',
    text: 'Mascots pay 1st/2nd/3rd (4th is $0). In Race 3, pick 1 ticket to DOUBLE! After 3 races, check your official Life Outcome.',
    art: (
      <span className="fd-howto-row">
        <img src={DERBY_ART.podium} alt="" />
        <img src={DERBY_ART.coin} alt="" />
      </span>
    ),
  },
];

/** Big-screen TV Tutorial slides (Overview + Step-by-Step spotlight). */
export const HOT_STREAK_TUTORIAL_SLIDES: readonly TvTutorialSlide[] = [
  {
    title: 'Study the Deck & Draft Tickets',
    subtitle: 'Snake Draft · Safe or Risky',
    text: 'Before each race, inspect the face-up racing cards sorted by mascot and the live YES/NO Side Bet card.',
    bullets: [
      'Snake draft 2 tickets each (3 tickets in a 2-player game).',
      'Top bets pay more than Middle and Bottom bets.',
      'Choose Safe (steady) or Risky (bigger 1st / side-bet −$5 loss).',
    ],
    art: (
      <span className="fd-howto-row">
        {MASCOT_IDS.map((id) => (
          <img key={id} src={mascotArt(id)} alt="" />
        ))}
      </span>
    ),
  },
  {
    title: 'Double One Bet (Race 3 Only)',
    subtitle: 'Final Race Twist',
    text: 'In the 3rd and final race, when you draft your final ticket, pick 1 ticket to pay out double (negative penalties double too)!',
    bullets: [
      'Doubles winning payouts (e.g. $15 Risky becomes $30!).',
      'Also doubles negative risky side-bet penalties (−$5 becomes −$10).',
    ],
    art: (
      <span className="fd-howto-row">
        <img src={DERBY_ART.coin} alt="" />
        <img src={DERBY_ART.podium} alt="" />
      </span>
    ),
  },
  {
    title: 'Sneak a Secret Card In',
    subtitle: 'Always 18 Cards',
    text: 'Every player secretly adds 1 card from their hand (2 in 2-player mode) into the racing deck. Bluff or help your mascot!',
    bullets: [
      'The race deck always starts with 18 cards.',
      'Dealer burns 3 cards face down (“3, 2, 1… GO!”) before flipping.',
      'Between races, cards are dealt back out of this SAME 18-card deck.',
    ],
    art: (
      <span className="fd-howto-row">
        <img src={cardArt('dangle-swerve3')} alt="" />
        <img src={DERBY_ART.envelope} alt="" />
        <img src={DERBY_ART.cardBack} alt="" />
      </span>
    ),
  },
  {
    title: 'Chaos, DQs & Payouts',
    subtitle: '3 Finish or DQ Ends the Race',
    text: 'Cards move mascots forward, backward, to stars, sideways into collisions, or flat on their face. The race ends when 3 mascots finish or DQ.',
    bullets: [
      'Fallen mascots only crawl 1 space (still swerve!).',
      'Hit while already fallen = Knockout DQ (lowest podium spot).',
      'Off back/side or trapped under a folded mat = Out of Bounds DQ.',
    ],
    art: (
      <span className="fd-howto-row">
        <img src={cardArt('mum-turn')} alt="" />
        <img src={cardArt('hurley-fall')} alt="" />
        <img src={cardArt('green-2')} alt="" />
      </span>
    ),
  },
];

export const HOT_STREAK_TUTORIAL_LEGEND: readonly TvTutorialLegendItem[] = [
  { label: 'Recover Then N', detail: 'Stand up & face forward BEFORE moving.', art: <img src={cardArt('gobbler-rec2')} alt="" />, color: '#facc15' },
  { label: 'Fall Down & Crawl', detail: 'Crawls 1 space. Fall again = Knockout DQ!', art: <img src={cardArt('hurley-fall')} alt="" />, color: '#ef4444' },
  { label: 'Turn Around', detail: 'Flips facing & reverses moves, stars, and swerves.', art: <img src={cardArt('dangle-turn')} alt="" />, color: '#3b82f6' },
  { label: 'Green Multi-Cards', detail: 'All mascots act at once. NO colliding, NO finishing.', art: <img src={cardArt('green-rec3')} alt="" />, color: '#16a34a' },
  { label: 'Deck Runs Out', detail: 'Fold mat to next white line (DQ stragglers), reshuffle & burn 3.', art: <img src={DERBY_ART.cardBack} alt="" />, color: '#f97316' },
];
