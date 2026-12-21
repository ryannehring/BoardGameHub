import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Link2,
  Map as MapIcon,
  Play,
  Radio,
  Users,
  Wifi,
} from 'lucide-react';
import { generateNumericRoomCode } from '../../../hub/lanNetwork';
import { type ActiveRoomSummary, sanitizeRoomCode } from '../../../hub/lanSync';
import { SeedInputRow } from '../../../hub/SeedControls';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { HEGEMONY_ASSETS, ROLE_META } from '../data';
import type { HegemonyState, RoleId } from '../types';
import { ROLES_FOR_COUNT } from '../viewHelpers';

export interface HegLanLobbyProps {
  lan: ReturnType<typeof useLanRoom<HegemonyState>>;
  linkCopyState: 'copied' | 'failed' | null;
  handleCopyInvite: () => void;
  handleResetToSetup: () => void;
  handleStartLan: () => void;
}

export const HegLanLobby: React.FC<HegLanLobbyProps> = ({
  lan,
  linkCopyState,
  handleCopyInvite,
  handleResetToSetup,
  handleStartLan,
}) => {
  if (!lan.lobby) return null;
  const isHost = lan.lobby.hostClientId === lan.clientId;
  const canStart = lan.lobby.members.length >= 2 && lan.lobby.members.length <= 4;
  const lobbyCount = Math.min(4, Math.max(2, lan.lobby.members.length)) as 2 | 3 | 4;
  const assignedRoles = ROLES_FOR_COUNT[lobbyCount];

  return (
    <div className="heg-shell heg-setup" style={{ padding: '24px 16px' }}>
      <div style={{ maxWidth: 820, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="heg-setup-hero" style={{ backgroundImage: `url(${HEGEMONY_ASSETS.cover})` }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: '#fde68a', letterSpacing: '0.12em' }}>
            LAN MULTIPLAYER LOBBY · ROOM {lan.roomId}
          </div>
          <h1 className="font-display" style={{ margin: '4px 0 4px', fontSize: 28 }}>
            Hegemony: Lead Your Class to Victory
          </h1>
          <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1' }}>
            2–4 Players. Roles assign automatically by seat order (Working → Middle → Capitalist → State).
          </p>
        </div>

        <div className="heg-panel" style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#86efac', fontWeight: 800 }}>
            <Wifi size={15} /> {lan.lobby.members.length}/4 Players ({lan.clientsCount} online)
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="heg-btn heg-btn-gold" onClick={handleCopyInvite}>
              {linkCopyState === 'copied' ? <Check size={14} /> : <Link2 size={14} />}
              {linkCopyState === 'copied' ? 'Invite Copied!' : linkCopyState === 'failed' ? 'Copy failed' : 'Copy Invite Link'}
            </button>
            <button type="button" className="heg-btn" onClick={handleResetToSetup}>
              Leave Lobby
            </button>
          </div>
        </div>

        <div className="heg-panel" style={{ padding: 16 }}>
          <div className="heg-section-title" style={{ marginBottom: 10 }}>
            SEATED CITIZENS
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
            {lan.lobby.members.map((m, i) => {
              const role = assignedRoles[i] ?? 'state';
              const rm = ROLE_META[role];
              return (
                <div
                  key={m.clientId}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: rm.bg,
                    border: `1.5px solid ${rm.color}`,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 800, color: rm.accent }}>{rm.name}</div>
                  <div style={{ fontSize: 14, fontWeight: 800, marginTop: 2 }}>{m.name}</div>
                </div>
              );
            })}
          </div>
          {lan.error && <p style={{ color: '#fca5a5', marginTop: 10, fontSize: 12.5 }}>{lan.error}</p>}
          <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
            {isHost ? (
              <button type="button" className="heg-btn heg-btn-gold" disabled={!canStart} onClick={handleStartLan}>
                <Play size={14} /> Launch {lobbyCount}-Player Match
              </button>
            ) : (
              <span style={{ fontSize: 12.5, color: '#94a3b8' }}>Waiting for host to launch...</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export interface HegSetupProps {
  onBackHome: () => void;
  setGuideTab: (t: 'rules' | RoleId) => void;
  setShowGuide: (v: boolean) => void;
  setZoomAsset: (a: { title: string; url: string } | null) => void;
  setupMode: 'solo' | 'local' | 'lan';
  setSetupMode: (m: 'solo' | 'local' | 'lan') => void;
  playerCount: 2 | 3 | 4;
  setPlayerCount: (n: 2 | 3 | 4) => void;
  soloRole: RoleId;
  setSoloRole: (r: RoleId) => void;
  soloName: string;
  setSoloName: (s: string) => void;
  localNames: Record<RoleId, string>;
  setLocalNames: React.Dispatch<React.SetStateAction<Record<RoleId, string>>>;
  seedInput: string;
  setSeedInput: (s: string) => void;
  handleStartSolo: () => void;
  handleStartLocal: () => void;
  lan: ReturnType<typeof useLanRoom<HegemonyState>>;
  lanPlayerName: string;
  setLanPlayerName: (s: string) => void;
  joinCodeInput: string;
  setJoinCodeInput: (s: string) => void;
  activeRooms: ActiveRoomSummary[];
  showGuide: boolean;
  renderGuideModal: () => React.ReactNode;
  zoomAsset: { title: string; url: string } | null;
  renderZoomModal: () => React.ReactNode;
}

export const HegSetup: React.FC<HegSetupProps> = ({
  onBackHome,
  setGuideTab,
  setShowGuide,
  setZoomAsset,
  setupMode,
  setSetupMode,
  playerCount,
  setPlayerCount,
  soloRole,
  setSoloRole,
  soloName,
  setSoloName,
  localNames,
  setLocalNames,
  seedInput,
  setSeedInput,
  handleStartSolo,
  handleStartLocal,
  lan,
  lanPlayerName,
  setLanPlayerName,
  joinCodeInput,
  setJoinCodeInput,
  activeRooms,
  showGuide,
  renderGuideModal,
  zoomAsset,
  renderZoomModal,
}) => {
  const activeRoles = ROLES_FOR_COUNT[playerCount];
  return (
    <div className="heg-shell heg-setup" style={{ padding: '22px 16px 36px' }}>
      <div style={{ maxWidth: 960, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="heg-btn" onClick={onBackHome}>
            <ArrowLeft size={14} /> Back to Board Game Hub
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="heg-btn"
              onClick={() => {
                setGuideTab('rules');
                setShowGuide(true);
              }}
            >
              <BookOpen size={14} /> Official Player Aids
            </button>
            <button
              type="button"
              className="heg-btn"
              onClick={() => setZoomAsset({ title: 'Official Hegemony Main Board', url: HEGEMONY_ASSETS.board })}
            >
              <MapIcon size={14} /> Preview Board
            </button>
          </div>
        </div>

        <div className="heg-setup-hero" style={{ backgroundImage: `url(${HEGEMONY_ASSETS.cover})` }}>
          <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.14em', color: '#fde68a', textTransform: 'uppercase' }}>
            Asymmetric Politico-Economic Simulation • 2–4 Players • 5 Rounds
          </div>
          <h1 className="font-display" style={{ margin: '6px 0 8px', fontSize: 34, color: '#fff' }}>
            Hegemony: Lead Your Class to Victory
          </h1>
          <p style={{ margin: 0, maxWidth: 650, fontSize: 13.5, color: '#dbe7f4', lineHeight: 1.5 }}>
            Command the Working Class, Middle Class, Capitalist Class, or the State across 7 interlocking national
            policies, photographic private &amp; public companies, parliamentary voting bag elections, taxation,
            strikes, exports, and IMF debt crises.
          </p>
        </div>

        {/* Mode Selector Tabs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {[
            { id: 'solo' as const, icon: <Bot size={16} />, title: 'Play vs AI', sub: 'Pick any Class vs smart asymmetric AI' },
            { id: 'local' as const, icon: <Users size={16} />, title: 'Pass & Play', sub: '2–4 Humans on one tabletop screen' },
            { id: 'lan' as const, icon: <Wifi size={16} />, title: 'LAN Multiplayer', sub: 'Host or join a live room across devices' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="heg-panel"
              onClick={() => setSetupMode(tab.id)}
              style={{
                padding: '12px 14px',
                textAlign: 'left',
                cursor: 'pointer',
                borderColor: setupMode === tab.id ? '#fde047' : 'rgba(148,179,209,0.22)',
                background: setupMode === tab.id ? 'rgba(42, 60, 88, 0.92)' : undefined,
                color: '#eef4fa',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: 14, color: setupMode === tab.id ? '#fde68a' : '#eef4fa' }}>
                {tab.icon} {tab.title}
              </div>
              <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 3 }}>{tab.sub}</div>
            </button>
          ))}
        </div>

        {setupMode !== 'lan' ? (
          <div className="heg-panel" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Player count */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <div className="heg-section-title">TABLE SIZE &amp; ACTIVE CLASSES</div>
                <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                  2P: Working vs Capitalist · 3P: +Middle Class · 4P: Full Experience (+The State)
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {([2, 3, 4] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    className={`heg-btn${playerCount === cnt ? ' heg-btn-gold' : ''}`}
                    onClick={() => setPlayerCount(cnt)}
                  >
                    {cnt} Players
                  </button>
                ))}
              </div>
            </div>

            {/* 4 Asymmetric Class Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              {activeRoles.map((role) => {
                const rm = ROLE_META[role];
                const isPicked = setupMode === 'solo' && soloRole === role;
                return (
                  <div
                    key={role}
                    className="heg-setup-role"
                    onClick={() => setupMode === 'solo' && setSoloRole(role)}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      background: rm.bg,
                      border: `2px solid ${isPicked ? '#fde047' : rm.color}`,
                      cursor: setupMode === 'solo' ? 'pointer' : 'default',
                      boxShadow: isPicked ? '0 0 18px rgba(250, 204, 21, 0.35)' : undefined,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <strong style={{ color: rm.accent, fontSize: 14 }}>{rm.name}</strong>
                      {setupMode === 'solo' && (
                        <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 99, background: isPicked ? '#fde047' : 'rgba(0,0,0,0.4)', color: isPicked ? '#1c1205' : '#cbd5e1' }}>
                          {isPicked ? 'YOU' : 'AI'}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: '#f8fafc', marginBottom: 4 }}>{rm.tagline}</div>
                    <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.35 }}>{rm.goal}</div>
                    {setupMode === 'local' && (
                      <input
                        value={localNames[role]}
                        onChange={(e) => setLocalNames((prev) => ({ ...prev, [role]: e.target.value }))}
                        style={{
                          marginTop: 8,
                          width: '100%',
                          padding: '5px 8px',
                          borderRadius: 6,
                          border: '1px solid rgba(255,255,255,0.22)',
                          background: 'rgba(8,14,24,0.75)',
                          color: '#fff',
                          fontSize: 12,
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {setupMode === 'solo' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <label style={{ fontSize: 12, fontWeight: 800, color: '#cbd5e1' }}>YOUR NAME:</label>
                <input
                  value={soloName}
                  onChange={(e) => setSoloName(e.target.value)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 7,
                    border: '1px solid rgba(148,179,209,0.35)',
                    background: 'rgba(8,14,24,0.8)',
                    color: '#fff',
                    fontSize: 13,
                    width: 220,
                  }}
                />
              </div>
            )}

            <SeedInputRow value={seedInput} onChange={setSeedInput} />

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="heg-btn heg-btn-gold"
                style={{ padding: '10px 22px', fontSize: 14 }}
                onClick={setupMode === 'solo' ? handleStartSolo : handleStartLocal}
              >
                <Play size={16} /> Start {playerCount}-Player Hegemony
              </button>
            </div>
          </div>
        ) : (
          <div className="heg-panel" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="heg-section-title">HOST OR JOIN A LAN ROOM</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                value={lanPlayerName}
                onChange={(e) => setLanPlayerName(e.target.value)}
                placeholder="Your display name"
                style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid rgba(148,179,209,0.35)', background: 'rgba(8,14,24,0.8)', color: '#fff', fontSize: 13 }}
              />
              <button
                type="button"
                className="heg-btn heg-btn-gold"
                onClick={() => {
                  const code = sanitizeRoomCode(joinCodeInput || generateNumericRoomCode('HEG', 100, 900));
                  void lan.createLobby(code, lanPlayerName.trim() || 'Host');
                }}
              >
                <Radio size={14} /> Host New Room
              </button>
              <input
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(sanitizeRoomCode(e.target.value))}
                placeholder="ROOM CODE"
                style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid rgba(148,179,209,0.35)', background: 'rgba(8,14,24,0.8)', color: '#fff', fontSize: 13, width: 130, textTransform: 'uppercase' }}
              />
              <button
                type="button"
                className="heg-btn"
                disabled={!joinCodeInput}
                onClick={() => void lan.joinRoom(joinCodeInput, lanPlayerName.trim() || 'Player')}
              >
                Join Room
              </button>
            </div>
            {activeRooms.length > 0 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {activeRooms.map((r) => (
                  <button
                    key={r.roomId}
                    type="button"
                    className="heg-btn"
                    onClick={() => void lan.joinRoom(r.roomId, lanPlayerName.trim() || 'Player')}
                  >
                    Join {r.roomId} ({r.memberCount}/4)
                  </button>
                ))}
              </div>
            )}
            {lan.error && <p style={{ color: '#fca5a5', margin: 0, fontSize: 12.5 }}>{lan.error}</p>}
          </div>
        )}
      </div>

      {/* Modals available from Setup too */}
      {showGuide && renderGuideModal()}
      {zoomAsset && renderZoomModal()}
    </div>
  );
};
