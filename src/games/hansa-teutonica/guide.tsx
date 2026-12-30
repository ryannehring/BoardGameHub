import React from 'react';
import type { GameGuide } from '../../hub/tableCoach';
import { HANSA_ASSETS } from './assets';
import type { PlayerColorId } from './types';

const HOUSE = 'M -12 -3 L 0 -13 L 12 -3 L 12 11 L -12 11 Z';

const Town: React.FC<{ x: number; name: string }> = ({ x, name }) => (
  <g transform={`translate(${x}, 50)`}>
    <rect x={-46} y={-18} width={92} height={36} rx={8} fill="#c99728" stroke="#4a2e12" strokeWidth={2} />
    <text y={6} textAnchor="middle" fontSize={17} fontWeight={800} fill="#261706">{name}</text>
  </g>
);

/** Two cubes on a road with three houses. */
const RoadPicture = (
  <svg className="ht-howto" viewBox="0 0 330 100" aria-hidden="true">
    <path d="M 50 50 L 280 50" stroke="#4f3820" strokeWidth={13} />
    <path d="M 50 50 L 280 50" stroke="#f4e8cd" strokeWidth={8} />
    <Town x={48} name="Emden" />
    <Town x={282} name="Stade" />
    {[122, 165, 208].map((x, i) => (
      <g key={x} transform={`translate(${x}, 50) scale(1.45)`}>
        <path d={HOUSE} fill="#d1fae5" stroke="#059669" strokeWidth={2} />
        {i < 2 && <image href={HANSA_ASSETS.cubes.blue} x={-12} y={-12} width={24} height={24} />}
      </g>
    ))}
  </svg>
);

/** A city with three offices, two of them blue. */
const CityPicture = (
  <svg className="ht-howto" viewBox="0 0 220 100" aria-hidden="true">
    <rect x={30} y={10} width={160} height={80} rx={10} fill="#efe3c8" stroke="#2e6ec8" strokeWidth={5} />
    {(['blue', 'red', 'blue'] satisfies PlayerColorId[]).map((color, i) => (
      <image key={i} href={HANSA_ASSETS.cubes[color]} x={46 + i * 45} y={18} width={38} height={38} />
    ))}
    <rect x={30} y={62} width={160} height={28} rx={8} fill="#efe2c5" stroke="#4a2e12" strokeWidth={2} />
    <text x={110} y={82} textAnchor="middle" fontSize={18} fontWeight={800} fill="#2e1d0d">Minden</text>
    <g transform="translate(30, 12)">
      <circle r={12} fill="#2e6ec8" stroke="#fff" strokeWidth={2.5} />
      <text y={5} textAnchor="middle" fontSize={14} fill="#fff">★</text>
    </g>
  </svg>
);

/** The game in a minute, for whoever plays it for the first time. */
export const HANSA_GUIDE: GameGuide = {
  name: 'Hansa Teutonica',
  cards: [
    { title: 'Offices in many cities', text: 'You are merchants. When somebody has 20 points, 10 cities are full or the markers run out, the game ends. Then comes a big count, and the most points win.', image: HANSA_ASSETS.cover },
    { title: 'Fill a road', text: 'You start with two actions a turn. One action puts a cube on a little house between two cities. Fill every house of one road.', art: RoadPicture },
    { title: 'Claim it, choose one thing', text: 'Claiming a full road is an action too. You take its marker, if there is one. Then choose: an office in one of its two cities, or a better skill.', image: HANSA_ASSETS.tokens.bonusGold },
    { title: 'Rule a city', text: 'Whoever has the most offices in a city rules it: a point whenever somebody claims a road there, and two at the end. After a tie, the office furthest right decides.', art: CityPicture },
    { title: 'Five cities teach skills', text: 'Göttingen: more actions. Stade: more office colors. Lübeck: more pieces back. Groningen: move more pieces, and a disc. Halle: more points for connected offices.', image: HANSA_ASSETS.tokens.liber },
    { title: 'Pushed off a road? Good!', text: 'A rival can push your cube off a road, but pays an extra piece. You put your cube on a road nearby, and one more from your stock for free. For a disc, two more.', image: HANSA_ASSETS.discs.blue },
  ],
};
