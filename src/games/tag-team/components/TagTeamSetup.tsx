import React from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Crown,
  Info,
  Link2,
  LogOut,
  Play,
  Radio,
  Shuffle,
  Sparkles,
  Swords,
  Users,
  Wifi,
} from 'lucide-react';
import {
  type ActiveRoomSummary,
  type LobbyMember,
  type LobbyState,
  sanitizeRoomCode,
} from '../../../hub/lanSync';
import { SeedInputRow } from '../../../hub/SeedControls';
import { FIGHTERS, getRosterList } from '../fighters';
import { TagTeamHelpCard, type TagTeamInspectTarget } from '../TagTeamHelpCard';
import type { FighterId } from '../types';

export interface TagTeamLanLobbyProps {
  lanRoomId: string;
  lobbyState: LobbyState;
  lobbyAl: boolean;
  lanClientsCount: number;
  clientId: string;
  errorMsg: string | null;
  linkCopyState: 'copied' | 'failed' | null;
  handleCopyLink: () => void;
  handleLeaveOrReset: () => void;
  handleUpdateLobbyMe: (patch: Partial<Pick<LobbyMember, 'name' | 'ready'>>) => void;
  handleSwapLobbyOrder: () => void;
  handleToggleLobbyAl: () => void;
  handleToggleLobbyFighter: (fid: FighterId) => void;
  handleStartLobbyMatch: () => void;
  inspectTarget: TagTeamInspectTarget | null;
  setInspectTarget: (t: TagTeamInspectTarget | null) => void;
}

