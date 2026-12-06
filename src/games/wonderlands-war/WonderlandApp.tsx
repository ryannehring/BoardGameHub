import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Crown,
  Flame,
  Map,
  Shield,
  Sparkles,
  Swords,
  Users,
  Wifi,
  ZoomIn,
} from 'lucide-react';
import { SeedInputRow } from '../../hub/SeedControls';
import { GameMenu } from '../../hub/GameMenu';
import { resolveGameSeed } from '../../hub/random';
import { useLanRoom } from '../../hub/useLanRoom';
import {
  BOARD_ART,
  FACTION_CARD_ART,
  FACTION_FIG_ART,
  FORGE_CHIP_ART,
  MADNESS_CHIP_ART,
  POISON_CHIP_ART,
  REGION_ART,
  SHIELD_ART,
  STARTING_BATTLE_ART,
  TEA_TABLE_ART,
  WONDER_FIG_ART,
  allyChipArt,
} from './assets';
import {
  ALLY_NAME,
  ALLY_RULE,
  FACTION_COLOR,
  FACTION_NAME,
  FACTION_RULE,
  FORGE_SPACES,
  questById,
  REGION_NAME,
  REGION_ORDER,
  rewardLabel,
  UNLOCKS,
  wonderById,
} from './data';
import {
  actorSeat,
  apply,
  bagCounts,
  breakdown,
  createGame,
  crossesHead,
  forgeChipOptions,
  forgeTracksOpen,
  moveDir,
  promptLine,
  takeAiTurn,
  unitsInRegion,
} from './engine';
import type { Action, FactionId, RegionId, TeaCard, TrackId, WonderState } from './types';
import {
  ChipToken,
  TeaPlateCard,
  WonderCardView,
  ZoomReaderModal,
  factionZoomItem,
  questZoomItem,
  type ZoomItem,
} from './WonderlandVisuals';
import './wonderland.css';

const FACTIONS: FactionId[] = ['alice', 'hatter', 'queen', 'jabberwock', 'cheshire'];

const TRACK_LABEL: Record<TrackId, string> = {
  leader: 'Leader track',
  supporters: 'Supporter track',
  castle: 'Castle track',
};

interface SeatRow {
  name: string;
  faction: FactionId;
  ai: boolean;
}

function freshRows(count: number): SeatRow[] {
  return Array.from({ length: count }, (_, index) => ({
    name: index === 0 ? 'Player 1' : `Bot ${index}`,
    faction: FACTIONS[index] ?? 'alice',
    ai: index > 0,
  }));
}

function spot(index: number, count: number): React.CSSProperties {
  const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
  return {
    left: `${50 + Math.cos(angle) * 41.5}%`,
    top: `${50 + Math.sin(angle) * 39}%`,
  };
}

function phaseLabel(phase: WonderState['phase']): string {
  if (phase === 'tea') return 'Tea Party';
  if (phase === 'venture') return 'Venture';
  if (phase === 'wager') return 'Wagers';
  if (phase === 'battle') return 'Battle';
  if (phase === 'award') return 'Spoils';
  if (phase === 'forge') return 'Forge';
  return 'Final Scores';
}

