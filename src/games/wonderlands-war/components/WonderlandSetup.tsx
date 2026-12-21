import React from 'react';
import { ArrowLeft, BookOpen, Check, Copy, Info, Map, Swords, Users, Wifi, ZoomIn } from 'lucide-react';
import { SeedInputRow } from '../../../hub/SeedControls';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { BOARD_ART, FACTION_CARD_ART, FACTION_FIG_ART } from '../assets';
import { FACTION_COLOR, FACTION_NAME } from '../data';
import type { FactionId, WonderState } from '../types';
import { FACTION_TAG, WonderlandHelpCard, type HelpTarget } from '../WonderlandHelpCard';
import { ZoomReaderModal, type ZoomItem } from '../WonderlandVisuals';
import { FACTIONS, touchWords, type SeatRow } from '../viewHelpers';

interface WonderlandLanLobbyProps {
  lan: ReturnType<typeof useLanRoom<WonderState>>;
  isLanHost: boolean;
  isTouch: boolean;
  lanAiBots: number;
  setLanAiBots: (n: number) => void;
  seedInput: string;
  setSeedInput: (s: string) => void;
  note: string;
  linkCopyState: 'copied' | 'failed' | null;
  helpTarget: HelpTarget | null;
  setHelpTarget: (target: HelpTarget | null) => void;
  zoomItem: ZoomItem | null;
  setZoomItem: (item: ZoomItem | null) => void;
  onCopyShareLink: () => void;
  onStartLan: () => void;
  onOpenReference: (galleryId?: string) => void;
  onBackHome: () => void;
}

