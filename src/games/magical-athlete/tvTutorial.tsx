import React from 'react';
import type { TvTutorialLegendItem, TvTutorialSlide } from '../../hub/TvTutorial';
import { getRacerCardUrl, MA_ASSETS } from './assets';
import { GOLD_TROPHY_VALUES, SILVER_TROPHY_VALUES } from './data';
import type { RacerId } from './types';

const cardImg = (id: RacerId) => (
  <img
    src={getRacerCardUrl(id)}
    alt=""
    style={{ borderRadius: 10, boxShadow: '0 6px 18px rgba(0,0,0,0.45)' }}
    draggable={false}
  />
);

/** Big-screen TV Tutorial slides for Magical Athlete. */
export const MAGICAL_ATHLETE_TUTORIAL_SLIDES: readonly TvTutorialSlide[] = [
  {
    title: 'Snake Draft Your Team',
    subtitle: '4 Unique Racers Each',
    text: 'Everyone drafts 4 wild racers across two snake-draft waves (8 racers in a 2-player game, racing 2 at a time!).',
    bullets: [
      'Every racer has a completely rule-breaking ability.',
      'Draft order flips back each wave so every seat gets fair picks.',
      'Keep your picks secret on your phone until the race starts.',
    ],
    art: (
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        {cardImg('hare')}
        {cardImg('cheatah')}
        {cardImg('penguin')}
      </span>
    ),
  },
  {
    title: 'Secretly Pick Your Racer',
    subtitle: '4 Races per Tournament',
    text: 'Before each race, secretly pick 1 racer from your hand (2 in 2-player mode) on your phone. Everyone reveals at once!',
    bullets: [
      'Pick early? Watch out for counters like Hypnotist or Banana.',
      'Racers you already used are retired for the rest of the match.',
      'A race ends the instant 2 racers cross the finish line!',
    ],
    art: (
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        {cardImg('hypnotist')}
        {cardImg('banana')}
      </span>
    ),
  },
  {
    title: 'Roll, Move & Break the Rules',
    subtitle: 'Watch Triggers & Chains',
    text: 'On your turn, roll the die for your main move and watch your racer’s ability — plus everyone else’s reactive powers — fire!',
    bullets: [
      'Passing = starting behind a racer and ending ahead of them.',
      'Warping teleports directly (stops on space, never passes).',
      'Tripping skips your next main move to stand back up.',
    ],
    art: (
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        {cardImg('centaur')}
        {cardImg('rocket_scientist')}
      </span>
    ),
  },
  {
    title: 'Score Trophies & Win!',
    subtitle: 'Escalating Points Each Race',
    text: 'Finish 1st for Gold, 2nd for Silver, and grab bonus Bronze chips on Star spaces or via powers. Most points after Race 4 wins!',
    bullets: [
      `Gold Trophies (1st): ${GOLD_TROPHY_VALUES.join(' / ')} pts across Races 1–4.`,
      `Silver Trophies (2nd): ${SILVER_TROPHY_VALUES.join(' / ')} pts across Races 1–4.`,
      'Bronze Chips: 1 pt each (keep forever, even if you don’t win!).',
    ],
    art: (
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <img src={MA_ASSETS.tokens.gold3} alt="Gold trophy" />
        <img src={MA_ASSETS.tokens.silver1} alt="Silver trophy" />
        <img src={MA_ASSETS.tokens.bronze1} alt="Bronze point" />
      </span>
    ),
  },
];

export const MAGICAL_ATHLETE_TUTORIAL_LEGEND: readonly TvTutorialLegendItem[] = [
  { label: 'Main Move', detail: 'Your normal die roll + move on your turn.', color: '#38bdf8' },
  { label: 'Passing', detail: 'Start behind a racer and end ahead of them.', color: '#facc15' },
  { label: 'Warping', detail: 'Instant move (whirl / power). Never triggers passing.', color: '#a855f7' },
  { label: 'Tripping', detail: 'Skip next main move to stand up (pre-roll powers still fire).', color: '#f97316' },
  { label: 'Gold / Silver / Bronze', detail: `1st: ${GOLD_TROPHY_VALUES.join('/')} · 2nd: ${SILVER_TROPHY_VALUES.join('/')} · ★: +1 pt`, art: <img src={MA_ASSETS.tokens.gold3} alt="" />, color: '#fde047' },
];
