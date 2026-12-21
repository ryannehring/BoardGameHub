import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  Play,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { resolveGameSeed } from '../../../hub/random';
import { SeedInputRow } from '../../../hub/SeedControls';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { FactionEmblem } from '../CardView';
import {
  ExpansionSetupFields,
  FactionArt,
  normalizeLobbySettings,
  settingsFactions,
  startingBaseLabel,
} from '../ExpansionUI';
import { factionLong, factionPlural } from '../factions';
import { SwdbHelpCard, type HelpInspectTarget, type HelpTab } from '../SwdbHelpCard';
import type { Faction, MatchSettings, StarWarsDeckState } from '../types';
import type { SetupMode } from '../viewHelpers';

export interface SwdbLanLobbyProps {
  lan: ReturnType<typeof useLanRoom<StarWarsDeckState>>;
  handleBackToSetup: () => void;
  handleStartLanGame: () => void;
}

export const SwdbLanLobby: React.FC<SwdbLanLobbyProps> = ({
  lan,
  handleBackToSetup,
  handleStartLanGame,
}) => {
  if (!lan.lobby) return null;
  const isHost = lan.lobby.hostClientId === lan.clientId;
  const me = lan.lobby.members.find((m) => m.clientId === lan.clientId);
  const myFaction = (me?.meta?.faction as Faction | undefined) ?? null;
  const takenFactions = new Set(
    lan.lobby.members
      .filter((m) => m.clientId !== lan.clientId)
      .map((m) => m.meta?.faction)
      .filter(Boolean)
  );
  const lobbySettings: MatchSettings = normalizeLobbySettings(lan.lobby.settings);
  const lobbyFactions = settingsFactions(lobbySettings);
  const allReady = lan.lobby.members.length === 2 && lan.lobby.members.every((m) => m.ready);

  return (
    <div className="setup-screen sw-setup-bg">
      <div className="setup-container" style={{ maxWidth: 840 }}>
        <div className="sw-setup-topbar">
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleBackToSetup}>
            <ArrowLeft size={14} /> Leave Lobby
          </button>
          <div className="sw-lan-pill">
            {lan.connected ? <Wifi size={14} /> : <WifiOff size={14} />}
            <span>Room {lan.roomId}</span>
            <span className="sw-lan-count">{lan.clientsCount} online</span>
          </div>
        </div>

        <div className="sw-hero">
          <div className="sw-hero-kicker">LAN GALACTIC LOBBY</div>
          <h1>STAR WARS: THE DECKBUILDING GAME</h1>
          <p>
            Share room code <strong>{lan.roomId}</strong> on your local network. Choose{' '}
            {factionPlural(lobbyFactions.empire)} or {factionPlural(lobbyFactions.rebel)} and ready up.
          </p>
        </div>

        {lan.error && <div className="room-action-error">{lan.error}</div>}

        <div className="dash-card-panel sw-lobby-panel">
          <h3 className="sw-panel-heading">Commanders ({lan.lobby.members.length} / 2)</h3>
          <div className="sw-lobby-members">
            {lan.lobby.members.map((m) => {
              const fac = m.meta?.faction as Faction | undefined;
              return (
                <div key={m.clientId} className="sw-lobby-member-row">
                  <div>
                    <strong>{m.name}</strong>
                    {m.clientId === lan.lobby?.hostClientId && <span className="sw-tag-host">HOST</span>}
                    {m.clientId === lan.clientId && <span className="sw-tag-you">YOU</span>}
                  </div>
                  <div className="sw-lobby-member-meta">
                    <span className={`sw-faction-chip ${fac ? `is-${fac}` : ''}`}>
                      {fac === 'empire' || fac === 'rebel' ? factionLong(lobbyFactions[fac]) : 'Unassigned'}
                    </span>
                    <span className={`sw-ready-chip ${m.ready ? 'ready' : ''}`}>
                      {m.ready ? 'Ready' : 'Not Ready'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="sw-lobby-controls">
            <div className="sw-faction-visual-grid">
              <button
                type="button"
                className={`sw-faction-visual-card is-empire ${myFaction === 'empire' ? 'active' : ''}`}
                disabled={takenFactions.has('empire')}
                onClick={() =>
                  lan.updateMember({ meta: { faction: 'empire' }, uniqueMetaKey: 'faction' })
                }
              >
                <FactionArt faction={lobbyFactions.empire} />
                <div className="sw-fv-info">
                  <div className="sw-fv-title">
                    <FactionEmblem affiliation={lobbyFactions.empire} size={18} />
                    <strong>{factionLong(lobbyFactions.empire)}</strong>
                  </div>
                  <div className="sw-fv-badges">
                    <span>First seat</span>
                    <span>{startingBaseLabel(lobbyFactions.empire)}</span>
                  </div>
                </div>
              </button>
              <button
                type="button"
                className={`sw-faction-visual-card is-rebel ${myFaction === 'rebel' ? 'active' : ''}`}
                disabled={takenFactions.has('rebel')}
                onClick={() =>
                  lan.updateMember({ meta: { faction: 'rebel' }, uniqueMetaKey: 'faction' })
                }
              >
                <FactionArt faction={lobbyFactions.rebel} />
                <div className="sw-fv-info">
                  <div className="sw-fv-title">
                    <FactionEmblem affiliation={lobbyFactions.rebel} size={18} />
                    <strong>{factionLong(lobbyFactions.rebel)}</strong>
                  </div>
                  <div className="sw-fv-badges">
                    <span>Second seat</span>
                    <span>{startingBaseLabel(lobbyFactions.rebel)}</span>
                  </div>
                </div>
              </button>
            </div>

            <div className="sw-lobby-settings">
              <ExpansionSetupFields
                settings={lobbySettings}
                disabled={!isHost}
                onChange={(next) => lan.updateSettings({ ...lan.lobby?.settings, ...next })}
              />
              <label className="sw-toggle-row">
                <input
                  type="checkbox"
                  disabled={!isHost}
                  checked={lobbySettings.basePool === 'full'}
                  onChange={(e) =>
                    lan.updateSettings({
                      ...lobbySettings,
                      basePool: e.target.checked ? 'full' : 'starter',
                    })
                  }
                />
                <span>Full Galaxy Base Pool (All 10 Bases per faction)</span>
              </label>
              <label className="sw-toggle-row">
                <input
                  type="checkbox"
                  disabled={!isHost}
                  checked={lobbySettings.allowAttackNeutral}
                  onChange={(e) =>
                    lan.updateSettings({
                      ...lobbySettings,
                      allowAttackNeutral: e.target.checked,
                    })
                  }
                />
                <span>Optional Rule: Allow attacking Neutral cards in Galaxy Row</span>
              </label>
              <label className="sw-toggle-row">
                <span>Bases to Win:</span>
                <select
                  disabled={!isHost}
                  value={lobbySettings.basesToWin}
                  onChange={(e) =>
                    lan.updateSettings({
                      ...lobbySettings,
                      basesToWin: Number(e.target.value) === 4 ? 4 : 3,
                    })
                  }
                >
                  <option value={3}>3 Bases (Official)</option>
                  <option value={4}>4 Bases (Extended)</option>
                </select>
              </label>
            </div>

            <div className="sw-lobby-footer">
              <button
                type="button"
                className={`btn ${me?.ready ? 'btn-ghost' : 'btn-success'}`}
                onClick={() => lan.updateMember({ ready: !me?.ready })}
              >
                <CheckCircle2 size={15} /> {me?.ready ? 'Cancel Ready' : 'Ready Up'}
              </button>
              {isHost && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!allReady}
                  onClick={handleStartLanGame}
                >
                  <Play size={15} /> Launch Galactic Conflict
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export interface SwdbSetupProps {
  onBackHome: () => void;
  openGuide: (tab: HelpTab) => void;
  settings: MatchSettings;
  setSettings: React.Dispatch<React.SetStateAction<MatchSettings>>;
  setupMode: SetupMode;
  setSetupMode: (mode: SetupMode) => void;
  humanFaction: Faction;
  setHumanFaction: (fac: Faction) => void;
  empireName: string;
  setEmpireName: (name: string) => void;
  rebelName: string;
  setRebelName: (name: string) => void;
  usePrivacyCurtain: boolean;
  setUsePrivacyCurtain: (v: boolean) => void;
  lanPlayerName: string;
  setLanPlayerName: (name: string) => void;
  lanRoomInput: string;
  setLanRoomInput: (code: string) => void;
  seedInput: string;
  setSeedInput: (seed: string) => void;
  lan: ReturnType<typeof useLanRoom<StarWarsDeckState>>;
  startOfflineGame: (useDefaultNames: boolean) => void;
  helpOpen: boolean;
  setHelpOpen: (open: boolean) => void;
  helpTarget: HelpInspectTarget;
  setHelpTarget: (target: HelpInspectTarget) => void;
  helpInitialTab: HelpTab;
  setHelpInitialTab: (tab: HelpTab) => void;
}

export const SwdbSetup: React.FC<SwdbSetupProps> = ({
  onBackHome,
  openGuide,
  settings,
  setSettings,
  setupMode,
  setSetupMode,
  humanFaction,
  setHumanFaction,
  empireName,
  setEmpireName,
  rebelName,
  setRebelName,
  usePrivacyCurtain,
  setUsePrivacyCurtain,
  lanPlayerName,
  setLanPlayerName,
  lanRoomInput,
  setLanRoomInput,
  seedInput,
  setSeedInput,
  lan,
  startOfflineGame,
  helpOpen,
  setHelpOpen,
  helpTarget,
  setHelpTarget,
  helpInitialTab,
  setHelpInitialTab,
}) => {
  const setupFactions = settingsFactions(settings);
  return (
    <div className="setup-screen sw-setup-bg">
      <div className="setup-container" style={{ maxWidth: 920 }}>
        <div className="sw-setup-topbar">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
            <ArrowLeft size={14} /> Back to Board Game Hub
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => openGuide('rules')}
          >
            <BookOpen size={14} /> HoloNet Guide &amp; Bases
          </button>
        </div>

        <div className="sw-hero">
          <div className="sw-hero-kicker">
            {(settings.edition ?? 'og') === 'cw' ? 'CLONE WARS EDITION' : 'ORIGINAL TRILOGY'} · 90-CARD GALAXY DECK
          </div>
          <h1>STAR WARS: THE DECKBUILDING GAME</h1>
          <p className="sw-hero-sub">
            Contest the Force, deploy Capital Ships, and destroy 3 enemy Bases.
          </p>
        </div>

        <div className="sw-mode-tabs" role="tablist" aria-label="Game Mode">
          <button
            type="button"
            role="tab"
            aria-selected={setupMode === 'ai'}
            className={`sw-mode-tab ${setupMode === 'ai' ? 'active' : ''}`}
            onClick={() => setSetupMode('ai')}
          >
            <Bot size={16} /> vs AI
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={setupMode === 'local'}
            className={`sw-mode-tab ${setupMode === 'local' ? 'active' : ''}`}
            onClick={() => setSetupMode('local')}
          >
            <Users size={16} /> Local 2P
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={setupMode === 'lan'}
            className={`sw-mode-tab ${setupMode === 'lan' ? 'active' : ''}`}
            onClick={() => setSetupMode('lan')}
          >
            <Wifi size={16} /> LAN 2P
          </button>
        </div>

        {lan.error && <div className="room-action-error">{lan.error}</div>}

        <div className="dash-card-panel sw-setup-card">
          {setupMode === 'ai' && (
            <>
              <h3 className="sw-panel-heading">Choose Your Allegiance</h3>
              <div className="sw-faction-visual-grid">
                <button
                  type="button"
                  className={`sw-faction-visual-card is-empire ${humanFaction === 'empire' ? 'active' : ''}`}
                  onClick={() => setHumanFaction('empire')}
                >
                  <FactionArt faction={setupFactions.empire} />
                  <div className="sw-fv-info">
                    <div className="sw-fv-title">
                      <FactionEmblem affiliation={setupFactions.empire} size={20} />
                      <strong>{factionLong(setupFactions.empire)}</strong>
                    </div>
                    <div className="sw-fv-badges">
                      <span>First seat</span>
                      <span>{startingBaseLabel(setupFactions.empire)}</span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  className={`sw-faction-visual-card is-rebel ${humanFaction === 'rebel' ? 'active' : ''}`}
                  onClick={() => setHumanFaction('rebel')}
                >
                  <FactionArt faction={setupFactions.rebel} />
                  <div className="sw-fv-info">
                    <div className="sw-fv-title">
                      <FactionEmblem affiliation={setupFactions.rebel} size={20} />
                      <strong>{factionLong(setupFactions.rebel)}</strong>
                    </div>
                    <div className="sw-fv-badges">
                      <span>Second seat</span>
                      <span>{startingBaseLabel(setupFactions.rebel)}</span>
                    </div>
                  </div>
                </button>
              </div>

              <div className="sw-input-grid">
                <label className="sw-field">
                  <span>Commander Callsign</span>
                  <input
                    value={humanFaction === 'empire' ? empireName : rebelName}
                    placeholder={factionLong(setupFactions[humanFaction])}
                    onChange={(e) =>
                      humanFaction === 'empire'
                        ? setEmpireName(e.target.value)
                        : setRebelName(e.target.value)
                    }
                  />
                </label>
              </div>
            </>
          )}

          {setupMode === 'local' && (
            <>
              <h3 className="sw-panel-heading">Local 2-Player Matchup</h3>
              <div className="sw-faction-visual-grid is-preview">
                <div className="sw-faction-visual-card is-empire active">
                  <FactionArt faction={setupFactions.empire} />
                  <div className="sw-fv-info">
                    <div className="sw-fv-title">
                      <FactionEmblem affiliation={setupFactions.empire} size={18} />
                      <strong>{factionLong(setupFactions.empire)}</strong>
                    </div>
                    <label className="sw-field" style={{ marginTop: 6 }}>
                      <span>Commander (first seat)</span>
                      <input
                        value={empireName}
                        placeholder={factionLong(setupFactions.empire)}
                        onChange={(e) => setEmpireName(e.target.value)}
                      />
                    </label>
                  </div>
                </div>
                <div className="sw-faction-visual-card is-rebel active">
                  <FactionArt faction={setupFactions.rebel} />
                  <div className="sw-fv-info">
                    <div className="sw-fv-title">
                      <FactionEmblem affiliation={setupFactions.rebel} size={18} />
                      <strong>{factionLong(setupFactions.rebel)}</strong>
                    </div>
                    <label className="sw-field" style={{ marginTop: 6 }}>
                      <span>Commander (second seat)</span>
                      <input
                        value={rebelName}
                        placeholder={factionLong(setupFactions.rebel)}
                        onChange={(e) => setRebelName(e.target.value)}
                      />
                    </label>
                  </div>
                </div>
              </div>
              <label className="sw-toggle-row" style={{ marginTop: 10 }}>
                <input
                  type="checkbox"
                  checked={usePrivacyCurtain}
                  onChange={(e) => setUsePrivacyCurtain(e.target.checked)}
                />
                <span>Show hand-privacy handoff curtain between turns</span>
              </label>
            </>
          )}

          {setupMode === 'lan' && (
            <>
              <h3 className="sw-panel-heading">Create or Join a LAN Room</h3>
              <div className="sw-input-grid">
                <label className="sw-field">
                  <span>Your Name</span>
                  <input value={lanPlayerName} onChange={(e) => setLanPlayerName(e.target.value)} />
                </label>
                <label className="sw-field">
                  <span>Room Code</span>
                  <input
                    value={lanRoomInput}
                    onChange={(e) => setLanRoomInput(e.target.value.toUpperCase())}
                    placeholder="CANTINA"
                  />
                </label>
              </div>
              <div className="sw-lan-btn-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() =>
                    lan.createLobby(lanRoomInput, lanPlayerName, {
                      ...settings,
                      seed: resolveGameSeed(seedInput),
                    })
                  }
                >
                  <Wifi size={15} /> Create LAN Lobby
                </button>
                <button
                  type="button"
                  className="btn btn-accent"
                  onClick={() => lan.joinRoom(lanRoomInput, lanPlayerName)}
                >
                  <Users size={15} /> Join Existing Room
                </button>
              </div>
              <SeedInputRow value={seedInput} onChange={setSeedInput} />
            </>
          )}

          {setupMode !== 'lan' && (
            <>
              <div className="sw-settings-divider" />
              <ExpansionSetupFields settings={settings} onChange={setSettings} />
              <div className="sw-options-grid">
                <label className="sw-field">
                  <span>Base Pool</span>
                  <select
                    value={settings.basePool}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        basePool: e.target.value === 'starter' ? 'starter' : 'full',
                      }))
                    }
                  >
                    <option value="full">Full Galaxy (10 Bases / Faction)</option>
                    <option value="starter">Starter Pool (5 Bases / Faction)</option>
                  </select>
                </label>
                <label className="sw-field">
                  <span>Victory Threshold</span>
                  <select
                    value={settings.basesToWin}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        basesToWin: Number(e.target.value) === 4 ? 4 : 3,
                      }))
                    }
                  >
                    <option value={3}>3 Bases Destroyed (Official)</option>
                    <option value={4}>4 Bases Destroyed (Extended)</option>
                  </select>
                </label>
              </div>
              <label className="sw-toggle-row" style={{ marginTop: 10 }}>
                <input
                  type="checkbox"
                  checked={settings.allowAttackNeutral}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, allowAttackNeutral: e.target.checked }))
                  }
                />
                <span>Optional Rule: Allow attacking Neutral cards in the Galaxy Row</span>
              </label>

              <SeedInputRow value={seedInput} onChange={setSeedInput} />

              <div className="sw-start-footer">
                <button
                  type="button"
                  className="btn btn-primary sw-start-btn"
                  onClick={() => startOfflineGame(false)}
                >
                  <Play size={16} /> Launch Galactic Conflict
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {helpOpen && (
        <SwdbHelpCard
          target={helpTarget}
          initialTab={helpInitialTab}
          onSelectTarget={(t) => {
            setHelpTarget(t);
            if (t) setHelpInitialTab('inspect');
          }}
          onClose={() => setHelpOpen(false)}
        />
      )}
    </div>
  );
};
