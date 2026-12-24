import React from 'react';
import { fit } from '../../hub/words';
import { FTK_ASSETS } from './assets';
import { CREW_AVATARS, FACTION_META, getMapNode, MAP_ACTION_INFO, NAV_EFFECT_INFO } from './data';
import { COURSE, guns } from './story';
import type { CourseKey, Faction, FeedTheKrakenState, NavigationCard, PlayerState } from './types';

export const animalOf = (p: Pick<PlayerState, 'avatarId' | 'seatIndex'>) =>
  (CREW_AVATARS.find((a) => a.id === p.avatarId) ?? CREW_AVATARS[p.seatIndex % CREW_AVATARS.length]).emoji;

/** A player as a round wooden token. */
export const Mate: React.FC<{ player: PlayerState; name?: React.ReactNode }> = ({ player, name = player.name }) => (
  <span className="ftk-mate">
    <i aria-hidden="true">{animalOf(player)}</i>
    {name !== false && <b style={fit(player.name)}>{name}</b>}
  </span>
);

export const Guns: React.FC<{ n: number }> = ({ n }) => (
  <span className="ftk-guns" aria-label={guns(n)}><img src={FTK_ASSETS.pieces.gun} alt="" />{n}</span>
);

/** A leather bag. What is inside stays inside until it opens. */
export const Bag: React.FC<{ open?: boolean; empty?: boolean }> = ({ open, empty }) => (
  <svg className="ftk-bag" viewBox="0 0 100 112" data-open={open || undefined} aria-hidden="true">
    <defs>
      <linearGradient id="ftkLeather" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor="#b98146" /><stop offset=".55" stopColor="#8a5527" /><stop offset="1" stopColor="#5b3414" />
      </linearGradient>
    </defs>
    <ellipse cx="50" cy="104" rx="38" ry="6" fill="#0006" />
    {open ? (
      <>
        <path d="M14 44C8 66 8 84 14 94c6 11 66 11 72 0 6-10 6-28 0-50Z" fill="url(#ftkLeather)" stroke="#2f1a08" strokeWidth="2.5" />
        <ellipse cx="50" cy="42" rx="37" ry="11" fill="#1d0f05" stroke="#d6a767" strokeWidth="4" />
        <path d="M20 60c4 9 4 22 1 32M80 60c-4 9-4 22-1 32" stroke="#3f2410" strokeWidth="2" fill="none" opacity=".7" />
        {empty && (
          <g className="ftk-moth">
            <g transform="translate(61 14) rotate(18)">
              <path d="M-1 0C-6-13-19-13-18-3c.5 6 9 8 17 5ZM1 0C6-13 19-13 18-3c-.5 6-9 8-17 5Z" fill="#e9dcc0" stroke="#6b5636" strokeWidth="1.6" />
              <path d="M-2 3c-7 1-11 6-8 10 3 3 8-2 9-7ZM2 3c7 1 11 6 8 10-3 3-8-2-9-7Z" fill="#cdbb95" stroke="#6b5636" strokeWidth="1.6" />
              <ellipse rx="2.300" ry="7" cy="2" fill="#6b5636" />
              <path d="M-1-5q-3-6-7-7M1-5q3-6 7-7" stroke="#6b5636" strokeWidth="1.4" fill="none" strokeLinecap="round" />
            </g>
          </g>
        )}
      </>
    ) : (
      <>
        <path d="M50 30C22 38 6 68 14 92c5 14 67 14 72 0 8-24-8-54-36-62Z" fill="url(#ftkLeather)" stroke="#2f1a08" strokeWidth="2.5" />
        <path d="M32 9c8 8 11 13 10 21h16c-1-8 2-13 10-21-7 5-11-2-18 5-7-7-11 0-18-5Z" fill="#a56d35" stroke="#2f1a08" strokeWidth="2.5" />
        <path d="M37 31h26M40 33c-6 5-9 10-10 17M60 33c5 4 8 8 9 14" stroke="#ecd29a" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M26 66c3-10 8-17 14-22" stroke="#e2b173" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".55" />
      </>
    )}
  </svg>
);

/** A team card, face down. */
export const Unseen: React.FC = () => <span className="ftk-unseen" aria-hidden="true" />;

interface Bump { x: number; y: number; r: number }

