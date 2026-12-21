import React from 'react';
import { ArrowLeft, BookOpen, Bot, Crown, Play, Users, Wifi } from 'lucide-react';
import { generateNumericRoomCode } from '../../../hub/lanNetwork';
import { SeedInputRow } from '../../../hub/SeedControls';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { FACTION_LIST, FACTIONS } from '../data';
import type { FactionId, OkcState } from '../types';
import type { InspectTarget, SeatDraft, SetupMode } from '../viewHelpers';
import { CardInspectModal, CompendiumModal } from './OkcModals';

export interface OkcSetupProps {
  onBackHome: () => void;
  setupMode: SetupMode;
  setSetupMode: (mode: SetupMode) => void;
  playerCount: 2 | 3 | 4;
  setPlayerCount: (count: 2 | 3 | 4) => void;
  maxRounds: 4 | 5 | 6;
  setMaxRounds: (rounds: 4 | 5 | 6) => void;
  wildKingdomCount: 0 | 5 | 10 | 15;
  setWildKingdomCount: (count: 0 | 5 | 10 | 15) => void;
  seedInput: string;
  setSeedInput: (seed: string) => void;
  joinCodeInput: string;
  setJoinCodeInput: (code: string) => void;
  playerNameInput: string;
  setPlayerNameInput: (name: string) => void;
  seats: SeatDraft[];
  setSeats: React.Dispatch<React.SetStateAction<SeatDraft[]>>;
  updateSeatFaction: (idx: number, faction: FactionId) => void;
  lan: ReturnType<typeof useLanRoom<OkcState>>;
  startLanMatchFromLobby: () => void;
  startLocalOrAiMatch: () => void;
  showCatalogModal: boolean;
  setShowCatalogModal: (show: boolean) => void;
  catalogTab: 'rules' | 'factions' | 'kingdom' | 'wild';
  setCatalogTab: (tab: 'rules' | 'factions' | 'kingdom' | 'wild') => void;
  inspectTarget: InspectTarget | null;
  setInspectTarget: (target: InspectTarget | null) => void;
}