export const TagTeamLanLobby: React.FC<TagTeamLanLobbyProps> = ({
  lanRoomId,
  lobbyState,
  lobbyAl,
  lanClientsCount,
  clientId,
  errorMsg,
  linkCopyState,
  handleCopyLink,
  handleLeaveOrReset,
  handleUpdateLobbyMe,
  handleSwapLobbyOrder,
  handleToggleLobbyAl,
  handleToggleLobbyFighter,
  handleStartLobbyMatch,
  inspectTarget,
  setInspectTarget,
}) => {
  const me = lobbyState.members.find((m) => m.clientId === clientId) ?? null;
  const isHost = lobbyState.hostClientId === clientId;
  const bothReadyToStart =
    lobbyState.members.length === 2 &&
    lobbyState.members.every((m) => m.fighterIds.length === 2);

  return (
    <div className="tt-setup-shell">
      <div className="tt-setup-inner">
        <div className="tt-setup-hero">
          <div>
            <h1 className="font-display">TAG TEAM — LAN FIGHTER DRAFT</h1>
            <p>
              Draft <strong>2 unique Fighters</strong> from the {lobbyAl ? '18' : '12'}-fighter roster. Build! Step selections remain secret on each screen.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="tt-round-chip">
              <Wifi size={13} color="#34d399" /> ROOM {lanRoomId} ({lobbyState.members.length}/2 • {lanClientsCount} online)
            </span>
            <button
              type="button"
              className="btn btn-accent btn-sm"
              onClick={handleCopyLink}
            >
              {linkCopyState === 'copied' ? <Check size={13} /> : <Link2 size={13} />}
              {linkCopyState === 'copied' ? 'Copied!' : linkCopyState === 'failed' ? 'Copy failed' : 'Copy Invite Link'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setInspectTarget({ kind: 'guide', initialTab: 'rules' })}
            >
              <BookOpen size={13} /> Rules
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleLeaveOrReset}
            >
              <LogOut size={13} /> Leave
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            style={{
              padding: '9px 12px',
              borderRadius: 9,
              background: 'rgba(220,38,38,0.22)',
              border: '1px solid #f87171',
              color: '#fecaca',
              fontSize: 12.5,
            }}
          >
            {errorMsg}
          </div>
        )}

        {/* 2 Player Lobby Slots */}
        <div className="tt-matchup-bar">
          {[0, 1].map((slot) => {
            const m = lobbyState.members[slot];
            const node = !m ? (
              <div
                key={slot}
                className="tt-matchup-side"
                style={{ borderStyle: 'dashed', textAlign: 'center', cursor: 'default', justifyContent: 'center' }}
              >
                <span style={{ fontSize: 13, color: 'var(--tt-text-muted)' }}>
                  Waiting for Player {slot + 1} to join Room <strong>{lanRoomId}</strong>...
                </span>
              </div>
            ) : (
              (() => {
                const isMe = m.clientId === clientId;
                return (
                  <div
                    key={m.clientId}
                    className={`tt-matchup-side${isMe ? ' is-drafting' : ''}`}
                    style={{ cursor: 'default' }}
                  >
                    <div className="tt-matchup-side-head">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flex: 1 }}>
                        {isMe ? (
                          <input
                            className="setup-input"
                            style={{ padding: '4px 8px', fontWeight: 700, maxWidth: 190 }}
                            value={m.name}
                            onChange={(e) => handleUpdateLobbyMe({ name: e.target.value })}
                          />
                        ) : (
                          <strong style={{ fontSize: 14 }}>{m.name}</strong>
                        )}
                        {m.clientId === lobbyState.hostClientId && (
                          <Crown size={14} color="#facc15" />
                        )}
                      </div>
                      {isMe ? (
                        <button
                          type="button"
                          className={`btn btn-sm ${m.ready ? 'btn-ghost' : 'btn-success'}`}
                          disabled={m.fighterIds.length !== 2}
                          onClick={() => handleUpdateLobbyMe({ ready: !m.ready })}
                        >
                          <CheckCircle2 size={13} /> {m.ready ? 'Unready' : 'Ready'}
                        </button>
                      ) : (
                        <span
                          className={`tt-build-status ${m.ready ? 'is-done' : 'is-drafting'}`}
                        >
                          {m.ready ? 'Ready ✓' : `${m.fighterIds.length}/2`}
                        </span>
                      )}
                    </div>
                    <div className="tt-matchup-slots">
                      {m.fighterIds.length === 0 ? (
                        <span style={{ fontSize: 12, color: 'var(--tt-text-muted)' }}>
                          Select 2 Fighters below...
                        </span>
                      ) : (
                        m.fighterIds.map((fid, fIdx) => {
                          const f = FIGHTERS[fid as FighterId];
                          if (!f) return null;
                          return (
                            <React.Fragment key={fid}>
                              {fIdx === 1 && isMe && (
                                <button
                                  type="button"
                                  className="tt-swap-order-btn"
                                  title="Swap Lead (#1) and Partner (#2) starting order"
                                  aria-label="Swap fighter order"
                                  onClick={handleSwapLobbyOrder}
                                >
                                  <ArrowLeftRight size={13} />
                                  <span>Swap</span>
                                </button>
                              )}
                              <span
                                className={`tt-picked-chip${fIdx === 0 ? ' is-lead' : ''}`}
                                style={{ '--tt-fighter-color': f.color } as React.CSSProperties}
                                title={
                                  fIdx === 0
                                    ? 'Starting Card #1 (opens Turn 1)'
                                    : 'Starting Card #2 (opens Turn 2)'
                                }
                              >
                                <span className="tt-slot-order-badge">
                                  {fIdx === 0 ? '1st' : '2nd'}
                                </span>
                                <img src={f.portraitUrl} alt={f.name} />
                                {f.name}
                              </span>
                            </React.Fragment>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })()
            );

            if (slot === 0) {
              return (
                <React.Fragment key={slot}>
                  {node}
                  <div className="font-display" style={{ fontSize: 16, fontWeight: 900, color: 'var(--tt-accent)', textAlign: 'center' }}>
                    VS
                  </div>
                </React.Fragment>
              );
            }
            return node;
          })}
        </div>

        <div className="tt-expansion-row">
          <button
            type="button"
            className={`tt-expansion-toggle${lobbyAl ? ' is-on' : ''}`}
            aria-pressed={lobbyAl}
            disabled={!isHost}
            title={isHost ? 'Add or remove the 6 Arthur’s Legacy Fighters' : 'Only the host can change the expansion'}
            onClick={handleToggleLobbyAl}
          >
            <span className="tt-expansion-switch" aria-hidden="true" />
            Arthur’s Legacy expansion: <strong>{lobbyAl ? 'ON' : 'OFF'}</strong>
          </button>
          <span className="tt-expansion-hint">
            {isHost
              ? 'Adds Excalibur, Merlin, Morgan, Perceval, the Dragon and the Green Knight (mix freely with the base box).'
              : 'Only the host can change this.'}
          </span>
        </div>

        {/* Visual Fighter Roster (12 base + 6 Arthur's Legacy when enabled) */}
        <div className="tt-roster-grid">
          {getRosterList(lobbyAl).map((f) => {
            const owner = lobbyState.members.find((m) => m.fighterIds.includes(f.id));
            const isMine = owner?.clientId === clientId;
            const takenByOther = Boolean(owner && !isMine);

            return (
              <div
                key={f.id}
                className={`tt-roster-card${isMine ? ' is-picked-p1' : ''}${
                  takenByOther ? ' is-taken' : ''
                }`}
                style={{ '--tt-fighter-color': f.color } as React.CSSProperties}
              >
                <button
                  type="button"
                  className="tt-roster-inspect-icon"
                  title={`Inspect ${f.name}’s Board & Deck`}
                  aria-label={`Inspect ${f.name}`}
                  onClick={() => setInspectTarget({ kind: 'fighter', fighter: f })}
                >
                  <Info size={14} />
                </button>

                <div className="tt-roster-head">
                  <button
                    type="button"
                    className="tt-roster-portrait-btn"
                    title={`Inspect ${f.name}’s Fighter Board`}
                    onClick={() => setInspectTarget({ kind: 'fighter', fighter: f })}
                  >
                    <img src={f.portraitUrl} alt={f.name} className="tt-roster-portrait" />
                  </button>
                  <div className="tt-roster-info">
                    <div className="font-display tt-roster-name">{f.name}</div>
                    <div className="tt-roster-nick">{f.nickname}</div>
                    <div className="tt-roster-stats">
                      <span style={{ color: '#4ade80' }}>
                        {f.id === 'the-fey-folk' ? '3/4/5 HP' : `${f.maxHp} HP`}
                      </span>
                      <span style={{ color: '#c084fc' }}>{f.startingPower} PWR</span>
                    </div>
                  </div>
                </div>

                <div className="tt-roster-tags">
                  {f.roleTags.map((tag) => (
                    <span key={tag} className="tt-archetype-pill">
                      {tag}
                    </span>
                  ))}
                  <span className="tt-complexity-pill" title={`Complexity ${f.complexity}/5`}>
                    {'★'.repeat(f.complexity)}
                  </span>
                  {f.box === 'arthurs-legacy' && (
                    <span className="tt-box-pill" title="Tag Team: Arthur’s Legacy expansion">AL</span>
                  )}
                </div>

                <div className="tt-roster-summary">{f.specialSummary}</div>

                <div className="tt-roster-actions">
                  <button
                    type="button"
                    className={`btn btn-sm ${
                      isMine ? 'btn-success' : takenByOther ? 'btn-ghost' : 'btn-primary'
                    }`}
                    style={{ width: '100%' }}
                    disabled={takenByOther || !me}
                    onClick={() => handleToggleLobbyFighter(f.id)}
                  >
                    {isMine
                      ? `✓ ${me?.fighterIds[0] === f.id ? '1st Lead' : '2nd Tag'}`
                      : takenByOther && owner
                      ? `Drafted by ${owner.name}`
                      : `Draft ${f.name}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ textAlign: 'center', marginTop: 6 }}>
          {isHost ? (
            <button
              type="button"
              className="btn btn-primary tt-start-cta"
              style={{ padding: '12px 34px', fontSize: 15 }}
              disabled={!bothReadyToStart}
              onClick={handleStartLobbyMatch}
            >
              <Swords size={16} />{' '}
              {bothReadyToStart
                ? 'START TAG TEAM FIGHT!'
                : 'Waiting for Both Players to Pick 2 Fighters...'}
            </button>
          ) : (
            <div className="tt-round-chip" style={{ padding: '9px 18px', fontSize: 13 }}>
              Waiting for the Host to start the Fight...
            </div>
          )}
        </div>
      </div>

      <TagTeamHelpCard
        target={inspectTarget}
        onSelectTarget={setInspectTarget}
        onClose={() => setInspectTarget(null)}
      />
    </div>
  );
};

export interface TagTeamSetupProps {
  onBackHome: () => void;
  setupMode: 'lan' | 'ai' | 'local';
  setSetupMode: (mode: 'lan' | 'ai' | 'local') => void;
  activeRooms: ActiveRoomSummary[];
  handleJoinRoom: (roomId: string) => void;
  myName: string;
  setMyName: (name: string) => void;
  roomCodeInput: string;
  setRoomCodeInput: (code: string) => void;
  errorMsg: string | null;
  seedInput: string;
  setSeedInput: (seed: string) => void;
  handleCreateLobby: () => void;
  p1Name: string;
  setP1Name: (name: string) => void;
  p2Name: string;
  setP2Name: (name: string) => void;
  p1Team: [FighterId, FighterId];
  p2Team: [FighterId, FighterId];
  draftingSide: 0 | 1;
  setDraftingSide: (side: 0 | 1) => void;
  swapLocalTeamOrder: (side: 0 | 1) => void;
  applyOfficialFirstGame: () => void;
  applyRandomizeTeams: () => void;
  isTouch: boolean;
  alEnabled: boolean;
  toggleLocalAl: () => void;
  toggleLocalTeamPick: (side: 0 | 1, fid: FighterId) => void;
  startLocalOrAiMatch: () => void;
  inspectTarget: TagTeamInspectTarget | null;
  setInspectTarget: (t: TagTeamInspectTarget | null) => void;
}

export const TagTeamSetup: React.FC<TagTeamSetupProps> = ({
  onBackHome,
  setupMode,
  setSetupMode,
  activeRooms,
  handleJoinRoom,
  myName,
  setMyName,
  roomCodeInput,
  setRoomCodeInput,
  errorMsg,
  seedInput,
  setSeedInput,
  handleCreateLobby,
  p1Name,
  setP1Name,
  p2Name,
  setP2Name,
  p1Team,
  p2Team,
  draftingSide,
  setDraftingSide,
  swapLocalTeamOrder,
  applyOfficialFirstGame,
  applyRandomizeTeams,
  isTouch,
  alEnabled,
  toggleLocalAl,
  toggleLocalTeamPick,
  startLocalOrAiMatch,
  inspectTarget,
  setInspectTarget,
}) => {
  return (
    <div className="tt-setup-shell">
      <div className="tt-setup-inner">
        <div className="tt-setup-topbar">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onBackHome}
          >
            <ArrowLeft size={14} /> Back to Game Hub
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setInspectTarget({ kind: 'guide', initialTab: 'rules' })}
          >
            <BookOpen size={14} /> Rules &amp; Icon Guide
          </button>
        </div>

        <div className="tt-setup-hero">
          <div>
            <h1 className="font-display">TAG TEAM</h1>
            <p>
              12 Official Fighters (+6 with Arthur’s Legacy) • Secret Deck-Programming Auto-Battler
            </p>
          </div>

          <div className="tt-mode-tabs" role="tablist" aria-label="Game Mode">
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'lan'}
              className={`tt-mode-tab${setupMode === 'lan' ? ' is-active' : ''}`}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={14} /> LAN 2P
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'ai'}
              className={`tt-mode-tab${setupMode === 'ai' ? ' is-active' : ''}`}
              onClick={() => setSetupMode('ai')}
            >
              <Bot size={14} /> vs AI Bot
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'local'}
              className={`tt-mode-tab${setupMode === 'local' ? ' is-active' : ''}`}
              onClick={() => setSetupMode('local')}
            >
              <Users size={14} /> Local 2P
            </button>
          </div>
        </div>

        {setupMode === 'lan' ? (
          <div style={{ maxWidth: 740, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              className="tt-team-panel"
              style={{
                padding: '14px 18px',
                borderColor:
                  activeRooms.length > 0
                    ? 'rgba(52,211,153,0.52)'
                    : 'var(--tt-border)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  fontSize: 12,
                  fontWeight: 800,
                  color: activeRooms.length > 0 ? '#6ee7b7' : 'var(--tt-accent-bright)',
                  marginBottom: 8,
                  letterSpacing: '0.05em',
                }}
              >
                <Radio size={14} /> ACTIVE TAG TEAM LAN ROOMS
              </div>
              {activeRooms.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--tt-text-muted)' }}>
                  No active Tag Team lobbies on your network yet. Create one below!
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {activeRooms.map((r) => (
                    <div
                      key={r.roomId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '9px 12px',
                        borderRadius: 9,
                        background: 'rgba(9,13,24,0.78)',
                        border: '1px solid rgba(52,211,153,0.32)',
                      }}
                    >
                      <div>
                        <strong style={{ color: 'var(--tt-gold-soft)', marginRight: 8 }}>
                          {r.roomId}
                        </strong>
                        <span style={{ fontSize: 12, color: 'var(--tt-text-soft)' }}>
                          {r.phase === 'lobby'
                            ? 'Fighter Select Open'
                            : `Round ${r.turn}`}{' '}
                          • {r.playersSummary.join(' vs ')}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-success btn-sm"
                        onClick={() => handleJoinRoom(r.roomId)}
                      >
                        <Wifi size={13} />{' '}
                        {r.phase === 'lobby' ? 'Join Lobby' : 'Join Match'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="tt-team-panel" style={{ padding: '18px 20px' }}>
              <h2
                className="font-display"
                style={{ margin: '0 0 6px', fontSize: 19, color: 'var(--tt-gold-soft)' }}
              >
                Host a Secret-Draft LAN Lobby
              </h2>
              <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--tt-text-soft)' }}>
                Each player connects on their own device, drafts 2 Fighters (12 base, +6 if the host turns on Arthur’s Legacy), and secretly slides cards into their Fight Deck every round.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: 11.5,
                      color: 'var(--tt-text-muted)',
                      marginBottom: 4,
                    }}
                  >
                    Your Name
                  </label>
                  <input
                    className="setup-input"
                    value={myName}
                    onChange={(e) => setMyName(e.target.value)}
                  />
                </div>
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: 11.5,
                      color: 'var(--tt-text-muted)',
                      marginBottom: 4,
                    }}
                  >
                    Room Code
                  </label>
                  <input
                    className="setup-input"
                    style={{ textTransform: 'uppercase', fontWeight: 700 }}
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value)}
                  />
                </div>
              </div>
              {errorMsg && (
                <div style={{ color: '#fca5a5', fontSize: 12, marginBottom: 10 }}>
                  {errorMsg}
                </div>
              )}
              <SeedInputRow
                value={seedInput}
                onChange={setSeedInput}
                style={{ marginBottom: 14 }}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCreateLobby}
              >
                <Play size={15} /> Create Fighter Select Lobby ({sanitizeRoomCode(roomCodeInput)})
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Matchup Summary Bar — Click Either Team to Set Active Draft Target */}
            <div className="tt-matchup-bar">
              {([0, 1] as const).map((side) => {
                const isP1 = side === 0;
                const team = isP1 ? p1Team : p2Team;
                const isDrafting = draftingSide === side;
                const panel = (
                  <div
                    key={side}
                    className={`tt-matchup-side${isDrafting ? ' is-drafting' : ''}`}
                    onClick={() => setDraftingSide(side)}
                  >
                    <div className="tt-matchup-side-head">
                      {isP1 ? (
                        <input
                          className="setup-input"
                          style={{ maxWidth: 175, fontWeight: 800, padding: '4px 8px' }}
                          value={p1Name}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setP1Name(e.target.value)}
                        />
                      ) : setupMode === 'ai' ? (
                        <strong style={{ color: '#38bdf8', fontSize: 14 }}>
                          <Bot size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                          Arena Bot (AI)
                        </strong>
                      ) : (
                        <input
                          className="setup-input"
                          style={{ maxWidth: 175, fontWeight: 800, padding: '4px 8px' }}
                          value={p2Name}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setP2Name(e.target.value)}
                        />
                      )}
                      <span
                        className={`tt-build-status ${isDrafting ? 'is-done' : 'is-drafting'}`}
                      >
                        {isDrafting ? 'Picking Fighters' : `Team ${side + 1}`}
                      </span>
                    </div>

                    <div className="tt-matchup-slots">
                      {team.map((fid, fIdx) => {
                        const f = FIGHTERS[fid];
                        return (
                          <React.Fragment key={fid}>
                            {fIdx === 1 && (
                              <button
                                type="button"
                                className="tt-swap-order-btn"
                                title="Swap 1st (Lead) and 2nd (Partner) fighter order"
                                aria-label={`Swap Team ${side + 1} fighter order`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDraftingSide(side);
                                  swapLocalTeamOrder(side);
                                }}
                              >
                                <ArrowLeftRight size={13} />
                                <span>Swap</span>
                              </button>
                            )}
                            <span
                              className={`tt-picked-chip${fIdx === 0 ? ' is-lead' : ''}`}
                              style={{ '--tt-fighter-color': f.color } as React.CSSProperties}
                              title={
                                fIdx === 0
                                  ? '1st Fighter — starting card plays Turn 1'
                                  : '2nd Fighter — starting card plays Turn 2'
                              }
                            >
                              <span className="tt-slot-order-badge">
                                {fIdx === 0 ? '1st' : '2nd'}
                              </span>
                              <img src={f.portraitUrl} alt={f.name} />
                              {f.name}
                            </span>
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                );

                if (side === 0) {
                  return (
                    <React.Fragment key={side}>
                      {panel}
                      <div className="font-display" style={{ fontSize: 18, fontWeight: 900, color: 'var(--tt-accent)', textAlign: 'center' }}>
                        VS
                      </div>
                    </React.Fragment>
                  );
                }
                return panel;
              })}
            </div>

            {/* Quick Presets & Drafting Hint */}
            <div className="tt-presets-row">
              <div className="tt-presets-group">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={applyOfficialFirstGame}
                >
                  <Sparkles size={13} /> Official First Game
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={applyRandomizeTeams}
                >
                  <Shuffle size={13} /> Randomize Teams
                </button>
              </div>
              <div className="tt-presets-hint" style={{ fontSize: 12, color: 'var(--tt-text-muted)' }}>
                {isTouch ? (
                  <>
                    Tap a Fighter’s portrait to inspect full board art &amp; 10-card deck. Your <strong>1st</strong> Fighter’s starting card plays Turn 1, your <strong>2nd</strong> plays Turn 2.
                  </>
                ) : (
                  <>
                    Click a Fighter’s portrait or <strong>i</strong> icon to inspect full board art &amp; 10-card deck.
                  </>
                )}
              </div>
            </div>

            <div className="tt-expansion-row">
              <button
                type="button"
                className={`tt-expansion-toggle${alEnabled ? ' is-on' : ''}`}
                aria-pressed={alEnabled}
                onClick={toggleLocalAl}
              >
                <span className="tt-expansion-switch" aria-hidden="true" />
                Arthur’s Legacy expansion: <strong>{alEnabled ? 'ON' : 'OFF'}</strong>
              </button>
              <span className="tt-expansion-hint">
                Adds Excalibur, Merlin, Morgan, Perceval, the Dragon and the Green Knight (mix freely with the base box).
              </span>
            </div>

            {/* Visual Fighter Roster Grid (12 base + 6 Arthur's Legacy when enabled) */}
            <div className="tt-roster-grid">
              {getRosterList(alEnabled).map((f) => {
                const onP1 = p1Team.includes(f.id);
                const onP2 = p2Team.includes(f.id);

                return (
                  <div
                    key={f.id}
                    className={`tt-roster-card${
                      onP1 ? ' is-picked-p1' : onP2 ? ' is-picked-p2' : ''
                    }`}
                    style={{ '--tt-fighter-color': f.color } as React.CSSProperties}
                  >
                    <button
                      type="button"
                      className="tt-roster-inspect-icon"
                      title={`Inspect ${f.name}’s Board & Deck`}
                      aria-label={`Inspect ${f.name}`}
                      onClick={() => setInspectTarget({ kind: 'fighter', fighter: f })}
                    >
                      <Info size={14} />
                    </button>

                    <div className="tt-roster-head">
                      <button
                        type="button"
                        className="tt-roster-portrait-btn"
                        title={`Inspect ${f.name}’s Fighter Board`}
                        onClick={() => setInspectTarget({ kind: 'fighter', fighter: f })}
                      >
                        <img src={f.portraitUrl} alt={f.name} className="tt-roster-portrait" />
                      </button>
                      <div className="tt-roster-info">
                        <div className="font-display tt-roster-name">{f.name}</div>
                        <div className="tt-roster-nick">{f.nickname}</div>
                        <div className="tt-roster-stats">
                          <span style={{ color: '#4ade80' }}>
                            {f.id === 'the-fey-folk' ? '3/4/5 HP' : `${f.maxHp} HP`}
                          </span>
                          <span style={{ color: '#c084fc' }}>{f.startingPower} PWR</span>
                        </div>
                      </div>
                    </div>

                    <div className="tt-roster-tags">
                      {f.roleTags.map((tag) => (
                        <span key={tag} className="tt-archetype-pill">
                          {tag}
                        </span>
                      ))}
                      <span
                        className="tt-complexity-pill"
                        title={`Complexity ${f.complexity}/5`}
                      >
                        {'★'.repeat(f.complexity)}
                      </span>
                      {f.box === 'arthurs-legacy' && (
                        <span className="tt-box-pill" title="Tag Team: Arthur’s Legacy expansion">AL</span>
                      )}
                    </div>

                    <div className="tt-roster-summary">{f.specialSummary}</div>

                    <div className="tt-roster-actions">
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          onP1 ? 'btn-primary' : 'btn-ghost'
                        }`}
                        style={{ flex: 1 }}
                        disabled={onP2}
                        onClick={() => {
                          setDraftingSide(0);
                          toggleLocalTeamPick(0, f.id);
                        }}
                      >
                        {onP1
                          ? `✓ Team 1 (${p1Team[0] === f.id ? '1st' : '2nd'})`
                          : '+ Team 1'}
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          onP2 ? 'btn-accent' : 'btn-ghost'
                        }`}
                        style={{ flex: 1 }}
                        disabled={onP1}
                        onClick={() => {
                          setDraftingSide(1);
                          toggleLocalTeamPick(1, f.id);
                        }}
                      >
                        {onP2
                          ? setupMode === 'ai'
                            ? `✓ AI (${p2Team[0] === f.id ? '1st' : '2nd'})`
                            : `✓ Team 2 (${p2Team[0] === f.id ? '1st' : '2nd'})`
                          : setupMode === 'ai'
                          ? '+ AI Bot'
                          : '+ Team 2'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer: Seed + Start Match CTA */}
            <div className="tt-setup-footer">
              <SeedInputRow
                value={seedInput}
                onChange={setSeedInput}
                style={{ marginTop: 0, flex: '1 1 320px' }}
              />
              <button
                type="button"
                className="btn btn-primary tt-start-cta"
                style={{ padding: '12px 32px', fontSize: 15 }}
                onClick={startLocalOrAiMatch}
              >
                <Swords size={16} /> Start Tag Team Match!
              </button>
            </div>
          </>
        )}
      </div>

      <TagTeamHelpCard
        target={inspectTarget}
        onSelectTarget={setInspectTarget}
        onClose={() => setInspectTarget(null)}
      />
    </div>
  );
};
