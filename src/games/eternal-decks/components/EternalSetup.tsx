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
  Wifi,
  ZoomIn,
} from 'lucide-react';
import { copyTextToClipboard } from '../../../hub/clipboard';
import { buildRoomInviteUrl, generateNumericRoomCode } from '../../../hub/lanNetwork';
import { type ActiveRoomSummary, sanitizeRoomCode } from '../../../hub/lanSync';
import { SeedInputRow } from '../../../hub/SeedControls';
import type { useLanRoom } from '../../../hub/useLanRoom';
import {
  COLOR_HEX,
  COLOR_NAME,
  ED_ASSETS,
  FIELD_NAME,
  presetById,
  ROW_IDS,
  STAGE_PRESETS,
  stageTitle,
} from '../data';
import { StagePicker } from '../StagePanels';
import type { HelpTarget } from '../EternalHelpCard';
import type { Color, EternalState, ModeId, StageId, StagePresetId } from '../types';
import { DIFF_CLASS, FIELD_SHORT_TAG, type SeatDraft } from '../viewHelpers';

interface EternalLanLobbyProps {
  lan: ReturnType<typeof useLanRoom<EternalState>>;
  stage: StageId | null;
  stageMode: ModeId;
  preset: StagePresetId;
  linkCopyState: 'copied' | 'failed' | null;
  setLinkCopyState: (s: 'copied' | 'failed' | null) => void;
  copyTimerRef: React.MutableRefObject<number | null>;
  onResetToSetup: () => void;
  onStartLanMatch: () => void;
  renderModals: () => React.ReactNode;
}

