import React from 'react';
import { ArrowLeft, Bot, Radio, Snowflake, Swords, Users, Wifi } from 'lucide-react';
import {
  ActiveRoomSummary,
  LobbyState,
  updateLobbySettings,
} from '../../../hub/lanSync';
import { SeedInputRow } from '../../../hub/SeedControls';
import { TvStartButton } from '../../../hub/tvRoom';
import { HOTH_EMBLEM_IMG, HOTH_LEADER_IMG } from '../hothAssets';
import { HOTH_DELUXE_ASSETS } from '../hothCutoutAssets';
import { ScenarioMiniMap } from '../HothBoard';
import {
  LEADERS,
  SCENARIO_BY_ID,
  SCENARIOS,
  type LeaderId,
  type ScenarioId,
  type Side,
} from '../hothEngine';

interface HothScenarioSelectorProps {
  setupMode: 'ai' | 'local' | 'lan';
  scenarioId: ScenarioId;
  rebelLeader: LeaderId;
  empireLeader: LeaderId;
  humanSide: Side;
  rebelName: string;
  empireName: string;
  myName: string;
  roomCodeInput: string;
  seedInput: string;
  activeRooms: ActiveRoomSummary[];
  errorMsg: string | null;
  isPhone: boolean;
  renderCampaignSelector: (readOnly?: boolean) => React.ReactNode;
  onBackHome: () => void;
  onSetSetupMode: (mode: 'ai' | 'local' | 'lan') => void;
  onSetScenarioId: (id: ScenarioId) => void;
  onSetRebelLeader: (id: LeaderId) => void;
  onSetEmpireLeader: (id: LeaderId) => void;
  onSetHumanSide: (side: Side) => void;
  onSetRebelName: (name: string) => void;
  onSetEmpireName: (name: string) => void;
  onSetMyName: (name: string) => void;
  onSetRoomCodeInput: (code: string) => void;
  onSetSeedInput: (seed: string) => void;
  onStartLocal: () => void;
  onCreateLobby: () => void;
  onCreateTvRoom: () => void;
  onJoinRoom: (roomId: string) => void;
}

