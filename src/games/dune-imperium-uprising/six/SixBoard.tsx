import React from 'react';
import { DIU_TOKEN_ASSETS } from '../assets';
import { SEAT_COLORS, SIX_ASSETS, conflictImg, contractImg, leaderImg } from './assets';
import {
  ALLIANCE_AT, BOARD_H, BOARD_W, BONUS_AT, BONUS_TOKEN_AT, CONFLICT_AT, CONFLICT_BOX, CONFLICT_DECK_BOX, CONTRACT_BOX, CONTROL_AT,
  COUNCIL_AT, CUBE_X, GARRISON_AT, HOOKS_AT, PERSONAL_ART, PERSONAL_BOX, PERSONAL_CUBE_Y, PERSONAL_H, PERSONAL_W, POST_AT, SPACE_ART,
  SPACE_BOX, WALL_AT, combatAt, cubeY, scoreAt, type Box,
} from './boardLayout';
import { BOARD_TRACKS, CONFLICTS, CONTRACTS, MAKER_SPACES, POST_IDS, POST_NAMES, SPACES, SPACE_IDS } from './data';
import { SEATS, TOKEN_NAMES, agentsAt, strengthOf } from './engine';
import type { AgentToken, ControlSpace, PostId, Seat, SixState, SpaceId } from './types';

const at = ([x, y]: [number, number], w = BOARD_W, h = BOARD_H): React.CSSProperties => ({ left: `${(x / w) * 100}%`, top: `${(y / h) * 100}%` });
const box = ([l, t, r, b]: Box, w = BOARD_W, h = BOARD_H): React.CSSProperties => ({ left: `${(l / w) * 100}%`, top: `${(t / h) * 100}%`, width: `${((r - l) / w) * 100}%`, height: `${((b - t) / h) * 100}%` });
const seatVar = (seat: Seat) => ({ ['--seat' as string]: SEAT_COLORS[seat] });

/** A Commander's tokens are shields with an arrow; an Ally's are standing figures. */
export const AgentPiece: React.FC<{ s: SixState; seat: Seat; token: AgentToken }> = ({ s, seat, token }) => {
  const p = s.players[seat]!;
  return (
    <span className={`dsx-agent ${p.commander ? 'is-commander' : ''}`} style={seatVar(seat)} title={`${p.name}: ${TOKEN_NAMES[token]}`}>
      {p.commander
        ? <span className="dsx-shield"><img src={leaderImg(p.leader)} alt="" /><b>{token === 'left' ? '←' : token === 'right' ? '→' : '↔'}</b></span>
        : <><img src={DIU_TOKEN_ASSETS.agent} alt="" />{token === 'sm' && <b className="dsx-sm">⚔</b>}</>}
    </span>
  );
};

interface SpaceProps {
  s: SixState;
  legal: ReadonlySet<SpaceId>;
  focus: SpaceId | null;
  onSpace: (id: SpaceId) => void;
}
export interface SixBoardProps extends SpaceProps {
  posts: ReadonlySet<PostId>;
  onPost: (id: PostId) => void;
  onConflict: () => void;
  onContract: (id: string) => void;
}

