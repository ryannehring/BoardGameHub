import React, { useRef } from 'react';
import { useGlide } from '../../../hub/useGlide';
import { DIU_TOKEN_ASSETS } from '../assets';
import type { SpaceKey } from '../table/facts';
import { placesOn, seatVar, Spaces, SpyPosts, Troops, type BoardProps } from '../table/pieces';
import { SIX_ASSETS, conflictImg, contractImg, leaderImg } from './assets';
import {
  ALLIANCE_AT, BOARD_H, BOARD_W, BONUS_AT, BONUS_TOKEN_AT, CONFLICT_AT, CONFLICT_BOX, CONFLICT_DECK_BOX, CONTRACT_BOX, CONTROL_AT,
  COUNCIL_AT, CUBE_X, GARRISON_AT, HOOKS_AT, PERSONAL_ART, PERSONAL_BOX, PERSONAL_CUBE_Y, PERSONAL_H, PERSONAL_W, POST_AT, SPACE_ART,
  SPACE_BOX, WALL_AT, combatAt, cubeY, scoreAt,
} from './boardLayout';
import { BOARD_TRACKS, CONFLICTS, CONTRACTS, MAKER_SPACES, POST_NAMES, SPACE_IDS } from './data';
import { SEATS, TOKEN_NAMES, agentsAt, strengthOf } from './engine';
import type { AgentToken, ControlSpace, Seat, SixState, SpaceId } from './types';

const { at, box } = placesOn(BOARD_W, BOARD_H);
const own = placesOn(PERSONAL_W, PERSONAL_H);
const ON_BOARD = SPACE_IDS.filter((id) => SPACE_BOX[id]);
const ALLIES: Seat[] = [1, 2, 4, 5];

/** A Commander's tokens are shields with an arrow; an Ally's are standing figures. */
const AgentPiece: React.FC<{ s: SixState; seat: Seat; token: AgentToken; space: SpaceId }> = ({ s, seat, token, space }) => {
  const p = s.players[seat]!;
  return (
    <span className={`dsx-agent ${p.commander ? 'is-commander' : ''}`} style={seatVar(s, seat)} title={`${p.name}: ${TOKEN_NAMES[token]}`} data-glide={`agent-${seat}-${space}`} data-glide-from={`seat-${seat}`}>
      {p.commander
        ? <span className="dsx-shield"><img src={leaderImg(p.leader)} alt="" /><b>{token === 'left' ? '←' : token === 'right' ? '→' : '↔'}</b></span>
        : <><img src={DIU_TOKEN_ASSETS.agent} alt="" />{token === 'sm' && <b className="dsx-sm">⚔</b>}</>}
    </span>
  );
};

