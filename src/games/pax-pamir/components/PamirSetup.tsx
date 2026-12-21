import React from 'react';
import { ArrowLeft, BookOpen, Bot, ScrollText, Users, Wifi } from 'lucide-react';
import { SeedInputRow } from '../../../hub/SeedControls';
import type { useLanRoom } from '../../../hub/useLanRoom';
import {
  COALITION_CREST,
  COALITION_HEX,
  COALITION_NAME,
  COALITIONS,
  DECK_NOTE,
  PAMIR_ASSETS,
} from '../data';
import { PAX_PAMIR_CUTOUT_ASSETS } from '../paxPamirCutoutAssets';
import type { Coalition, PamirState } from '../types';
import { type Draft, HELP, HERO_PREVIEW_CARDS, randomRoomCode } from '../viewHelpers';
import { WakhanOption } from './PamirCardVisuals';

export interface PamirSetupProps {
  onBackHome: () => void;
  setShowRefs: (show: boolean) => void;
  help: boolean;
  setHelp: React.Dispatch<React.SetStateAction<boolean>>;
  setupMode: 'local' | 'lan';
  setSetupMode: (mode: 'local' | 'lan') => void;
  count: number;
  setCount: (count: number) => void;
  withWakhan: boolean;
  setWithWakhan: (v: boolean) => void;
  drafts: Draft[];
  updateDraft: (index: number, patch: Partial<Draft>) => void;
  opponentLoyalty: Coalition;
  setOpponentLoyalty: (c: Coalition) => void;
  seedInput: string;
  setSeedInput: (s: string) => void;
  startLocal: () => void;
  lan: ReturnType<typeof useLanRoom<PamirState>>;
  lanName: string;
  setLanName: (s: string) => void;
  lanCodeInput: string;
  setLanCodeInput: (s: string) => void;
  lanFillAi: boolean;
  setLanFillAi: (v: boolean) => void;
  startLanMatch: () => void;
  refModal: React.ReactNode;
}

