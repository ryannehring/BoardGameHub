import React, { useEffect, useState } from 'react';
import type { LobbyState } from '../../../hub/lanSync';
import { TvLobby, TvTable } from '../../../hub/tvRoom';
import {
  getHothCardImage,
  HOTH_DIE_FACE_IMG,
  HOTH_EMBLEM_IMG,
  HOTH_LEADER_IMG,
  HOTH_MEDAL_IMG,
  HOTH_TERRAIN_IMG,
  TERRAIN_RULES_SHORT,
} from '../hothAssets';
import { HothBoard, ScenarioMiniMap, type HothBoardProps } from '../HothBoard';
import { HOTH_DELUXE_ASSETS } from '../hothCutoutAssets';
import {
  cardDef,
  cardLabel,
  LEADERS,
  SCENARIO_BY_ID,
  SCENARIOS,
  type HothState,
  type LeaderId,
  type ScenarioId,
  type Side,
  type TerrainKind,
} from '../hothEngine';
import { publicLogText, seatDetail, seatsBySide, seatStatus, sideName, tvPhase, tvPrompt, waitingFor } from '../tvStatus';
import './hothTv.css';

const SIDE_COLOR: Record<Side, string> = { rebel: '#fb923c', empire: '#38bdf8' };
const NO_IDS: Set<string> = new Set();

interface HothTvLobbyProps {
  roomId: string;
  lobby: LobbyState;
  isHost: boolean;
  error: string | null;
  scenarioId: ScenarioId;
  leaders: Record<Side, LeaderId>;
  supportCards: React.ReactNode;
  onSettings: (patch: Record<string, unknown>) => void;
  onKick: (clientId: string) => void;
  onStart: () => void;
  onLeave: () => void;
}

export const HothTvLobby: React.FC<HothTvLobbyProps> = ({
  roomId, lobby, isHost, error, scenarioId, leaders, supportCards, onSettings, onKick, onStart, onLeave,
}) => {
  const scenario = SCENARIO_BY_ID[scenarioId];
  const seats = seatsBySide(lobby.members);
  return (
    <TvLobby
      gameType="battle-of-hoth"
      roomId={roomId}
      lobby={lobby}
      isHost={isHost}
      seats={2}
      minPlayers={2}
      error={error}
      background={HOTH_DELUXE_ASSETS.tabletopBg}
      accent="#7dd3fc"
      describe={(m) => {
        const side: Side = seats.rebel === m ? 'rebel' : 'empire';
        return { image: HOTH_EMBLEM_IMG[side], color: SIDE_COLOR[side], detail: sideName(side) };
      }}
      options={
        <div className="hoth-tv-options">
          <div className="hoth-tv-map"><ScenarioMiniMap scenario={scenario} /></div>
          <div>
            <label>
              Mission
              <select value={scenarioId} disabled={!isHost} onChange={(e) => onSettings({ scenarioId: e.target.value })}>
                {SCENARIOS.map((sc, i) => <option key={sc.id} value={sc.id}>{i + 1}. {sc.name}</option>)}
              </select>
            </label>
            <p>{scenario.briefing}</p>
            <div className="hoth-tv-leaders">
              {(['rebel', 'empire'] as const).map((side) => (
                <div key={side} role="group" aria-label={`${sideName(side)} leader`} style={{ '--seat': SIDE_COLOR[side] } as React.CSSProperties}>
                  {LEADERS.filter((l) => l.side === side).map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      disabled={!isHost}
                      aria-pressed={leaders[side] === l.id}
                      onClick={() => onSettings({ [side === 'rebel' ? 'rebelLeader' : 'empireLeader']: l.id })}
                    >
                      <img src={HOTH_LEADER_IMG[l.id]} alt="" />
                      {l.name}
                    </button>
                  ))}
                </div>
              ))}
            </div>
            {supportCards}
          </div>
        </div>
      }
      onKick={onKick}
      onStart={onStart}
      onLeave={onLeave}
    />
  );
};

/** The order in play, or the one that ended the last turn. Null again when the player takes it back. */
function useShownCard(state: HothState): { side: Side; uid: string; live: boolean } | null {
  const [last, setLast] = useState<{ side: Side; uid: string; turn: number; seed?: number } | null>(null);
  const uid = state.pendingCardId;
  const side = state.players[state.active].side;
  useEffect(() => {
    if (uid) setLast({ side, uid, turn: state.turn, seed: state.seed });
  }, [uid, side, state.turn, state.seed]);
  if (uid) return { side, uid, live: true };
  const ended = last && last.seed === state.seed && last.turn < state.turn;
  return ended ? { side: last.side, uid: last.uid, live: false } : null;
}

