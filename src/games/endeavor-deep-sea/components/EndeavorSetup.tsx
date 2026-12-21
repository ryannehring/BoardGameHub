import React from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  Compass,
  Copy,
  HelpCircle,
  Info,
  Map as MapIcon,
  Shield,
  Trophy,
  Users,
  Wifi,
} from 'lucide-react';
import { SeedInputRow } from '../../../hub/SeedControls';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { SCENARIO_ART, SUB_ART, teamLeaderArt } from '../assets';
import { FACTION_META, FACTIONS, SCENARIOS, scenarioById, zoneById } from '../data';
import { ENDEAVOR_DELUXE_ASSETS } from '../endeavorCutoutAssets';
import { EndeavorHelpCard, type HelpTarget } from '../EndeavorHelpCard';
import { referenceGalleryZoom, ZoomReaderModal, type ZoomSpec } from '../EndeavorVisuals';
import type { CoopDifficulty, EndeavorState, FactionId, GameMode, ScenarioDef } from '../types';
import { defaultSeats, depthSummaryBadges, type SeatConfig } from '../viewHelpers';

export interface EndeavorLanLobbyProps {
  lan: ReturnType<typeof useLanRoom<EndeavorState>>;
  isLanHost: boolean;
  onBackHome: () => void;
  copyInviteLink: () => void;
  linkCopyState: 'copied' | 'failed' | null;
  lanAiBots: number;
  setLanAiBots: (n: number) => void;
  scenarioId: ScenarioDef['id'];
  seedInput: string;
  setSeedInput: (s: string) => void;
  handleStartLan: () => void;
  zoomSpec: ZoomSpec | null;
  setZoomSpec: (z: ZoomSpec | null) => void;
  helpTarget: HelpTarget | null;
  setHelpTarget: (t: HelpTarget | null) => void;
}

