import React from 'react';
import { Flame, Users } from 'lucide-react';
import { SeedInputRow } from '../../../hub/SeedControls';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { FOTF_ASSETS } from '../assets';
import { CHARACTERS, DIFFICULTY_CONFIG } from '../data';
import { FateLobbyCard, readLobbyPlan } from '../FateLobby';
import type { DifficultyId, FateGameState, GameMode } from '../types';
import type { SetupSeatDraft } from '../viewHelpers';

export interface FateSetupScreenProps {
  lan: ReturnType<typeof useLanRoom<FateGameState>>;
  isLanHost: boolean;
  isTouch: boolean;
  setupMode: GameMode;
  setupPlayerCount: number;
  setupDifficulty: DifficultyId;
  setSetupDifficulty: React.Dispatch<React.SetStateAction<DifficultyId>>;
  setupSeats: SetupSeatDraft[];
  setSetupSeats: React.Dispatch<React.SetStateAction<SetupSeatDraft[]>>;
  seedText: string;
  setSeedText: React.Dispatch<React.SetStateAction<string>>;
  joinCodeInput: string;
  setJoinCodeInput: React.Dispatch<React.SetStateAction<string>>;
  onSelectMode: (mode: GameMode, count?: number) => void;
  onCycleHero: (seatIdx: number, slotIdx: number) => void;
  onStartLocalGame: () => void;
  onCreateLanRoom: () => void;
  onStartLanQuest: () => void;
  onJoinLanRoom: () => void;
  onLeaveLanRoom: () => void;
  onBackHome: () => void;
}