/** A tapering arm that curls in at the tip, drawn as a chain of circles. */
function armOf(length: number, curl: number): { skin: Bump[]; cups: Bump[] } {
  const skin: Bump[] = [];
  const cups: Bump[] = [];
  let [x, y] = [0, 0];
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const heading = -Math.PI / 2 + Math.sin(t * 2.6) * -0.35 * Math.sign(curl) + curl * t ** 2.7;
    const r = 21 * (1 - t) ** 0.8 + 3;
    skin.push({ x, y, r });
    if (i % 4 === 2 && t > 0.1) {
      const side = heading + (Math.PI / 2) * Math.sign(curl);
      cups.push({ x: x + Math.cos(side) * r * 0.55, y: y + Math.sin(side) * r * 0.55, r: r * 0.33 });
    }
    const stride = (length / steps) * (1.25 - t * 0.7);
    x += Math.cos(heading) * stride;
    y += Math.sin(heading) * stride;
  }
  return { skin, cups };
}

const ARMS = [armOf(270, 7.2), armOf(230, -6.6), armOf(310, -7.6), armOf(200, 6.4)];

export const Tentacle: React.FC<{ kind: number; x: number; y: number; scale?: number }> = ({ kind, x, y, scale = 1 }) => {
  const arm = ARMS[kind % ARMS.length];
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g className="ftk-arm" style={{ animationDelay: `${kind * -0.7}s` }}>
        {arm.skin.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={c.r + 1.6} fill="#06181c" />)}
        {arm.skin.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={c.r} fill="#1f6f6b" />)}
        {arm.skin.map((c, i) => <circle key={i} cx={c.x - c.r * 0.28} cy={c.y - c.r * 0.1} r={c.r * 0.5} fill="#3aa39a" opacity=".5" />)}
        {arm.cups.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={c.r} fill="#d9e6b8" stroke="#0b3a3a" strokeWidth="1" />)}
      </g>
    </g>
  );
};

const COURSE_ART = { blue: FTK_ASSETS.cards.navBlue, red: FTK_ASSETS.cards.navRed, yellow: FTK_ASSETS.cards.navYellow } as const;

/** Where a color sails. Drawn, because the arrows of a font are not all equally fat. */
export const Way: React.FC<{ color: CourseKey['color'] }> = ({ color }) => (
  <svg className="ftk-way" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 20.500V4.500M4.500 11.500 12 4l7.500 7.500" transform={`rotate(${{ red: -90, yellow: 0, blue: 90 }[color]} 12 12)`} fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const wins = (f: Faction) => `${FACTION_META[f].team} win${f === 'cult' ? 's' : ''}`;

export const CourseBack: React.FC = () => (
  <span className="ftk-course is-back" aria-hidden="true"><img src={FTK_ASSETS.pieces.navigator} alt="" /></span>
);

/** What waits where a color leads, in a word or two. */
export function stopAt(state: FeedTheKrakenState, color: CourseKey['color']) {
  const id = getMapNode(state.journey, state.shipNodeId).edges[color];
  if (!id) return null;
  const to = getMapNode(state.journey, id);
  const used = to.action === 'none' || state.consumedActionNodes.includes(to.id);
  return { to, winner: to.harborWinner ?? null, action: used ? null : to.action as Exclude<typeof to.action, 'none'>, label: used ? 'nothing special' : MAP_ACTION_INFO[to.action].title };
}

/** One navigation card, readable at arm's length on a phone and from the sofa on a TV. */
export const CourseCard: React.FC<{ card: CourseKey; /** Adds where it leads from here. */ state?: FeedTheKrakenState; /** It lies on the table, and the chart shows the rest. */ played?: boolean }> = ({ card, state, played }) => {
  const c = COURSE[card.color];
  const goes = state && stopAt(state, card.color);
  const stop = played ? null : goes;
  return (
    <span className="ftk-course" data-color={card.color}>
      <img src={COURSE_ART[card.color]} alt="" />
      <strong>{c.name} <Way color={card.color} /></strong>
      {stop?.winner ? <em>{wins(stop.winner)}!</em> : <span>Sails {c.way}, to {{ sailor: 'the sailors', pirate: 'the pirates', cult: 'the Kraken' }[goes?.winner ?? c.faction]}</span>}
      {stop && !stop.winner && <small>Next stop: <b>{stop.label}</b></small>}
      <span className="ftk-course-effect"><b>{NAV_EFFECT_INFO[card.effect].title}</b> {NAV_EFFECT_INFO[card.effect].card}</span>
    </span>
  );
};

/** A card at a glance. `lost`: it was thrown away. */
export const MiniCourse: React.FC<{ card: CourseKey; lost?: boolean }> = ({ card, lost }) => (
  <span className="ftk-mini" data-color={card.color} data-lost={lost || undefined}>
    <b>{COURSE[card.color].name} <Way color={card.color} /></b><small>{NAV_EFFECT_INFO[card.effect].short}</small>
  </span>
);