function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'WW';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export const WonderlandApp: React.FC<{
  initialRoomCode: string | null;
  onBackHome: () => void;
}> = ({ initialRoomCode, onBackHome }) => {
  const [setupMode, setSetupMode] = useState<'local' | 'lan'>(initialRoomCode ? 'lan' : 'local');
  const [count, setCount] = useState(3);
  const [rows, setRows] = useState<SeatRow[]>(() => freshRows(3));
  const [game, setGame] = useState<WonderState | null>(null);
  const [seen, setSeen] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [splitCount, setSplitCount] = useState(1);
  const [forgeId, setForgeId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [seedInput, setSeedInput] = useState('');
  const [zoomItem, setZoomItem] = useState<ZoomItem | null>(null);
  const [openBagSeat, setOpenBagSeat] = useState<number | null>(null);

  // LAN setup controls
  const [lanPlayerName, setLanPlayerName] = useState('Alice Fan');
  const [lanRoomInput, setLanRoomInput] = useState(initialRoomCode || '');
  const [lanAiBots, setLanAiBots] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleLanSync = useCallback((syncedState: WonderState | null) => {
    setGame(syncedState);
  }, []);

  const lan = useLanRoom<WonderState>({
    gameType: 'wonderlands-war',
    initialRoomCode,
    maxPlayers: 5,
    setLocalState: setGame,
    onStateSync: handleLanSync,
  });

  const isLan = Boolean(lan.roomId);
  const myLanSeat = useMemo<number | null>(() => {
    if (!isLan || lan.controlledPlayerId == null) return null;
    const parsed = Number(lan.controlledPlayerId);
    return Number.isFinite(parsed) ? parsed : null;
  }, [isLan, lan.controlledPlayerId]);

  const isLanHost = Boolean(isLan && lan.lobby && lan.lobby.hostClientId === lan.clientId);

  const actor = game ? actorSeat(game) : null;
  const actorPlayer = actor != null ? game?.players[actor] : undefined;

  const canActLocally = useMemo(() => {
    if (!game || game.phase === 'game-over' || actor == null) return false;
    if (actorPlayer?.ai) return false;
    if (!isLan) return true;
    return myLanSeat === actor;
  }, [game, actor, actorPlayer, isLan, myLanSeat]);

  const humanCount = useMemo(
    () => (game ? game.players.filter((p) => !p.ai).length : 0),
    [game]
  );

  // Privacy curtain ONLY in local multi-human hotseat
  const curtain = Boolean(
    game &&
      !isLan &&
      humanCount > 1 &&
      actor != null &&
      !actorPlayer?.ai &&
      seen !== actor &&
      game.phase !== 'game-over'
  );

  // Auto-select visible seat in single-human local games or LAN games
  const viewerSeat = useMemo<number | null>(() => {
    if (!game) return null;
    if (isLan) return myLanSeat;
    if (humanCount === 1) {
      const onlyHuman = game.players.find((p) => !p.ai);
      return onlyHuman ? onlyHuman.id : null;
    }
    return seen;
  }, [game, isLan, myLanSeat, humanCount, seen]);

  useEffect(() => {
    setPicked(null);
    setForgeId(null);
  }, [game?.phase, game?.pending?.kind, game?.active, game?.battle?.region]);

  // AI turn driver (in LAN, only the host drives AI turns so clients never collide)
  useEffect(() => {
    if (!game || game.phase === 'game-over') return;
    if (isLan && !isLanHost) return;
    const seat = actorSeat(game);
    if (seat == null || !game.players[seat]?.ai) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced || game.players.every((player) => player.ai) ? 45 : 320;
    const timer = window.setTimeout(() => {
      const computeAi = (current: WonderState): WonderState => {
        const who = actorSeat(current);
        if (who == null || !current.players[who]?.ai) return current;
        try {
          return takeAiTurn(current);
        } catch (err) {
          const next = structuredClone(current);
          next.log = [err instanceof Error ? err.message : 'The turn failed.', ...next.log].slice(0, 40);
          return next;
        }
      };
      if (isLan) {
        void lan.mutateShared(computeAi);
      } else {
        setGame((current) => (current ? computeAi(current) : current));
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [game, isLan, isLanHost, lan]);

  const act = useCallback(
    (action: Action) => {
      if (!game) return;
      if (isLan && !canActLocally) {
        setNote('Wait for your turn.');
        return;
      }
      try {
        const preview = apply(game, action);
        setNote('');
        if (isLan) {
          void lan.mutateShared((current) => apply(current, action));
        } else {
          setGame(preview);
        }
      } catch (err) {
        setNote(err instanceof Error ? err.message : 'That move is not open.');
      }
    },
    [game, isLan, canActLocally, lan]
  );

  const openReferenceGallery = useCallback((galleryId = 'board') => {
    setZoomItem({
      title: 'Wonderland Reference & Boards',
      subtitle: 'Inspect the main board, Ally Set A, turn guides, and faction boards',
      image: BOARD_ART,
      galleryId,
    });
  }, []);

  function startLocal() {
    setSeen(null);
    setPicked(null);
    setNote('');
    setGame(createGame({ players: rows.slice(0, count), seed: resolveGameSeed(seedInput) }));
  }

  async function handleCreateLan() {
    const code = lanRoomInput.trim() || randomRoomCode();
    await lan.createLobby(code, lanPlayerName.trim() || 'Player 1', { aiBots: 0 });
  }

  async function handleJoinLan() {
    if (!lanRoomInput.trim()) return;
    await lan.joinRoom(lanRoomInput.trim(), lanPlayerName.trim() || 'Player');
  }

  async function handleStartLan() {
    if (!lan.lobby) return;
    const members = lan.lobby.members;
    const taken = new Set<FactionId>();
    const players: SeatRow[] = [];
    const seatOwners: Record<string, string> = {};

    members.forEach((m, idx) => {
      const chosen = m.meta?.faction as FactionId | undefined;
      let faction: FactionId =
        chosen && !taken.has(chosen) ? chosen : FACTIONS.find((f) => !taken.has(f)) ?? 'alice';
      taken.add(faction);
      players.push({ name: m.name || `Player ${idx + 1}`, faction, ai: false });
      seatOwners[String(idx)] = m.clientId;
    });

    const botSlots = Math.min(lanAiBots, Math.max(0, 5 - players.length));
    for (let i = 0; i < botSlots; i++) {
      const faction = FACTIONS.find((f) => !taken.has(f));
      if (!faction) break;
      taken.add(faction);
      players.push({ name: `${FACTION_NAME[faction]} AI`, faction, ai: true });
    }

    if (players.length < 2) {
      setNote('Add at least 1 more player or AI bot to start (2–5 players).');
      return;
    }

    setNote('');
    const initial = createGame({ players, seed: resolveGameSeed(seedInput) });
    await lan.startGame(initial, seatOwners);
  }

  function copyShareLink() {
    if (!lan.roomId) return;
    const url = `${window.location.origin}${window.location.pathname}?game=wonderlands-war&room=${lan.roomId}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  }

  // ==================== LAN LOBBY VIEW ====================
  if (isLan && lan.phase === 'lobby' && lan.lobby && !game) {
    const members = lan.lobby.members;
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
            <button type="button" className="ww-btn ww-btn-sm" onClick={copyShareLink}>
              {copiedLink ? <Check size={14} /> : <Copy size={14} />}
              {copiedLink ? 'Link Copied' : 'Copy Invite Link'}
            </button>
            <button type="button" className="ww-btn ww-btn-sm" onClick={() => openReferenceGallery('board')}>
              <BookOpen size={14} /> Reference
            </button>
            <span className={`ww-conn ${lan.connected ? 'is-ok' : ''}`}>
              <Wifi size={14} /> {lan.clientsCount} online
            </span>
          </div>
        </div>

        <div className="ww-lobby-wrap">
          <section className="ww-card">
            <div className="ww-section-head">
              <h2>Choose Your Faction</h2>
              <p className="ww-sub">Click a portrait to claim a faction, or expand to study its board.</p>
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
                    onClick={() => {
                      if (!taken) void lan.updateMember({ meta: { faction: fid } });
                    }}
                    role="button"
                    tabIndex={taken ? -1 : 0}
                  >
                    <div className="ww-fcard-img">
                      <img src={FACTION_CARD_ART[fid]} alt={FACTION_NAME[fid]} />
                      <button
                        type="button"
                        className="ww-zoom-fab"
                        aria-label={`Inspect ${FACTION_NAME[fid]} board`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setZoomItem(factionZoomItem(fid));
                        }}
                      >
                        <ZoomIn size={13} />
                      </button>
                      {taken ? <span className="ww-fcard-badge">Taken</span> : null}
                      {selected ? <span className="ww-fcard-badge is-you">Yours</span> : null}
                    </div>
                    <div className="ww-fcard-info">
                      <strong>{FACTION_NAME[fid]}</strong>
                      <p>{FACTION_RULE[fid]}</p>
                    </div>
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
                    onClick={() => void handleStartLan()}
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

        <ZoomReaderModal item={zoomItem} onClose={() => setZoomItem(null)} />
      </div>
    );
  }

  // ==================== SETUP / INVITE VIEW ====================
  if (!game) {
    const taken = new Set(rows.slice(0, count).map((row) => row.faction));
    const duplicate = taken.size !== count;

    return (
      <div className="ww">
        <div className="ww-top">
          <button type="button" className="ww-back" onClick={onBackHome}>
            <ArrowLeft size={16} /> Hub
          </button>
          <div className="ww-top-right">
            <button type="button" className="ww-btn ww-btn-sm" onClick={() => openReferenceGallery('board')}>
              <Map size={14} /> Inspect Board &amp; Rules
            </button>
          </div>
        </div>

        <div className="ww-invite">
          <div className="ww-hero-col">
            <p className="ww-kicker">Bag-Building Area Control · 2–5 Players</p>
            <h1>Wonderland&apos;s War</h1>
            <p className="ww-lede">
              Walk the Mad Tea Party table, build your war bag with allies and Wonderlandians, and wage battle across five regions. Highest score after three rounds claims Wonderland.
            </p>

            <div className="ww-hero-board-preview">
              <img src={BOARD_ART} alt="Wonderland's War Main Board" />
              <button
                type="button"
                className="ww-zoom-fab is-labeled"
                onClick={() => openReferenceGallery('board')}
              >
                <ZoomIn size={14} /> Expand Board
              </button>
            </div>

            <div className="ww-hero-factions">
              {FACTIONS.map((fid) => (
                <button
                  key={fid}
                  type="button"
                  className="ww-hero-fchip"
                  style={{ '--fc': FACTION_COLOR[fid] } as React.CSSProperties}
                  onClick={() => setZoomItem(factionZoomItem(fid))}
                  title={`Inspect ${FACTION_NAME[fid]} board`}
                >
                  <img src={FACTION_FIG_ART[fid]} alt={FACTION_NAME[fid]} />
                  <span>{FACTION_NAME[fid]}</span>
                </button>
              ))}
            </div>

            <details className="ww-rules">
              <summary>How this table plays</summary>
              <ul>
                <li>Alice moves counter-clockwise; all other factions move clockwise. Crossing the Head of Table refills empty plates and rolls the Shard Die.</li>
                <li>After four Tea Cards, place your Leader into a region. Tea ends once all leaders are placed.</li>
                <li>Battle draws are push-your-luck: first draw is mandatory, then draw or halt. Drawing 4 Madness pips busts you to 0.</li>
                <li>Forge rings sit on 2, 5, 9, 13, 17, and 21. Uses Ally Set A abilities and full Wonder &amp; Quest scoring.</li>
                <li>With fewer than 5 players, the Meadow of Living Flowers stays quiet.</li>
              </ul>
            </details>
          </div>

          <div className="ww-card ww-setup-panel">
            <div className="ww-mode-tabs">
              <button
                type="button"
                className={setupMode === 'local' ? 'ww-mode-tab is-on' : 'ww-mode-tab'}
                onClick={() => setSetupMode('local')}
              >
                <Users size={15} /> Local Table / vs AI
              </button>
              <button
                type="button"
                className={setupMode === 'lan' ? 'ww-mode-tab is-on' : 'ww-mode-tab'}
                onClick={() => setSetupMode('lan')}
              >
                <Wifi size={15} /> LAN Multiplayer (2–5P)
              </button>
            </div>

            {setupMode === 'local' ? (
              <>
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
                          while (next.length < n) next.push(freshRows(n)[next.length]!);
                          return next;
                        });
                      }}
                    >
                      {n} Players
                    </button>
                  ))}
                </div>

                <div className="ww-seats">
                  {rows.slice(0, count).map((row, index) => (
                    <div
                      className="ww-seat"
                      key={index}
                      style={{ '--fc': FACTION_COLOR[row.faction] } as React.CSSProperties}
                    >
                      <button
                        type="button"
                        className="ww-seat-portrait"
                        title={`Inspect ${FACTION_NAME[row.faction]} board`}
                        onClick={() => setZoomItem(factionZoomItem(row.faction))}
                      >
                        <img src={FACTION_CARD_ART[row.faction]} alt={FACTION_NAME[row.faction]} />
                      </button>
                      <div className="ww-seat-fields">
                        <div className="ww-seat-row-top">
                          <input
                            aria-label={`Name for seat ${index + 1}`}
                            value={row.name}
                            onChange={(event) =>
                              setRows((current) =>
                                current.map((item, i) => (i === index ? { ...item, name: event.target.value } : item))
                              )
                            }
                          />
                          <select
                            aria-label={`Faction for seat ${index + 1}`}
                            value={row.faction}
                            onChange={(event) =>
                              setRows((current) =>
                                current.map((item, i) =>
                                  i === index ? { ...item, faction: event.target.value as FactionId } : item
                                )
                              )
                            }
                          >
                            {FACTIONS.map((faction) => (
                              <option
                                key={faction}
                                value={faction}
                                disabled={faction !== row.faction && taken.has(faction)}
                              >
                                {FACTION_NAME[faction]}
                              </option>
                            ))}
                          </select>
                          <label className="ww-check">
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
                        <small className="ww-seat-rule">{FACTION_RULE[row.faction]}</small>
                      </div>
                    </div>
                  ))}
                </div>

                <SeedInputRow value={seedInput} onChange={setSeedInput} />
                <button type="button" className="ww-go" disabled={duplicate} onClick={startLocal}>
                  Begin Tea Party
                </button>
                {duplicate ? <p className="ww-note">Each seat needs its own faction.</p> : null}
              </>
            ) : (
              <div className="ww-lan-form">
                <p className="ww-sub">
                  Host or join a live 2–5 player room over your local network. Everyone sees their own secret bag and quests on their own screen.
                </p>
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
                <div className="ww-lan-btns">
                  <button type="button" className="ww-go" onClick={() => void handleCreateLan()}>
                    Create LAN Room
                  </button>
                  <button
                    type="button"
                    className="ww-btn"
                    disabled={!lanRoomInput.trim()}
                    onClick={() => void handleJoinLan()}
                  >
                    Join Room
                  </button>
                </div>
                {lan.error ? <p className="ww-note">{lan.error}</p> : null}
              </div>
            )}
          </div>
        </div>

        <ZoomReaderModal item={zoomItem} onClose={() => setZoomItem(null)} />
      </div>
    );
  }

  // ==================== ACTIVE GAME VIEW ====================
  const unclaimedLanSeats = isLan
    ? game.players.filter((p) => !p.ai && !lan.seatOwners[String(p.id)])
    : [];

  return (
    <div className="ww">
      <div className="ww-top">
        <div className="ww-top-title">
          <div className="ww-kicker-row">
            <span className="ww-kicker">
              Round {game.round}/3 · {phaseLabel(game.phase)}
            </span>
            {isLan && myLanSeat != null && game.players[myLanSeat] ? (
              <span
                className="ww-you-badge"
                style={{ borderColor: FACTION_COLOR[game.players[myLanSeat]!.faction] }}
              >
                You: {FACTION_NAME[game.players[myLanSeat]!.faction]}
              </span>
            ) : null}
          </div>
          <h1>{game.phase === 'game-over' ? 'Final Scores' : promptLine(game) || "Wonderland's War"}</h1>
        </div>

        <div className="ww-top-right">
          <div className="ww-pips" aria-label="Rounds">
            {[1, 2, 3].map((round) => (
              <span key={round} className={round <= game.round ? 'ww-pip is-on' : 'ww-pip'} />
            ))}
          </div>
          <GameMenu
            theme="wonderland"
            lan={
              isLan && lan.roomId
                ? {
                    roomId: lan.roomId,
                    connected: lan.connected,
                    clientsCount: lan.clientsCount,
                  }
                : null
            }
            seed={game.seed}
            actions={[
              {
                id: 'reference',
                label: 'Ally & Rules Reference',
                icon: <BookOpen size={15} />,
                onClick: () => openReferenceGallery('ally-a'),
              },
              {
                id: 'board',
                label: 'Expand Full Main Board',
                icon: <ZoomIn size={15} />,
                onClick: () => openReferenceGallery('board'),
              },
            ]}
            onNewGame={() => {
              if (isLan) void lan.leaveRoom();
              setGame(null);
              setSeen(null);
              setPicked(null);
              setNote('');
            }}
            newGameLabel={isLan ? 'Leave room' : 'New game'}
            onBackHome={() => {
              if (isLan) void lan.leaveRoom();
              onBackHome();
            }}
          />
        </div>
      </div>

      {isLan && myLanSeat == null && unclaimedLanSeats.length > 0 ? (
        <div className="ww-claim-banner">
          <span>Spectating LAN game — claim an open seat:</span>
          {unclaimedLanSeats.map((p) => (
            <button
              key={p.id}
              type="button"
              className="ww-btn ww-btn-sm"
              onClick={() => void lan.claimSeat(String(p.id))}
            >
              Claim {p.name} ({FACTION_NAME[p.faction]})
            </button>
          ))}
        </div>
      ) : null}

      <div className="ww-play">
        {game.phase === 'game-over' ? (
          <ScoreSheet
            game={game}
            onAgain={() => {
              if (isLan) void lan.leaveRoom();
              setGame(null);
            }}
          />
        ) : curtain && actorPlayer ? (
          <div className="ww-curtain">
            <img
              src={FACTION_CARD_ART[actorPlayer.faction]}
              alt={FACTION_NAME[actorPlayer.faction]}
              className="ww-curtain-art"
            />
            <p className="ww-kicker">Pass the table to</p>
            <h2 style={{ color: FACTION_COLOR[actorPlayer.faction] }}>{actorPlayer.name}</h2>
            <p className="ww-curtain-sub">
              {FACTION_NAME[actorPlayer.faction]} — {FACTION_RULE[actorPlayer.faction]}
            </p>
            <button type="button" className="ww-go" onClick={() => setSeen(actor)}>
              I&apos;m {actorPlayer.name}
            </button>
          </div>
        ) : (
          <div className="ww-layout">
            <div className="ww-main">
              {game.phase === 'tea' || game.phase === 'venture' ? (
                <TeaTable
                  game={game}
                  picked={picked}
                  locked={!canActLocally}
                  onPick={(index) => {
                    if (!canActLocally) return;
                    if (game.pending?.kind === 'poison') {
                      act({ type: 'poison', plate: index });
                      return;
                    }
                    setPicked(index);
                  }}
                  onZoom={setZoomItem}
                />
              ) : (
                <WarTable game={game} />
              )}

              <RegionStrip
                game={game}
                locked={!canActLocally}
                onRegion={(region) => {
                  if (!canActLocally) return;
                  chooseRegion(game, region, splitCount, act);
                }}
              />

              <Dock
                game={game}
                picked={picked}
                splitCount={splitCount}
                setSplitCount={setSplitCount}
                forgeId={forgeId}
                setForgeId={setForgeId}
                canAct={canActLocally}
                act={act}
                note={note}
                onZoom={setZoomItem}
              />

              {game.market.length > 0 ? (
                <section className="ww-market">
                  <div className="ww-market-head">
                    <span className="ww-kicker">Wonderlandian Market</span>
                    <small>{game.wonderDeck.length} left in deck</small>
                  </div>
                  <div className="ww-market-grid">
                    {game.market.map((cardItem) => (
                      <WonderCardView
                        key={cardItem.id}
                        wonder={cardItem}
                        compact
                        selectable={canActLocally && game.pending?.kind === 'wonder'}
                        onSelect={() => act({ type: 'wonder', id: cardItem.id })}
                        onZoom={setZoomItem}
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </div>

            <aside className="ww-rail">
              {game.players.map((player) => {
                const score = breakdown(game, player.id);
                const counts = bagCounts(player);
                const isTurn = player.id === actor;
                const isSelf = viewerSeat === player.id;
                const canInspectBag = isSelf || (!isLan && humanCount <= 1 && !player.ai);
                const bagOpen = openBagSeat === player.id || (game.phase === 'tea' && isSelf && openBagSeat == null);
                const totalForged =
                  player.tracks.leader.length + player.tracks.supporters.length + player.tracks.castle.length;

                return (
                  <article
                    key={player.id}
                    className={`ww-who ${isTurn ? 'is-turn' : ''}`}
                    style={{ '--fc': FACTION_COLOR[player.faction] } as React.CSSProperties}
                  >
                    <header className="ww-who-head">
                      <button
                        type="button"
                        className="ww-who-avatar"
                        title={`Expand ${FACTION_NAME[player.faction]} board`}
                        onClick={() => setZoomItem(factionZoomItem(player.faction))}
                      >
                        <img src={FACTION_CARD_ART[player.faction]} alt={FACTION_NAME[player.faction]} />
                        <span className="ww-who-avatar-zoom">
                          <ZoomIn size={11} />
                        </span>
                      </button>
                      <div className="ww-who-title">
                        <h2 style={{ color: FACTION_COLOR[player.faction] }}>
                          {player.name}
                          {player.ai ? <span className="ww-tag">AI</span> : null}
                          {isLan && myLanSeat === player.id ? <span className="ww-tag is-you">YOU</span> : null}
                        </h2>
                        <small>{FACTION_NAME[player.faction]}</small>
                      </div>
                      <div className="ww-who-vp" title={`Battles ${score.vp} · Castles ${score.castles * score.castleValue} · Quests ${score.quests} · Shards -${score.shards}`}>
                        <strong>{score.total}</strong>
                        <span>VP</span>
                      </div>
                    </header>

                    <div className="ww-who-stats">
                      <span title="Leader Battle Strength">
                        <Swords size={12} /> Ldr {player.leaderStrength}
                      </span>
                      <span title="Castles placed & VP value each">
                        <Crown size={12} /> {player.castles.length}×{player.castleValue}
                      </span>
                      <span title="Madness Shards (negative VP at end)">
                        <Flame size={12} /> {player.shards}
                      </span>
                      <span title={`Shield: ${player.shield}`}>
                        <img
                          src={SHIELD_ART[player.shield]}
                          alt={`Shield ${player.shield}`}
                          className="ww-inline-shield"
                        />
                        {player.shield === 'ready' ? 'Ready' : 'Used'}
                      </span>
                      <span title="Tea Cups taken this round">Cups {player.teaCards}/4</span>
                      <span title="Forged chips on tracks">Forged {totalForged}</span>
                    </div>

                    {player.unlocks.length > 0 ? (
                      <div className="ww-who-unlocks">
                        {player.unlocks.map((uid) => {
                          const def = UNLOCKS.find((u) => u.id === uid);
                          return (
                            <span key={uid} className="ww-unlock-pill" title={def?.detail}>
                              <Sparkles size={10} /> {def?.name ?? uid}
                            </span>
                          );
                        })}
                      </div>
                    ) : null}

                    <div className="ww-who-bagbar">
                      <span>
                        Bag <b>{counts.total}</b> · Mad <b>{counts.madness}</b>
                        {counts.poison ? <> · Poison <b>{counts.poison}</b></> : null}
                        {player.exhausted.length ? <> · Exh <b>{player.exhausted.length}</b></> : null}
                      </span>
                      {canInspectBag ? (
                        <button
                          type="button"
                          className="ww-link-btn"
                          onClick={() => setOpenBagSeat((cur) => (cur === player.id ? -1 : player.id))}
                        >
                          {bagOpen ? 'Hide bag' : 'View bag'}
                        </button>
                      ) : null}
                    </div>

                    {canInspectBag && bagOpen ? (
                      <div className="ww-bag">
                        {player.bag.map((chip) => (
                          <ChipToken
                            key={chip.id}
                            chip={chip}
                            players={game.players}
                            fallbackFaction={player.faction}
                            size="sm"
                          />
                        ))}
                      </div>
                    ) : null}

                    {player.quests.length > 0 ? (
                      <div className="ww-who-quests">
                        {isSelf ? (
                          player.quests.map((q) => {
                            const def = questById(q.id);
                            if (!def) return null;
                            return (
                              <button
                                key={q.id}
                                type="button"
                                className={`ww-quest-pill ${q.feat ? 'is-done' : ''}`}
                                onClick={() =>
                                  setZoomItem(questZoomItem(def.title, def.feat, def.objective, q.feat))
                                }
                              >
                                <span>
                                  {q.feat ? '✓ ' : ''}
                                  {def.title}
                                </span>
                                <ZoomIn size={11} />
                              </button>
                            );
                          })
                        ) : (
                          <small className="ww-sub">{player.quests.length} secret quest(s)</small>
                        )}
                      </div>
                    ) : null}
                  </article>
                );
              })}
              <p className="ww-rail-foot">
                Click any faction portrait to inspect its official board.
              </p>
            </aside>
          </div>
        )}
      </div>

      <ZoomReaderModal item={zoomItem} onClose={() => setZoomItem(null)} />
    </div>
  );
};

function chooseRegion(game: WonderState, region: RegionId, splitCount: number, act: (action: Action) => void) {
  if (game.closed === region) return;
  const pending = game.pending;
  if (pending?.kind === 'supporters') {
    act({ type: 'supporters', region, count: pending.split ? splitCount : pending.left });
    return;
  }
  if (pending?.kind === 'figure') act({ type: 'figure', region });
  else if (pending?.kind === 'castle') act({ type: 'castle', region });
  else if (game.phase === 'venture' && !pending) act({ type: 'leader', region });
}

function TeaTable({
  game,
  picked,
  locked,
  onPick,
  onZoom,
}: {
  game: WonderState;
  picked: number | null;
  locked: boolean;
  onPick: (index: number) => void;
  onZoom: (item: ZoomItem) => void;
}) {
  const active = game.players[game.active];
  return (
    <div className="ww-table ww-tea-stage">
      <div className="ww-tea-backdrop" aria-hidden="true">
        <img src={TEA_TABLE_ART} alt="" />
        <div className="ww-tea-scrim" />
      </div>

      <div className="ww-head-badge" title="Crossing the Head refills empty cups and rolls the Shard Die">
        <span>Head of Table</span>
      </div>

      <div className="ww-plates">
        {game.plates.map((plate, index) => {
          const crosses =
            !!active &&
            !!plate.card &&
            crossesHead(active.pos, index, moveDir(active.faction), game.plates.length);
          return (
            <TeaPlateCard
              key={index}
              card={plate.card}
              round={game.round}
              poison={plate.poison}
              picked={picked === index}
              crosses={crosses}
              locked={locked || !plate.card}
              style={spot(index, game.plates.length)}
              onPick={() => plate.card && onPick(index)}
              onZoom={onZoom}
            />
          );
        })}
      </div>

      {game.players.map((player, index) => {
        const atHead = player.pos < 0;
        const posStyle = atHead
          ? { left: `${43 + index * 3.5}%`, top: '12%' }
          : spot(player.pos, game.plates.length);
        const offsetX = atHead ? 0 : (index - 2) * 8;
        return (
          <div
            key={player.id}
            className={`ww-standee ${player.id === game.active ? 'is-active' : ''}`}
            style={{
              ...posStyle,
              marginLeft: `${offsetX}px`,
              '--fc': FACTION_COLOR[player.faction],
            } as React.CSSProperties}
            title={`${player.name} (${FACTION_NAME[player.faction]})`}
          >
            <img src={FACTION_FIG_ART[player.faction]} alt={player.name} />
          </div>
        );
      })}
    </div>
  );
}

function WarTable({ game }: { game: WonderState }) {
  const battle = game.battle;
  const region = battle?.region ?? game.token;
  const tile = region ? game.tiles[region] : null;
  const regionBg = region ? REGION_ART[region] : BOARD_ART;

  return (
    <div className="ww-table ww-war-stage">
      <div className="ww-war-bg" aria-hidden="true">
        <img src={regionBg} alt="" />
        <div className="ww-war-scrim" />
      </div>

      <div className="ww-war">
        <div className="ww-war-head">
          <div>
            <p className="ww-kicker">
              {battle ? `Battle in ${REGION_NAME[battle.region]}` : 'Preparing Next Battle'}
            </p>
            <h2 className="ww-region-name">{region ? REGION_NAME[region] : 'War Phase'}</h2>
          </div>
          {tile ? (
            <div className="ww-tile-badge" title="Region VP by Round (I / II / III)">
              {tile.map((value, index) => (
                <span key={index} className={index === game.round - 1 ? 'is-now' : ''}>
                  <small>{index === 0 ? 'I' : index === 1 ? 'II' : 'III'}</small>
                  <b>{value}</b>
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {battle ? (
          <>
            <div className="ww-track" aria-label="Battle track">
              {Array.from({ length: 26 }, (_, strength) => {
                const here = battle.participants.filter((seat) => (battle.strength[seat] ?? 0) === strength);
                const isForge = FORGE_SPACES.includes(strength);
                return (
                  <div key={strength} className={isForge ? 'ww-cell is-forge' : 'ww-cell'}>
                    <span className="ww-cell-num">{strength}</span>
                    {isForge ? <span className="ww-forge-dot" title="Forge space">⚒</span> : null}
                    <span className="ww-dots">
                      {here.map((seat) => {
                        const f = game.players[seat]?.faction ?? 'alice';
                        return (
                          <img
                            key={seat}
                            src={FACTION_FIG_ART[f]}
                            alt={game.players[seat]?.name ?? ''}
                            className="ww-track-fig"
                            style={{ borderColor: FACTION_COLOR[f] }}
                            title={`${game.players[seat]?.name}: ${strength}`}
                          />
                        );
                      })}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="ww-fighters">
              {battle.participants.map((seat) => {
                const player = game.players[seat];
                if (!player) return null;
                const busted = battle.busted.includes(seat);
                const halted = battle.halted.includes(seat);
                const status = busted ? 'BUST' : halted ? 'HALTED' : 'DRAWING';
                return (
                  <div
                    key={seat}
                    className={`ww-fighter ${busted ? 'is-bust' : halted ? 'is-halt' : ''}`}
                    style={{ '--fc': FACTION_COLOR[player.faction] } as React.CSSProperties}
                  >
                    <div className="ww-fighter-id">
                      <img src={FACTION_FIG_ART[player.faction]} alt={player.name} className="ww-fighter-fig" />
                      <div>
                        <strong style={{ color: FACTION_COLOR[player.faction] }}>{player.name}</strong>
                        <span className={`ww-status-pill is-${status.toLowerCase()}`}>{status}</span>
                      </div>
                    </div>

                    <div className="ww-fighter-str">
                      <b>{battle.strength[seat] ?? 0}</b>
                      <small>STR</small>
                    </div>

                    <div className="ww-fighter-meta">
                      <span className="ww-mad-meter" title="Madness Track (4 = Bust)">
                        <img src={MADNESS_CHIP_ART[1]} alt="Madness" />
                        {player.madnessTrack.length}/4
                      </span>
                      <span className="ww-shield-pill" title={`Shield ${player.shield}`}>
                        <img src={SHIELD_ART[player.shield]} alt={player.shield} />
                      </span>
                    </div>

                    <div className="ww-fighter-chips">
                      {player.active.length === 0 ? (
                        <span className="ww-sub">No active chips drawn yet</span>
                      ) : (
                        player.active.map((chip) => (
                          <ChipToken
                            key={chip.id}
                            chip={chip}
                            players={game.players}
                            fallbackFaction={player.faction}
                            size="md"
                          />
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

function RegionStrip({
  game,
  locked,
  onRegion,
}: {
  game: WonderState;
  locked: boolean;
  onRegion: (region: RegionId) => void;
}) {
  const choosing =
    game.pending?.kind === 'supporters' ||
    game.pending?.kind === 'figure' ||
    game.pending?.kind === 'castle' ||
    (game.phase === 'venture' && !game.pending);

  return (
    <div className="ww-regions">
      {REGION_ORDER.map((region) => {
        const quiet = game.closed === region;
        const tile = game.tiles[region];
        const castleSeat = game.pending?.kind === 'castle' ? game.pending.seat : null;
        const castleBlocked =
          castleSeat != null &&
          (game.players[castleSeat]?.castles.includes(region) ||
            (game.players[castleSeat]?.castles.length ?? 0) >= 5);
        const isCurrent = game.battle?.region === region || game.token === region;
        const clickable = choosing && !quiet && !castleBlocked && !locked;

        return (
          <button
            key={region}
            type="button"
            className={[
              'ww-region',
              quiet ? 'is-quiet' : '',
              isCurrent ? 'is-now' : '',
              clickable ? 'is-target' : '',
            ].join(' ')}
            disabled={!clickable}
            onClick={() => onRegion(region)}
          >
            <div className="ww-region-art">
              <img src={REGION_ART[region]} alt={REGION_NAME[region]} loading="lazy" />
              <div className="ww-region-scrim" />
              {game.token === region ? (
                <img
                  src={STARTING_BATTLE_ART}
                  alt="Starting Battle"
                  className="ww-start-sword"
                  title="Starting Battle Region"
                />
              ) : null}
              {tile && !quiet ? (
                <span className="ww-region-vp" title="VP for Rounds I / II / III">
                  {tile.map((v, i) => (
                    <b key={i} className={i === game.round - 1 ? 'is-cur' : ''}>
                      {v}
                    </b>
                  ))}
                </span>
              ) : null}
            </div>

            <div className="ww-region-body">
              <strong>{REGION_NAME[region]}</strong>
              {quiet ? (
                <span className="ww-region-quiet">Quiet (&lt;5P)</span>
              ) : (
                <div className="ww-region-presence">
                  {game.players.map((player) => {
                    const units = unitsInRegion(player, region);
                    const castle = player.castles.includes(region);
                    const hasLeader = player.leaderRegion === region;
                    const wondersHere = player.wonders.filter((w) => w.region === region);
                    if (!units && !castle && !hasLeader && wondersHere.length === 0) return null;
                    return (
                      <span
                        key={player.id}
                        className="ww-presence-pill"
                        style={{ borderColor: FACTION_COLOR[player.faction] }}
                        title={`${player.name}: ${units} total units${hasLeader ? ', Leader' : ''}${castle ? ', Castle' : ''}`}
                      >
                        {hasLeader ? (
                          <img src={FACTION_FIG_ART[player.faction]} alt="Leader" className="ww-p-fig" />
                        ) : (
                          <i className="ww-p-dot" style={{ background: FACTION_COLOR[player.faction] }} />
                        )}
                        <span>{units}</span>
                        {castle ? <Crown size={10} className="ww-p-castle" /> : null}
                        {wondersHere.map((w) => (
                          <img
                            key={w.id}
                            src={WONDER_FIG_ART[w.id]}
                            alt={w.id}
                            className="ww-p-fig"
                            title={wonderById(w.id)?.name}
                          />
                        ))}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}

function Dock({
  game,
  picked,
  splitCount,
  setSplitCount,
  forgeId,
  setForgeId,
  canAct,
  act,
  note,
  onZoom,
}: {
  game: WonderState;
  picked: number | null;
  splitCount: number;
  setSplitCount: (n: number) => void;
  forgeId: string | null;
  setForgeId: (id: string | null) => void;
  canAct: boolean;
  act: (action: Action) => void;
  note: string;
  onZoom: (item: ZoomItem) => void;
}) {
  const pending = game.pending;
  const card = picked != null ? game.plates[picked]?.card : null;
  const active = game.players[game.active];
  const actor = actorSeat(game);
  const actorPlayer = actor != null ? game.players[actor] : undefined;
  const aiTurn = Boolean(actorPlayer?.ai);
  const [armRefill, setArmRefill] = useState(false);

  return (
    <div className="ww-dock">
      <div className="ww-dock-top">
        <p className="ww-dock-prompt">{promptLine(game)}</p>
        {note ? <p className="ww-note">{note}</p> : null}
      </div>

      <div className="ww-actions">
        {aiTurn ? (
          <span className="ww-wait-pill">
            {actorPlayer ? `${actorPlayer.name} (AI) is thinking…` : 'AI is choosing…'}
          </span>
        ) : !canAct ? (
          <span className="ww-wait-pill">
            Waiting for {actorPlayer?.name ?? 'other player'}…
          </span>
        ) : (
          <>
            {pending?.kind === 'supporters' && pending.split ? (
              <label className="ww-step">
                Place
                <input
                  type="number"
                  min={1}
                  max={pending.left}
                  value={Math.min(splitCount, pending.left)}
                  onChange={(event) => setSplitCount(Number(event.target.value) || 1)}
                />
                of {pending.left}
              </label>
            ) : null}

            {pending?.kind === 'unlock'
              ? UNLOCKS.filter((unlock) => !game.players[pending.seat]?.unlocks.includes(unlock.id)).map((unlock) => (
                  <button
                    key={unlock.id}
                    type="button"
                    className="ww-btn ww-btn-rich"
                    onClick={() => act({ type: 'unlock', id: unlock.id })}
                  >
                    <Sparkles size={14} />
                    <span>
                      <b>{unlock.name}</b>
                      <small>{unlock.detail}</small>
                    </span>
                  </button>
                ))
              : null}

            {pending?.kind === 'wonder'
              ? game.market.map((cardItem) => (
                  <WonderCardView
                    key={cardItem.id}
                    wonder={cardItem}
                    selectable
                    onSelect={() => act({ type: 'wonder', id: cardItem.id })}
                    onZoom={onZoom}
                  />
                ))
              : null}

            {pending?.kind === 'quest'
              ? pending.options.map((id) => {
                  const q = questById(id);
                  if (!q) return null;
                  return (
                    <div key={id} className="ww-quest-choice">
                      <button
                        type="button"
                        className="ww-btn ww-btn-rich"
                        onClick={() => act({ type: 'quest', id })}
                      >
                        <span>
                          <b>{q.title}</b>
                          <small>Feat: {q.feat}</small>
                          <small>Goal: {q.objective}</small>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="ww-zoom-fab is-inline"
                        onClick={() => onZoom(questZoomItem(q.title, q.feat, q.objective, false))}
                        aria-label={`Inspect ${q.title}`}
                      >
                        <ZoomIn size={13} />
                      </button>
                    </div>
                  );
                })
              : null}

            {pending?.kind === 'ally'
              ? pending.options.map((ally) => (
                  <button
                    key={ally}
                    type="button"
                    className="ww-btn ww-btn-chip"
                    onClick={() => act({ type: 'ally', ally })}
                    title={ALLY_RULE[ally]}
                  >
                    <img src={allyChipArt(ally, pending.tier)} alt={ALLY_NAME[ally]} className="ww-btn-tok" />
                    <span>
                      <b>
                        {pending.tier} {ALLY_NAME[ally]}
                      </b>
                      <small>{ALLY_RULE[ally]}</small>
                    </span>
                  </button>
                ))
              : null}

            {pending?.kind === 'cheshire' ? (
              <>
                {game.players
                  .filter((player) => player.id !== pending.seat)
                  .map((player) => (
                    <button
                      key={player.id}
                      type="button"
                      className="ww-btn"
                      onClick={() => act({ type: 'cheshire', target: player.id })}
                    >
                      Hand 1 shard to {player.name}
                    </button>
                  ))}
                <button
                  type="button"
                  className="ww-btn"
                  onClick={() => act({ type: 'cheshire', target: null })}
                >
                  Keep the shards
                </button>
              </>
            ) : null}

            {pending?.kind === 'shield' ? (
              <>
                <button
                  type="button"
                  className="ww-btn ww-btn-chip"
                  onClick={() => act({ type: 'shield', use: true })}
                >
                  <img src={SHIELD_ART.ready} alt="Shield" className="ww-btn-tok" />
                  <span>Spend Shield (block Madness)</span>
                </button>
                <button
                  type="button"
                  className="ww-btn"
                  onClick={() => act({ type: 'shield', use: false })}
                >
                  Take the hit
                </button>
              </>
            ) : null}

            {pending?.kind === 'soldier' ? (
              <>
                <button
                  type="button"
                  className="ww-btn"
                  onClick={() => act({ type: 'soldier', mode: 'double' })}
                >
                  Double the Card Soldier
                </button>
                <button
                  type="button"
                  className="ww-btn"
                  disabled={!game.players[pending.seat]?.exhausted.length}
                  onClick={() => act({ type: 'soldier', mode: 'return' })}
                >
                  Return an exhausted chip to bag
                </button>
              </>
            ) : null}

            {pending?.kind === 'award'
              ? pending.options.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    className="ww-btn is-accent"
                    onClick={() => act({ type: 'award', choice })}
                  >
                    {choice === 'vp' ? 'Claim Region VP' : 'Build a Castle'}
                  </button>
                ))
              : null}

            {pending?.kind === 'forge' ? (
              <div className="ww-forge-box">
                <div className="ww-forge-chips">
                  <span className="ww-kicker">1. Pick chip to forge:</span>
                  {forgeChipOptions(game).map((chip) => (
                    <ChipToken
                      key={chip.id}
                      chip={chip}
                      players={game.players}
                      fallbackFaction={game.players[pending.seat]?.faction}
                      size="md"
                      selected={forgeId === chip.id}
                      onClick={() => setForgeId(chip.id)}
                    />
                  ))}
                </div>
                <div className="ww-forge-tracks">
                  <span className="ww-kicker">2. Place on track:</span>
                  {forgeTracksOpen(game, pending.seat).map((track) => (
                    <button
                      key={track}
                      type="button"
                      className="ww-btn"
                      disabled={!forgeId}
                      onClick={() => forgeId && act({ type: 'forge', chipId: forgeId, track })}
                    >
                      <img src={FORGE_CHIP_ART} alt="" className="ww-mini-tok" /> {TRACK_LABEL[track]}
                    </button>
                  ))}
                  {!game.players[pending.seat]?.starUsed ? (
                    <button
                      type="button"
                      className="ww-btn"
                      disabled={!forgeId}
                      onClick={() => forgeId && act({ type: 'forge', chipId: forgeId, track: 'star' })}
                    >
                      ★ Star Slot (+4 VP)
                    </button>
                  ) : null}
                  <button type="button" className="ww-btn" onClick={() => act({ type: 'forge-skip' })}>
                    Skip Forge
                  </button>
                </div>
              </div>
            ) : null}

            {game.phase === 'wager' && game.battle
              ? game.battle.participants.map((seat) => {
                  const p = game.players[seat];
                  if (!p) return null;
                  return (
                    <button
                      key={seat}
                      type="button"
                      className="ww-btn ww-btn-chip"
                      onClick={() => act({ type: 'wager', pick: seat })}
                    >
                      <img src={FACTION_FIG_ART[p.faction]} alt={p.name} className="ww-btn-tok" />
                      <span>
                        Wager on <b>{p.name}</b> ({game.battle?.strength[seat] ?? 0} STR)
                      </span>
                    </button>
                  );
                })
              : null}

            {game.phase === 'battle' && !pending ? (
              <>
                <button type="button" className="ww-go ww-battle-btn" onClick={() => act({ type: 'draw' })}>
                  Draw Chip from Bag
                </button>
                <button type="button" className="ww-btn ww-battle-btn" onClick={() => act({ type: 'halt' })}>
                  <Shield size={14} /> Halt Drawing
                </button>
              </>
            ) : null}

            {game.phase === 'tea' && !pending && card && picked != null && active ? (
              <TeaConfirm
                card={card}
                hatter={active.faction === 'hatter' && !active.hatterRefilled}
                refill={armRefill}
                setRefill={setArmRefill}
                onTake={(action) => act({ ...action, plate: picked })}
              />
            ) : null}

            {game.phase === 'venture' && !pending ? (
              <span className="ww-hint-pill">Click any highlighted region below to deploy your Leader.</span>
            ) : null}
            {pending?.kind === 'poison' ? (
              <span className="ww-hint-pill">
                <img src={POISON_CHIP_ART} alt="" className="ww-mini-tok" /> Click a cup on the tea table to poison it.
              </span>
            ) : null}
            {(pending?.kind === 'supporters' || pending?.kind === 'figure' || pending?.kind === 'castle') && (
              <span className="ww-hint-pill">Click any highlighted region below to place.</span>
            )}
          </>
        )}
      </div>

      {picked != null && card ? (
        <div className="ww-selected-cup">
          <strong>{card.label}:</strong> {describe(card)}
        </div>
      ) : null}
      {pending?.kind === 'figure' ? (
        <div className="ww-selected-cup">
          <strong>{wonderById(pending.wonderId)?.name}:</strong> {wonderById(pending.wonderId)?.blurb}
        </div>
      ) : null}

      <div className="ww-log">
        {game.log.slice(0, 6).map((line, index) => (
          <span key={`${index}-${line}`}>{line}</span>
        ))}
      </div>
    </div>
  );
}

function describe(card: TeaCard): string {
  const parts = card.fixed.map(rewardLabel);
  if (card.choice) {
    parts.push(
      `Or choose: ${card.choice[0].map(rewardLabel).join(', ')} / ${card.choice[1].map(rewardLabel).join(', ')}`
    );
  }
  if (card.corrupt) parts.push(`Shards also grant ${card.corrupt.map(rewardLabel).join(', ')}`);
  return parts.join('. ');
}

function TeaConfirm({
  card,
  hatter,
  refill,
  setRefill,
  onTake,
}: {
  card: TeaCard;
  hatter: boolean;
  refill: boolean;
  setRefill: (value: boolean) => void;
  onTake: (action: Extract<Action, { type: 'take' | 'hatter' }>) => void;
}) {
  const halves: Array<0 | 1 | undefined> = card.choice ? [0, 1] : [undefined];
  const corrupts: Array<boolean | undefined> = card.corrupt ? [true, false] : [undefined];
  return (
    <>
      {hatter ? (
        <label className="ww-check">
          <input type="checkbox" checked={refill} onChange={(event) => setRefill(event.target.checked)} />
          Hatter Power: Refill empty cups &amp; take without moving
        </label>
      ) : null}
      {halves.flatMap((half) =>
        corrupts.map((corrupt) => {
          const label = [
            half == null ? 'Take This Cup' : half === 0 ? 'Take First Choice' : 'Take Second Choice',
            corrupt == null ? '' : corrupt ? '+ Roll Shards (Bonus)' : '(No Shards)',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <button
              key={`${half ?? 'x'}-${String(corrupt)}`}
              type="button"
              className="ww-go ww-battle-btn"
              onClick={() => onTake({ type: refill && hatter ? 'hatter' : 'take', plate: 0, half, corrupt })}
            >
              {label}
            </button>
          );
        })
      )}
    </>
  );
}

function ScoreSheet({ game, onAgain }: { game: WonderState; onAgain: () => void }) {
  return (
    <div className="ww-score ww-card">
      <h2>Final Scores — Ruler of Wonderland</h2>
      <div className="ww-score-rows">
        {game.ranking.map((row, index) => {
          const player = game.players[row.seat];
          const score = breakdown(game, row.seat);
          if (!player) return null;
          return (
            <article key={row.seat} className={index === 0 ? 'is-winner' : ''}>
              <div className="ww-score-who">
                <img src={FACTION_CARD_ART[player.faction]} alt={FACTION_NAME[player.faction]} />
                <div>
                  <strong>
                    #{index + 1} {player.name}
                  </strong>
                  <small>{FACTION_NAME[player.faction]}</small>
                </div>
              </div>
              <span>{score.vp} battles</span>
              <span>
                {score.castles} × {score.castleValue} castles
              </span>
              <span>{score.quests} quests</span>
              <span className="is-neg">−{score.shards} shards</span>
              <b className="ww-score-total">{score.total} VP</b>
            </article>
          );
        })}
      </div>
      <button type="button" className="ww-go" onClick={onAgain}>
        Play Again
      </button>
    </div>
  );
}
