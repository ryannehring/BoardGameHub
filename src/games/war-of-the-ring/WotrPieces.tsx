import React, { useId } from 'react';
import { EVENT_CARD_BY_ID } from './cardsData';
import { COMPANIONS, MINIONS, NATION_META } from './mapData';
import type { ActionDieFace, ArmyStack, CompanionId, MinionId, NationId, Side } from './types';
import { capital, characterName, nationName, unitWord } from './wotrEngine';

/* Dice, counters, figures and cards. Every other screen shows them through these. */

const ART = '/assets/wotr';

export const PICTURE = {
  cover: `${ART}/cover.webp`,
  table: `${ART}/bg-tabletop.webp`,
  board: `${ART}/board-hd.webp`,
  crest: { fp: `${ART}/tokens/crest-fp.webp`, shadow: `${ART}/tokens/crest-shadow.webp` },
  eyeTile: `${ART}/hunt/tile-hunt-eye.webp`,
  fellowship: `${ART}/tokens/fellowship_counter.webp`,
  corruption: `${ART}/tokens/corruption_marker.webp`,
  points: { fp: `${ART}/tokens/vp_fp.webp`, shadow: `${ART}/tokens/vp_shadow.webp` },
} as const;

type Box = readonly [x: number, y: number, width: number, height: number];
/** Where a flag has to be painted over the sign of a picture: the sign, and the flag with its size. */
interface Flag { over: Box; at: readonly [x: number, y: number, scale: number] }

/**
 * The front of each die in its picture, which is 128 wide and high. A sword stands for characters, a flag for armies
 * and a helmet for new troops, as on the real dice. Two pictures carry each other’s names, and two show a sword where
 * the flag belongs.
 */
const DICE: Record<Side, Partial<Record<ActionDieFace, readonly [file: string, box: Box, flag?: Flag]>>> = {
  fp: {
    character: ['fp-army', [21, 15, 90, 93]],
    army: ['fp-character', [16, 10, 94, 93]],
    muster: ['fp-muster', [12, 13, 103, 101]],
    event: ['fp-event', [16, 19, 100, 97]],
    muster_army: ['fp-muster-army', [11, 11, 107, 106], { over: [67, 21, 37, 85], at: [68, 34, 0.62] }],
    will_of_the_west: ['fp-will-of-the-west', [9, 11, 109, 104]],
  },
  shadow: {
    character: ['shadow-army', [13, 9, 88, 88]],
    army: ['shadow-army', [13, 9, 88, 88], { over: [22, 15, 70, 75], at: [30, 24, 0.95] }],
    muster: ['shadow-muster', [17, 9, 90, 90]],
    event: ['shadow-event', [11, 9, 98, 90]],
    muster_army: ['shadow-muster-army', [11, 9, 91, 90], { over: [59, 17, 35, 74], at: [58, 28, 0.6] }],
    eye: ['shadow-eye', [15, 9, 92, 91]],
  },
};
const diePicture = (file: string): string => `${ART}/dice/die-${file}.webp`;

/** Dice that tumble change their picture faster than a slow network brings it: it has to be there before. */
export function loadDice(): void {
  for (const [file] of Object.values(DICE).flatMap((faces) => Object.values(faces))) new Image().src = diePicture(file);
}

const PAINT = { fp: { die: '#dac5a4', flag: '#1d4674', edge: '#12304f' }, shadow: { die: '#403f41', flag: '#a8373a', edge: '#d4605c' } } as const;

/** One side of an action die. */
export const DieFace: React.FC<{ side: Side; face: ActionDieFace; className?: string }> = ({ side, face, className = '' }) => {
  const [file, box, flag] = DICE[side][face] ?? DICE[side].character!;
  const paint = PAINT[side];
  return (
    <svg className={`wr-die-face ${className}`} viewBox={box.join(' ')} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <image href={diePicture(file)} width="128" height="128" />
      {flag && (
        <>
          <rect x={flag.over[0]} y={flag.over[1]} width={flag.over[2]} height={flag.over[3]} rx="8" fill={paint.die} className="wr-die-patch" />
          <g transform={`translate(${flag.at[0]} ${flag.at[1]}) scale(${flag.at[2]})`} fill={paint.flag} stroke={paint.edge} strokeWidth="1.6" strokeLinejoin="round">
            <path d="M4 1 L10 0 L21 66 L14 67 Z" />
            <path d="M9 4 C20 -5 30 10 43 3 L62 10 L52 20 L61 31 L46 27 C34 33 24 20 13 29 Z" />
          </g>
        </>
      )}
    </svg>
  );
};

