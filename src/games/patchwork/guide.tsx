import React from 'react';
import { ArrowRight, Clock3 } from 'lucide-react';
import type { GameGuide } from '../../hub/tableCoach';
import { PATCHWORK_ASSETS } from './assets';
import { PATCH_BY_ID } from './data';
import { PatchTileArt } from './PatchTileArt';

const { tokens } = PATCHWORK_ASSETS;
const art = (...parts: React.ReactNode[]) => <span className="pw-guide">{parts.map((part, i) => <React.Fragment key={i}>{part}</React.Fragment>)}</span>;
const piece = (src: string) => <img src={src} alt="" />;
const patch = (id: string) => {
  const { cells, color, accent, pattern, buttonIncome } = PATCH_BY_ID[id];
  return <PatchTileArt cells={cells} color={color} accent={accent} pattern={pattern} buttonIncome={buttonIncome} cellSize={40} />;
};
const example = PATCH_BY_ID['patch-20'];

/** The game in a minute, for whoever plays it for the first time. */
export const PATCHWORK_GUIDE: GameGuide = {
  name: 'Patchwork',
  cards: [
    {
      title: 'Make the best quilt', image: PATCHWORK_ASSETS.hubCover,
      text: 'You both sew patches on a cloth of your own. At the end, every button you have is a point, and every empty square costs 2 points. The most points win.',
    },
    {
      title: 'Buy a patch', art: art(patch(example.id), <b>{piece(tokens.button1)}{example.buttonCost}</b>, <b><Clock3 aria-hidden="true" />{example.timeCost}</b>),
      text: 'Take one of the three patches on offer and sew it on your cloth. The blue button is its price. The clock tells how far your token moves.',
    },
    {
      title: 'Or collect buttons', art: art(piece(tokens.tokenP1), <ArrowRight aria-hidden="true" />, piece(tokens.button1), piece(tokens.button1), piece(tokens.button1)),
      text: 'No patch you like, or all too dear? Then Advance: your token goes one space past the other one, and every space brings you a button.',
    },
    {
      title: 'Whoever is behind plays', art: art(<span className="pw-guide-track"><i>{piece(tokens.tokenP1)}</i><i /><i /><i>{piece(tokens.tokenP2)}</i><i /></span>),
      text: 'The token further back on the track has the turn. So after a small step you may go again. The game is over when both are at the end of the track.',
    },
    {
      title: 'Buttons pay you back', art: art(patch('patch-17'), <ArrowRight aria-hidden="true" />, <b>{piece(tokens.button1)}+2</b>),
      text: 'Some patches have buttons sewn on. Whenever your token passes a blue button on the track, you get a button for each of them.',
    },
    {
      title: 'Two extras to race for', art: art(piece(tokens.leatherPatch), piece(tokens.bonus7x7)),
      text: 'Whoever is first past a brown square gets a free patch for one empty square. And the first full square of 7 by 7 is worth 7 points.',
    },
  ],
};
