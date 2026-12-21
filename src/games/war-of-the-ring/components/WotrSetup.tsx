import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  Eye,
  Keyboard,
  Play,
  Shield,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { resolveGameSeed } from '../../../hub/random';
import { SeedInputRow } from '../../../hub/SeedControls';
import type { useLanRoom } from '../../../hub/useLanRoom';
import type { Side, WotrState } from '../types';
import { WOTR_CUTOUT_ASSETS } from '../wotrCutoutAssets';
import type { SetupMode, ZoomModalTarget } from '../viewHelpers';
import { WotrReferenceModal, WotrZoomModal } from './WotrModals';

export interface WotrLanLobbyProps {
  lan: ReturnType<typeof useLanRoom<WotrState>>;
  handleBackToSetup: () => void;
  handleStartLanMatch: () => void;
}

export const WotrLanLobby: React.FC<WotrLanLobbyProps> = ({
  lan,
  handleBackToSetup,
  handleStartLanMatch,
}) => {
  if (!lan.lobby) return null;
  const isHost = lan.lobby.hostClientId === lan.clientId;
  const me = lan.lobby.members.find((m) => m.clientId === lan.clientId);
  const mySide = (me?.meta?.side as Side | undefined) ?? null;
  const takenSides = new Set(
    lan.lobby.members
      .filter((m) => m.clientId !== lan.clientId)
      .map((m) => m.meta?.side)
      .filter(Boolean)
  );
  const allReady = lan.lobby.members.length === 2 && lan.lobby.members.every((m) => m.ready);

  return (
    <div className="wotr-setup-bg">
      <div style={{ maxWidth: 820, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleBackToSetup}>
            <ArrowLeft size={14} /> Leave Lobby
          </button>
          <span className="wotr-pill">
            {lan.connected ? <Wifi size={14} /> : <WifiOff size={14} />}
            Room {lan.roomId} • {lan.clientsCount} online
          </span>
        </div>

        <div className="wotr-panel" style={{ padding: 22 }}>
          <h1 style={{ margin: '0 0 6px', color: '#f5d68a', fontSize: 28 }}>
            WAR OF THE RING — LAN COUNCIL
          </h1>
          <p style={{ margin: '0 0 16px', color: '#cbd5e1', fontSize: 13.5 }}>
            Share room code <strong>{lan.roomId}</strong> on your local network. Choose Free Peoples or Shadow and ready up.
          </p>

          {lan.error && <div className="room-action-error">{lan.error}</div>}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {lan.lobby.members.map((m) => {
              const s = m.meta?.side as Side | undefined;
              return (
                <div
                  key={m.clientId}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 14px',
                    borderRadius: 8,
                    background: 'rgba(15, 23, 42, 0.75)',
                    border: '1px solid rgba(212, 175, 95, 0.3)',
                  }}
                >
                  <strong>
                    {m.name} {m.clientId === lan.lobby?.hostClientId ? '(Host)' : ''}
                  </strong>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span className={`wotr-pill ${s ? `side-${s}` : ''}`}>
                      {s === 'fp' ? 'Free Peoples' : s === 'shadow' ? 'Shadow' : 'Choose Side'}
                    </span>
                    <span style={{ fontSize: 12, color: m.ready ? '#4ade80' : '#94a3b8' }}>
                      {m.ready ? 'Ready ✓' : 'Not Ready'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
            <button
              type="button"
              className={`btn ${mySide === 'fp' ? 'btn-primary' : 'btn-ghost'}`}
              disabled={takenSides.has('fp')}
              onClick={() => lan.updateMember({ meta: { side: 'fp' }, uniqueMetaKey: 'side' })}
            >
              <Shield size={15} /> Play Free Peoples
            </button>
            <button
              type="button"
              className={`btn ${mySide === 'shadow' ? 'btn-primary' : 'btn-ghost'}`}
              disabled={takenSides.has('shadow')}
              onClick={() => lan.updateMember({ meta: { side: 'shadow' }, uniqueMetaKey: 'side' })}
            >
              <Eye size={15} /> Play Shadow
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <button
              type="button"
              className={`btn ${me?.ready ? 'btn-ghost' : 'btn-success'}`}
              onClick={() => lan.updateMember({ ready: !me?.ready })}
            >
              <CheckCircle2 size={15} /> {me?.ready ? 'Unready' : 'Ready Up'}
            </button>
            {isHost && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!allReady}
                onClick={handleStartLanMatch}
              >
                <Play size={15} /> Begin the War of the Ring
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export interface WotrSetupProps {
  onBackHome: () => void;
  setupMode: SetupMode;
  setSetupMode: (mode: SetupMode) => void;
  humanSide: Side;
  setHumanSide: (side: Side) => void;
  fpName: string;
  setFpName: (name: string) => void;
  shadowName: string;
  setShadowName: (name: string) => void;
  lanPlayerName: string;
  setLanPlayerName: (name: string) => void;
  lanRoomInput: string;
  setLanRoomInput: (code: string) => void;
  seedInput: string;
  setSeedInput: (seed: string) => void;
  lan: ReturnType<typeof useLanRoom<WotrState>>;
  startOfflineMatch: (useDefaultNames: boolean) => void;
  showHotkeysModal: boolean;
  setShowHotkeysModal: (show: boolean) => void;
  showRulesModal: boolean;
  setShowRulesModal: (show: boolean) => void;
  rulesTab: 'rules' | 'characters' | 'cards';
  setRulesTab: (t: 'rules' | 'characters' | 'cards') => void;
  cardDeckFilter: 'all' | 'fp' | 'shadow';
  setCardDeckFilter: (f: 'all' | 'fp' | 'shadow') => void;
  zoomModal: ZoomModalTarget;
  setZoomModal: (z: ZoomModalTarget) => void;
}

export const WotrSetup: React.FC<WotrSetupProps> = ({
  onBackHome,
  setupMode,
  setSetupMode,
  humanSide,
  setHumanSide,
  fpName,
  setFpName,
  shadowName,
  setShadowName,
  lanPlayerName,
  setLanPlayerName,
  lanRoomInput,
  setLanRoomInput,
  seedInput,
  setSeedInput,
  lan,
  startOfflineMatch,
  showHotkeysModal,
  setShowHotkeysModal,
  showRulesModal,
  setShowRulesModal,
  rulesTab,
  setRulesTab,
  cardDeckFilter,
  setCardDeckFilter,
  zoomModal,
  setZoomModal,
}) => {
  return (
    <div className="wotr-setup-bg">
      <div style={{ maxWidth: 940, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBackHome}>
            <ArrowLeft size={14} /> Back to Board Game Hub
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowRulesModal(true)}
          >
            <BookOpen size={14} /> Rules, Characters &amp; 96-Card Reference
          </button>
        </div>

        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.14em', color: '#f5d68a' }}>
            SECOND EDITION • 105 MIDDLE-EARTH REGIONS • 8 NATIONS • 96 EVENT CARDS • ACTION DICE &amp; THE HUNT
          </div>
          <h1 style={{ margin: '6px 0 8px', fontSize: 40, color: '#fde68a', letterSpacing: '0.06em' }}>
            WAR OF THE RING
          </h1>
          <p style={{ margin: '0 auto', maxWidth: 700, color: '#d6d3d1', fontSize: 14, lineHeight: 1.5 }}>
            Guide Frodo &amp; the Fellowship from Rivendell to the Crack of Doom—or rally the Free Peoples
            to seize 4 Shadow Victory Points—before Dark Lord Sauron corrupts the Ring-bearers or conquers
            10 Victory Points across Middle-earth!
          </p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${setupMode === 'ai' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setSetupMode('ai')}
          >
            <Bot size={15} /> Solo vs Tactical AI
          </button>
          <button
            type="button"
            className={`btn ${setupMode === 'local' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setSetupMode('local')}
          >
            <Users size={15} /> Local 2P Pass-and-Play
          </button>
          <button
            type="button"
            className={`btn ${setupMode === 'lan' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setSetupMode('lan')}
          >
            <Wifi size={15} /> LAN Multiplayer (2P)
          </button>
        </div>

        <div className="wotr-panel" style={{ maxWidth: 720, margin: '0 auto', padding: 22 }}>
          {setupMode === 'ai' && (
            <>
              <div className="wotr-panel-title">CHOOSE YOUR ALLEGIANCE</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
                <button
                  type="button"
                  onClick={() => setHumanSide('fp')}
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    textAlign: 'left',
                    cursor: 'pointer',
                    background: humanSide === 'fp' ? 'rgba(30, 64, 175, 0.42)' : 'rgba(15, 23, 42, 0.7)',
                    border: `2px solid ${humanSide === 'fp' ? '#60a5fa' : 'rgba(148, 163, 184, 0.25)'}`,
                    color: '#f8fafc',
                  }}
                >
                  <div className="wotr-allegiance-head" style={{ color: '#93c5fd' }}>
                    <img src={WOTR_CUTOUT_ASSETS.crests.fp} alt="" className="wotr-crest-lg" />
                    <span>The Free Peoples</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.4 }}>
                    Start with 4 Action Dice &amp; 3 Elven Rings. Guide the Fellowship secretly to Mount Doom
                    or capture 4 Shadow Victory Points.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setHumanSide('shadow')}
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    textAlign: 'left',
                    cursor: 'pointer',
                    background: humanSide === 'shadow' ? 'rgba(153, 27, 27, 0.48)' : 'rgba(15, 23, 42, 0.7)',
                    border: `2px solid ${humanSide === 'shadow' ? '#f87171' : 'rgba(148, 163, 184, 0.25)'}`,
                    color: '#f8fafc',
                  }}
                >
                  <div className="wotr-allegiance-head" style={{ color: '#fca5a5' }}>
                    <img src={WOTR_CUTOUT_ASSETS.crests.shadow} alt="" className="wotr-crest-lg" />
                    <span>The Shadow Armies</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.4 }}>
                    Start with 7 Action Dice (+3 for Saruman, Witch-king &amp; Mouth of Sauron). Hunt the Ring
                    to 12 Corruption or conquer 10 Free Peoples VP!
                  </div>
                </button>
              </div>

              <div style={{ marginBottom: 10 }}>
                <label style={{ display: 'block', fontSize: 11.5, color: '#cbd5e1', marginBottom: 4 }}>
                  Your Commander Name
                </label>
                <input
                  className="setup-input"
                  value={humanSide === 'fp' ? fpName : shadowName}
                  onChange={(e) =>
                    humanSide === 'fp' ? setFpName(e.target.value) : setShadowName(e.target.value)
                  }
                />
              </div>
            </>
          )}

          {setupMode === 'local' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11.5, color: '#93c5fd', marginBottom: 4 }}>
                  Free Peoples Player
                </label>
                <input className="setup-input" value={fpName} onChange={(e) => setFpName(e.target.value)} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11.5, color: '#fca5a5', marginBottom: 4 }}>
                  Shadow Player
                </label>
                <input className="setup-input" value={shadowName} onChange={(e) => setShadowName(e.target.value)} />
              </div>
            </div>
          )}

          {setupMode === 'lan' ? (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, color: '#cbd5e1', marginBottom: 4 }}>
                    Your Name
                  </label>
                  <input
                    className="setup-input"
                    value={lanPlayerName}
                    onChange={(e) => setLanPlayerName(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 11.5, color: '#cbd5e1', marginBottom: 4 }}>
                    Room Code
                  </label>
                  <input
                    className="setup-input"
                    value={lanRoomInput}
                    onChange={(e) => setLanRoomInput(e.target.value.toUpperCase())}
                  />
                </div>
              </div>
              <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginBottom: 14 }} />
              {lan.error && <div className="room-action-error">{lan.error}</div>}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() =>
                    lan.createLobby(lanRoomInput, lanPlayerName, {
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
            </>
          ) : (
            <>
              <SeedInputRow value={seedInput} onChange={setSeedInput} style={{ marginBottom: 16 }} />
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', padding: '12px 24px', fontSize: 15 }}
                onClick={() => startOfflineMatch(false)}
              >
                <Play size={16} /> Begin War of the Ring
              </button>
            </>
          )}
        </div>
      </div>

      {showHotkeysModal && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 215 }}
          onClick={() => setShowHotkeysModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="War of the Ring Keyboard Hotkeys"
        >
          <div
            className="modal-card"
            style={{ maxWidth: 520, borderColor: '#f5d68a' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 className="modal-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Keyboard size={18} color="#fde047" /> War of the Ring Hotkeys
              </h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowHotkeysModal(false)}
                aria-label="Close"
              >
                <X size={15} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 13 }}>
              {[
                ['1 – 9', 'Select unused Action Die in Action Resolution'],
                ['P', 'Toggle Peek Board during Battle Arena'],
                ['H', 'Tuck / expand floating Hand fan'],
                ['L', 'Toggle Chronicle drawer'],
                ['C', 'Toggle Combat Cutscenes ON / OFF'],
                ['+ / - / 0', 'Zoom Middle-earth map in, out, or reset 100%'],
                ['Ctrl+Scroll / Right-Drag', 'Focal zoom & pan across Middle-earth'],
                ['Esc', 'Cancel targeting, close modal, or return from Peek Board'],
                ['?', 'Toggle this Keyboard Hotkeys guide'],
              ].map(([k, desc]) => (
                <div
                  key={k}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '6px 9px',
                    borderRadius: 8,
                    background: 'rgba(15, 23, 42, 0.72)',
                    border: '1px solid rgba(212, 175, 95, 0.25)',
                  }}
                >
                  <kbd
                    style={{
                      minWidth: 112,
                      textAlign: 'center',
                      padding: '2px 7px',
                      borderRadius: 6,
                      background: 'rgba(30, 41, 59, 0.95)',
                      border: '1px solid rgba(245, 214, 138, 0.5)',
                      color: '#fde68a',
                      fontSize: 11.5,
                      fontWeight: 800,
                    }}
                  >
                    {k}
                  </kbd>
                  <span style={{ color: '#e2e8f0' }}>{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showRulesModal && (
        <WotrReferenceModal
          tab={rulesTab}
          setTab={setRulesTab}
          deckFilter={cardDeckFilter}
          setDeckFilter={setCardDeckFilter}
          onZoom={setZoomModal}
          onClose={() => setShowRulesModal(false)}
        />
      )}
      {zoomModal && <WotrZoomModal target={zoomModal} onClose={() => setZoomModal(null)} />}
    </div>
  );
};