export const EndeavorLanLobby: React.FC<EndeavorLanLobbyProps> = ({
  lan,
  isLanHost,
  onBackHome,
  copyInviteLink,
  linkCopyState,
  lanAiBots,
  setLanAiBots,
  scenarioId,
  seedInput,
  setSeedInput,
  handleStartLan,
  zoomSpec,
  setZoomSpec,
  helpTarget,
  setHelpTarget,
}) => {
  if (!lan.lobby) return null;
  const members = lan.lobby.members;
  const me = members.find((m) => m.clientId === lan.clientId);
  const myFaction = (me?.meta?.faction as FactionId | undefined) ?? null;
  const takenByOthers = new Set<FactionId>(
    members
      .filter((m) => m.clientId !== lan.clientId)
      .map((m) => m.meta?.faction as FactionId | undefined)
      .filter((f): f is FactionId => Boolean(f))
  );
  const maxBots = Math.max(0, 4 - members.length);
  const effBots = Math.min(lanAiBots, maxBots);
  const totalSeats = members.length + effBots;
  const lobbySc = (lan.lobby.settings?.scenarioId as ScenarioDef['id'] | undefined) ?? scenarioId;
  const lobbyMode = (lan.lobby.settings?.mode as GameMode | undefined) ?? 'competitive';
  const allReady = members.every((m) => m.ready);

  return (
    <div
      className="eds"
      style={{ '--eds-tabletop-bg': `url(${ENDEAVOR_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
    >
      <header className="eds-top">
        <button
          type="button"
          className="eds-back"
          onClick={() => {
            void lan.leaveRoom();
            onBackHome();
          }}
        >
          <ArrowLeft size={16} /> Hub
        </button>
        <div className="eds-top-title">
          <span className="eds-kicker">Endeavor: Deep Sea · LAN Lobby</span>
          <h1>Room {lan.roomId}</h1>
        </div>
        <div className="eds-top-right">
          <button type="button" className="eds-btn eds-btn-sm" onClick={copyInviteLink}>
            {linkCopyState === 'copied' ? <Check size={14} /> : <Copy size={14} />}
            {linkCopyState === 'copied' ? 'Copied Link' : linkCopyState === 'failed' ? 'Copy failed' : 'Copy Invite Link'}
          </button>
          <span className={`eds-conn ${lan.connected ? 'is-ok' : ''}`}>
            <Wifi size={13} /> {lan.clientsCount} online
          </span>
        </div>
      </header>

      <div className="eds-lobby-grid">
        <section className="eds-card">
          <h2>Select Your Research Institute</h2>
          <div className="eds-faction-grid">
            {FACTIONS.map((fid) => {
              const taken = takenByOthers.has(fid);
              const selected = myFaction === fid;
              return (
                <div
                  key={fid}
                  className={`eds-fcard ${selected ? 'is-selected' : ''} ${taken ? 'is-taken' : ''}`}
                  style={{ '--fc': FACTION_META[fid].color } as React.CSSProperties}
                  onClick={() => !taken && void lan.updateMember({ meta: { faction: fid } })}
                  role="button"
                  tabIndex={taken ? -1 : 0}
                >
                  <div className="eds-fcard-art">
                    <img src={teamLeaderArt(fid)} alt={FACTION_META[fid].name} />
                    <img src={SUB_ART[fid]} alt="" className="eds-fcard-sub" />
                  </div>
                  <div className="eds-fcard-info">
                    <strong>{FACTION_META[fid].name}</strong>
                    <small>{FACTION_META[fid].motto}</small>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <aside className="eds-card eds-lobby-side">
          <h3>Expedition Crew ({totalSeats}/4)</h3>
          <div className="eds-member-list">
            {members.map((m) => {
              const fid = m.meta?.faction as FactionId | undefined;
              return (
                <div key={m.clientId} className="eds-member-row">
                  <div>
                    <strong>
                      {m.name} {m.clientId === lan.lobby?.hostClientId ? '★' : ''}
                    </strong>
                    <small>{fid ? FACTION_META[fid].name : 'Choosing faction…'}</small>
                  </div>
                  <span className={`eds-pill ${m.ready ? 'is-ok' : ''}`}>
                    {m.ready ? 'Ready' : 'Waiting'}
                  </span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className={me?.ready ? 'eds-btn is-on' : 'eds-btn'}
            onClick={() => void lan.updateMember({ ready: !me?.ready })}
          >
            {me?.ready ? '✓ Ready — Cancel' : 'Mark Ready'}
          </button>

          {isLanHost ? (
            <div className="eds-host-box">
              <label className="eds-field">
                <span>Scenario</span>
                <select
                  value={lobbySc}
                  onChange={(e) =>
                    void lan.updateSettings({
                      ...(lan.lobby?.settings ?? {}),
                      scenarioId: e.target.value,
                    })
                  }
                >
                  {SCENARIOS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="eds-field">
                <span>Mode</span>
                <select
                  value={lobbyMode}
                  onChange={(e) =>
                    void lan.updateSettings({
                      ...(lan.lobby?.settings ?? {}),
                      mode: e.target.value,
                    })
                  }
                >
                  <option value="competitive">Competitive (6 Rounds)</option>
                  <option value="coop">Cooperative (Team Goals + Setbacks)</option>
                </select>
              </label>
              <label className="eds-field">
                <span>AI Vessels to Add</span>
                <select value={effBots} onChange={(e) => setLanAiBots(Number(e.target.value))}>
                  {Array.from({ length: maxBots + 1 }, (_, n) => (
                    <option key={n} value={n}>
                      {n} AI {n === 1 ? 'bot' : 'bots'}
                    </option>
                  ))}
                </select>
              </label>
              <SeedInputRow value={seedInput} onChange={setSeedInput} />
              <button
                type="button"
                className="eds-go"
                disabled={totalSeats < 1 || (!allReady && members.length > 1)}
                onClick={() => void handleStartLan()}
              >
                Launch Expedition ({totalSeats}P)
              </button>
            </div>
          ) : (
            <p className="eds-muted">Waiting for host to launch…</p>
          )}

          {lan.error ? <p className="eds-err">{lan.error}</p> : null}
          <button type="button" className="eds-link" onClick={() => void lan.leaveRoom()}>
            Leave Room
          </button>
        </aside>
      </div>

      <ZoomReaderModal item={zoomSpec} onClose={() => setZoomSpec(null)} />
      <EndeavorHelpCard
        target={helpTarget}
        activeScenarioId={lobbySc}
        onClose={() => setHelpTarget(null)}
        onSelectTarget={setHelpTarget}
        onOpenFullSheet={() => {
          setHelpTarget(null);
          setZoomSpec(referenceGalleryZoom(lobbySc, 'sharks'));
        }}
      />
    </div>
  );
};

export interface EndeavorSetupProps {
  onBackHome: () => void;
  scenarioId: ScenarioDef['id'];
  setScenarioId: (id: ScenarioDef['id']) => void;
  setupChannel: 'ai' | 'local' | 'lan';
  switchSetupChannel: (c: 'ai' | 'local' | 'lan') => void;
  gameMode: GameMode;
  setGameMode: (m: GameMode) => void;
  playerCount: number;
  setPlayerCount: (n: number) => void;
  coopDiff: CoopDifficulty;
  setCoopDiff: (d: CoopDifficulty) => void;
  seats: SeatConfig[];
  setSeats: React.Dispatch<React.SetStateAction<SeatConfig[]>>;
  seedInput: string;
  setSeedInput: (s: string) => void;
  startLocalGame: () => void;
  lan: ReturnType<typeof useLanRoom<EndeavorState>>;
  lanName: string;
  setLanName: (s: string) => void;
  lanRoomInput: string;
  setLanRoomInput: (s: string) => void;
  handleCreateLan: () => void;
  handleJoinLan: () => void;
  zoomSpec: ZoomSpec | null;
  setZoomSpec: (z: ZoomSpec | null) => void;
  helpTarget: HelpTarget | null;
  setHelpTarget: (t: HelpTarget | null) => void;
}

export const EndeavorSetup: React.FC<EndeavorSetupProps> = ({
  onBackHome,
  scenarioId,
  setScenarioId,
  setupChannel,
  switchSetupChannel,
  gameMode,
  setGameMode,
  playerCount,
  setPlayerCount,
  coopDiff,
  setCoopDiff,
  seats,
  setSeats,
  seedInput,
  setSeedInput,
  startLocalGame,
  lan,
  lanName,
  setLanName,
  lanRoomInput,
  setLanRoomInput,
  handleCreateLan,
  handleJoinLan,
  zoomSpec,
  setZoomSpec,
  helpTarget,
  setHelpTarget,
}) => {
  const activeSeats = gameMode === 'solo' ? seats.slice(0, 1) : seats.slice(0, playerCount);
  const taken = new Set(activeSeats.map((s) => s.faction));
  const duplicate = taken.size !== activeSeats.length;

  return (
    <div
      className="eds"
      style={{ '--eds-tabletop-bg': `url(${ENDEAVOR_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
    >
      <header className="eds-top">
        <button type="button" className="eds-back" onClick={onBackHome}>
          <ArrowLeft size={16} /> Hub
        </button>
        <div className="eds-top-title">
          <span className="eds-kicker">Kennerspiel des Jahres · 1–4 Players</span>
          <h1>Endeavor: Deep Sea</h1>
        </div>
        <div className="eds-top-right">
          <button
            type="button"
            className="eds-btn eds-btn-sm"
            onClick={() => setHelpTarget({ kind: 'guide', tab: 'actions' })}
          >
            <HelpCircle size={14} /> Guide &amp; Icons
          </button>
          <button
            type="button"
            className="eds-btn eds-btn-sm"
            onClick={() => setZoomSpec(referenceGalleryZoom(scenarioId, 'sharks'))}
          >
            <MapIcon size={14} /> Official Boards
          </button>
        </div>
      </header>

      <div className="eds-setup-grid">
        {/* LEFT: VISUAL SCENARIO PICKER (ZERO WALLS OF PROSE) */}
        <div className="eds-hero-col">
          <div className="eds-setup-section-head">
            <span className="eds-kicker">Select Mission Scenario</span>
            <span className="eds-muted">{SCENARIOS.length} official Missions</span>
          </div>

          <div className="eds-sc-visual-list">
            {SCENARIOS.map((sc) => {
              const isSelected = scenarioId === sc.id;
              const depths = depthSummaryBadges(sc);
              const launchLabel =
                sc.launchZoneId === 'any-depth-1'
                  ? 'Any Depth 1'
                  : zoneById(sc.launchZoneId).name;

              return (
                <div
                  key={sc.id}
                  className={`eds-sc-visual-card ${isSelected ? 'is-on' : ''}`}
                >
                  <div className="eds-sc-thumb">
                    <button
                      type="button"
                      className="eds-sc-thumb-btn"
                      aria-label={`Select ${sc.name}`}
                      aria-pressed={isSelected}
                      onClick={() => setScenarioId(sc.id)}
                    >
                      <img src={SCENARIO_ART[sc.id]} alt={sc.name} />
                      <span className="eds-sc-num">Mission {sc.number}</span>
                    </button>
                    <button
                      type="button"
                      className="eds-zoom-fab"
                      aria-label={`Inspect ${sc.name}`}
                      title={`Inspect ${sc.name} goals & Impact board`}
                      onClick={() => setHelpTarget({ kind: 'scenario', scenarioId: sc.id })}
                    >
                      <Info size={12} />
                    </button>
                  </div>

                  <button
                    type="button"
                    className="eds-sc-content eds-sc-content-btn"
                    onClick={() => setScenarioId(sc.id)}
                  >
                    <div className="eds-sc-title-row">
                      <strong>{sc.name.replace(/^Mission \d+:\s*/, '')}</strong>
                      <span className="eds-sc-launch">⚓ {launchLabel}</span>
                    </div>

                    <div className="eds-sc-depth-row">
                      {depths.map((d) => (
                        <span key={d.depth} className={`eds-sc-depth-badge d-${d.depth}`}>
                          D{d.depth} ×{d.count}
                        </span>
                      ))}
                      <span className="eds-sc-depth-badge is-hex">
                        ★ {sc.impactHexes.length} Impact Nodes
                      </span>
                    </div>

                    <div className="eds-sc-goal-badges">
                      {sc.goals.map((g, gi) => (
                        <span key={g.id} className="eds-sc-goal-pill" title={g.description}>
                          <b>G{gi + 1}</b> {g.title.replace(/^Goal \d+:\s*/, '')}
                          {g.firstBonus > 0 ? <em>+{g.firstBonus}</em> : null}
                        </span>
                      ))}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT: EXPEDITION SETUP PANEL */}
        <div className="eds-card eds-setup-panel">
          <div className="eds-mode-tabs is-three">
            <button
              type="button"
              className={setupChannel === 'ai' ? 'eds-tab-btn is-on' : 'eds-tab-btn'}
              onClick={() => switchSetupChannel('ai')}
            >
              <Bot size={15} /> vs AI / Solo
            </button>
            <button
              type="button"
              className={setupChannel === 'local' ? 'eds-tab-btn is-on' : 'eds-tab-btn'}
              onClick={() => switchSetupChannel('local')}
            >
              <Users size={15} /> Local
            </button>
            <button
              type="button"
              className={setupChannel === 'lan' ? 'eds-tab-btn is-on' : 'eds-tab-btn'}
              onClick={() => switchSetupChannel('lan')}
            >
              <Wifi size={15} /> LAN
            </button>
          </div>

          {setupChannel !== 'lan' ? (
            <>
              <div className="eds-row-group">
                <span className="eds-kicker">Expedition Mode</span>
                <div className="eds-mode-toggle-grid">
                  <button
                    type="button"
                    className={`eds-mode-tile ${gameMode === 'competitive' ? 'is-on' : ''}`}
                    onClick={() => {
                      setGameMode('competitive');
                      if (playerCount < 2) setPlayerCount(2);
                    }}
                  >
                    <Trophy size={15} />
                    <strong>Competitive</strong>
                    <small>6 Rounds · Most VP</small>
                  </button>
                  <button
                    type="button"
                    className={`eds-mode-tile ${gameMode === 'coop' ? 'is-on' : ''}`}
                    onClick={() => {
                      setGameMode('coop');
                      if (playerCount < 2) setPlayerCount(2);
                    }}
                  >
                    <Shield size={15} />
                    <strong>Cooperative</strong>
                    <small>Team Goals + Setbacks</small>
                  </button>
                  {setupChannel === 'ai' ? (
                    <button
                      type="button"
                      className={`eds-mode-tile ${gameMode === 'solo' ? 'is-on' : ''}`}
                      onClick={() => setGameMode('solo')}
                    >
                      <Compass size={15} />
                      <strong>Solo</strong>
                      <small>1P · 7 Rounds</small>
                    </button>
                  ) : null}
                </div>
              </div>

              {gameMode !== 'solo' ? (
                <div className="eds-row-group">
                  <span className="eds-kicker">Institutes</span>
                  <div className="eds-chip-row">
                    {[2, 3, 4].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`eds-btn eds-btn-sm ${playerCount === n ? 'is-on' : ''}`}
                        onClick={() => {
                          setPlayerCount(n);
                          setSeats((cur) => {
                            const next = cur.slice(0, n);
                            const defaults = defaultSeats(n, setupChannel === 'ai');
                            while (next.length < n) next.push(defaults[next.length]!);
                            return next;
                          });
                        }}
                      >
                        {n} Players
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {gameMode === 'coop' || gameMode === 'solo' ? (
                <div className="eds-row-group">
                  <span className="eds-kicker">Co-op Target (Goals Needed)</span>
                  <div className="eds-chip-row">
                    {(
                      [
                        [4, '4/7 Beginner'],
                        [5, '5/7 Standard'],
                        [6, '6/7 Expert'],
                        [7, '7/7 Legend'],
                      ] as const
                    ).map(([d, lbl]) => (
                      <button
                        key={d}
                        type="button"
                        className={`eds-btn eds-btn-sm ${coopDiff === d ? 'is-on' : ''}`}
                        onClick={() => setCoopDiff(d)}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="eds-seats">
                {activeSeats.map((row, idx) => (
                  <div
                    key={idx}
                    className="eds-seat-row"
                    style={{ '--fc': FACTION_META[row.faction].color } as React.CSSProperties}
                  >
                    <img src={SUB_ART[row.faction]} alt="" className="eds-seat-sub" />
                    <input
                      value={row.name}
                      aria-label={`Player ${idx + 1} name`}
                      onChange={(e) =>
                        setSeats((cur) => cur.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                      }
                    />
                    <select
                      value={row.faction}
                      aria-label={`Player ${idx + 1} faction`}
                      onChange={(e) =>
                        setSeats((cur) =>
                          cur.map((x, i) => (i === idx ? { ...x, faction: e.target.value as FactionId } : x))
                        )
                      }
                    >
                      {FACTIONS.map((f) => (
                        <option key={f} value={f} disabled={f !== row.faction && taken.has(f)}>
                          {FACTION_META[f].name}
                        </option>
                      ))}
                    </select>
                    {gameMode !== 'solo' ? (
                      <label className="eds-check">
                        <input
                          type="checkbox"
                          checked={row.ai}
                          onChange={(e) =>
                            setSeats((cur) => cur.map((x, i) => (i === idx ? { ...x, ai: e.target.checked } : x)))
                          }
                        />
                        AI
                      </label>
                    ) : null}
                  </div>
                ))}
              </div>

              <SeedInputRow value={seedInput} onChange={setSeedInput} />
              <button type="button" className="eds-go" disabled={duplicate} onClick={startLocalGame}>
                Launch Mission {scenarioById(scenarioId).number}
              </button>
              {duplicate ? <p className="eds-err">Each institute must choose a unique faction.</p> : null}
            </>
          ) : (
            <div className="eds-lan-form">
              <div className="eds-row-group">
                <span className="eds-kicker">Room Mode</span>
                <div className="eds-chip-row">
                  <button
                    type="button"
                    className={`eds-btn eds-btn-sm ${gameMode !== 'coop' ? 'is-on' : ''}`}
                    onClick={() => setGameMode('competitive')}
                  >
                    <Trophy size={13} /> Competitive
                  </button>
                  <button
                    type="button"
                    className={`eds-btn eds-btn-sm ${gameMode === 'coop' ? 'is-on' : ''}`}
                    onClick={() => setGameMode('coop')}
                  >
                    <Shield size={13} /> Cooperative
                  </button>
                </div>
              </div>
              <label className="eds-field">
                <span>Your Captain Name</span>
                <input value={lanName} onChange={(e) => setLanName(e.target.value)} />
              </label>
              <label className="eds-field">
                <span>Room Code (blank to auto-generate)</span>
                <input
                  value={lanRoomInput}
                  onChange={(e) => setLanRoomInput(e.target.value.toUpperCase())}
                  placeholder="e.g. DS42"
                />
              </label>
              <div className="eds-chip-row">
                <button type="button" className="eds-go" onClick={() => void handleCreateLan()}>
                  Create LAN Room
                </button>
                <button
                  type="button"
                  className="eds-btn"
                  disabled={!lanRoomInput.trim()}
                  onClick={() => void handleJoinLan()}
                >
                  Join Room
                </button>
              </div>
              {lan.error ? <p className="eds-err">{lan.error}</p> : null}
            </div>
          )}
        </div>
      </div>

      <ZoomReaderModal item={zoomSpec} onClose={() => setZoomSpec(null)} />
      <EndeavorHelpCard
        target={helpTarget}
        activeScenarioId={scenarioId}
        onClose={() => setHelpTarget(null)}
        onSelectTarget={setHelpTarget}
        onOpenFullSheet={() => {
          setHelpTarget(null);
          setZoomSpec(referenceGalleryZoom(scenarioId, 'sharks'));
        }}
      />
    </div>
  );
};
