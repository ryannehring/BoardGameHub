import React from 'react';
import { DIU_TOKEN_ASSETS } from '../assets';
import type { ControlSpace, PostId } from '../six/types';
import { SEAT_COLORS, STD_ASSETS, contractImg } from './assets';
import {
  ALLIANCE_AT, BOARD_H, BOARD_W, BONUS_AT, CONFLICT_AT, CONTRACT_BOX, CONTROL_AT, COUNCIL_AT, CUBE_X, GARRISON_AT, HOOKS_AT,
  POST_AT, SPACE_ART, SPACE_BOX, WALL_AT, combatAt, cubeY, scoreAt, type Box,
} from './boardLayout';
import { CONTRACTS, FACTIONS, MAKER_SPACES, POST_IDS, POST_NAMES, SPACES, SPACE_IDS } from './data';
import { agentsAt, strengthOf } from './engine';
import type { Seat, StdSpaceId, StdState } from './types';

const at = ([x, y]: [number, number]): React.CSSProperties => ({ left: `${(x / BOARD_W) * 100}%`, top: `${(y / BOARD_H) * 100}%` });
const box = ([l, t, r, b]: Box): React.CSSProperties => ({ left: `${(l / BOARD_W) * 100}%`, top: `${(t / BOARD_H) * 100}%`, width: `${((r - l) / BOARD_W) * 100}%`, height: `${((b - t) / BOARD_H) * 100}%` });
const seatVar = (seat: Seat) => ({ ['--seat' as string]: SEAT_COLORS[seat] });

export interface StdBoardProps {
  s: StdState;
  legal: ReadonlySet<StdSpaceId>;
  focus: StdSpaceId | null;
  posts: ReadonlySet<PostId>;
  onSpace: (id: StdSpaceId) => void;
  onPost: (id: PostId) => void;
  onContract: (id: string) => void;
}

