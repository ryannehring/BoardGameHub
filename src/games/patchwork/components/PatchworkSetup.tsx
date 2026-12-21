import React from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Bot,
  Play,
  Sparkles,
  Users,
  Wifi,
} from 'lucide-react';
import { buildRoomInviteUrl } from '../../../hub/lanNetwork';
import { SeedInputRow } from '../../../hub/SeedControls';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { PATCHWORK_ASSETS } from '../assets';
import { AUTOMA_LEVELS, ROMAN } from '../automa';
import {
  PatchworkHelpCard,
  type HelpInspectTarget,
} from '../PatchworkHelpCard';
import type {
  AiDifficulty,
  AutomaDeckKind,
  AutomaLevel,
  PatchworkState,
  PlayerId,
} from '../types';
import type { SetupMode } from '../viewHelpers';

export interface PatchworkSetupScreenProps {
  lan: ReturnType<typeof useLanRoom<PatchworkState>>;
  isLanHost: boolean;
  setupMode: SetupMode;
  setSetupMode: React.Dispatch<React.SetStateAction<SetupMode>>;
  p1Name: string;
  setP1Name: React.Dispatch<React.SetStateAction<string>>;
  p2Name: string;
  setP2Name: React.Dispatch<React.SetStateAction<string>>;
  p1Diff: AiDifficulty;
  setP1Diff: React.Dispatch<React.SetStateAction<AiDifficulty>>;
  p2Diff: AiDifficulty;
  setP2Diff: React.Dispatch<React.SetStateAction<AiDifficulty>>;
  useAutoma: boolean;
  setUseAutoma: React.Dispatch<React.SetStateAction<boolean>>;
  automaDeck: AutomaDeckKind;
  setAutomaDeck: React.Dispatch<React.SetStateAction<AutomaDeckKind>>;
  automaLevel: AutomaLevel;
  setAutomaLevel: React.Dispatch<React.SetStateAction<AutomaLevel>>;
  startingPlayerId: PlayerId;
  setStartingPlayerId: React.Dispatch<React.SetStateAction<PlayerId>>;
  seedInput: string;
  setSeedInput: React.Dispatch<React.SetStateAction<string>>;
  lanRoomCode: string;
  setLanRoomCode: React.Dispatch<React.SetStateAction<string>>;
  lanPlayerName: string;
  setLanPlayerName: React.Dispatch<React.SetStateAction<string>>;
  helpTarget: HelpInspectTarget | null;
  setHelpTarget: React.Dispatch<React.SetStateAction<HelpInspectTarget | null>>;
  onStartLocalMatch: () => void;
  onLanStart: () => void;
  onBackHome: () => void;
}