export const SixBoard: React.FC<SixBoardProps> = ({ s, legal, focus, posts, onSpace, onPost, onConflict, onContract }) => {
  const council = SEATS.filter((x) => s.players[x]!.council);
  const allies: Seat[] = [1, 2, 4, 5];
  const conflict = s.conflict ? CONFLICTS[s.conflict] : null;
  return (
    <div className="dsx-board" role="group" aria-label="Six-player game board">
      <img className="dsx-board-art" src={SIX_ASSETS.board} alt="" draggable={false} />

      {SPACE_IDS.filter((id) => SPACE_BOX[id]).map((id) => (
        <button
          key={id} type="button" style={box(SPACE_BOX[id]!)}
          className={`dsx-space ${legal.has(id) ? 'is-legal' : ''} ${focus === id ? 'is-focus' : ''}`}
          aria-label={`${SPACES[id].name}. ${SPACES[id].text}`} title={SPACES[id].name} onClick={() => onSpace(id)}
        />
      ))}

      {s.contracts.slice(0, 2).map((c, i) => (
        <button key={c.uid} type="button" className="dsx-slot" style={box(CONTRACT_BOX[i]!)} aria-label={`Contract: ${CONTRACTS[c.id]!.name}`} onClick={() => onContract(c.id)}>
          <img src={contractImg(c.id)} alt="" />
        </button>
      ))}
      {conflict && (
        <button type="button" className="dsx-slot is-card" style={box(CONFLICT_BOX)} aria-label={`Conflict: ${conflict.name}`} onClick={onConflict}>
          <img src={conflictImg(conflict.id)} alt="" />
        </button>
      )}
      {s.conflictDeck.length > 0 && (
        <span className="dsx-slot is-card is-static" style={box(CONFLICT_DECK_BOX)}>
          <img src={CONFLICTS[s.conflictDeck[0]!]!.level === 2 ? SIX_ASSETS.conflict2Back : SIX_ASSETS.conflict3Back} alt="" />
          <b>{s.conflictDeck.length}</b>
        </span>
      )}

      {POST_IDS.map((id) => {
        const here = s.posts[id] ?? [];
        const open = posts.has(id);
        return (
          <React.Fragment key={id}>
            {open && <button type="button" className="dsx-post is-open" style={at(POST_AT[id])} aria-label={`Observation post: ${POST_NAMES[id]}`} title={POST_NAMES[id]} onClick={() => onPost(id)} />}
            {here.length > 0 && (
              <span className="dsx-spies" style={at(POST_AT[id])}>
                {here.map((seat) => <span key={seat} className="dsx-spy" style={seatVar(seat)}><img src={DIU_TOKEN_ASSETS.spy} alt={`${s.players[seat]!.name}'s Spy`} /></span>)}
              </span>
            )}
          </React.Fragment>
        );
      })}

      <div className="dsx-pieces">
        {SPACE_IDS.filter((id) => SPACE_ART[id] && agentsAt(s, id).length).map((id) => (
          <span key={id} className="dsx-at" style={at(SPACE_ART[id]!)}>{agentsAt(s, id).map((a) => <AgentPiece key={a.seat} s={s} seat={a.seat} token={a.token} />)}</span>
        ))}
        {council.map((seat, i) => <span key={seat} className="dsx-council" style={{ ...at(COUNCIL_AT[i]!), ...seatVar(seat) }} />)}
        {MAKER_SPACES.filter((m) => s.bonusSpice[m]).map((m) => (
          <span key={m} className="dsx-bonus" style={at(BONUS_AT[m]!)}><img src={DIU_TOKEN_ASSETS.spice} alt="" /><b>+{s.bonusSpice[m]}</b></span>
        ))}
        {(Object.keys(CONTROL_AT) as ControlSpace[]).filter((c) => s.control[c] != null).map((c) => (
          <span key={c} className="dsx-flag" style={{ ...at(CONTROL_AT[c]), ...seatVar(s.control[c]!) }} />
        ))}
        {s.shieldWall && <span className="dsx-wall" style={at(WALL_AT)}>Shield Wall</span>}

        {BOARD_TRACKS.map((t) => (
          <React.Fragment key={t}>
            {allies.map((seat) => <i key={seat} className="dsx-cube" style={{ ...at([CUBE_X[seat]!, cubeY(t, s.players[seat]!.influence[t])]), ...seatVar(seat) }} />)}
            {s.alliances[t] != null && <span className="dsx-alliance" style={{ ...at(ALLIANCE_AT[t]), ...seatVar(s.alliances[t]!) }}>Alliance</span>}
          </React.Fragment>
        ))}

        {SEATS.map((seat) => {
          const p = s.players[seat]!;
          const same = SEATS.filter((x) => Math.min(13, s.players[x]!.vp) === Math.min(13, p.vp));
          const i = same.indexOf(seat);
          const [x, y] = scoreAt(p.vp);
          return <i key={seat} className="dsx-disc" style={{ ...at([x + (i % 3 - Math.min(2, same.length - 1) / 2) * 30, y + (same.length > 3 ? (i < 3 ? -15 : 15) : 0)]), ...seatVar(seat) }} />;
        })}

        {allies.map((seat) => {
          const p = s.players[seat]!;
          const n = strengthOf(s, seat);
          const same = allies.filter((x) => strengthOf(s, x) === n);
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
            </React.Fragment>
          );
        })}
        {SEATS.filter((x) => s.players[x]!.swordmasterBonus).map((seat) => <span key={seat} className="dsx-swords" style={{ ...at(BONUS_TOKEN_AT[seat]!), ...seatVar(seat) }}>+2⚔</span>)}
        {s.hooks && [2, 4].map((seat) => <img key={seat} className="dsx-hooks" style={at(HOOKS_AT[seat]!)} src={DIU_TOKEN_ASSETS.makerHooks} alt="Maker Hooks" />)}
      </div>
    </div>
  );
};

/** A Commander's personal board: two spaces and their own Influence track. */
export const PersonalBoard: React.FC<SpaceProps & { seat: 0 | 3 }> = ({ s, seat, legal, focus, onSpace }) => {
  const spaces: SpaceId[] = seat === 0 ? ['hardyWarriors', 'desertMastery'] : ['sardaukar', 'vastWealth'];
  const track = seat === 0 ? 'fremen' : 'emperor';
  return (
    <div className="dsx-personal" role="group" aria-label={`${s.players[seat]!.name}'s personal board`}>
      <img className="dsx-board-art" src={seat === 0 ? SIX_ASSETS.fremenBoard : SIX_ASSETS.emperorBoard} alt="" draggable={false} />
      {spaces.map((id) => (
        <button key={id} type="button" style={box(PERSONAL_BOX[id]!, PERSONAL_W, PERSONAL_H)} className={`dsx-space ${legal.has(id) ? 'is-legal' : ''} ${focus === id ? 'is-focus' : ''}`} aria-label={`${SPACES[id].name}. ${SPACES[id].text}`} title={SPACES[id].name} onClick={() => onSpace(id)} />
      ))}
      <div className="dsx-pieces">
        {spaces.map((id) => <span key={id} className="dsx-at" style={at(PERSONAL_ART[id]!, PERSONAL_W, PERSONAL_H)}>{agentsAt(s, id).map((a) => <AgentPiece key={a.token} s={s} seat={a.seat} token={a.token} />)}</span>)}
        <i className="dsx-cube" style={{ ...at([212, PERSONAL_CUBE_Y[s.players[seat]!.influence[track]]!], PERSONAL_W, PERSONAL_H), ...seatVar(seat) }} />
      </div>
    </div>
  );
};