export const OkcSetup: React.FC<OkcSetupProps> = ({
  onBackHome,
  setupMode,
  setSetupMode,
  playerCount,
  setPlayerCount,
  maxRounds,
  setMaxRounds,
  wildKingdomCount,
  setWildKingdomCount,
  seedInput,
  setSeedInput,
  joinCodeInput,
  setJoinCodeInput,
  playerNameInput,
  setPlayerNameInput,
  seats,
  setSeats,
  updateSeatFaction,
  lan,
  startLanMatchFromLobby,
  startLocalOrAiMatch,
  showCatalogModal,
  setShowCatalogModal,
  catalogTab,
  setCatalogTab,
  inspectTarget,
  setInspectTarget,
}) => {
  return (
    <div className="okc-root">
      <div className="okc-topbar">
        <div className="okc-brand">
          <button className="okc-btn" onClick={onBackHome}>
            <ArrowLeft size={15} /> Hub
          </button>
          <Crown size={19} color="#f6cd68" />
          <span className="okc-title">The Old King’s Crown</span>
        </div>
        <button
          className="okc-btn"
          onClick={() => {
            setCatalogTab('rules');
            setShowCatalogModal(true);
          }}
        >
          <BookOpen size={15} /> Rulebook & Card Compendium
        </button>
      </div>

      <div className="okc-setup-wrap">
        <div className="okc-setup-hero">
          <div
            style={{
              fontSize: '0.76rem',
              fontWeight: 800,
              letterSpacing: '0.12em',
              color: '#f7cf70',
              textTransform: 'uppercase',
              marginBottom: 6,
            }}
          >
            Eerie Idol Games • Designed & Illustrated by Pablo Clark
          </div>
          <h1
            style={{
              fontSize: '1.9rem',
              fontWeight: 900,
              margin: '0 0 8px',
              color: '#fff6df',
            }}
          >
            The Old King’s Crown
          </h1>
          <p
            style={{
              maxWidth: 620,
              margin: 0,
              color: '#d9d3c4',
              fontSize: '0.93rem',
              lineHeight: 1.5,
            }}
          >
            An ancient throne lies vacant. Bid along the Great Road, deploy
            Heralds and hidden warbands across the Highlands, Plateau, and
            Lowlands, sway the Three Councils, and awaken your Site of Power
            before Winter claims the realm.
          </p>
        </div>

        <div className="okc-panel">
          <div
            style={{
              display: 'flex',
              gap: 8,
              marginBottom: 16,
              flexWrap: 'wrap',
            }}
          >
            <button
              className={`okc-btn ${setupMode === 'ai' ? 'okc-btn-gold' : ''}`}
              onClick={() => setSetupMode('ai')}
            >
              <Bot size={15} /> Solo vs AI Factions
            </button>
            <button
              className={`okc-btn ${setupMode === 'local' ? 'okc-btn-gold' : ''}`}
              onClick={() => setSetupMode('local')}
            >
              <Users size={15} /> Local Pass & Play (2–4P)
            </button>
            <button
              className={`okc-btn ${setupMode === 'lan' ? 'okc-btn-gold' : ''}`}
              onClick={() => setSetupMode('lan')}
            >
              <Wifi size={15} /> LAN Multiplayer (2–4P)
            </button>
          </div>

          {setupMode === 'lan' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {!lan.roomId ? (
                <div
                  style={{
                    display: 'flex',
                    gap: 10,
                    flexWrap: 'wrap',
                    alignItems: 'center',
                  }}
                >
                  <input
                    value={playerNameInput}
                    onChange={(e) => setPlayerNameInput(e.target.value)}
                    placeholder="Your Name"
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid rgba(240,196,90,0.35)',
                      background: '#0c1322',
                      color: '#fff',
                    }}
                  />
                  <button
                    className="okc-btn okc-btn-gold"
                    onClick={() =>
                      lan.createLobby(
                        joinCodeInput || generateNumericRoomCode('CROWN', 100, 900),
                        playerNameInput || 'Host',
                      )
                    }
                  >
                    Host New LAN Room
                  </button>
                  <input
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    placeholder="Room Code"
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      width: 130,
                      border: '1px solid rgba(240,196,90,0.35)',
                      background: '#0c1322',
                      color: '#fff',
                    }}
                  />
                  <button
                    className="okc-btn"
                    onClick={() =>
                      lan.joinRoom(joinCodeInput, playerNameInput || 'Guest')
                    }
                  >
                    Join Room
                  </button>
                </div>
              ) : (
                <div
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: 'rgba(10,16,28,0.8)',
                    border: '1px solid rgba(240,196,90,0.35)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 10,
                    }}
                  >
                    <strong>
                      LAN Room Code:{' '}
                      <span style={{ color: '#fbbf24' }}>{lan.roomId}</span> (
                      {lan.lobby?.members.length ?? 1}/4 Joined)
                    </strong>
                    <button className="okc-btn" onClick={() => lan.leaveRoom()}>
                      Leave Room
                    </button>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      marginBottom: 12,
                    }}
                  >
                    {lan.lobby?.members.map((m, idx) => {
                      const myFac =
                        (m.meta?.faction as FactionId) ??
                        FACTION_LIST[idx % 4];
                      return (
                        <div
                          key={m.clientId}
                          className="okc-lan-row"
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '6px 10px',
                            borderRadius: 8,
                            background: 'rgba(25,35,54,0.8)',
                          }}
                        >
                          <span>
                            {m.name}{' '}
                            {m.clientId === lan.clientId ? '(You)' : ''}
                          </span>
                          {m.clientId === lan.clientId ? (
                            <div style={{ display: 'flex', gap: 6 }}>
                              {FACTION_LIST.map((f) => (
                                <button
                                  key={f}
                                  className="okc-btn"
                                  style={{
                                    borderColor:
                                      myFac === f
                                        ? '#fbbf24'
                                        : 'rgba(255,255,255,0.15)',
                                    background:
                                      myFac === f
                                        ? FACTIONS[f].color
                                        : 'rgba(15,22,36,0.9)',
                                  }}
                                  onClick={() =>
                                    lan.updateMember({
                                      meta: { ...m.meta, faction: f },
                                    })
                                  }
                                >
                                  {FACTIONS[f].shortName}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span style={{ color: FACTIONS[myFac].accent }}>
                              {FACTIONS[myFac].name}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {lan.lobby?.hostClientId === lan.clientId && (
                    <button
                      className="okc-btn okc-btn-gold"
                      onClick={startLanMatchFromLobby}
                    >
                      <Play size={15} /> Launch LAN Succession War
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: 12,
                  marginBottom: 14,
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      color: '#d4c39b',
                      marginBottom: 5,
                    }}
                  >
                    FACTIONS IN PLAY
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {([2, 3, 4] as const).map((cnt) => (
                      <button
                        key={cnt}
                        className={`okc-btn ${playerCount === cnt ? 'okc-btn-gold' : ''}`}
                        onClick={() => setPlayerCount(cnt)}
                      >
                        {cnt} Players
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      color: '#d4c39b',
                      marginBottom: 5,
                    }}
                  >
                    GAME LENGTH
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {(
                      [
                        [4, 'Short (4 Yr)'],
                        [5, 'Standard (5 Yr)'],
                        [6, 'Extended (6 Yr)'],
                      ] as const
                    ).map(([yr, label]) => (
                      <button
                        key={yr}
                        className={`okc-btn ${maxRounds === yr ? 'okc-btn-gold' : ''}`}
                        onClick={() => setMaxRounds(yr)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      color: '#d4c39b',
                      marginBottom: 5,
                    }}
                  >
                    WILD KINGDOM EXPANSION
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {([0, 5, 10, 15] as const).map((wk) => (
                      <button
                        key={wk}
                        className={`okc-btn ${wildKingdomCount === wk ? 'okc-btn-gold' : ''}`}
                        onClick={() => setWildKingdomCount(wk)}
                      >
                        {wk === 0 ? 'Base 51' : `+${wk} Wild`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))',
                  gap: 10,
                  marginBottom: 12,
                }}
              >
                {seats.slice(0, playerCount).map((seat, idx) => {
                  const fInfo = FACTIONS[seat.faction];
                  return (
                    <div
                      key={idx}
                      style={{
                        borderRadius: 10,
                        padding: 10,
                        background: `linear-gradient(155deg, ${fInfo.color}33, rgba(13,19,32,0.92))`,
                        border: `1px solid ${fInfo.color}`,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginBottom: 6,
                        }}
                      >
                        <input
                          value={seat.name}
                          onChange={(e) =>
                            setSeats((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, name: e.target.value } : s,
                              ),
                            )
                          }
                          style={{
                            background: 'rgba(0,0,0,0.35)',
                            border: '1px solid rgba(255,255,255,0.18)',
                            borderRadius: 6,
                            color: '#fff',
                            padding: '4px 8px',
                            fontWeight: 700,
                            width: '62%',
                          }}
                        />
                        {setupMode === 'ai' && idx > 0 && (
                          <button
                            className="okc-btn"
                            style={{ padding: '3px 7px', fontSize: '0.72rem' }}
                            onClick={() =>
                              setSeats((prev) =>
                                prev.map((s, i) =>
                                  i === idx
                                    ? {
                                        ...s,
                                        aiDifficulty:
                                          s.aiDifficulty === 'veteran'
                                            ? 'normal'
                                            : 'veteran',
                                      }
                                    : s,
                                ),
                              )
                            }
                          >
                            {seat.aiDifficulty === 'veteran'
                              ? 'Veteran AI'
                              : 'Normal AI'}
                          </button>
                        )}
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          gap: 4,
                          flexWrap: 'wrap',
                          marginBottom: 6,
                        }}
                      >
                        {FACTION_LIST.map((fid) => (
                          <button
                            key={fid}
                            type="button"
                            className="okc-btn"
                            style={{
                              padding: '3px 8px',
                              fontSize: '0.73rem',
                              background:
                                seat.faction === fid
                                  ? FACTIONS[fid].color
                                  : 'rgba(12,18,30,0.8)',
                              borderColor:
                                seat.faction === fid
                                  ? '#fde68a'
                                  : 'rgba(255,255,255,0.14)',
                            }}
                            onClick={() => updateSeatFaction(idx, fid)}
                          >
                            {FACTIONS[fid].shortName}
                          </button>
                        ))}
                      </div>
                      <div
                        style={{
                          fontSize: '0.75rem',
                          color: '#dcd4c2',
                          lineHeight: 1.35,
                        }}
                      >
                        <strong style={{ color: fInfo.accent }}>
                          {fInfo.name}:
                        </strong>{' '}
                        {fInfo.tagline}
                      </div>
                    </div>
                  );
                })}
              </div>

              <SeedInputRow value={seedInput} onChange={setSeedInput} />

              <div
                className="okc-setup-cta"
                style={{
                  marginTop: 16,
                  display: 'flex',
                  justifyContent: 'flex-end',
                }}
              >
                <button
                  className="okc-btn okc-btn-gold"
                  style={{ padding: '10px 22px', fontSize: '0.94rem' }}
                  onClick={startLocalOrAiMatch}
                >
                  <Crown size={17} /> Claim the Old King’s Crown
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {showCatalogModal && (
        <CompendiumModal
          tab={catalogTab}
          setTab={setCatalogTab}
          onClose={() => setShowCatalogModal(false)}
          onInspect={setInspectTarget}
        />
      )}
      {inspectTarget && (
        <CardInspectModal
          target={inspectTarget}
          onClose={() => setInspectTarget(null)}
        />
      )}
    </div>
  );
};