export const PamirSetup: React.FC<PamirSetupProps> = ({
  onBackHome,
  setShowRefs,
  help,
  setHelp,
  setupMode,
  setSetupMode,
  count,
  setCount,
  withWakhan,
  setWithWakhan,
  drafts,
  updateDraft,
  opponentLoyalty,
  setOpponentLoyalty,
  seedInput,
  setSeedInput,
  startLocal,
  lan,
  lanName,
  setLanName,
  lanCodeInput,
  setLanCodeInput,
  lanFillAi,
  setLanFillAi,
  startLanMatch,
  refModal,
}) => {
  const myMember = lan.lobby?.members.find((m) => m.clientId === lan.clientId);
  const isHost = Boolean(lan.lobby && lan.lobby.hostClientId === lan.clientId);
  return (
      <div className="pp" data-testid="pp-root">
        <header className="pp-top">
          <div className="pp-brand">
            <p className="pp-kicker">The Great Game · Second Edition</p>
            <h1>Pax Pamir</h1>
          </div>
          <div className="pp-top-actions">
            <button type="button" className="pp-btn" onClick={() => setShowRefs(true)}>
              <BookOpen size={15} /> Official Aids
            </button>
            <button type="button" className="pp-btn is-quiet" data-testid="pp-back" onClick={onBackHome}>
              <ArrowLeft size={16} /> Home
            </button>
          </div>
        </header>

        <div className="pp-setup" data-testid="pp-setup">
          <section className="pp-hero-col">
            <div className="pp-hero-banner">
              <img src={PAMIR_ASSETS.cover} alt="Pax Pamir Second Edition" className="pp-hero-img" />
              <div className="pp-hero-overlay">
                <div className="pp-hero-fan" aria-hidden="true">
                  {HERO_PREVIEW_CARDS.map((c) => (
                    <div
                      key={c.title}
                      className="pp-fan-card"
                      style={{ ['--ribbon' as string]: COALITION_HEX[c.loyalty] }}
                    >
                      <img src={c.img} alt="" />
                      <span>{c.title}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <p className="pp-lead">
              Command a horizontal court of 19th-century Afghan firmans, bid across a painted Bazaar market, and shift
              loyalties between British, Russian, and Afghan coalitions as empires collide across six regions.
            </p>
            <p className="pp-fine">{DECK_NOTE}</p>

            <div className="pp-coalition-cards">
              {COALITIONS.map((c) => (
                <div key={c} className="pp-coalition-pill" style={{ borderColor: COALITION_HEX[c] }}>
                  <img src={PAX_PAMIR_CUTOUT_ASSETS.blocks[c]} alt="" className="pp-block-sprite is-lg" />
                  <div>
                    <strong>{COALITION_NAME[c]}</strong>
                    <span>{COALITION_CREST[c]}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pp-row" style={{ marginTop: 12 }}>
              <button type="button" className="pp-btn" onClick={() => setHelp((open) => !open)}>
                <ScrollText size={15} /> {help ? 'Hide rules summary' : 'Rules summary'}
              </button>
              <button type="button" className="pp-btn" onClick={() => setShowRefs(true)}>
                <BookOpen size={15} /> View Official Reference Sheets
              </button>
            </div>
            {help ? (
              <ol className="pp-help" data-testid="pp-help">
                {HELP.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ol>
            ) : null}
          </section>

          <section className="pp-panel pp-setup-panel">
            <div className="pp-mode-tabs">
              <button
                type="button"
                className={setupMode === 'local' ? 'pp-tab is-active' : 'pp-tab'}
                onClick={() => setSetupMode('local')}
              >
                <Users size={15} /> Local / vs AI
              </button>
              <button
                type="button"
                className={setupMode === 'lan' ? 'pp-tab is-active' : 'pp-tab'}
                onClick={() => setSetupMode('lan')}
              >
                <Wifi size={15} /> LAN Multiplayer
              </button>
            </div>

            {setupMode === 'local' ? (
              <div className="pp-seat-grid">
                <div>
                  <div className="pp-section-label" style={{ marginTop: 4 }}>Seats</div>
                  <div className="pp-row">
                    {[1, 2, 3, 4, 5].map((seatCount) => (
                      <button
                        key={seatCount}
                        type="button"
                        className={count === seatCount ? 'pp-btn is-gold' : 'pp-btn'}
                        data-testid={`pp-seats-${seatCount}`}
                        aria-pressed={count === seatCount}
                        onClick={() => setCount(seatCount)}
                      >
                        {seatCount}
                      </button>
                    ))}
                  </div>
                  <p className="pp-fine" style={{ marginTop: 6 }}>
                    {count === 1 && withWakhan
                      ? 'You alone against Wakhan.'
                      : count === 1
                      ? 'Solo seat paired against an AI rival. You can switch loyalties freely during play.'
                      : 'Toggle AI on any seat to let the computer play it.'}
                  </p>
                </div>

                {drafts.slice(0, count === 1 ? 1 : count).map((seat, index) => (
                  <div key={index} className="pp-seat-form">
                    <label className="pp-field">
                      Name
                      <input
                        value={seat.name}
                        placeholder={count === 1 ? 'You' : `Player ${index + 1}`}
                        data-testid={`pp-name-${index}`}
                        onChange={(event) => updateDraft(index, { name: event.target.value })}
                      />
                    </label>
                    <label className="pp-field">
                      Loyalty
                      <select
                        value={seat.loyalty}
                        data-testid={`pp-loyalty-${index}`}
                        onChange={(event) => updateDraft(index, { loyalty: event.target.value as Coalition })}
                      >
                        {COALITIONS.map((coalition) => (
                          <option key={coalition} value={coalition}>
                            {COALITION_NAME[coalition]}
                          </option>
                        ))}
                      </select>
                    </label>
                    {count > 1 ? (
                      <label className="pp-check">
                        <input
                          type="checkbox"
                          checked={seat.ai}
                          data-testid={`pp-ai-seat-${index}`}
                          onChange={(event) => updateDraft(index, { ai: event.target.checked })}
                        />
                        <Bot size={14} /> AI
                      </label>
                    ) : (
                      <span className="pp-fine">You</span>
                    )}
                  </div>
                ))}

                <WakhanOption
                  checked={withWakhan}
                  onChange={setWithWakhan}
                  blocked={count > 2}
                  text={count === 1 ? 'She replaces the table opponent.' : 'She takes a third seat and goes first.'}
                />

                {count === 1 && !withWakhan ? (
                  <label className="pp-field">
                    Opponent loyalty
                    <select
                      value={opponentLoyalty}
                      data-testid="pp-opponent-loyalty"
                      onChange={(event) => setOpponentLoyalty(event.target.value as Coalition)}
                    >
                      {COALITIONS.map((coalition) => (
                        <option key={coalition} value={coalition}>
                          {COALITION_NAME[coalition]}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}

                <SeedInputRow value={seedInput} onChange={setSeedInput} />
                <button type="button" className="pp-btn is-gold is-large" data-testid="pp-start" onClick={startLocal}>
                  Open the Court
                </button>
              </div>
            ) : !lan.roomId ? (
              <div className="pp-seat-grid">
                <label className="pp-field">
                  Your Name
                  <input value={lanName} onChange={(e) => setLanName(e.target.value)} placeholder="Your name" />
                </label>
                <label className="pp-field">
                  Room Code (leave blank to generate)
                  <input
                    value={lanCodeInput}
                    onChange={(e) => setLanCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. PAMR"
                  />
                </label>
                {lan.error ? <p className="pp-note">{lan.error}</p> : null}
                <div className="pp-row">
                  <button
                    type="button"
                    className="pp-btn is-gold"
                    onClick={() => lan.createLobby(lanCodeInput || randomRoomCode(), lanName)}
                  >
                    Host LAN Room
                  </button>
                  <button
                    type="button"
                    className="pp-btn"
                    disabled={!lanCodeInput.trim()}
                    onClick={() => lan.joinRoom(lanCodeInput, lanName)}
                  >
                    Join Room
                  </button>
                </div>
              </div>
            ) : (
              <div className="pp-seat-grid">
                <div className="pp-lan-banner">
                  <div>
                    <span className="pp-kicker">LAN Room</span>
                    <h3>{lan.roomId}</h3>
                  </div>
                  <span className="pp-fine">
                    {lan.connected ? `${lan.clientsCount} connected` : 'Reconnecting…'}
                  </span>
                </div>
                <div className="pp-lobby-list">
                  {lan.lobby?.members.map((m, idx) => {
                    const loyalty = (m.meta?.loyalty as Coalition) || COALITIONS[idx % COALITIONS.length]!;
                    return (
                      <div key={m.clientId} className="pp-lobby-member">
                        <i className="pp-dot" style={{ background: COALITION_HEX[loyalty] }} />
                        <strong>{m.name}</strong>
                        <span className="pp-fine">{COALITION_NAME[loyalty]}</span>
                        {m.clientId === lan.clientId ? (
                          <select
                            className="pp-select"
                            value={loyalty}
                            onChange={(e) =>
                              lan.updateMember({ meta: { ...(m.meta ?? {}), loyalty: e.target.value } })
                            }
                          >
                            {COALITIONS.map((c) => (
                              <option key={c} value={c}>{COALITION_NAME[c]}</option>
                            ))}
                          </select>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                {myMember ? (
                  <label className="pp-check">
                    <input
                      type="checkbox"
                      checked={lanFillAi}
                      onChange={(e) => setLanFillAi(e.target.checked)}
                    />
                    <Bot size={14} /> Add an AI rival if under 3 seats
                  </label>
                ) : null}
                {isHost ? (
                  <>
                    <WakhanOption
                      checked={withWakhan}
                      onChange={setWithWakhan}
                      blocked={(lan.lobby?.members.length ?? 1) > 2}
                      text="She takes the last seat and goes first."
                    />
                    <SeedInputRow value={seedInput} onChange={setSeedInput} />
                    <button type="button" className="pp-btn is-gold is-large" onClick={startLanMatch}>
                      Start LAN Match
                    </button>
                  </>
                ) : (
                  <p className="pp-fine">Waiting for the host to open the court…</p>
                )}
                <button type="button" className="pp-btn is-quiet" onClick={() => lan.leaveRoom()}>
                  Leave Room
                </button>
              </div>
            )}
          </section>
        </div>
        {refModal}
      </div>
    );

};