export const PatchworkSetupScreen: React.FC<PatchworkSetupScreenProps> = ({
  lan,
  isLanHost,
  setupMode,
  setSetupMode,
  p1Name,
  setP1Name,
  p2Name,
  setP2Name,
  p1Diff,
  setP1Diff,
  p2Diff,
  setP2Diff,
  useAutoma,
  setUseAutoma,
  automaDeck,
  setAutomaDeck,
  automaLevel,
  setAutomaLevel,
  startingPlayerId,
  setStartingPlayerId,
  seedInput,
  setSeedInput,
  lanRoomCode,
  setLanRoomCode,
  lanPlayerName,
  setLanPlayerName,
  helpTarget,
  setHelpTarget,
  onStartLocalMatch,
  onLanStart,
  onBackHome,
}) => {
  const lanStartId: PlayerId =
    (lan.lobby?.settings?.startingPlayerId as PlayerId | undefined) ?? 'p1';
  // Automa rules: you always take the first turn.
  const soloAutoma = setupMode === 'vs-ai' && useAutoma;
  const setupStartId: PlayerId = soloAutoma ? 'p1' : startingPlayerId;
  const pickOpponent = (automaOn: boolean, diff?: AiDifficulty) => {
    setUseAutoma(automaOn);
    if (diff) setP2Diff(diff);
    if (automaOn && (p2Name.trim() === '' || p2Name === 'Tailor Bot')) setP2Name('Automa');
    if (!automaOn && p2Name === 'Automa') setP2Name('Tailor Bot');
  };

  return (
    <div
      className="pw-root pw-setup-screen"
      style={{ backgroundImage: `url(${PATCHWORK_ASSETS.tabletopBg})` }}
    >
      <div className="pw-setup-shell">
        <div className="pw-setup-hero">
          <img
            src={PATCHWORK_ASSETS.hubCover}
            alt="Patchwork handcrafted tabletop"
            className="pw-setup-banner"
          />
          <div className="pw-setup-hero-scrim" />
          <div className="pw-setup-hero-content">
            <div className="pw-setup-toprow">
              <span className="pw-kicker-pill">
                UWE ROSENBERG · 2-PLAYER POLYOMINO DUEL
              </span>
              <button
                type="button"
                className="pw-ghost-btn"
                onClick={onBackHome}
              >
                ← Back to Hub
              </button>
            </div>
            <h1>Patchwork</h1>
            <p>
              Draft 33 unique fabric polyominoes around the Neutral Spool, manage buttons
              and time on the 54-space spiral track, race for 5 leather patches, and stitch
              the richest 9×9 quilt.
            </p>
          </div>
        </div>

        <div className="pw-setup-body">
          <div className="pw-mode-tabs" role="tablist" aria-label="Game mode">
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'vs-ai'}
              className={`pw-mode-tab ${setupMode === 'vs-ai' ? 'is-active' : ''}`}
              onClick={() => {
                setSetupMode('vs-ai');
                setP1Name('You');
                setP2Name(useAutoma ? 'Automa' : 'Tailor Bot');
              }}
            >
              <Bot size={15} /> Solo vs AI
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'local-2p'}
              className={`pw-mode-tab ${setupMode === 'local-2p' ? 'is-active' : ''}`}
              onClick={() => {
                setSetupMode('local-2p');
                setP1Name('Emerald Tailor');
                setP2Name('Amber Tailor');
              }}
            >
              <Users size={15} /> Local 2P
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'lan'}
              className={`pw-mode-tab ${setupMode === 'lan' ? 'is-active' : ''}`}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={15} /> LAN 2P Room
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'ai-vs-ai'}
              className={`pw-mode-tab ${setupMode === 'ai-vs-ai' ? 'is-active' : ''}`}
              onClick={() => {
                setSetupMode('ai-vs-ai');
                setP1Name('Master Weaver');
                setP2Name('Stitch Automaton');
              }}
            >
              <Sparkles size={15} /> AI vs AI
            </button>
          </div>

          {setupMode !== 'lan' ? (
            <div className="pw-setup-panel">
              <div className="pw-seats-grid">
                {/* Seat 1 */}
                <div className="pw-seat-card is-p1">
                  <div className="pw-seat-head">
                    <img
                      src={PATCHWORK_ASSETS.tokens.tokenP1}
                      alt="Emerald token"
                      className="pw-token-md"
                    />
                    <div>
                      <span className="pw-seat-order">
                        {setupStartId === 'p1' ? '1st · Top Token' : '2nd'}
                      </span>
                      <strong>Emerald Quilter</strong>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={p1Name}
                    onChange={(e) => setP1Name(e.target.value)}
                    placeholder="Player 1 name"
                    aria-label="Player 1 name"
                  />
                  {setupMode === 'ai-vs-ai' && (
                    <div className="pw-diff-row">
                      <button
                        type="button"
                        className={`pw-diff-btn ${p1Diff === 'casual' ? 'is-active' : ''}`}
                        onClick={() => setP1Diff('casual')}
                      >
                        Casual AI
                      </button>
                      <button
                        type="button"
                        className={`pw-diff-btn ${p1Diff === 'master' ? 'is-active' : ''}`}
                        onClick={() => setP1Diff('master')}
                      >
                        Master AI
                      </button>
                    </div>
                  )}
                </div>

                {/* Swap 1st/2nd Order */}
                <div className="pw-swap-col">
                  <button
                    type="button"
                    className="pw-swap-btn"
                    disabled={soloAutoma}
                    onClick={() =>
                      setStartingPlayerId((prev) => (prev === 'p1' ? 'p2' : 'p1'))
                    }
                    title={
                      soloAutoma
                        ? 'Automa rules: you always take the first turn'
                        : 'Swap which tailor starts on top at Space 0'
                    }
                  >
                    <ArrowLeftRight size={15} />
                    <span>{soloAutoma ? 'You go first' : 'Swap 1st / 2nd'}</span>
                  </button>
                </div>

                {/* Seat 2 */}
                <div className="pw-seat-card is-p2">
                  <div className="pw-seat-head">
                    <img
                      src={PATCHWORK_ASSETS.tokens.tokenP2}
                      alt="Amber token"
                      className="pw-token-md"
                    />
                    <div>
                      <span className="pw-seat-order">
                        {setupStartId === 'p2' ? '1st · Top Token' : '2nd'}
                      </span>
                      <strong>{soloAutoma ? 'Automa (solo)' : 'Amber Quilter'}</strong>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={p2Name}
                    onChange={(e) => setP2Name(e.target.value)}
                    placeholder="Player 2 name"
                    aria-label="Player 2 name"
                  />
                  {setupMode === 'ai-vs-ai' && (
                    <div className="pw-diff-row">
                      <button
                        type="button"
                        className={`pw-diff-btn ${p2Diff === 'casual' ? 'is-active' : ''}`}
                        onClick={() => setP2Diff('casual')}
                      >
                        Casual AI
                      </button>
                      <button
                        type="button"
                        className={`pw-diff-btn ${p2Diff === 'master' ? 'is-active' : ''}`}
                        onClick={() => setP2Diff('master')}
                      >
                        Master AI
                      </button>
                    </div>
                  )}
                  {setupMode === 'vs-ai' && (
                    <div className="pw-diff-row is-three" role="group" aria-label="Opponent">
                      <button
                        type="button"
                        className={`pw-diff-btn ${!useAutoma && p2Diff === 'casual' ? 'is-active' : ''}`}
                        aria-pressed={!useAutoma && p2Diff === 'casual'}
                        onClick={() => pickOpponent(false, 'casual')}
                      >
                        Casual AI
                      </button>
                      <button
                        type="button"
                        className={`pw-diff-btn ${!useAutoma && p2Diff === 'master' ? 'is-active' : ''}`}
                        aria-pressed={!useAutoma && p2Diff === 'master'}
                        onClick={() => pickOpponent(false, 'master')}
                      >
                        Master AI
                      </button>
                      <button
                        type="button"
                        className={`pw-diff-btn ${useAutoma ? 'is-active' : ''}`}
                        aria-pressed={useAutoma}
                        onClick={() => pickOpponent(true)}
                        title="Official Patchwork Automa solo deck (Lookout / Automa Factory)"
                      >
                        Automa
                      </button>
                    </div>
                  )}
                  {soloAutoma && (
                    <div className="pw-automa-setup">
                      <div className="pw-diff-row" role="group" aria-label="Automa deck">
                        <button
                          type="button"
                          className={`pw-diff-btn ${automaDeck === 'normal' ? 'is-active' : ''}`}
                          aria-pressed={automaDeck === 'normal'}
                          onClick={() => setAutomaDeck('normal')}
                          title="Cards 1–12, plain backs"
                        >
                          Normal deck
                        </button>
                        <button
                          type="button"
                          className={`pw-diff-btn ${automaDeck === 'tactical' ? 'is-active' : ''}`}
                          aria-pressed={automaDeck === 'tactical'}
                          onClick={() => setAutomaDeck('tactical')}
                          title="Cards 13–24: the next card's buttons show on its back"
                        >
                          Tactical deck
                        </button>
                      </div>
                      <div className="pw-automa-levels" role="group" aria-label="Automa level">
                        {AUTOMA_LEVELS.map((l) => (
                          <button
                            key={l.level}
                            type="button"
                            className={`pw-diff-btn ${automaLevel === l.level ? 'is-active' : ''}`}
                            aria-pressed={automaLevel === l.level}
                            onClick={() => setAutomaLevel(l.level)}
                            title={`${l.name}: 7×7 marker ${l.spacesFromEnd} space${l.spacesFromEnd === 1 ? '' : 's'} from the end`}
                          >
                            {ROMAN[l.level]}
                          </button>
                        ))}
                      </div>
                      <span className="pw-automa-setup-note">
                        {(() => {
                          const l = AUTOMA_LEVELS[automaLevel - 1];
                          const scores = [
                            '7×7 tile',
                            l.scoresButtons ? 'buttons' : null,
                            l.scoresPatchesWithButtons ? 'patches with buttons' : null,
                            l.scoresButtonsOnPatches ? 'buttons on patches' : null,
                          ].filter(Boolean);
                          return `${l.name}: 7×7 marker on Space ${53 - l.spacesFromEnd}. Scores ${scores.join(', ')}.`;
                        })()}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <SeedInputRow value={seedInput} onChange={setSeedInput} />

              <div className="pw-setup-footer">
                <button
                  type="button"
                  className="pw-secondary-btn"
                  onClick={() => setHelpTarget({ kind: 'rules' })}
                >
                  <BookOpen size={15} /> Rules & 33 Patches
                </button>
                <button
                  type="button"
                  className="pw-primary-btn"
                  onClick={onStartLocalMatch}
                >
                  <Play size={16} /> Start Quilting Match
                </button>
              </div>
            </div>
          ) : (
            <div className="pw-setup-panel">
              {!lan.roomId ? (
                <div className="pw-lan-entry">
                  <div className="pw-lan-fields">
                    <label>
                      Your Tailor Name
                      <input
                        type="text"
                        value={lanPlayerName}
                        onChange={(e) => setLanPlayerName(e.target.value)}
                        placeholder="Tailor name"
                      />
                    </label>
                    <label>
                      Room Code
                      <input
                        type="text"
                        value={lanRoomCode}
                        onChange={(e) => setLanRoomCode(e.target.value.toUpperCase())}
                        placeholder="QUILT-101"
                      />
                    </label>
                  </div>
                  {lan.error && <div className="pw-error-banner">{lan.error}</div>}
                  <div className="pw-lan-actions">
                    <button
                      type="button"
                      className="pw-primary-btn"
                      onClick={() =>
                        lan.createLobby(lanRoomCode, lanPlayerName, {
                          startingPlayerId,
                          seedInput,
                        })
                      }
                    >
                      Create LAN Room
                    </button>
                    <button
                      type="button"
                      className="pw-secondary-btn"
                      onClick={() => lan.joinRoom(lanRoomCode, lanPlayerName)}
                    >
                      Join Existing Room
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pw-lan-lobby">
                  <div className="pw-lan-lobby-head">
                    <div>
                      <strong>Room {lan.roomId}</strong>
                      <span>
                        {lan.connected
                          ? `${lan.clientsCount} connected`
                          : 'Reconnecting…'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="pw-ghost-btn"
                      onClick={() => lan.leaveRoom()}
                    >
                      Leave Lobby
                    </button>
                  </div>
                  <div className="pw-lan-members">
                    {(lan.lobby?.members ?? []).map((m, idx) => {
                      const pid: PlayerId = idx === 0 ? 'p1' : 'p2';
                      return (
                        <div key={m.clientId} className="pw-lan-member-row">
                          <img
                            src={
                              pid === 'p1'
                                ? PATCHWORK_ASSETS.tokens.tokenP1
                                : PATCHWORK_ASSETS.tokens.tokenP2
                            }
                            alt={pid}
                            className="pw-token-sm"
                          />
                          <strong>{m.name}</strong>
                          <span className="pw-seat-order">
                            {lanStartId === pid ? '1st · Top Token' : '2nd'}
                          </span>
                          {m.clientId === lan.lobby?.hostClientId && (
                            <span className="pw-host-badge">Host</span>
                          )}
                        </div>
                      );
                    })}
                    {(lan.lobby?.members.length ?? 0) < 2 && (
                      <div className="pw-lan-waiting">
                        Share <code>{buildRoomInviteUrl()}</code> or start now against Master AI!
                      </div>
                    )}
                  </div>
                  {isLanHost && (
                    <div className="pw-setup-footer">
                      <button
                        type="button"
                        className="pw-secondary-btn"
                        onClick={() =>
                          lan.updateSettings({
                            ...(lan.lobby?.settings ?? {}),
                            startingPlayerId: lanStartId === 'p1' ? 'p2' : 'p1',
                          })
                        }
                      >
                        <ArrowLeftRight size={15} /> Swap 1st / 2nd
                      </button>
                      <button
                        type="button"
                        className="pw-primary-btn"
                        onClick={onLanStart}
                      >
                        <Play size={16} /> Launch LAN Match
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {helpTarget && (
        <PatchworkHelpCard target={helpTarget} onClose={() => setHelpTarget(null)} />
      )}
    </div>
  );
};
