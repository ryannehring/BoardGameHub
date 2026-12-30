import React, { useEffect, useRef } from 'react';
import {
  BADGE_WORDS, getHothUnitMiniImage, HOTH_BADGE_IMG, HOTH_DIE_FACE_IMG, HOTH_REF_TERRAIN_IMG, HOTH_REF_UNITS_IMG, HOTH_TERRAIN_IMG, TERRAIN_WORDS,
} from './hothAssets';
import { RULES, UNIT_STATS, type Badge, type DieFace, type FieldUnit, type TerrainKind, type UnitKind } from './hothEngine';
import { HothDialog } from './HothDialog';
import { count } from './story';

export interface HelpTopic {
  tab: 'rules' | 'units' | 'ground';
  /** Starts with this unit or this ground. */
  about?: UnitKind | TerrainKind;
}

const TABS = [['rules', 'Rules'], ['units', 'Units'], ['ground', 'Ground']] as const;
const UNITS: readonly UnitKind[] = ['echo', 'speeder', 'artillery', 'snowtrooper', 'probe', 'atat'];
const GROUND: readonly TerrainKind[] = ['ridge', 'trench', 'rocks', 'building', 'wreckage', 'serac', 'crevasse'];
const BADGES: readonly Badge[] = ['shock', 'eweb', 'scout', 'elite'];

const MOVES: Record<UnitKind, string> = {
  echo: 'Walk 1 hex and fire, or 2 hexes without firing.',
  snowtrooper: 'Walk 1 hex and fire, or 2 hexes without firing.',
  probe: 'Move up to 2 hexes and fire.',
  speeder: 'Fly up to 3 hexes and fire. They can cross crevasses.',
  atat: 'Walks 1 hex and fires. Too heavy for ridges.',
  artillery: 'Never moves.',
};

export const moveWords = ({ kind, badge }: Pick<FieldUnit, 'kind' | 'badge'>): string =>
  badge === 'elite' && UNIT_STATS[kind].unitClass === 'infantry' ? 'Walk up to 2 hexes and fire.' : MOVES[kind];

/** "3 at 1 hex, 2 at 2 hexes, 1 at 3 hexes" */
export const firePower = (kind: UnitKind): string =>
  UNIT_STATS[kind].dice.slice(1).map((dice, i) => `${dice} at ${count(i + 1, 'hex', 'hexes')}`).join(', ');

/** The symbols on a die that hit this unit. */
export const hitBy = (kind: UnitKind): DieFace[] => {
  const { unitClass } = UNIT_STATS[kind];
  return unitClass === 'special' ? ['blast'] : [unitClass, 'blast'];
};

const UnitFacts: React.FC<{ kind: UnitKind }> = ({ kind }) => {
  const stats = UNIT_STATS[kind];
  return (
    <>
      <img src={getHothUnitMiniImage(kind, stats.figures)} alt="" />
      <div>
        <h3>{stats.name}</h3>
        <p>{count(stats.figures, 'figure')}. {MOVES[kind]}</p>
        <p>Dice: {firePower(kind)}.</p>
        <p className="hoth-hit-by">Hit by {hitBy(kind).map((face) => <img key={face} src={HOTH_DIE_FACE_IMG[face]} alt={face === 'blast' ? 'a blast' : 'its own symbol'} />)}
          {kind === 'atat' && ' The dice that hit are rolled once more, and only a blast then brings it down.'}
        </p>
        {stats.ignoreRetreat && <p>Purple arrows do nothing.</p>}
        {stats.medalValue === 0 && <p>Brings no medal, unless the mission says so.</p>}
      </div>
    </>
  );
};

/** All the rules, one tap away on every screen. */
export const HothHelp: React.FC<{ topic: HelpTopic | null; onChange: (topic: HelpTopic | null) => void }> = ({ topic, onChange }) => {
  const here = useRef<HTMLLIElement>(null);
  const about = topic?.about;
  useEffect(() => { here.current?.scrollIntoView({ block: 'center' }); }, [about]);
  if (!topic) return null;
  const mark = (id: string) => (id === about ? { ref: here, className: 'is-here' } : {});
  return (
    <HothDialog title="All the rules" maxWidth={760} className="hoth-help" onClose={() => onChange(null)}>
      <nav aria-label="Parts of the rules">
        {TABS.map(([tab, name]) => <button key={tab} type="button" aria-pressed={topic.tab === tab} onClick={() => onChange({ tab })}>{name}</button>)}
      </nav>
      {topic.tab === 'rules' && RULES.map(({ title, lines }) => (
        <section key={title}>
          <h3>{title}</h3>
          {lines.map((line) => <p key={line}>{line}</p>)}
        </section>
      ))}
      {topic.tab === 'units' && (
        <>
          <ul>{UNITS.map((kind) => <li key={kind} {...mark(kind)}><UnitFacts kind={kind} /></li>)}</ul>
          <h3>Badges</h3>
          <ul>
            {BADGES.map((badge) => (
              <li key={badge}><img src={HOTH_BADGE_IMG[badge]} alt="" /><div><h3>{BADGE_WORDS[badge].name}</h3><p>{BADGE_WORDS[badge].text}</p></div></li>
            ))}
          </ul>
          <details><summary>The chart from the box</summary><img src={HOTH_REF_UNITS_IMG} alt="Chart of all units, as it is printed in the game" /></details>
        </>
      )}
      {topic.tab === 'ground' && (
        <>
          <ul>
            {GROUND.map((kind) => (
              <li key={kind} {...mark(kind)}><img src={HOTH_TERRAIN_IMG[kind]} alt="" /><div><h3>{TERRAIN_WORDS[kind].name}</h3><p>{TERRAIN_WORDS[kind].text}</p></div></li>
            ))}
          </ul>
          <details><summary>The chart from the box</summary><img src={HOTH_REF_TERRAIN_IMG} alt="Chart of all kinds of ground, as it is printed in the game" /></details>
        </>
      )}
    </HothDialog>
  );
};
