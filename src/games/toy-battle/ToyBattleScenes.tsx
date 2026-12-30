import React from 'react';
import { CombatCutsceneModal, type CombatantPanelData } from '../../hub/CombatCutsceneShell';
import { getTroopImageUrl, HQ_STAR_BLUE_URL, HQ_STAR_RED_URL, MEDAL_IMAGE_URL } from './assets';
import { TROOP_DEFS } from './data';
import { SCENE_MS, untilTold, type ToyScene } from './scenes';
import { medalsOf, outcome, sceneText, type Reader } from './story';
import { rivalOf } from './toyBattleEngine';
import type { ToyBattleState, TroopTile } from './types';

const SIDE_COLOR = ['#38bdf8', '#fb7185'] as const;
const HQ_STAR = [HQ_STAR_BLUE_URL, HQ_STAR_RED_URL] as const;

type Stamp = NonNullable<CombatantPanelData['stamp']>;
type Badge = React.ComponentProps<typeof CombatCutsceneModal>['centerBadge'];

/** The pictures of a scene: who does it on the left, and to whom on the right. */
function picturesOf(state: ToyBattleState, scene: ToyScene, reader: Reader): { left: CombatantPanelData; right: CombatantPanelData; center?: Badge } {
  const who = (seat: 0 | 1) => (seat === reader ? 'You' : state.players[seat].name);
  const troop = (tile: TroopTile, stamp?: Stamp): CombatantPanelData => {
    const { name, badge, shortEffect } = TROOP_DEFS[tile.kind];
    return {
      roleLabel: who(tile.ownerIndex), name, sublabel: shortEffect, accentColor: SIDE_COLOR[tile.ownerIndex],
      imageUrl: getTroopImageUrl(tile.ownerIndex, tile.kind), badgeText: badge ? `Number ${badge}` : 'No number', stamp,
    };
  };
  const told = untilTold(state, scene.id);
  const medals = (seat: 0 | 1, stamp?: Stamp): CombatantPanelData => ({
    roleLabel: who(seat), name: medalsOf(state, told.players[seat].medals), accentColor: SIDE_COLOR[seat], imageUrl: MEDAL_IMAGE_URL, stamp,
  });
  const won = (n: number): Badge => ({ primary: `+${n}`, secondary: n === 1 ? 'medal' : 'medals', tone: 'gold' });
  switch (scene.kind) {
    case 'clash':
      return {
        left: troop(scene.tile, { text: 'WINS', tone: 'victory' }), right: troop(scene.covered, { text: 'COVERED', tone: 'destroyed' }),
        center: scene.medals ? won(scene.medals) : undefined,
      };
    case 'shot':
      return {
        left: troop({ id: 'xb42', kind: 'xb42', ownerIndex: scene.by }), right: troop(scene.tile, { text: 'SHOT', tone: 'destroyed' }),
        center: { primary: '−1', secondary: 'troop', tone: 'danger' },
      };
    case 'medals':
      return {
        left: medals(scene.owner, { text: `+${scene.medals}`, tone: 'gold' }), right: medals(rivalOf(scene.owner)),
        center: won(scene.medals),
      };
    case 'hq': {
      const rival = rivalOf(scene.by);
      return {
        left: scene.tile ? troop(scene.tile, { text: 'WALKS IN', tone: 'victory' }) : medals(scene.by),
        right: { roleLabel: who(rival), name: 'Headquarters', accentColor: SIDE_COLOR[rival], imageUrl: HQ_STAR[rival], stamp: { text: 'TAKEN', tone: 'destroyed' } },
      };
    }
    case 'stuck':
      return { left: medals(0), right: medals(1), center: { primary: `${told.players[0].medals} : ${told.players[1].medals}`, secondary: 'medals', tone: 'gold' } };
  }
}

/** One big moment of a move. */
export const ToyBattleScene: React.FC<{
  state: ToyBattleState;
  scene: ToyScene;
  reader: Reader;
  peeking: boolean;
  onPeek: () => void;
  onDisable: () => void;
  onClose: () => void;
}> = ({ state, scene, reader, peeking, onPeek, onDisable, onClose }) => {
  const { kicker, title, text } = sceneText(state, scene, reader);
  const { left, right, center } = picturesOf(state, scene, reader);
  return (
    <CombatCutsceneModal
      kicker={kicker} title={title} subtitle={text} accentColor={SIDE_COLOR[scene.kind === 'medals' ? scene.owner : scene.by]}
      leftSide={left} rightSide={right} centerBadge={center} autoCloseMs={SCENE_MS}
      peekBoard={peeking} onTogglePeek={onPeek} onDisableCutscenes={onDisable} onClose={onClose}
    />
  );
};

/** Who won, and why. The board stays behind it, one tap away. */
export const ToyBattleResult: React.FC<{ state: ToyBattleState; reader: Reader; onLook: () => void; children: React.ReactNode }> = ({ state, reader, onLook, children }) => {
  const end = outcome(state, reader);
  if (!end) return null;
  return (
    <div className="tb-result" role="dialog" aria-modal="true" aria-label={end.title}>
      <div>
        <img className="tb-result-medal" src={MEDAL_IMAGE_URL} alt="" />
        <h2>{end.title}</h2>
        <p>{end.reason}</p>
        <ul aria-label="Medals">
          {state.players.map((p, i) => (
            <li key={p.id} className={i === 0 ? 'is-blue' : 'is-red'} data-winner={state.winnerIndex === i || undefined}>
              <img src={HQ_STAR[i as 0 | 1]} alt="" />
              <span>{i === reader ? 'You' : p.name}</span>
              <b><img src={MEDAL_IMAGE_URL} alt="" />{medalsOf(state, p.medals)}</b>
            </li>
          ))}
        </ul>
        {children}
        <button type="button" className="tb-link" onClick={onLook}>Look at the board</button>
      </div>
    </div>
  );
};