export const HothScenarioSelector: React.FC<HothScenarioSelectorProps> = ({
  setupMode,
  scenarioId,
  rebelLeader,
  empireLeader,
  humanSide,
  rebelName,
  empireName,
  myName,
  roomCodeInput,
  seedInput,
  activeRooms,
  errorMsg,
  isPhone,
  renderCampaignSelector,
  onBackHome,
  onSetSetupMode,
  onSetScenarioId,
  onSetRebelLeader,
  onSetEmpireLeader,
  onSetHumanSide,
  onSetRebelName,
  onSetEmpireName,
  onSetMyName,
  onSetRoomCodeInput,
  onSetSeedInput,
  onStartLocal,
  onCreateLobby,
  onCreateTvRoom,
  onJoinRoom,
}) => {
  const selectedScenario = SCENARIO_BY_ID[scenarioId];
  const rebCount = selectedScenario.units.filter((u) => u.side === 'rebel').length;
  const impCount = selectedScenario.units.filter((u) => u.side === 'empire').length;
  const rebAtat = selectedScenario.units.filter((u) => u.kind === 'atat').length;

  return (
    <div
      className="hoth-shell"
      style={{ '--hoth-tabletop-bg': `url(${HOTH_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
    >
      <div className={`hoth-setup-container${isPhone && setupMode !== 'lan' ? ' has-launch-bar' : ''}`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
            <ArrowLeft size={14} /> Back to Game Hub
          </button>
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            {(
              [
                ['ai', 'Solo vs AI'],
                ['local', 'Local 2P'],
                ['lan', 'LAN 2P Room'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`btn btn-sm ${setupMode === id ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => onSetSetupMode(id)}
              >
                {id === 'ai' ? <Bot size={14} /> : id === 'lan' ? <Wifi size={14} /> : <Users size={14} />}
                {label}
              </button>
            ))}
          </div>
        </div>

        <div
          className="hoth-board-card hoth-setup-hero"
          style={{
            marginBottom: 16,
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src={HOTH_EMBLEM_IMG.rebel} alt="Rebel" style={{ width: 34, height: 34, borderRadius: '50%' }} />
            <div>
              <div style={{ color: '#7dd3fc', fontSize: 11, fontWeight: 800, letterSpacing: '0.12em' }}>
                <Snowflake size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                STAR WARS: BATTLE OF HOTH • 18 WORKSHOP MISSIONS
              </div>
              <h1 className="font-display" style={{ fontSize: 28, margin: '2px 0 0', color: '#f0f9ff' }}>
                Mission Briefing &amp; Deployment
              </h1>
            </div>
          </div>
          <img src={HOTH_EMBLEM_IMG.empire} alt="Empire" style={{ width: 34, height: 34, borderRadius: '50%' }} />
        </div>

        {errorMsg && <p style={{ color: '#fca5a5', marginBottom: 12 }}>{errorMsg}</p>}

        <div className="hoth-setup-grid">
          {/* LEFT PANE: CLEAN COMPACT MISSION LIST (18 MISSIONS) */}
          <div className="hoth-board-card hoth-mission-pane" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#7dd3fc', letterSpacing: '0.08em', marginBottom: 8 }}>
              SELECT MISSION ({SCENARIOS.length})
            </div>
            <div className="hoth-mission-list">
              {SCENARIOS.map((sc, idx) => {
                const isSel = sc.id === scenarioId;
                const isEpic = sc.maxCol - sc.minCol > 10;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    className={`hoth-mission-item${isSel ? ' is-selected' : ''}`}
                    onClick={() => onSetScenarioId(sc.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 6,
                          background: isSel ? '#38bdf8' : 'rgba(148,179,209,0.14)',
                          color: isSel ? '#082f49' : '#94a3b8',
                          fontSize: 11,
                          fontWeight: 900,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {idx + 1}
                      </span>
                      <span style={{ fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {sc.name}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                      {isEpic && (
                        <span style={{ fontSize: 9.5, fontWeight: 800, padding: '1px 5px', borderRadius: 4, background: 'rgba(250,204,21,0.22)', color: '#fde047' }}>
                          EPIC
                        </span>
                      )}
                      <span style={{ fontSize: 11, fontWeight: 800, color: '#fde68a' }}>
                        ★{sc.rebelGoal}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT PANE: VISUAL MAP PREVIEW + COMMANDERS + DEPLOY CTA */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="hoth-board-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
                <div>
                  <h2 className="font-display" style={{ margin: 0, fontSize: 22, color: '#f0f9ff' }}>
                    {selectedScenario.name}
                  </h2>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                    First Turn: <strong style={{ color: selectedScenario.first === 'rebel' ? '#fdba74' : '#7dd3fc' }}>
                      {selectedScenario.first === 'rebel' ? 'Rebellion' : 'Empire'}
                    </strong>{' '}
                    • Goal: <strong style={{ color: '#fde68a' }}>{selectedScenario.rebelGoal} / {selectedScenario.empireGoal} Medals</strong>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="hoth-legend-chip is-rebel">
                    Rebels: {rebCount} units ({selectedScenario.rebelHand} cards)
                  </span>
                  <span className="hoth-legend-chip is-empire">
                    Empire: {impCount} units{rebAtat > 0 ? ` (${rebAtat} AT-AT)` : ''} ({selectedScenario.empireHand} cards)
                  </span>
                </div>
              </div>

              <ScenarioMiniMap scenario={selectedScenario} />

              <p style={{ margin: '10px 0 0', fontSize: 13, color: '#cbd5e1', lineHeight: 1.48 }}>
                {selectedScenario.briefing}
              </p>
            </div>

            {/* COMMANDERS + MODE CONTROLS */}
            {setupMode !== 'lan' ? (
              <div className="hoth-board-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#fdba74', marginBottom: 6 }}>
                      REBEL COMMANDER
                    </div>
                    <div className="hoth-leader-grid">
                      {LEADERS.filter((l) => l.side === 'rebel').map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          className={`hoth-leader-card${rebelLeader === l.id ? ' is-picked-rebel' : ''}`}
                          onClick={() => onSetRebelLeader(l.id)}
                          title={l.blurb}
                        >
                          <img src={HOTH_LEADER_IMG[l.id]} alt={l.name} style={{ width: '100%', height: 56, objectFit: 'cover', display: 'block' }} />
                          <div style={{ padding: '4px 5px', fontSize: 10.5, fontWeight: 800, color: '#fff7ed', textAlign: 'center' }}>
                            {l.name.replace('Princess ', '').replace(' Skywalker', '')}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 11, fontWeight: 800, color: '#7dd3fc', marginBottom: 6 }}>
                      IMPERIAL COMMANDER
                    </div>
                    <div className="hoth-leader-grid">
                      {LEADERS.filter((l) => l.side === 'empire').map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          className={`hoth-leader-card${empireLeader === l.id ? ' is-picked-empire' : ''}`}
                          onClick={() => onSetEmpireLeader(l.id)}
                          title={l.blurb}
                        >
                          <img src={HOTH_LEADER_IMG[l.id]} alt={l.name} style={{ width: '100%', height: 56, objectFit: 'cover', display: 'block' }} />
                          <div style={{ padding: '4px 5px', fontSize: 10.5, fontWeight: 800, color: '#f0f9ff', textAlign: 'center' }}>
                            {l.name.replace('General ', '').replace('Admiral ', '').replace('Lord ', '')}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {renderCampaignSelector(false)}

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                  {setupMode === 'ai' ? isPhone ? null : (
                    <div style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                      <span style={{ fontSize: 12, color: '#94a3b8' }}>Your Side:</span>
                      <button
                        type="button"
                        className={`btn btn-sm ${humanSide === 'rebel' ? 'btn-accent' : 'btn-ghost'}`}
                        onClick={() => onSetHumanSide('rebel')}
                      >
                        Rebellion
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${humanSide === 'empire' ? 'btn-primary' : 'btn-ghost'}`}
                        onClick={() => onSetHumanSide('empire')}
                      >
                        Empire
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 8, flex: 1, flexWrap: 'wrap' }}>
                      <input
                        className="setup-input"
                        style={{ maxWidth: 170 }}
                        value={rebelName}
                        onChange={(e) => onSetRebelName(e.target.value)}
                        placeholder="Rebel Name"
                      />
                      <input
                        className="setup-input"
                        style={{ maxWidth: 170 }}
                        value={empireName}
                        onChange={(e) => onSetEmpireName(e.target.value)}
                        placeholder="Empire Name"
                      />
                    </div>
                  )}

                  {!isPhone && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '11px 28px', fontSize: 14.5 }}
                      onClick={onStartLocal}
                    >
                      <Swords size={15} /> Deploy &amp; Begin Battle!
                    </button>
                  )}
                </div>
                <SeedInputRow value={seedInput} onChange={onSetSeedInput} />
              </div>
            ) : (
              <div className="hoth-board-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <TvStartButton onClick={onCreateTvRoom} />
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <label style={{ fontSize: 12, color: '#94a3b8' }}>
                    Commander Name
                    <input
                      className="setup-input"
                      value={myName}
                      onChange={(e) => onSetMyName(e.target.value)}
                      style={{ display: 'block', width: 180, marginTop: 4 }}
                    />
                  </label>
                  <label style={{ fontSize: 12, color: '#94a3b8' }}>
                    Room Code
                    <input
                      className="setup-input"
                      value={roomCodeInput}
                      onChange={(e) => onSetRoomCodeInput(e.target.value.toUpperCase())}
                      style={{ display: 'block', width: 130, marginTop: 4, fontWeight: 700 }}
                    />
                  </label>
                  <button type="button" className="btn btn-primary" onClick={onCreateLobby}>
                    Open LAN Room
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => onJoinRoom(roomCodeInput)}>
                    Join Code
                  </button>
                </div>
                {activeRooms.length > 0 && (
                  <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                    {activeRooms.map((room) => (
                      <button
                        key={room.roomId}
                        type="button"
                        className="btn btn-success btn-sm"
                        onClick={() => onJoinRoom(room.roomId)}
                      >
                        <Radio size={12} /> {room.roomId} · {room.phase}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {isPhone && setupMode !== 'lan' && (
        <div className="hoth-ph-launch">
          {setupMode === 'ai' &&
            (['rebel', 'empire'] as const).map((side) => (
              <button
                key={side}
                type="button"
                aria-pressed={humanSide === side}
                className={`hoth-ph-side is-${side}${humanSide === side ? ' is-on' : ''}`}
                onClick={() => onSetHumanSide(side)}
              >
                <img src={HOTH_EMBLEM_IMG[side]} alt="" />
                <span>{side === 'rebel' ? 'Rebels' : 'Empire'}</span>
              </button>
            ))}
          <button type="button" className="hoth-ph-btn is-primary" onClick={onStartLocal}>
            <span className="hoth-ph-launch-long">Deploy &amp; Begin Battle</span>
            <span className="hoth-ph-launch-short" aria-hidden="true">Deploy</span>
          </button>
        </div>
      )}
    </div>
  );
};

interface HothLanLobbyProps {
  lanRoomId: string | null;
  lobbyState: LobbyState;
  clientId: string;
  lanConnected: boolean;
  errorMsg: string | null;
  scenarioId: ScenarioId;
  rebelLeader: LeaderId;
  empireLeader: LeaderId;
  campaignEnabled: boolean;
  rebelCampaignIds: string[];
  empireCampaignIds: string[];
  renderCampaignSelector: (readOnly?: boolean) => React.ReactNode;
  onLeave: () => void;
  onStartLobby: () => void;
}

export const HothLanLobby: React.FC<HothLanLobbyProps> = ({
  lanRoomId,
  lobbyState,
  clientId,
  lanConnected,
  errorMsg,
  scenarioId,
  rebelLeader,
  empireLeader,
  campaignEnabled,
  rebelCampaignIds,
  empireCampaignIds,
  renderCampaignSelector,
  onLeave,
  onStartLobby,
}) => {
  const isHost = lobbyState.hostClientId === clientId;

  return (
    <div
      className="hoth-shell"
      style={{ '--hoth-tabletop-bg': `url(${HOTH_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
    >
      <div className="hoth-setup-container" style={{ maxWidth: 820 }}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onLeave} style={{ marginBottom: 12 }}>
          <ArrowLeft size={14} /> Leave Room
        </button>
        <div className="hoth-board-card">
          <h1 className="font-display" style={{ fontSize: 28, margin: '0 0 6px' }}>
            Battle of Hoth — Room {lanRoomId}
          </h1>
          <p style={{ color: '#94a3b8', margin: '0 0 12px', fontSize: 13 }}>
            Seat 1 commands the Rebellion • Seat 2 commands the Empire • {lanConnected ? 'Connected' : 'Connecting…'}
          </p>
          {errorMsg && <p style={{ color: '#fca5a5' }}>{errorMsg}</p>}
          <ul style={{ margin: '0 0 14px', paddingLeft: 18 }}>
            {lobbyState.members.map((member, index) => (
              <li key={member.clientId} style={{ marginBottom: 4 }}>
                <strong>{member.name}</strong> — {index === 0 ? 'Rebellion' : 'Empire'}
              </li>
            ))}
          </ul>
          {isHost && (
            <>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                {SCENARIOS.map((sc, i) => (
                  <button
                    key={sc.id}
                    type="button"
                    className={`btn btn-sm ${scenarioId === sc.id ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => {
                      if (!lanRoomId) return;
                      void updateLobbySettings(lanRoomId, clientId, false, undefined, {
                        scenarioId: sc.id,
                        rebelLeader,
                        empireLeader,
                        campaignEnabled,
                        rebelCampaignIds,
                        empireCampaignIds,
                      });
                    }}
                  >
                    #{i + 1} {sc.name}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
                {LEADERS.map((leader) => (
                  <button
                    key={leader.id}
                    type="button"
                    className={`btn btn-sm ${
                      (leader.side === 'rebel' ? rebelLeader : empireLeader) === leader.id
                        ? 'btn-accent'
                        : 'btn-ghost'
                    }`}
                    onClick={() => {
                      if (!lanRoomId) return;
                      const nextRebel = leader.side === 'rebel' ? leader.id : rebelLeader;
                      const nextEmpire = leader.side === 'empire' ? leader.id : empireLeader;
                      void updateLobbySettings(lanRoomId, clientId, false, undefined, {
                        scenarioId,
                        rebelLeader: nextRebel,
                        empireLeader: nextEmpire,
                        campaignEnabled,
                        rebelCampaignIds,
                        empireCampaignIds,
                      });
                    }}
                  >
                    {leader.name}
                  </button>
                ))}
              </div>
              <div style={{ marginBottom: 14 }}>{renderCampaignSelector(false)}</div>
              <button type="button" className="btn btn-primary" onClick={onStartLobby}>
                <Swords size={14} /> Start Battle
              </button>
            </>
          )}
          {!isHost && (
            <div style={{ marginTop: 12 }}>{renderCampaignSelector(true)}</div>
          )}
        </div>
      </div>
    </div>
  );
};
