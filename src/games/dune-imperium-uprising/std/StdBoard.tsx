import React, { useRef } from 'react';
import { useGlide } from '../../../hub/useGlide';
import { DIU_TOKEN_ASSETS } from '../assets';
import type { ControlSpace } from '../six/types';
import { placesOn, seatVar, Spaces, SpyPosts, Troops, type BoardProps } from '../table/pieces';
import { STD_ASSETS, contractImg } from './assets';
import {
  ALLIANCE_AT, BOARD_H, BOARD_W, BONUS_AT, CONFLICT_AT, CONTRACT_BOX, CONTROL_AT, COUNCIL_AT, CUBE_X, GARRISON_AT, HOOKS_AT,
  POST_AT, SPACE_ART, SPACE_BOX, WALL_AT, combatAt, cubeY, scoreAt,
} from './boardLayout';
import { CONTRACTS, FACTIONS, MAKER_SPACES, POST_NAMES, SPACE_IDS } from './data';
import { agentsAt, strengthOf } from './engine';
import type { StdSpaceId, StdState } from './types';

const { at, box } = placesOn(BOARD_W, BOARD_H);

export const StdBoard: React.FC<BoardProps<StdState>> = ({ s, legal, focus, posts, hold, onSpace, onHover, onPost, onContract }) => {
  const ref = useRef<HTMLDivElement>(null);
  useGlide(ref, s.seed, { hold });
  const seats = s.players.map((p) => p.seat);
  return (
    <div ref={ref} className="dsx-board" style={{ aspectRatio: `${BOARD_W} / ${BOARD_H}` }} role="group" aria-label="Game board">
      <img className="dsx-board-art" src={STD_ASSETS.board} alt="" draggable={false} />
      <Spaces s={s} legal={legal} focus={focus} onSpace={onSpace} onHover={onHover} ids={SPACE_IDS} styleOf={(id) => box(SPACE_BOX[id as StdSpaceId])} />

      {s.contracts.slice(0, 2).map((c, i) => (
        <button key={c.uid} type="button" className="dsx-slot" style={box(CONTRACT_BOX[i]!)} aria-label={`Contract: ${CONTRACTS[c.id]!.name}`} onClick={() => onContract(c.id)}>
          <img src={contractImg(c.id)} alt="" />
        </button>
      ))}
      <SpyPosts s={s} posts={posts} onPost={onPost} spots={POST_AT} names={POST_NAMES} at={at} />

      <div className="dsx-pieces">
        {SPACE_IDS.filter((id) => agentsAt(s, id).length).map((id) => (
          <span key={id} className="dsx-at" style={at(SPACE_ART[id])}>
            {agentsAt(s, id).map((seat) => <span key={seat} className="dsx-agent" style={seatVar(s, seat)} data-glide={`agent-${seat}-${id}`} data-glide-from={`seat-${seat}`}><img src={DIU_TOKEN_ASSETS.agent} alt="" /></span>)}
          </span>
        ))}
        {seats.filter((x) => s.players[x]!.council).map((seat, i) => <span key={seat} className="dsx-council" style={{ ...at(COUNCIL_AT[i]!), ...seatVar(s, seat) }} data-glide={`council-${seat}`} data-glide-from={`seat-${seat}`} />)}
        {MAKER_SPACES.filter((m) => s.bonusSpice[m]).map((m) => (
          <span key={m} className="dsx-bonus" style={at(BONUS_AT[m]!)}><img src={DIU_TOKEN_ASSETS.spice} alt="" /><b>+{s.bonusSpice[m]}</b></span>
        ))}
        {(Object.keys(CONTROL_AT) as ControlSpace[]).filter((c) => s.control[c] != null).map((c) => (
          <span key={c} className="dsx-flag" style={{ ...at(CONTROL_AT[c]), ...seatVar(s, s.control[c]!) }} data-glide={`flag-${c}-${s.control[c]}`} data-glide-from={`seat-${s.control[c]}`} />
        ))}
        {s.shieldWall && <span className="dsx-wall" style={at(WALL_AT)}>Shield Wall</span>}

        {FACTIONS.map((f) => (
          <React.Fragment key={f}>
            {seats.map((seat) => <i key={seat} className="dsx-cube" style={{ ...at([CUBE_X[seat]!, cubeY(f, s.players[seat]!.influence[f])]), ...seatVar(s, seat) }} data-glide={`cube-${f}-${seat}`} />)}
            {s.alliances[f] != null && <span className="dsx-alliance" style={{ ...at(ALLIANCE_AT[f]), ...seatVar(s, s.alliances[f]!) }} data-glide={`alliance-${f}-${s.alliances[f]}`} data-glide-from={`seat-${s.alliances[f]}`}>Alliance</span>}
          </React.Fragment>
        ))}

        {seats.map((seat) => {
          const p = s.players[seat]!;
          const same = seats.filter((x) => Math.min(13, s.players[x]!.vp) === Math.min(13, p.vp));
          const i = same.indexOf(seat);
          const [x, y] = scoreAt(p.vp);
          return <i key={seat} className="dsx-disc" style={{ ...at([x + (i % 2 - 0.5) * (same.length > 1 ? 30 : 0), y + (same.length > 2 ? (i < 2 ? -15 : 15) : 0)]), ...seatVar(s, seat) }} data-glide={`points-${seat}`} />;
        })}

        {seats.map((seat) => {
          const n = strengthOf(s, seat);
          const same = seats.filter((x) => strengthOf(s, x) === n);
          const [x, y] = combatAt(n);
          return (
            <React.Fragment key={seat}>
              <Troops s={s} seat={seat} home={at(GARRISON_AT[seat]!)} fight={at(CONFLICT_AT[seat]!)} />
              <span className="dsx-marker" style={{ ...at([x + (same.indexOf(seat) - (same.length - 1) / 2) * 22, y]), ...seatVar(s, seat) }} data-glide={`strength-${seat}`}>{n > 20 ? '+20' : ''}</span>
              {s.players[seat]!.hooks && <img className="dsx-hooks" style={at(HOOKS_AT[seat]!)} src={DIU_TOKEN_ASSETS.makerHooks} alt={`Maker Hooks of ${s.players[seat]!.name}`} data-glide={`hooks-${seat}`} />}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