export const WonderlandLanLobby: React.FC<WonderlandLanLobbyProps> = ({
  lan,
  isLanHost,
  isTouch,
  lanAiBots,
  setLanAiBots,
  seedInput,
  setSeedInput,
  note,
  linkCopyState,
  helpTarget,
  setHelpTarget,
  zoomItem,
  setZoomItem,
  onCopyShareLink,
  onStartLan,
  onOpenReference,
  onBackHome,
}) => {
  const members = lan.lobby?.members ?? [];
  const me = members.find((m) => m.clientId === lan.clientId);
  const myFaction = (me?.meta?.faction as FactionId | undefined) ?? null;
  const takenByOthers = new Set<FactionId>(
    members
      .filter((m) => m.clientId !== lan.clientId)
      .map((m) => m.meta?.faction as FactionId | undefined)
      .filter((f): f is FactionId => Boolean(f))
  );
  const maxBots = Math.max(0, 5 - members.length);
  const effectiveBots = Math.min(lanAiBots, maxBots);
  const totalSeats = members.length + effectiveBots;
  const allReady = members.every((m) => m.ready);

  return (
    <div className="ww">
      <div className="ww-top">
        <button
          type="button"
          className="ww-back"
          onClick={() => {
            void lan.leaveRoom();
            onBackHome();
          }}
        >
          <ArrowLeft size={16} /> Hub
        </button>
        <div className="ww-top-title">
          <p className="ww-kicker">LAN Tea Party Lobby</p>
          <h1>Room {lan.roomId}</h1>
        </div>
        <div className="ww-top-right">
          <button type="button" className="ww-btn ww-btn-sm" onClick={onCopyShareLink}>
            {linkCopyState === 'copied' ? <Check size={14} /> : <Copy size={14} />}
            {linkCopyState === 'copied' ? 'Link Copied' : linkCopyState === 'failed' ? 'Copy failed' : 'Copy Invite Link'}
          </button>
          <button
            type="button"
            className="ww-btn ww-btn-sm"
            onClick={() => setHelpTarget({ kind: 'guide', tab: 'tea' })}
          >
            <BookOpen size={14} /> Guide
          </button>
          <span className={`ww-conn ${lan.connected ? 'is-ok' : ''}`}>
            <Wifi size={14} /> {lan.clientsCount} online
          </span>
        </div>
      </div>

      <div className="ww-lobby-wrap">
        <section className="ww-card">
          <div className="ww-section-head">
            <h2>Choose Your Faction Leader</h2>
            <p className="ww-sub">{touchWords('Click a portrait to claim your leader, or click Info to inspect upgrades.', isTouch)}</p>
          </div>
          <div className="ww-faction-grid">
            {FACTIONS.map((fid) => {
              const selected = myFaction === fid;
              const taken = takenByOthers.has(fid);
              return (
                <div
                  key={fid}
                  className={`ww-fcard ${selected ? 'is-selected' : ''} ${taken ? 'is-taken' : ''}`}
                  style={{ '--fc': FACTION_COLOR[fid] } as React.CSSProperties}
                >
                  <button
                    type="button"
                    className="ww-fcard-select-btn"
                    disabled={taken}
                    onClick={() => {
                      if (!taken) void lan.updateMember({ meta: { faction: fid } });
                    }}
                  >
                    <div className="ww-fcard-img">
                      <img src={FACTION_CARD_ART[fid]} alt={FACTION_NAME[fid]} />
                      {taken ? <span className="ww-fcard-badge">Taken</span> : null}
                      {selected ? <span className="ww-fcard-badge is-you">Yours</span> : null}
                    </div>
                    <div className="ww-fcard-info">
                      <strong style={{ color: FACTION_COLOR[fid] }}>{FACTION_NAME[fid]}</strong>
                      <span className="ww-fcard-tag">{FACTION_TAG[fid]}</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="ww-zoom-fab"
                    aria-label={`Inspect ${FACTION_NAME[fid]} guide`}
                    onClick={() => setHelpTarget({ kind: 'faction', faction: fid })}
                  >
                    <Info size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <aside className="ww-card ww-lobby-side">
          <h3>Seated Guests ({totalSeats}/5)</h3>
          <div className="ww-lobby-members">
            {members.map((m) => {
              const fid = (m.meta?.faction as FactionId | undefined) ?? null;
              return (
                <div key={m.clientId} className="ww-member-row">
                  <div className="ww-member-main">
                    {fid ? (
                      <img src={FACTION_FIG_ART[fid]} alt={FACTION_NAME[fid]} className="ww-member-fig" />
                    ) : null}
                    <div>
                      <strong>
                        {m.name} {m.clientId === lan.lobby?.hostClientId ? '👑' : ''}
                      </strong>
                      <small>{fid ? FACTION_NAME[fid] : 'Choosing faction…'}</small>
                    </div>
                  </div>
                  <span className={`ww-ready-pill ${m.ready ? 'is-ready' : ''}`}>
                    {m.ready ? 'Ready' : 'Waiting'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="ww-lobby-controls">
            <button
              type="button"
              className={me?.ready ? 'ww-btn is-on' : 'ww-btn'}
              onClick={() => void lan.updateMember({ ready: !me?.ready })}
            >
              {me?.ready ? '✓ Ready — Cancel' : 'Mark Ready'}
            </button>

            {isLanHost ? (
              <>
                <label className="ww-step">
                  AI Bots to fill table:
                  <select
                    value={effectiveBots}
                    onChange={(e) => setLanAiBots(Number(e.target.value))}
                  >
                    {Array.from({ length: maxBots + 1 }, (_, n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'bot' : 'bots'}
                      </option>
                    ))}
                  </select>
                </label>
                <SeedInputRow value={seedInput} onChange={setSeedInput} />
                <button
                  type="button"
                  className="ww-go"
                  disabled={totalSeats < 2 || (!allReady && members.length > 1)}
                  onClick={onStartLan}
                >
                  Start Wonderland&apos;s War ({totalSeats}P)
                </button>
              </>
            ) : (
              <p className="ww-sub">Waiting for the host to start the Tea Party…</p>
            )}

            {note || lan.error ? <p className="ww-note">{note || lan.error}</p> : null}
            <button
              type="button"
              className="ww-text"
              onClick={() => void lan.leaveRoom()}
            >
              Leave Room
            </button>
          </div>
        </aside>
      </div>

      <WonderlandHelpCard
        target={helpTarget}
        game={null}
        onClose={() => setHelpTarget(null)}
        onSelectTarget={setHelpTarget}
        onOpenReference={onOpenReference}
      />
      <ZoomReaderModal item={zoomItem} onClose={() => setZoomItem(null)} />
    </div>
  );
};

interface WonderlandSetupProps {
  setupMode: 'ai' | 'local' | 'lan';
  count: number;
  setCount: (n: number) => void;
  rows: SeatRow[];
  setRows: React.Dispatch<React.SetStateAction<SeatRow[]>>;
  editingSeat: number;
  setEditingSeat: (n: number) => void;
  isTouch: boolean;
  lanPlayerName: string;
  setLanPlayerName: (s: string) => void;
  lanRoomInput: string;
  setLanRoomInput: (s: string) => void;
  lanError: string | null;
  seedInput: string;
  setSeedInput: (s: string) => void;
  helpTarget: HelpTarget | null;
  setHelpTarget: (target: HelpTarget | null) => void;
  zoomItem: ZoomItem | null;
  setZoomItem: (item: ZoomItem | null) => void;
  onSwitchSetupMode: (mode: 'ai' | 'local' | 'lan') => void;
  onAssignFactionToSeat: (seatIdx: number, fid: FactionId) => void;
  onStartLocal: () => void;
  onCreateLan: () => void;
  onJoinLan: () => void;
  onOpenReference: (galleryId?: string) => void;
  onBackHome: () => void;
}

export const WonderlandSetup: React.FC<WonderlandSetupProps> = ({
  setupMode,
  count,
  setCount,
  rows,
  setRows,
  editingSeat,
  setEditingSeat,
  isTouch,
  lanPlayerName,
  setLanPlayerName,
  lanRoomInput,
  setLanRoomInput,
  lanError,
  seedInput,
  setSeedInput,
  helpTarget,
  setHelpTarget,
  zoomItem,
  setZoomItem,
  onSwitchSetupMode,
  onAssignFactionToSeat,
  onStartLocal,
  onCreateLan,
  onJoinLan,
  onOpenReference,
  onBackHome,
}) => {
  const activeRows = rows.slice(0, count);
  const taken = new Set(activeRows.map((row) => row.faction));
  const duplicate = taken.size !== count;
  const safeEditSeat = Math.min(editingSeat, count - 1);

  return (
    <div className="ww">
      <div className="ww-top">
        <button type="button" className="ww-back" onClick={onBackHome}>
          <ArrowLeft size={16} /> Hub
        </button>
        <div className="ww-top-title">
          <span className="ww-kicker">Bag-Building Area Control · 2–5 Players</span>
        </div>
        <div className="ww-top-right">
          <button
            type="button"
            className="ww-btn ww-btn-sm"
            onClick={() => setHelpTarget({ kind: 'guide', tab: 'tea' })}
          >
            <BookOpen size={14} /> Rules &amp; Leaders
          </button>
          <button type="button" className="ww-btn ww-btn-sm" onClick={() => onOpenReference('board')}>
            <Map size={14} /> Full Board
          </button>
        </div>
      </div>

      <div className="ww-setup-shell">
        <header className="ww-setup-hero">
          <div className="ww-setup-hero-copy">
            <p className="ww-kicker">Tea Party Drafting · Push-Your-Luck Bag Battles</p>
            <h1>Wonderland&apos;s War</h1>
            <p className="ww-lede">
              Choose your Faction Leader, draft Tea Cards around the Mad Hatter&apos;s table, and draw chips from your war bag across five Wonderland battlegrounds.
            </p>
          </div>
          <div className="ww-setup-hero-art">
            <img src={BOARD_ART} alt="Wonderland's War Main Board" />
            <button
              type="button"
              className="ww-zoom-fab is-labeled"
              onClick={() => onOpenReference('board')}
            >
              <ZoomIn size={13} /> Inspect Board
            </button>
          </div>
        </header>

        {/* Mode Tabs: vs AI | Local | LAN */}
        <div className="ww-card ww-setup-card">
          <div className="ww-mode-tabs is-three" role="tablist" aria-label="Game mode">
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'ai'}
              className={setupMode === 'ai' ? 'ww-mode-tab is-on' : 'ww-mode-tab'}
              onClick={() => onSwitchSetupMode('ai')}
            >
              <Swords size={15} /> vs AI
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'local'}
              className={setupMode === 'local' ? 'ww-mode-tab is-on' : 'ww-mode-tab'}
              onClick={() => onSwitchSetupMode('local')}
            >
              <Users size={15} /> Local
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={setupMode === 'lan'}
              className={setupMode === 'lan' ? 'ww-mode-tab is-on' : 'ww-mode-tab'}
              onClick={() => onSwitchSetupMode('lan')}
            >
              <Wifi size={15} /> LAN
            </button>
          </div>

          {setupMode === 'lan' ? (
            <div className="ww-lan-form">
              <p className="ww-sub">
                Host or join a live 2–5 player room over your local network. Each player views their own secret bag and quests.
              </p>
              <div className="ww-lan-fields-row">
                <label className="ww-field">
                  <span>Your Name</span>
                  <input
                    value={lanPlayerName}
                    onChange={(e) => setLanPlayerName(e.target.value)}
                    placeholder="Enter your name"
                  />
                </label>
                <label className="ww-field">
                  <span>Room Code (optional when creating)</span>
                  <input
                    value={lanRoomInput}
                    onChange={(e) => setLanRoomInput(e.target.value.toUpperCase())}
                    placeholder="e.g. WW42"
                  />
                </label>
              </div>
              <div className="ww-lan-btns">
                <button type="button" className="ww-go" onClick={onCreateLan}>
                  Create LAN Room
                </button>
                <button
                  type="button"
                  className="ww-btn"
                  disabled={!lanRoomInput.trim()}
                  onClick={onJoinLan}
                >
                  Join Room
                </button>
              </div>
              {lanError ? <p className="ww-note">{lanError}</p> : null}
            </div>
          ) : (
            <>
              <div className="ww-setup-picker-head">
                <div>
                  <h2>
                    {setupMode === 'ai'
                      ? 'Choose Your Faction Leader'
                      : `Assign Leader for Seat ${safeEditSeat + 1} (${activeRows[safeEditSeat]?.name ?? 'Player'})`}
                  </h2>
                  <p className="ww-sub">
                    {setupMode === 'ai'
                      ? touchWords('Click a portrait to lead that faction against AI rivals.', isTouch)
                      : `Select a seat below, then ${isTouch ? 'tap' : 'click'} any portrait card to assign their Leader.`}
                  </p>
                </div>
                <div className="ww-count">
                  {[2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={count === n ? 'is-on' : ''}
                      onClick={() => {
                        setCount(n);
                        setRows((current) => {
                          const next = current.slice(0, n);
                          const used = new Set(next.map((r) => r.faction));
                          while (next.length < n) {
                            const idx = next.length;
                            const freeFaction = FACTIONS.find((f) => !used.has(f)) ?? FACTIONS[idx] ?? 'alice';
                            used.add(freeFaction);
                            next.push({
                              name: setupMode === 'ai' ? `Bot ${idx}` : `Player ${idx + 1}`,
                              faction: freeFaction,
                              ai: setupMode === 'ai',
                            });
                          }
                          return next;
                        });
                      }}
                    >
                      {n}P
                    </button>
                  ))}
                </div>
              </div>

              {/* 5 Visual Asymmetric Faction Leader Portrait Cards */}
              <div className="ww-leader-picker-grid">
                {FACTIONS.map((fid) => {
                  const ownerIdx = activeRows.findIndex((r) => r.faction === fid);
                  const isPrimarySelected = ownerIdx === (setupMode === 'ai' ? 0 : safeEditSeat);
                  const isInMatch = ownerIdx >= 0;
                  const ownerRow = ownerIdx >= 0 ? activeRows[ownerIdx] : null;
                  return (
                    <div
                      key={fid}
                      className={[
                        'ww-leader-card',
                        isPrimarySelected ? 'is-selected' : '',
                        isInMatch && !isPrimarySelected ? 'is-rival' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={{ '--fc': FACTION_COLOR[fid] } as React.CSSProperties}
                    >
                      <button
                        type="button"
                        className="ww-leader-select-btn"
                        onClick={() => onAssignFactionToSeat(setupMode === 'ai' ? 0 : safeEditSeat, fid)}
                      >
                        <div className="ww-leader-card-art">
                          <img src={FACTION_CARD_ART[fid]} alt={FACTION_NAME[fid]} />
                          <img src={FACTION_FIG_ART[fid]} alt="" className="ww-leader-card-fig" />
                          {isPrimarySelected ? (
                            <span className="ww-fcard-badge is-you">
                              {setupMode === 'ai' ? 'Your Leader' : `Seat ${safeEditSeat + 1}`}
                            </span>
                          ) : ownerRow ? (
                            <span className="ww-fcard-badge">
                              {ownerRow.ai ? 'AI Rival' : `Seat ${ownerIdx + 1}`}
                            </span>
                          ) : null}
                        </div>
                        <div className="ww-leader-card-body">
                          <strong style={{ color: FACTION_COLOR[fid] }}>{FACTION_NAME[fid]}</strong>
                          <span className="ww-leader-power-tag">{FACTION_TAG[fid]}</span>
                        </div>
                      </button>
                      <button
                        type="button"
                        className="ww-zoom-fab"
                        aria-label={`Inspect ${FACTION_NAME[fid]} powers and upgrades`}
                        title={`Inspect ${FACTION_NAME[fid]}`}
                        onClick={() => setHelpTarget({ kind: 'faction', faction: fid })}
                      >
                        <Info size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Compact Seat Roster */}
              <div className="ww-setup-roster">
                {activeRows.map((row, index) => (
                  <div
                    key={index}
                    className={`ww-roster-pill ${setupMode === 'local' && safeEditSeat === index ? 'is-editing' : ''}`}
                    style={{ '--fc': FACTION_COLOR[row.faction] } as React.CSSProperties}
                    onClick={() => setupMode === 'local' && setEditingSeat(index)}
                  >
                    <img src={FACTION_FIG_ART[row.faction]} alt={FACTION_NAME[row.faction]} />
                    <input
                      aria-label={`Name for seat ${index + 1}`}
                      value={row.name}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(event) =>
                        setRows((current) =>
                          current.map((item, i) => (i === index ? { ...item, name: event.target.value } : item))
                        )
                      }
                    />
                    <span className="ww-roster-faction">{FACTION_NAME[row.faction]}</span>
                    <label className="ww-check" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={row.ai}
                        onChange={(event) =>
                          setRows((current) =>
                            current.map((item, i) => (i === index ? { ...item, ai: event.target.checked } : item))
                          )
                        }
                      />
                      AI
                    </label>
                  </div>
                ))}
              </div>

              <div className="ww-setup-footer">
                <SeedInputRow value={seedInput} onChange={setSeedInput} />
                <button type="button" className="ww-go ww-start-cta" disabled={duplicate} onClick={onStartLocal}>
                  Begin Tea Party ({count}P)
                </button>
              </div>
              {duplicate ? <p className="ww-note">Each seat needs its own faction.</p> : null}
            </>
          )}
        </div>
      </div>

      <WonderlandHelpCard
        target={helpTarget}
        game={null}
        onClose={() => setHelpTarget(null)}
        onSelectTarget={setHelpTarget}
        onOpenReference={onOpenReference}
      />
      <ZoomReaderModal item={zoomItem} onClose={() => setZoomItem(null)} />
    </div>
  );
};