export const StdBoard: React.FC<StdBoardProps> = ({ s, legal, focus, posts, onSpace, onPost, onContract }) => {
  const seats = s.players.map((p) => p.seat);
  const council = seats.filter((x) => s.players[x]!.council);
  return (
    <div className="dsx-board" style={{ aspectRatio: `${BOARD_W} / ${BOARD_H}` }} role="group" aria-label="Game board">
      <img className="dsx-board-art" src={STD_ASSETS.board} alt="" draggable={false} />

      {SPACE_IDS.map((id) => (
        <button
          key={id} type="button" style={box(SPACE_BOX[id])}
          className={`dsx-space ${legal.has(id) ? 'is-legal' : ''} ${focus === id ? 'is-focus' : ''}`}
          aria-label={`${SPACES[id].name}. ${SPACES[id].text}`} title={SPACES[id].name} onClick={() => onSpace(id)}
        />
      ))}

      {s.contracts.slice(0, 2).map((c, i) => (
        <button key={c.uid} type="button" className="dsx-slot" style={box(CONTRACT_BOX[i]!)} aria-label={`Contract: ${CONTRACTS[c.id]!.name}`} onClick={() => onContract(c.id)}>
          <img src={contractImg(c.id)} alt="" />
        </button>
      ))}

      {POST_IDS.map((id) => {
        const here = s.posts[id] ?? [];
        const spot = POST_AT[id];
        if (!spot) return null;
        return (
          <React.Fragment key={id}>
            {posts.has(id) && <button type="button" className="dsx-post is-open" style={at(spot)} aria-label={`Observation post: ${POST_NAMES[id]}`} title={POST_NAMES[id]} onClick={() => onPost(id)} />}
            {here.length > 0 && (
              <span className="dsx-spies" style={at(spot)}>
                {here.map((seat) => <span key={seat} className="dsx-spy" style={seatVar(seat)}><img src={DIU_TOKEN_ASSETS.spy} alt={`${s.players[seat]!.name}'s Spy`} /></span>)}
              </span>
            )}
          </React.Fragment>
        );
      })}

      <div className="dsx-pieces">
        {SPACE_IDS.filter((id) => agentsAt(s, id).length).map((id) => (
          <span key={id} className="dsx-at" style={at(SPACE_ART[id])}>
            {agentsAt(s, id).map((seat) => <span key={seat} className="dsx-agent" style={seatVar(seat)} title={s.players[seat]!.name}><img src={DIU_TOKEN_ASSETS.agent} alt="" /></span>)}
          </span>
        ))}
        {council.map((seat, i) => <span key={seat} className="dsx-council" style={{ ...at(COUNCIL_AT[i]!), ...seatVar(seat) }} />)}
        {MAKER_SPACES.filter((m) => s.bonusSpice[m]).map((m) => (
          <span key={m} className="dsx-bonus" style={at(BONUS_AT[m]!)}><img src={DIU_TOKEN_ASSETS.spice} alt="" /><b>+{s.bonusSpice[m]}</b></span>
        ))}
        {(Object.keys(CONTROL_AT) as ControlSpace[]).filter((c) => s.control[c] != null).map((c) => (
          <span key={c} className="dsx-flag" style={{ ...at(CONTROL_AT[c]), ...seatVar(s.control[c]!) }} />
        ))}
        {s.shieldWall && <span className="dsx-wall" style={at(WALL_AT)}>Shield Wall</span>}

        {FACTIONS.map((f) => (
          <React.Fragment key={f}>
            {seats.map((seat) => <i key={seat} className="dsx-cube" style={{ ...at([CUBE_X[seat]!, cubeY(f, s.players[seat]!.influence[f])]), ...seatVar(seat) }} />)}
            {s.alliances[f] != null && <span className="dsx-alliance" style={{ ...at(ALLIANCE_AT[f]), ...seatVar(s.alliances[f]!) }}>Alliance</span>}
          </React.Fragment>
        ))}

        {seats.map((seat) => {
          const p = s.players[seat]!;
          const same = seats.filter((x) => Math.min(13, s.players[x]!.vp) === Math.min(13, p.vp));
          const i = same.indexOf(seat);
          const [x, y] = scoreAt(p.vp);
          return <i key={seat} className="dsx-disc" style={{ ...at([x + (i % 2 - 0.5) * (same.length > 1 ? 30 : 0), y + (same.length > 2 ? (i < 2 ? -15 : 15) : 0)]), ...seatVar(seat) }} />;
        })}

        {seats.map((seat) => {
          const p = s.players[seat]!;
          const n = strengthOf(s, seat);
          const same = seats.filter((x) => strengthOf(s, x) === n);
          const [cx, cy] = combatAt(n);
          return (
            <React.Fragment key={seat}>
              {p.garrison > 0 && <span className="dsx-force" style={{ ...at(GARRISON_AT[seat]!), ...seatVar(seat) }}><img src={DIU_TOKEN_ASSETS.troop} alt="" /><b>{p.garrison}</b></span>}
              {(p.troops > 0 || p.worms > 0) && (
                <span className="dsx-force is-conflict" style={{ ...at(CONFLICT_AT[seat]!), ...seatVar(seat) }}>
                  {p.troops > 0 && <span><img src={DIU_TOKEN_ASSETS.troop} alt="" /><b>{p.troops}</b></span>}
                  {p.worms > 0 && <span><img src={DIU_TOKEN_ASSETS.sandworm} alt="" /><b>{p.worms}</b></span>}
                </span>
              )}
              <span className="dsx-marker" style={{ ...at([cx + (same.indexOf(seat) - (same.length - 1) / 2) * 22, cy]), ...seatVar(seat) }}>{n > 20 ? '+20' : ''}</span>
              {p.hooks && <img className="dsx-hooks" style={at(HOOKS_AT[seat]!)} src={DIU_TOKEN_ASSETS.makerHooks} alt={`${p.name}'s Maker Hooks`} />}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