export const SixBoard: React.FC<BoardProps<SixState>> = ({ s, legal, focus, posts, hold, onSpace, onHover, onPost, onConflict, onContract }) => {
  const ref = useRef<HTMLDivElement>(null);
  useGlide(ref, s.seed, { hold });
  const conflict = s.conflict ? CONFLICTS[s.conflict] : null;
  return (
    <div ref={ref} className="dsx-board" role="group" aria-label="Game board for six players">
      <img className="dsx-board-art" src={SIX_ASSETS.board} alt="" draggable={false} />
      <Spaces s={s} legal={legal} focus={focus} onSpace={onSpace} onHover={onHover} ids={ON_BOARD} styleOf={(id) => box(SPACE_BOX[id as SpaceId]!)} />

      {s.contracts.slice(0, 2).map((c, i) => (
        <button key={c.uid} type="button" className="dsx-slot" style={box(CONTRACT_BOX[i]!)} aria-label={`Contract: ${CONTRACTS[c.id]!.name}`} onClick={() => onContract(c.id)}>
          <img src={contractImg(c.id)} alt="" />
        </button>
      ))}
      {conflict && (
        <button type="button" className="dsx-slot is-card" style={box(CONFLICT_BOX)} aria-label={`Prize card: ${conflict.name}`} onClick={onConflict}>
          <img src={conflictImg(conflict.id)} alt="" />
        </button>
      )}
      {s.conflictDeck.length > 0 && (
        <span className="dsx-slot is-card is-static" style={box(CONFLICT_DECK_BOX)}>
          <img src={CONFLICTS[s.conflictDeck[0]!]!.level === 2 ? SIX_ASSETS.conflict2Back : SIX_ASSETS.conflict3Back} alt="" />
          <b>{s.conflictDeck.length}</b>
        </span>
      )}
      <SpyPosts s={s} posts={posts} onPost={onPost} spots={POST_AT} names={POST_NAMES} at={at} />

      <div className="dsx-pieces">
        {ON_BOARD.filter((id) => agentsAt(s, id).length).map((id) => (
          <span key={id} className="dsx-at" style={at(SPACE_ART[id]!)}>{agentsAt(s, id).map((a) => <AgentPiece key={a.seat} s={s} seat={a.seat} token={a.token} space={id} />)}</span>
        ))}
        {SEATS.filter((x) => s.players[x]!.council).map((seat, i) => <span key={seat} className="dsx-council" style={{ ...at(COUNCIL_AT[i]!), ...seatVar(s, seat) }} data-glide={`council-${seat}`} data-glide-from={`seat-${seat}`} />)}
        {MAKER_SPACES.filter((m) => s.bonusSpice[m]).map((m) => (
          <span key={m} className="dsx-bonus" style={at(BONUS_AT[m]!)}><img src={DIU_TOKEN_ASSETS.spice} alt="" /><b>+{s.bonusSpice[m]}</b></span>
        ))}
        {(Object.keys(CONTROL_AT) as ControlSpace[]).filter((c) => s.control[c] != null).map((c) => (
          <span key={c} className="dsx-flag" style={{ ...at(CONTROL_AT[c]), ...seatVar(s, s.control[c]!) }} data-glide={`flag-${c}-${s.control[c]}`} data-glide-from={`seat-${s.control[c]}`} />
        ))}
        {s.shieldWall && <span className="dsx-wall" style={at(WALL_AT)}>Shield Wall</span>}

        {BOARD_TRACKS.map((t) => (
          <React.Fragment key={t}>
            {ALLIES.map((seat) => <i key={seat} className="dsx-cube" style={{ ...at([CUBE_X[seat]!, cubeY(t, s.players[seat]!.influence[t])]), ...seatVar(s, seat) }} data-glide={`cube-${t}-${seat}`} />)}
            {s.alliances[t] != null && <span className="dsx-alliance" style={{ ...at(ALLIANCE_AT[t]), ...seatVar(s, s.alliances[t]!) }} data-glide={`alliance-${t}-${s.alliances[t]}`} data-glide-from={`seat-${s.alliances[t]}`}>Alliance</span>}
          </React.Fragment>
        ))}

        {SEATS.map((seat) => {
          const p = s.players[seat]!;
          const same = SEATS.filter((x) => Math.min(13, s.players[x]!.vp) === Math.min(13, p.vp));
          const i = same.indexOf(seat);
          const [x, y] = scoreAt(p.vp);
          return <i key={seat} className="dsx-disc" style={{ ...at([x + (i % 3 - Math.min(2, same.length - 1) / 2) * 30, y + (same.length > 3 ? (i < 3 ? -15 : 15) : 0)]), ...seatVar(s, seat) }} data-glide={`points-${seat}`} />;
        })}

        {ALLIES.map((seat) => {
          const n = strengthOf(s, seat);
          const same = ALLIES.filter((x) => strengthOf(s, x) === n);
          const [x, y] = combatAt(n);
          return (
            <React.Fragment key={seat}>
              <Troops s={s} seat={seat} home={at(GARRISON_AT[seat]!)} fight={at(CONFLICT_AT[seat]!)} />
              <span className="dsx-marker" style={{ ...at([x + (same.indexOf(seat) - (same.length - 1) / 2) * 22, y]), ...seatVar(s, seat) }} data-glide={`strength-${seat}`}>{n > 20 ? '+20' : ''}</span>
            </React.Fragment>
          );
        })}
        {SEATS.filter((x) => s.players[x]!.swordmasterBonus).map((seat) => <span key={seat} className="dsx-swords" style={{ ...at(BONUS_TOKEN_AT[seat]!), ...seatVar(s, seat) }}>+2⚔</span>)}
        {s.hooks && [2, 4].map((seat) => <img key={seat} className="dsx-hooks" style={at(HOOKS_AT[seat]!)} src={DIU_TOKEN_ASSETS.makerHooks} alt="Maker Hooks" />)}
      </div>
    </div>
  );
};

/** A Commander's personal board: two spaces and their own Influence track. */
export const PersonalBoard: React.FC<Pick<BoardProps<SixState>, 's' | 'legal' | 'focus' | 'hold' | 'onSpace' | 'onHover'> & { seat: 0 | 3 }> = ({ s, seat, legal, focus, hold, onSpace, onHover }) => {
  const ref = useRef<HTMLDivElement>(null);
  useGlide(ref, s.seed, { hold });
  const spaces: SpaceId[] = seat === 0 ? ['hardyWarriors', 'desertMastery'] : ['sardaukar', 'vastWealth'];
  const track = seat === 0 ? 'fremen' : 'emperor';
  return (
    <div ref={ref} className="dsx-personal" role="group" aria-label={`Own board of ${s.players[seat]!.name}`}>
      <img className="dsx-board-art" src={seat === 0 ? SIX_ASSETS.fremenBoard : SIX_ASSETS.emperorBoard} alt="" draggable={false} />
      <Spaces s={s} legal={legal} focus={focus} onSpace={onSpace} onHover={onHover} ids={spaces} styleOf={(id: SpaceKey) => own.box(PERSONAL_BOX[id as SpaceId]!)} />
      <div className="dsx-pieces">
        {spaces.map((id) => <span key={id} className="dsx-at" style={own.at(PERSONAL_ART[id]!)}>{agentsAt(s, id).map((a) => <AgentPiece key={a.token} s={s} seat={a.seat} token={a.token} space={id} />)}</span>)}
        <i className="dsx-cube" style={{ ...own.at([212, PERSONAL_CUBE_Y[s.players[seat]!.influence[track]]!]), ...seatVar(s, seat) }} data-glide={`cube-${track}-${seat}`} />
      </div>
    </div>
  );
};