export const EternalLanLobby: React.FC<EternalLanLobbyProps> = ({
  lan,
  stage,
  stageMode,
  preset,
  linkCopyState,
  setLinkCopyState,
  copyTimerRef,
  onResetToSetup,
  onStartLanMatch,
  renderModals,
}) => {
  if (!lan.lobby) return null;
  const isHost = lan.lobby.hostClientId === lan.clientId;
  const canStart = lan.lobby.members.length >= 2 && lan.lobby.members.length <= 4;

  return (
    <div className="ed" data-testid="ed-root">
      <div className="ed-setup-wrap">
        <div className="ed-hero" style={{ backgroundImage: `url(${ED_ASSETS.cover})` }}>
          <div style={{ fontSize: 11, fontWeight: 900, color: '#f2d48a', letterSpacing: '0.14em' }}>
            LAN CO-OP LOBBY · ROOM {lan.roomId}
          </div>
          <h1 className="font-display" style={{ margin: '4px 0', fontSize: 30 }}>
            Eternal Decks
          </h1>
          <p style={{ margin: 0, fontSize: 13, color: '#d8d2c6' }}>
            Private hands on every device · Coordinate with Communication Discs
          </p>
          {isHost && (
            <p style={{ margin: '4px 0 0', fontSize: 13, color: '#f2d48a', fontWeight: 700 }}>
              {stage ? stageTitle(stage, stageMode) : presetById(preset).name}
            </p>
          )}
        </div>
        <div
          className="ed-panel"
          style={{
            padding: 14,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <span style={{ color: '#86efac', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Wifi size={15} /> {lan.lobby.members.length}/4 Players ({lan.clientsCount} online)
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="ed-btn ed-btn-gold"
              onClick={async () => {
                const ok = await copyTextToClipboard(buildRoomInviteUrl());
                setLinkCopyState(ok ? 'copied' : 'failed');
                if (copyTimerRef.current != null) window.clearTimeout(copyTimerRef.current);
                copyTimerRef.current = window.setTimeout(() => setLinkCopyState(null), 2200);
              }}
            >
              {linkCopyState === 'copied' ? <Check size={14} /> : <Link2 size={14} />}
              {linkCopyState === 'copied' ? 'Invite Copied!' : linkCopyState === 'failed' ? 'Copy failed' : 'Copy Invite Link'}
            </button>
            <button type="button" className="ed-btn" onClick={onResetToSetup}>
              Leave Lobby
            </button>
          </div>
        </div>
        <div className="ed-panel" style={{ padding: 16 }}>
          <div className="ed-section-label" style={{ marginBottom: 10 }}>
            SEATED PLAYERS
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
            {lan.lobby.members.map((m, idx) => (
              <div
                key={m.clientId}
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: 'rgba(10,14,22,0.8)',
                  border: `1.5px solid ${COLOR_HEX[['red', 'blue', 'green', 'yellow'][idx] as Color]}`,
                }}
              >
                <div style={{ fontSize: 11, color: '#e6c982', fontWeight: 800 }}>Seat {idx + 1}</div>
                <div style={{ fontSize: 14, fontWeight: 800 }}>{m.name}</div>
              </div>
            ))}
          </div>
          {lan.error && <p style={{ color: '#fca5a5', marginTop: 10, fontSize: 12.5 }}>{lan.error}</p>}
          <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
            {isHost ? (
              <button type="button" className="ed-btn ed-btn-gold" disabled={!canStart} onClick={onStartLanMatch}>
                <Play size={14} /> Launch Co-op Table
              </button>
            ) : (
              <span style={{ fontSize: 12.5, color: '#94a3b8' }}>Waiting for host to start...</span>
            )}
          </div>
        </div>
      </div>
      {renderModals()}
    </div>
  );
};

interface EternalSetupProps {
  setupMode: 'local' | 'lan';
  setSetupMode: (mode: 'local' | 'lan') => void;
  stage: StageId | null;
  setStage: React.Dispatch<React.SetStateAction<StageId | null>>;
  stageMode: ModeId;
  setStageMode: (mode: ModeId) => void;
  preset: StagePresetId;
  setPreset: (preset: StagePresetId) => void;
  golems: boolean;
  setGolems: (g: boolean) => void;
  count: number;
  setSeatCount: (n: number) => void;
  drafts: SeatDraft[];
  setDrafts: React.Dispatch<React.SetStateAction<SeatDraft[]>>;
  swapSecond: boolean;
  setSwapSecond: React.Dispatch<React.SetStateAction<boolean>>;
  seedInput: string;
  setSeedInput: (s: string) => void;
  note: string | null;
  lan: ReturnType<typeof useLanRoom<EternalState>>;
  lanPlayerName: string;
  setLanPlayerName: (s: string) => void;
  joinCodeInput: string;
  setJoinCodeInput: (s: string) => void;
  activeRooms: ActiveRoomSummary[];
  setHelpTarget: (target: HelpTarget | null) => void;
  setZoomBoard: (show: boolean) => void;
  onBackHome: () => void;
  onSit: () => void;
  renderModals: () => React.ReactNode;
}

export const EternalSetup: React.FC<EternalSetupProps> = ({
  setupMode,
  setSetupMode,
  stage,
  setStage,
  stageMode,
  setStageMode,
  preset,
  setPreset,
  golems,
  setGolems,
  count,
  setSeatCount,
  drafts,
  setDrafts,
  swapSecond,
  setSwapSecond,
  seedInput,
  setSeedInput,
  note,
  lan,
  lanPlayerName,
  setLanPlayerName,
  joinCodeInput,
  setJoinCodeInput,
  activeRooms,
  setHelpTarget,
  setZoomBoard,
  onBackHome,
  onSit,
  renderModals,
}) => (
  <div className="ed" data-testid="ed-root">
    <div className="ed-setup-wrap">
      <div className="ed-setup-top" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="ed-btn" data-testid="ed-back" onClick={onBackHome}>
          <ArrowLeft size={14} /> Back to Board Game Hub
        </button>
        <div className="ed-setup-top-tools" style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="ed-btn" onClick={() => setHelpTarget({ kind: 'guide', tab: 'rules' })}>
            <BookOpen size={14} /> Field &amp; Eternal Guide
          </button>
          <button type="button" className="ed-btn" onClick={() => setZoomBoard(true)}>
            <MapIcon size={14} /> Ouroboros Board
          </button>
        </div>
      </div>

      <div className="ed-hero" style={{ backgroundImage: `url(${ED_ASSETS.cover})` }}>
        <div className="ed-hero-kicker" style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: '0.14em', color: '#f2d48a', textTransform: 'uppercase' }}>
          Cooperative Japanese Woodblock Card Placement
        </div>
        <h1 className="font-display" style={{ margin: '4px 0 4px', fontSize: 32, color: '#fff' }}>
          Eternal Decks
        </h1>
        <div className="ed-hero-badges">
          <span className="ed-hero-badge">★ Six Stages, A to F</span>
          <span className="ed-hero-badge">🎴 23 Printed Eternals</span>
          <span className="ed-hero-badge">💎 Forge Jewels to Seal Curses</span>
          <span className="ed-hero-badge">👥 1–4 Players · AI · LAN</span>
        </div>
      </div>

      {/* Field layout: the custom presets, or the official Stage Setup Table */}
      <div className="ed-panel ed-preset-panel" style={{ padding: 14 }}>
        <div className="ed-section-label" style={{ marginBottom: 10 }}>
          <div className="ed-layout-tabs" role="group" aria-label="Field layout">
            <button type="button" className={`ed-btn${stage ? '' : ' ed-btn-gold'}`} aria-pressed={!stage} onClick={() => setStage(null)}>
              Stage A layouts
            </button>
            <button
              type="button"
              className={`ed-btn${stage ? ' ed-btn-gold' : ''}`}
              aria-pressed={!!stage}
              data-testid="ed-official"
              onClick={() => setStage((current) => current ?? 'A')}
            >
              Official stages A–F
            </button>
          </div>
          <button
            type="button"
            className="ed-btn ed-inspect-all"
            style={{ padding: '3px 8px', fontSize: 10.5 }}
            onClick={() => setHelpTarget({ kind: 'guide', tab: 'fields' })}
          >
            <ZoomIn size={12} /> Inspect All Field Cards
          </button>
        </div>
        {stage ? (
          <StagePicker stage={stage} mode={stageMode} onStage={setStage} onMode={setStageMode} />
        ) : (
          <div className="ed-preset-grid">
            {STAGE_PRESETS.map((p) => {
              const isSel = preset === p.id;
              const shortTitle = p.name.replace(/^Stage A · /, '');
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`ed-preset-card${isSel ? ' is-selected' : ''}`}
                  aria-pressed={isSel}
                  onClick={() => setPreset(p.id)}
                >
                  <div className="ed-preset-head">
                    <div>
                      <div className="ed-preset-kicker" style={{ fontSize: 9.5, fontWeight: 800, color: '#94a3b8', letterSpacing: '0.08em' }}>
                        STAGE A
                      </div>
                      <div className="ed-preset-title">{shortTitle}</div>
                    </div>
                    <span className={`ed-diff-badge ${DIFF_CLASS[p.id]}`}>{p.difficulty}</span>
                  </div>

                  {/* Visual Trio of Woodblock Field Cards */}
                  <div className="ed-preset-trio">
                    {ROW_IDS.map((rid) => {
                      const rule = p.lanes[rid];
                      return (
                        <div key={rid} className="ed-preset-field-tile">
                          <img src={ED_ASSETS.field(rule)} alt={FIELD_NAME[rule]} draggable={false} />
                          <span>{FIELD_NAME[rule]}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Concise 1-line Rule Highlights */}
                  <div className="ed-preset-highlights">
                    {ROW_IDS.map((rid) => {
                      const rule = p.lanes[rid];
                      return (
                        <span key={rid} className="ed-preset-chip">
                          {FIELD_SHORT_TAG[rule]}
                        </span>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Mode Tabs */}
      <div className="ed-mode-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <button
          type="button"
          className="ed-panel ed-mode-tab"
          onClick={() => setSetupMode('local')}
          style={{
            padding: '10px 14px',
            textAlign: 'left',
            cursor: 'pointer',
            borderColor: setupMode === 'local' ? '#fde047' : 'rgba(218,185,114,0.24)',
            color: '#f3ece0',
          }}
        >
          <strong style={{ display: 'flex', alignItems: 'center', gap: 7, color: setupMode === 'local' ? '#fde68a' : '#f3ece0' }}>
            <Bot size={16} /> Solo vs AI / Local Hotseat
          </strong>
          <span style={{ fontSize: 11.5, color: '#a8a29e' }}>1–4 seats on this device with AI partners</span>
        </button>
        <button
          type="button"
          className="ed-panel ed-mode-tab"
          onClick={() => setSetupMode('lan')}
          style={{
            padding: '10px 14px',
            textAlign: 'left',
            cursor: 'pointer',
            borderColor: setupMode === 'lan' ? '#fde047' : 'rgba(218,185,114,0.24)',
            color: '#f3ece0',
          }}
        >
          <strong style={{ display: 'flex', alignItems: 'center', gap: 7, color: setupMode === 'lan' ? '#fde68a' : '#f3ece0' }}>
            <Wifi size={16} /> LAN Co-op Multiplayer
          </strong>
          <span style={{ fontSize: 11.5, color: '#a8a29e' }}>2–4 players across devices with private hands</span>
        </button>
      </div>

      {setupMode === 'local' ? (
        <div className="ed-panel ed-seats-panel" style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span className="ed-section-label">SEATS</span>
            <div className="ed-seat-count" style={{ display: 'flex', gap: 6 }} role="group" aria-label="How many seats">
              {[1, 2, 3, 4].map((seatCount) => (
                <button
                  key={seatCount}
                  type="button"
                  className={`ed-btn${!golems && count === seatCount ? ' ed-btn-gold' : ''}`}
                  aria-pressed={!golems && count === seatCount}
                  onClick={() => setSeatCount(seatCount)}
                >
                  {seatCount === 1 ? 'Solo (+2 AI)' : `${seatCount} Players`}
                </button>
              ))}
              <button
                type="button"
                className={`ed-btn${golems ? ' ed-btn-gold' : ''}`}
                aria-pressed={golems}
                data-testid="ed-golems"
                onClick={() => setGolems(true)}
              >
                Solo (3 Golems)
              </button>
            </div>
          </div>

          {golems && (
            <p className="ed-stage-goal" style={{ margin: 0 }}>
              You play three Golems with open hands, using the 3-player rules. The first refills to 3 cards, the others
              to 2. Each has two discs that draw 1 extra card at any time.
            </p>
          )}
          {!golems && count === 2 && stage !== 'F' && (
            <div className="ed-stage-goal" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span>
                Second colours: {drafts[0]?.name || 'Seat 1'} {swapSecond ? 'Yellow' : 'Green'}, {drafts[1]?.name || 'Seat 2'}{' '}
                {swapSecond ? 'Green' : 'Yellow'}. Two cards of it go under your deck.
              </span>
              <button type="button" className="ed-btn" onClick={() => setSwapSecond((on) => !on)}>
                Swap
              </button>
            </div>
          )}

          <div className="ed-seat-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
            {!golems && drafts.map((row, index) => {
              const col = (['red', 'blue', 'green', 'yellow'] as Color[])[index] ?? 'red';
              return (
                <div
                  key={index}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'rgba(10,14,22,0.8)',
                    border: `1.5px solid ${COLOR_HEX[col]}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <img src={ED_ASSETS.tokens.disc[col]} alt={col} style={{ width: 20, height: 20 }} />
                    <span style={{ fontSize: 11.5, fontWeight: 800, color: '#f2d48a' }}>
                      {count === 1 ? 'Your Seat' : `Seat ${index + 1}`} ({COLOR_NAME[col]})
                    </span>
                  </div>
                  <input
                    type="text"
                    value={row.name}
                    aria-label={count === 1 ? 'Your name' : `Seat ${index + 1} name`}
                    onChange={(event) => {
                      const value = event.target.value;
                      setDrafts((current) =>
                        current.map((seat, seatIndex) => (seatIndex === index ? { ...seat, name: value } : seat))
                      );
                    }}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 6,
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: '#0a0e16',
                      color: '#fff',
                      fontSize: 12.5,
                    }}
                  />
                  {count > 1 && (
                    <label className="ed-ai-label" style={{ fontSize: 11.5, color: '#cbd5e1', display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={row.ai}
                        onChange={(event) => {
                          const ai = event.target.checked;
                          setDrafts((current) =>
                            current.map((seat, seatIndex) => (seatIndex === index ? { ...seat, ai } : seat))
                          );
                        }}
                      />
                      AI Partner controls seat
                    </label>
                  )}
                </div>
              );
            })}
          </div>

          <SeedInputRow value={seedInput} onChange={setSeedInput} />

          {note && <p style={{ color: '#fca5a5', margin: 0, fontSize: 12.5 }}>{note}</p>}

          <div className="ed-sit-row" style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="ed-btn ed-btn-gold"
              data-testid="ed-sit"
              style={{ padding: '10px 22px', fontSize: 14 }}
              onClick={onSit}
            >
              <Play size={16} /> Sit at the Table
            </button>
          </div>
        </div>
      ) : (
        <div className="ed-panel ed-lan-panel" style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ed-section-label">HOST OR JOIN A LAN CO-OP ROOM</div>
          <div className="ed-lan-row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              value={lanPlayerName}
              onChange={(e) => setLanPlayerName(e.target.value)}
              placeholder="Your display name"
              style={{
                padding: '7px 10px',
                borderRadius: 7,
                border: '1px solid rgba(218,185,114,0.35)',
                background: '#0a0e16',
                color: '#fff',
                fontSize: 13,
              }}
            />
            <button
              type="button"
              className="ed-btn ed-btn-gold"
              onClick={() => {
                const code = sanitizeRoomCode(joinCodeInput || generateNumericRoomCode('ETD', 100, 900));
                void lan.createLobby(code, lanPlayerName.trim() || 'Host');
              }}
            >
              <Radio size={14} /> Host New Room
            </button>
            <input
              value={joinCodeInput}
              onChange={(e) => setJoinCodeInput(sanitizeRoomCode(e.target.value))}
              placeholder="ROOM CODE"
              style={{
                padding: '7px 10px',
                borderRadius: 7,
                border: '1px solid rgba(218,185,114,0.35)',
                background: '#0a0e16',
                color: '#fff',
                fontSize: 13,
                width: 125,
                textTransform: 'uppercase',
              }}
            />
            <button
              type="button"
              className="ed-btn"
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
                  className="ed-btn"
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
    {renderModals()}
  </div>
);