export const FateSetupScreen: React.FC<FateSetupScreenProps> = ({
  lan,
  isLanHost,
  isTouch,
  setupMode,
  setupPlayerCount,
  setupDifficulty,
  setSetupDifficulty,
  setupSeats,
  setSetupSeats,
  seedText,
  setSeedText,
  joinCodeInput,
  setJoinCodeInput,
  onSelectMode,
  onCycleHero,
  onStartLocalGame,
  onCreateLanRoom,
  onStartLanQuest,
  onJoinLanRoom,
  onLeaveLanRoom,
  onBackHome,
}) => {
  const handleBackFromSetup = () => {
    if (lan.roomId) void lan.leaveRoom();
    onBackHome();
  };

  const setupBanner = (
    <div className="fotf-setup-banner">
      <img src={FOTF_ASSETS.hubCover} alt="The Lord of the Rings: Fate of the Fellowship" />
      <div className="fotf-setup-banner-overlay">
        <div className="fotf-setup-top-actions">
          <button type="button" className="fotf-btn-ghost" onClick={handleBackFromSetup}>
            ← Back to Hub
          </button>
          <span className="fotf-kicker-badge">PANDEMIC SYSTEM · COOPERATIVE MIDDLE-EARTH</span>
        </div>
        <h1>The Lord of the Rings: Fate of the Fellowship</h1>
        <p>
          Guide Frodo & Sam through the shadow of Mordor, defend Free Peoples Havens along Shadow battle lines, complete story objectives, and destroy the One Ring before Hope falls to zero.
        </p>
      </div>
    </div>
  );

  const inLobby = Boolean(lan.roomId && lan.phase === 'lobby' && lan.lobby);
  const lobbyCard =
    inLobby && lan.roomId && lan.lobby ? (
      <FateLobbyCard
        roomId={lan.roomId}
        lobby={lan.lobby}
        clientId={lan.clientId}
        isHost={isLanHost}
        connected={lan.connected}
        plan={isLanHost ? setupSeats : readLobbyPlan(lan.lobby)}
        difficultyLabel={
          DIFFICULTY_CONFIG[(isLanHost ? setupDifficulty : lan.lobby.settings?.difficulty) as DifficultyId]?.label ?? null
        }
        error={lan.error}
        onRename={(name) => void lan.updateMember({ name })}
        onKick={isLanHost ? (cid) => void lan.kickMember(cid) : undefined}
        onStart={onStartLanQuest}
        onLeave={onLeaveLanRoom}
      />
    ) : null;

  // A friend in the lobby waits here; the host keeps the setup below to shape the fellowship.
  if (inLobby && !isLanHost) {
    return (
      <div className="fotf-root fotf-setup-screen" style={{ backgroundImage: `url(${FOTF_ASSETS.playmat})` }}>
        <div className="fotf-setup-shell">
          {setupBanner}
          <div className="fotf-lobby-solo">{lobbyCard}</div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fotf-root fotf-setup-screen"
      style={{ backgroundImage: `url(${FOTF_ASSETS.playmat})` }}
    >
      <div className="fotf-setup-shell">
        {setupBanner}

        <div className="fotf-setup-grid">
          {/* Mode & Difficulty */}
          <div className="fotf-setup-card">
            <h3>1. Fellowship Mode & Difficulty</h3>
            <div className="fotf-choice-row">
              <button
                type="button"
                className={`fotf-choice-pill${setupMode === 'solo' ? ' is-selected' : ''}`}
                onClick={() => onSelectMode('solo', 1)}
              >
                <strong>Solo Fellowship</strong>
                <span>1 Player · 4 Heroes</span>
              </button>
              <button
                type="button"
                className={`fotf-choice-pill${setupMode === 'coop' && setupPlayerCount === 2 ? ' is-selected' : ''}`}
                onClick={() => onSelectMode('coop', 2)}
              >
                <strong>2P Co-op</strong>
                <span>2 Seats · 4 Heroes</span>
              </button>
              <button
                type="button"
                className={`fotf-choice-pill${setupMode === 'coop' && setupPlayerCount === 3 ? ' is-selected' : ''}`}
                onClick={() => onSelectMode('coop', 3)}
              >
                <strong>3P Co-op</strong>
                <span>3 Seats · 6 Heroes</span>
              </button>
              <button
                type="button"
                className={`fotf-choice-pill${setupMode === 'coop' && setupPlayerCount === 4 ? ' is-selected' : ''}`}
                onClick={() => onSelectMode('coop', 4)}
              >
                <strong>4P Co-op</strong>
                <span>4 Seats · 8 Heroes</span>
              </button>
            </div>

            <div className="fotf-diff-row">
              {(['introductory', 'standard', 'heroic'] as DifficultyId[]).map((d) => {
                const cfg = DIFFICULTY_CONFIG[d];
                return (
                  <button
                    key={d}
                    type="button"
                    className={`fotf-diff-btn${setupDifficulty === d ? ' is-selected' : ''}`}
                    onClick={() => setSetupDifficulty(d)}
                  >
                    <strong>{cfg.label}</strong>
                    <span>{cfg.subtitle}</span>
                  </button>
                );
              })}
            </div>

            <div className="fotf-seed-row">
              <SeedInputRow
                value={seedText}
                onChange={setSeedText}
              />
            </div>
          </div>

          {/* Hero Roster Customization */}
          <div className="fotf-setup-card">
            <h3>{`2. Fellowship Roster (${isTouch ? 'Tap' : 'Click'} any companion to swap from 13 Heroes)`}</h3>
            <div className="fotf-seats-list">
              {setupSeats.map((seat, si) => (
                <div key={si} className="fotf-seat-setup-row">
                  <div className="fotf-seat-meta">
                    <input
                      type="text"
                      className="fotf-seat-name-input"
                      value={seat.name}
                      aria-label={`Seat ${si + 1} name`}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSetupSeats((prev) =>
                          prev.map((s, idx) => (idx === si ? { ...s, name: val } : s))
                        );
                      }}
                    />
                    {/* Online, people take the seats in the order they join and AI fills the rest */}
                    {setupMode === 'coop' && !inLobby && (
                      <button
                        type="button"
                        className={`fotf-ai-toggle${seat.isAi ? ' is-ai' : ''}`}
                        onClick={() =>
                          setSetupSeats((prev) =>
                            prev.map((s, idx) => (idx === si ? { ...s, isAi: !s.isAi } : s))
                          )
                        }
                      >
                        {seat.isAi ? 'AI Companion' : 'Human'}
                      </button>
                    )}
                  </div>
                  <div className="fotf-seat-heroes">
                    {seat.characterIds.map((cid, ci) => {
                      const cDef = CHARACTERS[cid];
                      const locked = si === 0 && ci === 0;
                      return (
                        <button
                          key={`${si}-${ci}`}
                          type="button"
                          className={`fotf-hero-pick-btn${locked ? ' is-locked' : ''}`}
                          onClick={() => onCycleHero(si, ci)}
                          title={locked ? 'Frodo & Sam must bear the One Ring' : 'Click to cycle hero'}
                        >
                          <img className="fotf-avatar-36" src={FOTF_ASSETS.portraits[cid]} alt={cDef.name} />
                          <div>
                            <strong>{cDef.name}</strong>
                            <span>{locked ? 'Ring-Bearer' : cDef.abilityName}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="fotf-setup-footer">
          {lobbyCard ?? (
            <>
              <button type="button" className="fotf-btn-primary fotf-start-btn" onClick={onStartLocalGame}>
                <Flame size={17} /> Begin the Quest
              </button>

              <div className="fotf-lan-strip">
                <button type="button" className="fotf-btn-secondary" onClick={onCreateLanRoom}>
                  <Users size={15} /> Host LAN Co-op Room
                </button>
                <div className="fotf-lan-join">
                  <input
                    type="text"
                    className="fotf-lan-input"
                    placeholder="Room Code"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  />
                  <button type="button" className="fotf-btn-secondary" onClick={onJoinLanRoom}>
                    Join
                  </button>
                </div>
                {lan.error && <span className="fotf-text-danger">{lan.error}</span>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
