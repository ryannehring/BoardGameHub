import React from 'react';
import { HANSA_ASSETS } from './assets';
import { ABILITY_META, ALL_ABILITY_TRACKS, BONUS_MARKER_META, skillValue } from './data';
import { Sheet } from './HansaDialogs';
import type { BonusMarkerKind } from './types';

const Part: React.FC<{ title: string; children: React.ReactNode; open?: boolean }> = ({ title, children, open }) => (
  <details open={open}>
    <summary>{title}</summary>
    <div>{children}</div>
  </details>
);

/** All the rules, for whoever wants to know exactly. */
export const HansaRules: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <Sheet title="All the rules" onClose={onClose} maxWidth={760}>
    <div className="ht-rules">
      <Part title="Your turn" open>
        <p>You have 2 actions, and more when you improve that skill. You can do the same one several times.</p>
        <ul>
          <li><b>Place:</b> put one of your ready cubes or discs on any free house.</li>
          <li><b>Push out:</b> take the house of somebody else. One of your pieces goes there, and you pay one more piece into your stock, or two if you push out a disc. The other player puts the pushed piece on the closest road with a free house, and one more piece from the stock for free. For a disc, it is two more.</li>
          <li><b>Move:</b> move up to 2 of your pieces on the roads to other free houses. With the skill “Move”, up to 5.</li>
          <li><b>Income:</b> take 3 pieces from your stock, later 5, 7 or all. They are ready then.</li>
          <li><b>Claim:</b> when your pieces are in all houses of a road, you can claim it.</li>
        </ul>
      </Part>
      <Part title="Claiming a road">
        <ol>
          <li>Whoever rules one of its two cities gets a point for it. That can be you or somebody else.</li>
          <li>If a marker lies beside the road, you take it.</li>
          <li>You choose one thing: an office in one of the two cities, or a better skill if one of them teaches it.</li>
          <li>The other pieces of the road go back to your stock.</li>
        </ol>
      </Part>
      <Part title="Offices, and who rules a city">
        <p>The offices of a city are filled from left to right. The color of the next one must be open to you: everybody begins with white. A square office needs a cube, a round one a disc, and it must be one of the pieces on the road. A gold coin (+1) brings a point at once.</p>
        <p>Whoever has the most offices in a city rules it. After a tie, the office furthest to the right decides. When every office is taken, the city is full.</p>
      </Part>
      <Part title="The five skills">
        <p>Each step gives you the cube from its place on your desk, or a disc for “Move”. It goes to your ready pieces.</p>
        <ul className="ht-rules-list">
          {ALL_ABILITY_TRACKS.map((track) => {
            const { name, latin, cityName, what, maxSteps } = ABILITY_META[track];
            return (
              <li key={track}>
                <img src={HANSA_ASSETS.trackIcon(track)} alt="" />
                <p><b>{name}</b> in {cityName} <small>({latin})</small><br />{what} <small>Steps: {Array.from({ length: maxSteps + 1 }, (_, i) => skillValue(track, i)).join(', ')}.</small></p>
              </li>
            );
          })}
        </ul>
        <p>A new action counts at once. All steps done: 4 points at the end, except for Keys.</p>
      </Part>
      <Part title="Markers">
        <p>Use a marker at any time in your turn. It costs no action. If you have taken one, you put a new one on the map at the end of your turn: on a road without a marker and without pieces, at a city with a free office.</p>
        <ul className="ht-rules-list">
          {(Object.keys(BONUS_MARKER_META) as BonusMarkerKind[]).map((kind) => (
            <li key={kind}><img src={HANSA_ASSETS.tokens.bonusNormal} alt="" /><p><b>{BONUS_MARKER_META[kind].title}</b><br />{BONUS_MARKER_META[kind].text}</p></li>
          ))}
        </ul>
        <p>A marker “Extra office” cannot be used for the road from which you have just taken it. Extra offices stand left of the others.</p>
      </Part>
      <Part title="From west to east, and Coellen">
        <p>The first three who link Arnheim and Stendal through cities with their offices get 7, 4 and 2 points.</p>
        <p>Whoever claims Coellen–Warburg with a disc on it can put the disc on one of the places of Coellen: 7 (white), 8 (orange), 9 (pink) or 11 (black). The points come at the end.</p>
      </Part>
      <Part title="The end and the final count">
        <p>The game ends when somebody has 20 points, when 10 cities are full, or when somebody takes a marker and no new one is left. The claim that causes it is still finished. Then you get:</p>
        <ul>
          <li>4 points for each finished skill, except for Keys</li>
          <li>for your markers, used or not: 1 for one, 3 for two or three, 6 for four or five, 10 for six or seven, 15 for eight or nine, 21 for ten or more</li>
          <li>the points of your discs in Coellen</li>
          <li>2 points for each city that you rule</li>
          <li>for your largest group of connected offices: each office brings 1 point, or as many as your Keys say</li>
        </ul>
        <p>The most points win. After a tie, whoever has improved “Actions” less wins, and then whoever has more points for connected offices.</p>
      </Part>
      <Part title="Three players">
        <p>With three players, some cities have fewer offices. You can choose the larger map when you start.</p>
      </Part>
    </div>
  </Sheet>
);