interface HothTvTableProps {
  state: HothState;
  roomId: string;
  connected: boolean;
  menu: React.ReactNode;
  boardFx: Pick<HothBoardProps, 'activeRollPulse' | 'unitsWaveClass' | 'unitsItemStyle'>;
  showJoin: boolean;
  onShowJoin: (open: boolean) => void;
}

export const HothTvTable: React.FC<HothTvTableProps> = ({
  state, roomId, connected, menu, boardFx, showJoin, onShowJoin,
}) => {
  const card = useShownCard(state);
  const waiting = waitingFor(state);
  const lead = state.phase === 'over' && state.winner !== null ? state.players[state.winner] : waiting;
  const roll = state.lastRoll;
  const { ion } = SCENARIO_BY_ID[state.setup.scenarioId];
  const replacements = state.respawnNow + state.respawnNext;
  const counters = [
    ion && `Ion cannon ${state.ionCharge} of ${ion.need}`,
    (state.airTokens > 0 || (state.setup.scenarioId === 'outpost-attack' && !state.airUsed)) &&
      `Air reserve ${state.airTokens}`,
    replacements > 0 && `Replacements ${replacements}`,
  ].filter(Boolean);
  const terrains = [...new Set(Object.values(state.terrain))].filter((t: TerrainKind) => HOTH_TERRAIN_IMG[t]);

  return (
    <TvTable
      gameType="battle-of-hoth"
      roomId={roomId}
      connected={connected}
      kicker={`${state.scenarioName}, turn ${state.turn}`}
      phase={tvPhase(state)}
      prompt={{ ...tvPrompt(state), color: SIDE_COLOR[lead.side], image: HOTH_EMBLEM_IMG[lead.side] }}
      menu={menu}
      background={HOTH_DELUXE_ASSETS.tabletopBg}
      accent="#7dd3fc"
      side={
        <>
          {counters.length > 0 && <p className="hoth-tv-counters">{counters.map((c) => <b key={String(c)}>{c}</b>)}</p>}
          <section className="hoth-tv-card">
            <small>{card && !card.live ? 'Last card' : 'Card in play'}</small>
            {card ? (
              <>
                <img src={getHothCardImage(card.side, cardDef(card.uid).id)} alt="" />
                <strong>{cardLabel(card.uid).name}</strong>
                <span>{cardLabel(card.uid).text}</span>
              </>
            ) : (
              <img src={HOTH_DELUXE_ASSETS.commandCardBack} alt="No card yet" />
            )}
          </section>
          {roll && (
            <section className="hoth-tv-roll" aria-label="Last attack">
              <strong>{roll.attackerName} → {roll.targetName}</strong>
              <div>{roll.faces.map((face, i) => <img key={i} src={HOTH_DIE_FACE_IMG[face]} alt={face} />)}</div>
              <b>
                {roll.eliminated
                  ? 'Destroyed'
                  : `${roll.hits} ${roll.hits === 1 ? 'hit' : 'hits'}${
                      roll.retreats > 0 ? `, ${roll.retreats} ${roll.retreats === 1 ? 'retreat' : 'retreats'}` : ''
                    }`}
              </b>
            </section>
          )}
        </>
      }
      log={[...state.log].reverse().map((line) => ({ id: line.id, text: publicLogText(line.text) }))}
      board={
        <div className="hoth-tv-board">
          <HothBoard
            state={state}
            selectedId={null}
            hoveredHexKey={null}
            onHoverHex={() => {}}
            onHex={() => {}}
            phone={{ scale: 1, previewIds: NO_IDS, rushedKeys: NO_IDS, pickedKey: null }}
            {...boardFx}
          />
          {terrains.length > 0 && (
            <ul aria-label="Terrain">
              {terrains.map((t) => {
                const [name, effect] = TERRAIN_RULES_SHORT[t].split(' — ');
                return (
                  <li key={t}>
                    <img src={HOTH_TERRAIN_IMG[t]} alt="" />
                    <span><b>{name}</b> {effect}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      }
      seats={state.players.map((p) => {
        const units = state.units.filter((u) => u.side === p.side && u.figures > 0);
        return {
          id: p.id,
          name: p.name,
          color: SIDE_COLOR[p.side],
          image: HOTH_LEADER_IMG[p.leader],
          detail: seatDetail(p),
          status: seatStatus(state, p),
          active: p.id === lead.id,
          stats: [
            { label: 'Medals', value: p.medalGoal < 99 ? `${p.medals} of ${p.medalGoal}` : p.medals, icon: <img src={HOTH_MEDAL_IMG} alt="" /> },
            { label: 'Cards', value: p.hand.length, icon: <img src={HOTH_DELUXE_ASSETS.commandCardBack} alt="" /> },
            { label: 'Support cards', value: p.campaign.length },
            { label: 'Units', value: units.length },
          ],
        };
      })}
      showJoin={showJoin}
      onShowJoin={onShowJoin}
    />
  );
};