/** The token scans hold the two sides of a counter next to each other. */
export const Counter: React.FC<{ src: string; back?: boolean }> = ({ src, back }) => {
  const [id, x] = [useId(), back ? 133 : 6];
  return (
    <svg className="wr-counter" viewBox={`${x} 133 114 114`} aria-hidden="true">
      <clipPath id={id}><circle cx={x + 57} cy="190" r="55" /></clipPath>
      <image href={src} width="256" height="256" clipPath={`url(#${id})`} />
    </svg>
  );
};

export const NationSign: React.FC<{ nation: NationId; active?: boolean }> = ({ nation, active = true }) => (
  <Counter src={NATION_META[nation].tokenImg} back={!active} />
);

export type UnitKind = 'regular' | 'elite' | 'leader';

export const unitPicture = (kind: UnitKind, side: Side): string =>
  `${ART}/units/unit-${side === 'fp' ? `fp-${kind}` : kind === 'leader' ? 'nazgul' : `shadow-${kind}`}.webp`;

const characterCard = (who: CompanionId | MinionId | 'ring_bearers'): string =>
  `${ART}/cards/sliced/characters/${who === 'ring_bearers' ? 20 : (COMPANIONS[who as CompanionId] ?? MINIONS[who as MinionId]).spriteIndex}.webp`;

/** The small portrait on a character card. */
export const Portrait: React.FC<{ who: CompanionId | MinionId | 'nazgul' | 'ring_bearers'; className?: string }> = ({ who, className = '' }) => {
  if (who === 'nazgul') return <img className={`wr-face is-figure ${className}`} src={unitPicture('leader', 'shadow')} alt="" />;
  const minion = who in MINIONS;
  return (
    <svg className={`wr-face${minion ? ' is-minion' : ''} ${className}`} viewBox={minion ? '42 44 48 66' : '45 45 46 46'} aria-hidden="true">
      <image href={characterCard(who)} width="340" height="615" />
    </svg>
  );
};

export const CharacterCard: React.FC<{ who: CompanionId | MinionId | 'ring_bearers' }> = ({ who }) => (
  <img className="wr-card-picture" src={characterCard(who)} alt="" />
);

export const CardPicture: React.FC<{ cardId: string }> = ({ cardId }) => {
  const card = EVENT_CARD_BY_ID[cardId];
  return card ? <img className="wr-card-picture" src={`${ART}/cards/sliced/${card.deck}/${card.spriteIndex}.webp`} alt="" /> : null;
};

export interface TroopRow {
  key: string;
  n: number;
  label: string;
  picture?: string;
  who?: CompanionId | MinionId;
}

/** Everybody in an army, in whole words: "4 Regulars of Gondor", "Boromir". */
export function troopsOf(army: ArmyStack): TroopRow[] {
  const { side } = army;
  const rows: TroopRow[] = [];
  const add = (kind: UnitKind, nation: NationId, n: number) => {
    if (n > 0) rows.push({ key: `${kind} ${nation}`, n, picture: unitPicture(kind, side), label: `${n} ${unitWord(kind, nation, n)}${kind === 'leader' && side === 'shadow' ? '' : ` of ${nationName(nation)}`}` });
  };
  for (const u of army.units) {
    add('regular', u.nation, u.regular);
    add('elite', u.nation, u.elite);
  }
  for (const [nation, n] of Object.entries(army.leaders)) add('leader', nation as NationId, n ?? 0);
  add('leader', 'sauron', army.nazgul);
  for (const who of [...army.companions, ...army.minions]) rows.push({ key: who, n: 1, who, label: capital(characterName(who)) });
  return rows;
}

export const Troops: React.FC<{ army: ArmyStack; onWho: (who: CompanionId | MinionId) => void }> = ({ army, onWho }) => (
  <ul className="wr-troops">
    {troopsOf(army).map(({ key, who, picture, label }) => (
      <li key={key}>{who ? <button type="button" onClick={() => onWho(who)}><Portrait who={who} /><span>{label}</span></button> : <><img src={picture} alt="" /><span>{label}</span></>}</li>
    ))}
  </ul>
);

/** How heavy the Ring has become. */
export const Corruption: React.FC<{ n: number }> = ({ n }) => (
  <div className="wr-corruption" role="img" aria-label={`${n} of 12 Corruption`}>
    {Array.from({ length: 12 }, (_, i) => <i key={i} className={i < n ? 'is-on' : ''} />)}<b>{n} of 12 Corruption</b>
  </div>
);
