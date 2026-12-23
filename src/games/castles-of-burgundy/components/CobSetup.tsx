import React from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Crown,
  HelpCircle,
  Link2,
  LogOut,
  Play,
  Radio,
  Users,
  Wifi,
} from 'lucide-react';
import { type ActiveRoomSummary, sanitizeRoomCode } from '../../../hub/lanSync';
import { SeedInputRow } from '../../../hub/SeedControls';
import { TvStartButton } from '../../../hub/tvRoom';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { ExpansionPicker } from '../CobExpansions';
import { IconHelpModal } from '../CobIcons';
import { ESTATE_LIST, ESTATE_MAPS } from '../data';
import type { CobExpansions, CobGameState } from '../types';
import { readLobbyExpansions } from '../viewHelpers';

export interface CobLanLobbyProps {
  lan: ReturnType<typeof useLanRoom<CobGameState>>;
  linkCopyState: 'copied' | 'failed' | null;
  handleCopyLink: () => void;
  handleExitToSetup: () => void;
  handleStartLanGame: () => void;
}

export const CobLanLobby: React.FC<CobLanLobbyProps> = ({
  lan,
  linkCopyState,
  handleCopyLink,
  handleExitToSetup,
  handleStartLanGame,
}) => {
  if (!lan.lobby) return null;
  const me = lan.lobby.members.find((m) => m.clientId === lan.clientId) ?? null;
  const isHost = lan.lobby.hostClientId === lan.clientId;
  const myEstate =
    typeof me?.meta?.estateId === 'string' ? me.meta.estateId : 'estate_1';
  const lobbyPhases = lan.lobby.settings?.totalPhases === 3 ? 3 : 5;
  const canStart = lan.lobby.members.length >= 2;
  const onTv = Boolean(lan.lobby.hostAsDisplay);

  return (
    <div className="cob-shell cob-setup" style={{ padding: '24px 16px' }}>
      <div style={{ maxWidth: 880, width: '100%', margin: '0 auto' }}>
        <div className="cob-burgundy-ribbon cob-setup-hero" style={{ padding: '16px 24px', textAlign: 'center', marginBottom: 16 }}>
          <h1 className="font-display cob-setup-title" style={{ margin: '0 0 4px', fontSize: 30, color: '#fde9b2' }}>
            The Castles of Burgundy — LAN Lobby
          </h1>
          <p style={{ margin: 0, fontSize: 13.5, opacity: 0.9 }}>
            Choose your Estate map below. Each player controls only their own Estate.
          </p>
        </div>

        <div
          className="cob-parchment-panel"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            padding: '12px 16px',
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ color: '#166534', fontWeight: 900, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Wifi size={15} /> ROOM: {lan.roomId}
            </span>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#5c3d1e' }}>
              {lan.lobby.members.length}/4 Players ({lan.clientsCount} online)
            </span>
          </div>
          <div className="cob-setup-wrap" style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="cob-btn-brass" onClick={handleCopyLink}>
              {linkCopyState === 'copied' ? <Check size={13} /> : <Link2 size={13} />}
              {linkCopyState === 'copied' ? 'Copied!' : linkCopyState === 'failed' ? 'Copy failed' : 'Copy Invite Link'}
            </button>
            <button type="button" className="cob-btn-parchment" onClick={handleExitToSetup}>
              <LogOut size={13} /> Leave
            </button>
          </div>
        </div>

        {lan.error && (
          <div
            style={{
              padding: '8px 12px',
              marginBottom: 12,
              borderRadius: 8,
              background: '#7f1d1d',
              color: '#fef2f2',
              fontSize: 12.5,
              fontWeight: 700,
            }}
          >
            {lan.error}
          </div>
        )}

        <div className="cob-parchment-panel" style={{ padding: 16, marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <span style={{ fontSize: 12, fontWeight: 900, color: '#5c1018', letterSpacing: '0.06em' }}>
              PLAYERS IN LOBBY
            </span>
            {isHost ? (
              <div className="cob-setup-wrap" style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={lobbyPhases === 5 ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
                  onClick={() => lan.updateSettings({ totalPhases: 5 })}
                >
                  Full Game (5 Phases A–E)
                </button>
                <button
                  type="button"
                  className={lobbyPhases === 3 ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
                  onClick={() => lan.updateSettings({ totalPhases: 3 })}
                >
                  Quick Game (3 Phases A–C)
                </button>
              </div>
            ) : (
              <span style={{ fontSize: 12, color: '#5c3d1e', fontWeight: 700 }}>
                Length: {lobbyPhases} Phases
              </span>
            )}
          </div>

          <ExpansionPicker
            value={readLobbyExpansions(lan.lobby.settings)}
            onChange={isHost ? (next) => lan.updateSettings({ expansions: next }) : undefined}
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
            {lan.lobby.members.map((m) => {
              const isMe = m.clientId === lan.clientId;
              const estId =
                typeof m.meta?.estateId === 'string' ? m.meta.estateId : 'estate_1';
              return (
                <div
                  key={m.clientId}
                  className="cob-parchment-inset"
                  style={{
                    padding: 10,
                    borderColor: isMe ? '#8c1b27' : '#ad844f',
                    borderWidth: isMe ? 2 : 1.5,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 6 }}>
                    {isMe ? (
                      <input
                        className="cob-input"
                        style={{ padding: '4px 8px', fontSize: 13 }}
                        value={m.name}
                        onChange={(e) => lan.updateMember({ name: e.target.value })}
                      />
                    ) : (
                      <strong>{m.name}</strong>
                    )}
                    {m.clientId === lan.lobby!.hostClientId && <Crown size={15} color="#b45309" />}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                    <span style={{ color: '#5c1018', fontWeight: 700 }}>
                      {ESTATE_MAPS[estId]?.name.split('—')[0].trim()}
                    </span>
                    <span style={{ color: m.ready ? '#15803d' : '#785a3a', fontWeight: 800 }}>
                      {m.ready ? 'Ready ✓' : 'Choosing...'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {me && (
          <div className="cob-parchment-panel" style={{ padding: 16 }}>
            <div className="cob-setup-wrap" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 12.5, fontWeight: 900, color: '#5c1018' }}>
                CHOOSE A MAP
              </span>
              <button
                type="button"
                className={me.ready ? 'cob-btn-parchment' : 'cob-btn-brass'}
                onClick={() => lan.updateMember({ ready: !me.ready })}
              >
                <CheckCircle2 size={14} /> {me.ready ? 'Cancel Ready' : 'Lock In Ready'}
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
              {ESTATE_LIST.map((est) => {
                const picked = myEstate === est.id;
                return (
                  <button
                    key={est.id}
                    type="button"
                    className={picked ? 'cob-burgundy-ribbon' : 'cob-parchment-inset'}
                    style={{ textAlign: 'left', cursor: 'pointer', padding: 12 }}
                    onClick={() =>
                      lan.updateMember({ meta: { estateId: est.id }, ready: false })
                    }
                  >
                    <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 4 }}>
                      {est.name}
                    </div>
                    <div style={{ fontSize: 12, opacity: 0.88, lineHeight: 1.4 }}>
                      {est.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div style={{ marginTop: 18, textAlign: 'center' }}>
          {isHost ? (
            <button
              type="button"
              className="cob-btn-burgundy"
              style={{ padding: '12px 32px', fontSize: 15 }}
              disabled={!canStart}
              onClick={handleStartLanGame}
            >
              <Play size={16} />{' '}
              {canStart
                ? `Start Match (${lan.lobby.members.length} Players)`
                : 'Waiting for at least 2 players...'}
            </button>
          ) : (
            <div className="cob-parchment-panel" style={{ display: 'inline-block', padding: '10px 20px', fontSize: 13, fontWeight: 700 }}>
              {onTv ? 'Start the match on the TV once everyone is in.' : 'Waiting for the Host to start the match...'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export interface CobSetupProps {
  onBackHome: () => void;
  showHelp: boolean;
  setShowHelp: (show: boolean) => void;
  setupMode: 'ai' | 'local' | 'lan';
  setSetupMode: (mode: 'ai' | 'local' | 'lan') => void;
  soloName: string;
  setSoloName: (name: string) => void;
  soloEstate: string;
  setSoloEstate: (id: string) => void;
  aiOpponents: number;
  setAiOpponents: (n: number) => void;
  totalPhases: 3 | 5;
  setTotalPhases: (p: 3 | 5) => void;
  expansions: CobExpansions;
  setExpansions: (e: CobExpansions) => void;
  seedInput: string;
  setSeedInput: (s: string) => void;
  handleStartSoloAi: () => void;
  localCount: number;
  setLocalCount: (n: number) => void;
  localPlayers: Array<{ name: string; estateId: string }>;
  setLocalPlayers: (p: Array<{ name: string; estateId: string }>) => void;
  handleStartLocal: () => void;
  activeRooms: ActiveRoomSummary[];
  lan: ReturnType<typeof useLanRoom<CobGameState>>;
  lanName: string;
  setLanName: (s: string) => void;
  roomCodeInput: string;
  setRoomCodeInput: (s: string) => void;
  onJoinRoom: (roomId: string) => void;
  onCreateLobby: () => void;
  onOpenTvRoom: () => void;
}

export const CobSetup: React.FC<CobSetupProps> = ({
  onBackHome,
  showHelp,
  setShowHelp,
  setupMode,
  setSetupMode,
  soloName,
  setSoloName,
  soloEstate,
  setSoloEstate,
  aiOpponents,
  setAiOpponents,
  totalPhases,
  setTotalPhases,
  expansions,
  setExpansions,
  seedInput,
  setSeedInput,
  handleStartSoloAi,
  localCount,
  setLocalCount,
  localPlayers,
  setLocalPlayers,
  handleStartLocal,
  activeRooms,
  lan,
  lanName,
  setLanName,
  roomCodeInput,
  setRoomCodeInput,
  onJoinRoom,
  onCreateLobby,
  onOpenTvRoom,
}) => {
  return (
    <div className="cob-shell cob-setup" style={{ padding: '22px 16px' }}>
      <div style={{ maxWidth: 900, width: '100%', margin: '0 auto' }}>
        <div className="cob-setup-wrap" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <button type="button" className="cob-btn-parchment" onClick={onBackHome}>
            <ArrowLeft size={14} /> Back to Game Hub
          </button>
          <button type="button" className="cob-btn-brass" onClick={() => setShowHelp(true)}>
            <HelpCircle size={14} /> Piece &amp; Icon Guide
          </button>
        </div>

        {/* DIGIDICED Burgundy Banner Hero */}
        <div
          className="cob-burgundy-ribbon cob-setup-hero"
          style={{
            padding: '24px 28px',
            textAlign: 'center',
            marginBottom: 18,
            position: 'relative',
          }}
        >
          <div style={{ fontSize: 12, letterSpacing: '0.16em', textTransform: 'uppercase', color: '#f3d68a', fontWeight: 800, marginBottom: 4 }}>
            Stefan Feld Classic • Loire Valley Edition
          </div>
          <h1
            className="font-display cob-setup-title"
            style={{
              margin: '0 0 8px',
              fontSize: 40,
              color: '#fde9b2',
              textShadow: '0 3px 10px rgba(20, 4, 6, 0.7)',
            }}
          >
            The Castles of Burgundy
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: '#f6e7c8', maxWidth: 680, marginInline: 'auto' }}>
            Compass-ring 37-hex estates, pipped die tiles, all 8 Buildings &amp; 26 Knowledge tiles, 5 official expansions, interactive Icon Guide, AI Bots &amp; LAN Multiplayer.
          </p>
        </div>

        {/* Mode Tabs */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 18 }}>
          <button
            type="button"
            className={setupMode === 'ai' ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
            onClick={() => setSetupMode('ai')}
          >
            <Bot size={15} /> Solo vs AI Bot
          </button>
          <button
            type="button"
            className={setupMode === 'local' ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
            onClick={() => setSetupMode('local')}
          >
            <Users size={15} /> Local Pass &amp; Play (2–4P)
          </button>
          <button
            type="button"
            className={setupMode === 'lan' ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
            onClick={() => setSetupMode('lan')}
          >
            <Wifi size={15} /> LAN Multiplayer
          </button>
        </div>

        {setupMode === 'ai' && (
          <div className="cob-parchment-panel" style={{ maxWidth: 680, margin: '0 auto', padding: 20 }}>
            <div className="cob-setup-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#5c1018', marginBottom: 4 }}>
                  YOUR NAME
                </label>
                <input
                  className="cob-input"
                  value={soloName}
                  onChange={(e) => setSoloName(e.target.value)}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#5c1018', marginBottom: 4 }}>
                  CHOOSE YOUR ESTATE MAP
                </label>
                <select
                  className="cob-input"
                  value={soloEstate}
                  onChange={(e) => setSoloEstate(e.target.value)}
                >
                  {ESTATE_LIST.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
              <div className="cob-setup-wrap" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#452b15' }}>AI Opponents:</span>
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={aiOpponents === n ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
                    style={{ padding: '5px 10px', fontSize: 12.5 }}
                    onClick={() => setAiOpponents(n)}
                  >
                    {n} AI
                  </button>
                ))}
              </div>
              <div className="cob-setup-wrap" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className={totalPhases === 5 ? 'cob-btn-brass' : 'cob-btn-parchment'}
                  style={{ padding: '5px 10px', fontSize: 12.5 }}
                  onClick={() => setTotalPhases(5)}
                >
                  Full (5 Phases A–E)
                </button>
                <button
                  type="button"
                  className={totalPhases === 3 ? 'cob-btn-brass' : 'cob-btn-parchment'}
                  style={{ padding: '5px 10px', fontSize: 12.5 }}
                  onClick={() => setTotalPhases(3)}
                >
                  Quick (3 Phases A–C)
                </button>
              </div>
            </div>

            <ExpansionPicker value={expansions} onChange={setExpansions} />
            <div style={{ marginBottom: 14 }}>
              <SeedInputRow value={seedInput} onChange={setSeedInput} lightTheme />
            </div>

            <button
              type="button"
              className="cob-btn-burgundy"
              style={{ width: '100%', padding: '12px 24px', fontSize: 15.5 }}
              onClick={handleStartSoloAi}
            >
              <Play size={16} /> Begin Castles of Burgundy
            </button>
          </div>
        )}

        {setupMode === 'local' && (
          <div style={{ maxWidth: 780, margin: '0 auto' }}>
            <div
              className="cob-parchment-panel"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
                padding: '12px 16px',
                marginBottom: 14,
              }}
            >
              <div className="cob-setup-wrap" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: '#5c1018' }}>Players:</span>
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={localCount === n ? 'cob-btn-burgundy' : 'cob-btn-parchment'}
                    style={{ padding: '5px 10px', fontSize: 12.5 }}
                    onClick={() => setLocalCount(n)}
                  >
                    {n} Players
                  </button>
                ))}
              </div>
              <div className="cob-setup-wrap" style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={totalPhases === 5 ? 'cob-btn-brass' : 'cob-btn-parchment'}
                  style={{ padding: '5px 10px', fontSize: 12.5 }}
                  onClick={() => setTotalPhases(5)}
                >
                  5 Phases (Official)
                </button>
                <button
                  type="button"
                  className={totalPhases === 3 ? 'cob-btn-brass' : 'cob-btn-parchment'}
                  style={{ padding: '5px 10px', fontSize: 12.5 }}
                  onClick={() => setTotalPhases(3)}
                >
                  3 Phases (Quick)
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginBottom: 18 }}>
              {localPlayers.slice(0, localCount).map((lp, idx) => (
                <div key={idx} className="cob-parchment-panel" style={{ padding: 14 }}>
                  <input
                    className="cob-input"
                    style={{ marginBottom: 8 }}
                    value={lp.name}
                    onChange={(e) => {
                      const copy = [...localPlayers];
                      copy[idx] = { ...copy[idx], name: e.target.value };
                      setLocalPlayers(copy);
                    }}
                  />
                  <select
                    className="cob-input"
                    value={lp.estateId}
                    onChange={(e) => {
                      const copy = [...localPlayers];
                      copy[idx] = { ...copy[idx], estateId: e.target.value };
                      setLocalPlayers(copy);
                    }}
                  >
                    {ESTATE_LIST.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="cob-parchment-panel" style={{ padding: 14, marginBottom: 14 }}>
              <ExpansionPicker value={expansions} onChange={setExpansions} />
            </div>
            <div style={{ maxWidth: 420, margin: '0 auto 14px', textAlign: 'left' }}>
              <SeedInputRow value={seedInput} onChange={setSeedInput} lightTheme />
            </div>
            <div style={{ textAlign: 'center' }}>
              <button
                type="button"
                className="cob-btn-burgundy"
                style={{ padding: '12px 32px', fontSize: 15.5 }}
                onClick={handleStartLocal}
              >
                <Play size={16} /> Start Local Match
              </button>
            </div>
          </div>
        )}

        {setupMode === 'lan' && (
          <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="cob-parchment-panel" style={{ padding: 16 }}>
              <TvStartButton onClick={onOpenTvRoom} />
            </div>
            <div className="cob-parchment-panel" style={{ padding: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 900, color: '#166534', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Radio size={14} /> ACTIVE CASTLES OF BURGUNDY ROOMS
              </div>
              {activeRooms.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: '#6b4a2b' }}>
                  No active LAN rooms yet. Create one below!
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {activeRooms.map((r) => (
                    <div
                      key={r.roomId}
                      className="cob-parchment-inset cob-setup-wrap"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '10px 14px',
                      }}
                    >
                      <div>
                        <strong style={{ color: '#5c1018', marginRight: 8 }}>{r.roomId}</strong>
                        <span style={{ fontSize: 12, color: '#452b15' }}>
                          {r.phase === 'lobby' ? 'Lobby Open' : 'In Progress'} • {r.playersSummary.join(', ')}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="cob-btn-brass"
                        onClick={() => onJoinRoom(r.roomId)}
                      >
                        <Wifi size={13} /> Join
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="cob-parchment-panel" style={{ padding: 18 }}>
              <h2 className="font-display" style={{ margin: '0 0 10px', fontSize: 19, color: '#5c1018' }}>
                Create LAN Lobby
              </h2>
              <div className="cob-setup-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#5c1018', marginBottom: 4 }}>
                    YOUR DISPLAY NAME
                  </label>
                  <input
                    className="cob-input"
                    value={lanName}
                    onChange={(e) => setLanName(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, fontWeight: 800, color: '#5c1018', marginBottom: 4 }}>
                    ROOM CODE
                  </label>
                  <input
                    className="cob-input"
                    style={{ textTransform: 'uppercase' }}
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value)}
                  />
                </div>
              </div>
              {lan.error && (
                <p style={{ color: '#991b1b', fontSize: 12.5, fontWeight: 700, margin: '0 0 10px' }}>
                  {lan.error}
                </p>
              )}
              <button
                type="button"
                className="cob-btn-burgundy"
                onClick={onCreateLobby}
              >
                <Play size={15} /> Create Lobby ({sanitizeRoomCode(roomCodeInput)})
              </button>
            </div>
          </div>
        )}

        <IconHelpModal open={showHelp} playerCount={2} onClose={() => setShowHelp(false)} />
      </div>
    </div>
  );
};
