import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Eye,
  EyeOff,
  Sparkles,
  Users,
  Wifi,
  X,
  ZoomIn,
} from 'lucide-react';
import { SeedBadge, SeedInputRow } from '../../hub/SeedControls';
import { resolveGameSeed } from '../../hub/random';
import { useLanRoom } from '../../hub/useLanRoom';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import { takeAiTurn } from './ai';
import {
  AID_TIES_ART,
  AID_TOWERS_ART,
  BOARD_ART,
  CLAN_META,
  CLANS,
  IRELAND_MISSION_BACK,
  SCOTLAND_MISSION_BACK,
  airshipArt,
  clanBoardArt,
  missionArt,
  tileArt,
  towerBonusArt,
} from './assets';
import { TOWER_BONUS_META, applyAction, createGame, legalHexesForTile, promptLine } from './engine';
import { MAPS, mapById } from './maps';
import {
  evaluateIrelandMission,
  evaluateScotlandMission,
  irelandMissionById,
  scotlandMissionById,
  tileLabel,
} from './missions';
import { REBIRTH_DELUXE_ASSETS } from './rebirthCutoutAssets';
import type { ClanId, MapId, RebirthAction, RebirthState, TileKind } from './types';
import './rebirth.css';

interface SeatConfig {
  name: string;
  clan: ClanId;
  ai: boolean;
}

interface ZoomModalData {
  title: string;
  subtitle?: string;
  image: string;
  gallery?: { id: string; label: string; image: string }[];
}

function defaultSeats(count: number): SeatConfig[] {
  return Array.from({ length: count }, (_, idx) => ({
    name: idx === 0 ? 'Clan Leader 1' : `Clan AI ${idx}`,
    clan: CLANS[idx] ?? 'orange',
    ai: idx > 0,
  }));
}

function randomRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'RB';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

const REBIRTH_SETUP_WAVES: readonly SetupWave[] = [
  {
    id: 'board',
    label: 'Unfurling the Scotland / Ireland Hex Map…',
    delayMs: 0,
  },
  {
    id: 'landmarks',
    label: 'Placing Cathedrals, Castles & Public Missions…',
    delayMs: 420,
  },
  {
    id: 'clans',
    label: 'Preparing Clan Scoreboard & Tile Supply…',
    delayMs: 960,
  },
  {
    id: 'tile',
    label: 'Drawing Opening Clan Tile…',
    delayMs: 1520,
  },
];

export const RebirthApp: React.FC<{
  initialRoomCode: string | null;
  onBackHome: () => void;
}> = ({ initialRoomCode, onBackHome }) => {
  const [setupMode, setSetupMode] = useState<'local' | 'lan'>(initialRoomCode ? 'lan' : 'local');
  const [mapId, setMapId] = useState<MapId>('scotland');
  const [playerCount, setPlayerCount] = useState(2);
  const [seats, setSeats] = useState<SeatConfig[]>(() => defaultSeats(2));
  const [seedInput, setSeedInput] = useState('');

  // Active game state
  const [game, setGame] = useState<RebirthState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [selectedHandIdx, setSelectedHandIdx] = useState(0);
  const [showReserve, setShowReserve] = useState(false);
  const [seenSeat, setSeenSeat] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [zoom, setZoom] = useState<ZoomModalData | null>(null);
  const [zoomTab, setZoomTab] = useState<string | null>(null);

  // LAN setup controls
  const [lanName, setLanName] = useState('Highlander');
  const [lanRoomInput, setLanRoomInput] = useState(initialRoomCode || '');
  const [lanAiBots, setLanAiBots] = useState(0);
  const [copiedLink, setCopiedLink] = useState(false);

  const onLanSync = useCallback((synced: RebirthState | null) => {
    setGame(synced);
  }, []);

  const lan = useLanRoom<RebirthState>({
    gameType: 'rebirth',
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setGame,
    onStateSync: onLanSync,
  });

  const isLan = Boolean(lan.roomId);

  // Staged tabletop setup waves: Hex Map -> Landmarks & Missions -> Clans & Supply -> Opening Tile
  const setupAnim = useSetupChoreography({
    matchKey: game ? `${game.seed ?? game.rngSeed}-${setupRunSeq}` : null,
    waves: REBIRTH_SETUP_WAVES,
    enabled: Boolean(
      game && game.phase !== 'game-over' && game.lastPlacedHex === null && game.log.length <= 1
    ),
    settleDurationMs: 560,
  });

  // Escape / Space skips setup choreography (unless typing in a form field)
  useEffect(() => {
    if (!setupAnim.isAnimating) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== ' ') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setupAnim.skip();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setupAnim.isAnimating, setupAnim.skip]);

  const isLanHost = Boolean(isLan && lan.lobby && lan.lobby.hostClientId === lan.clientId);
  const myLanSeat = useMemo<number | null>(() => {
    if (!isLan || lan.controlledPlayerId == null) return null;
    const n = Number(lan.controlledPlayerId);
    return Number.isFinite(n) ? n : null;
  }, [isLan, lan.controlledPlayerId]);

  const activeSeat = game ? game.activePlayer : 0;
  const activePlayer = game ? game.players[activeSeat] : undefined;

  const canActLocally = useMemo(() => {
    if (!game || game.phase === 'game-over' || !activePlayer || setupAnim.isAnimating) return false;
    if (activePlayer.ai) return false;
    if (!isLan) return true;
    return myLanSeat === activeSeat;
  }, [game, activePlayer, isLan, myLanSeat, activeSeat, setupAnim.isAnimating]);

  const humanCount = useMemo(
    () => (game ? game.players.filter((p) => !p.ai).length : 0),
    [game]
  );

  // Privacy pass curtain ONLY in local multi-human hotseat
  const showCurtain = Boolean(
    game &&
      !isLan &&
      humanCount > 1 &&
      activePlayer &&
      !activePlayer.ai &&
      seenSeat !== activeSeat &&
      game.phase !== 'game-over'
  );

  const viewerSeat = useMemo<number>(() => {
    if (!game) return 0;
    if (isLan && myLanSeat != null) return myLanSeat;
    if (humanCount === 1) {
      const h = game.players.find((p) => !p.ai);
      return h ? h.id : 0;
    }
    return seenSeat ?? activeSeat;
  }, [game, isLan, myLanSeat, humanCount, seenSeat, activeSeat]);

  // Reset selected hand index when active player or hand changes
  useEffect(() => {
    setSelectedHandIdx(0);
    setShowReserve(false);
  }, [game?.activePlayer, game?.phase, game?.players[activeSeat]?.hand.length]);

  // Close zoom modal on Escape
  useEffect(() => {
    if (!zoom) return;
    setZoomTab(zoom.gallery?.[0]?.id ?? null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoom(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoom]);

  // AI turn driver (host-only in LAN; pauses during setup waves)
  useEffect(() => {
    if (!game || game.phase === 'game-over' || setupAnim.isAnimating) return;
    if (isLan && !isLanHost) return;
    const p = game.players[game.activePlayer];
    if (!p?.ai) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced || game.players.every((x) => x.ai) ? 45 : 360;
    const timer = window.setTimeout(() => {
      const step = (cur: RebirthState): RebirthState => {
        const who = cur.players[cur.activePlayer];
        if (!who?.ai || cur.phase === 'game-over') return cur;
        try {
          return takeAiTurn(cur);
        } catch (err) {
          const next = structuredClone(cur);
          next.log = [err instanceof Error ? err.message : 'AI move failed.', ...next.log].slice(0, 60);
          return next;
        }
      };
      if (isLan) void lan.mutateShared(step);
      else setGame((cur) => (cur ? step(cur) : cur));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [game, isLan, isLanHost, lan, setupAnim.isAnimating]);

  const dispatch = useCallback(
    (action: RebirthAction) => {
      if (!game) return;
      if (isLan && !canActLocally) {
        setNote('Wait for your turn.');
        return;
      }
      try {
        const next = applyAction(game, action);
        setNote('');
        if (isLan) void lan.mutateShared((cur) => applyAction(cur, action));
        else setGame(next);
      } catch (err) {
        setNote(err instanceof Error ? err.message : 'Invalid placement.');
      }
    },
    [game, isLan, canActLocally, lan]
  );

  // Active tile being placed & its legal hexes
  const activeTileKind: TileKind | null = useMemo(() => {
    if (!game || !activePlayer || game.phase === 'game-over' || game.phase === 'pick-double-mission') {
      return null;
    }
    if (game.phase === 'place-bonus-tile') return game.bonusTileInHand;
    return activePlayer.hand[selectedHandIdx] ?? activePlayer.hand[0] ?? null;
  }, [game, activePlayer, selectedHandIdx]);

  const legalHexSet = useMemo<Set<string>>(() => {
    if (!game || !canActLocally || !activeTileKind) return new Set();
    return new Set(legalHexesForTile(game, activeTileKind));
  }, [game, canActLocally, activeTileKind]);

  function openAidGallery(curMap: MapId) {
    setZoom({
      title: 'Rebirth Reference & Boards',
      image: AID_TIES_ART,
      gallery: [
        { id: 'ties', label: 'Resolving Ties Aid', image: AID_TIES_ART },
        { id: 'towers', label: 'Ireland Tower Tiles Aid', image: AID_TOWERS_ART },
        { id: 'board', label: `${curMap === 'scotland' ? 'Scotland' : 'Ireland'} Full Board`, image: BOARD_ART[curMap] },
      ],
    });
  }

  function startLocal() {
    setSetupRunSeq((n) => n + 1);
    setSeenSeat(null);
    setNote('');
    setGame(
      createGame({
        players: seats.slice(0, playerCount),
        mapId,
        seed: resolveGameSeed(seedInput),
      })
    );
  }

  async function handleCreateLan() {
    const code = lanRoomInput.trim() || randomRoomCode();
    await lan.createLobby(code, lanName.trim() || 'Highlander', { mapId });
  }

  async function handleJoinLan() {
    if (!lanRoomInput.trim()) return;
    await lan.joinRoom(lanRoomInput.trim(), lanName.trim() || 'Clan Leader');
  }

  async function handleStartLan() {
    if (!lan.lobby) return;
    const members = lan.lobby.members;
    const taken = new Set<ClanId>();
    const players: SeatConfig[] = [];
    const owners: Record<string, string> = {};

    members.forEach((m, idx) => {
      const chosen = m.meta?.clan as ClanId | undefined;
      const clan = chosen && !taken.has(chosen) ? chosen : CLANS.find((c) => !taken.has(c)) ?? 'orange';
      taken.add(clan);
      players.push({ name: m.name || `Clan ${idx + 1}`, clan, ai: false });
      owners[String(idx)] = m.clientId;
    });

    const bots = Math.min(lanAiBots, Math.max(0, 4 - players.length));
    for (let i = 0; i < bots; i++) {
      const clan = CLANS.find((c) => !taken.has(c));
      if (!clan) break;
      taken.add(clan);
      players.push({ name: `${CLAN_META[clan].name} AI`, clan, ai: true });
    }
    if (players.length < 2) {
      setNote('Rebirth requires 2–4 players (add a friend or an AI clan).');
      return;
    }

    const chosenMap = (lan.lobby.settings?.mapId as MapId | undefined) ?? mapId;
    const initial = createGame({ players, mapId: chosenMap, seed: resolveGameSeed(seedInput) });
    setSetupRunSeq((n) => n + 1);
    await lan.startGame(initial, owners);
  }

  function copyInviteLink() {
    if (!lan.roomId) return;
    const url = `${window.location.origin}${window.location.pathname}?game=rebirth&room=${lan.roomId}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
  }

  // ==================== LAN LOBBY VIEW ====================
  if (isLan && lan.phase === 'lobby' && lan.lobby && !game) {
    const members = lan.lobby.members;
    const me = members.find((m) => m.clientId === lan.clientId);
    const myClan = (me?.meta?.clan as ClanId | undefined) ?? null;
    const takenByOthers = new Set<ClanId>(
      members
        .filter((m) => m.clientId !== lan.clientId)
        .map((m) => m.meta?.clan as ClanId | undefined)
        .filter((c): c is ClanId => Boolean(c))
    );
    const maxBots = Math.max(0, 4 - members.length);
    const effBots = Math.min(lanAiBots, maxBots);
    const totalSeats = members.length + effBots;
    const lobbyMap = (lan.lobby.settings?.mapId as MapId | undefined) ?? mapId;
    const allReady = members.every((m) => m.ready);

    return (
      <div
        className="rb"
        style={{ '--rb-tabletop-bg': `url(${REBIRTH_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
      >
        <header className="rb-top">
          <button
            type="button"
            className="rb-back"
            onClick={() => {
              void lan.leaveRoom();
              onBackHome();
            }}
          >
            <ArrowLeft size={16} /> Hub
          </button>
          <div className="rb-top-title">
            <span className="rb-kicker">Rebirth · LAN Clan Hall</span>
            <h1>Room {lan.roomId}</h1>
          </div>
          <div className="rb-top-right">
            <button type="button" className="rb-btn rb-btn-sm" onClick={copyInviteLink}>
              {copiedLink ? <Check size={14} /> : <Copy size={14} />}
              {copiedLink ? 'Copied Link' : 'Copy Invite Link'}
            </button>
            <span className={`rb-conn ${lan.connected ? 'is-ok' : ''}`}>
              <Wifi size={13} /> {lan.clientsCount} online
            </span>
          </div>
        </header>

        <div className="rb-lobby-grid">
          <section className="rb-card">
            <h2>Choose Your Clan</h2>
            <div className="rb-clan-grid">
              {CLANS.map((cid) => {
                const taken = takenByOthers.has(cid);
                const selected = myClan === cid;
                return (
                  <div
                    key={cid}
                    className={`rb-ccard ${selected ? 'is-selected' : ''} ${taken ? 'is-taken' : ''}`}
                    style={{ '--cc': CLAN_META[cid].color } as React.CSSProperties}
                    onClick={() => !taken && void lan.updateMember({ meta: { clan: cid } })}
                    role="button"
                    tabIndex={taken ? -1 : 0}
                  >
                    <img src={clanBoardArt(cid)} alt={CLAN_META[cid].name} className="rb-ccard-castle" />
                    <div className="rb-ccard-foot">
                      <img src={tileArt(cid, 'back')} alt="" className="rb-ccard-tok" />
                      <div>
                        <strong>{CLAN_META[cid].name}</strong>
                        <small>{CLAN_META[cid].shape} wooden tiles</small>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <aside className="rb-card rb-lobby-side">
            <h3>Clans Gathered ({totalSeats}/4)</h3>
            <div className="rb-member-list">
              {members.map((m) => {
                const c = m.meta?.clan as ClanId | undefined;
                return (
                  <div key={m.clientId} className="rb-member-row">
                    <div>
                      <strong>
                        {m.name} {m.clientId === lan.lobby?.hostClientId ? '👑' : ''}
                      </strong>
                      <small>{c ? CLAN_META[c].name : 'Choosing clan…'}</small>
                    </div>
                    <span className={`rb-pill ${m.ready ? 'is-ok' : ''}`}>
                      {m.ready ? 'Ready' : 'Waiting'}
                    </span>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className={me?.ready ? 'rb-btn is-on' : 'rb-btn'}
              onClick={() => void lan.updateMember({ ready: !me?.ready })}
            >
              {me?.ready ? '✓ Ready — Cancel' : 'Mark Ready'}
            </button>

            {isLanHost ? (
              <div className="rb-host-box">
                <label className="rb-field">
                  <span>Map Side</span>
                  <select
                    value={lobbyMap}
                    onChange={(e) =>
                      void lan.updateSettings({ ...(lan.lobby?.settings ?? {}), mapId: e.target.value })
                    }
                  >
                    <option value="scotland">Scotland (Classic)</option>
                    <option value="ireland">Ireland (Advanced — Towers &amp; Public Missions)</option>
                  </select>
                </label>
                <label className="rb-field">
                  <span>AI Clans to Add</span>
                  <select value={effBots} onChange={(e) => setLanAiBots(Number(e.target.value))}>
                    {Array.from({ length: maxBots + 1 }, (_, n) => (
                      <option key={n} value={n}>
                        {n} AI {n === 1 ? 'clan' : 'clans'}
                      </option>
                    ))}
                  </select>
                </label>
                <SeedInputRow value={seedInput} onChange={setSeedInput} />
                <button
                  type="button"
                  className="rb-go"
                  disabled={totalSeats < 2 || (!allReady && members.length > 1)}
                  onClick={() => void handleStartLan()}
                >
                  Rebuild {lobbyMap === 'scotland' ? 'Scotland' : 'Ireland'} ({totalSeats}P)
                </button>
              </div>
            ) : (
              <p className="rb-muted">Waiting for host to begin…</p>
            )}
            {note || lan.error ? <p className="rb-err">{note || lan.error}</p> : null}
            <button type="button" className="rb-link" onClick={() => void lan.leaveRoom()}>
              Leave Room
            </button>
          </aside>
        </div>

        <ZoomModal data={zoom} activeTab={zoomTab} setActiveTab={setZoomTab} onClose={() => setZoom(null)} />
      </div>
    );
  }

  // ==================== SETUP / TITLE VIEW ====================
  if (!game) {
    const activeSeats = seats.slice(0, playerCount);
    const taken = new Set(activeSeats.map((s) => s.clan));
    const duplicate = taken.size !== activeSeats.length;

    return (
      <div
        className="rb"
        style={{ '--rb-tabletop-bg': `url(${REBIRTH_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
      >
        <header className="rb-top">
          <button type="button" className="rb-back" onClick={onBackHome}>
            <ArrowLeft size={16} /> Hub
          </button>
          <div className="rb-top-right">
            <button type="button" className="rb-btn rb-btn-sm" onClick={() => openAidGallery(mapId)}>
              <BookOpen size={14} /> Player Aids &amp; Boards
            </button>
          </div>
        </header>

        <div className="rb-setup-grid">
          <div className="rb-hero-col">
            <span className="rb-kicker">Reiner Knizia · Mighty Boards · 2–4 Players</span>
            <h1 className="rb-hero-title">Rebirth</h1>
            <p className="rb-hero-lede">
              Restore the ancient lands of Scotland and Ireland in harmony with nature. Draw one wooden tile each turn, chain lush Food and Energy Farms, compete for Castle majorities, and race for Cathedrals, Round Towers, and Missions.
            </p>

            <div className="rb-map-picker">
              {(['scotland', 'ireland'] as const).map((mid) => {
                const m = MAPS[mid];
                return (
                  <div
                    key={mid}
                    className={`rb-map-card ${mapId === mid ? 'is-on' : ''}`}
                    onClick={() => setMapId(mid)}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="rb-map-thumb">
                      <img src={BOARD_ART[mid]} alt={m.name} />
                      <button
                        type="button"
                        className="rb-zoom-fab"
                        aria-label={`Inspect ${m.name} board`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setZoom({ title: `${m.name} Board`, subtitle: m.subtitle, image: BOARD_ART[mid] });
                        }}
                      >
                        <ZoomIn size={13} />
                      </button>
                    </div>
                    <div className="rb-map-card-info">
                      <strong>{m.name}</strong>
                      <small>{m.subtitle}</small>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rb-card rb-setup-panel">
            <div className="rb-mode-tabs">
              <button
                type="button"
                className={setupMode === 'local' ? 'rb-tab-btn is-on' : 'rb-tab-btn'}
                onClick={() => setSetupMode('local')}
              >
                <Users size={15} /> Local / vs AI
              </button>
              <button
                type="button"
                className={setupMode === 'lan' ? 'rb-tab-btn is-on' : 'rb-tab-btn'}
                onClick={() => setSetupMode('lan')}
              >
                <Wifi size={15} /> LAN Multiplayer (2–4P)
              </button>
            </div>

            {setupMode === 'local' ? (
              <>
                <div className="rb-chip-row rb-mb">
                  {[2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`rb-btn rb-btn-sm ${playerCount === n ? 'is-on' : ''}`}
                      onClick={() => {
                        setPlayerCount(n);
                        setSeats((cur) => {
                          const next = cur.slice(0, n);
                          while (next.length < n) next.push(defaultSeats(n)[next.length]!);
                          return next;
                        });
                      }}
                    >
                      {n} Players
                    </button>
                  ))}
                </div>

                <div className="rb-seats">
                  {activeSeats.map((row, idx) => (
                    <div
                      key={idx}
                      className="rb-seat-row"
                      style={{ '--cc': CLAN_META[row.clan].color } as React.CSSProperties}
                    >
                      <img src={tileArt(row.clan, 'back')} alt="" className="rb-seat-tok" />
                      <input
                        value={row.name}
                        aria-label={`Clan ${idx + 1} name`}
                        onChange={(e) =>
                          setSeats((cur) => cur.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                        }
                      />
                      <select
                        value={row.clan}
                        aria-label={`Clan ${idx + 1} color`}
                        onChange={(e) =>
                          setSeats((cur) =>
                            cur.map((x, i) => (i === idx ? { ...x, clan: e.target.value as ClanId } : x))
                          )
                        }
                      >
                        {CLANS.map((c) => (
                          <option key={c} value={c} disabled={c !== row.clan && taken.has(c)}>
                            {CLAN_META[c].name} ({CLAN_META[c].shape})
                          </option>
                        ))}
                      </select>
                      <label className="rb-check">
                        <input
                          type="checkbox"
                          checked={row.ai}
                          onChange={(e) =>
                            setSeats((cur) => cur.map((x, i) => (i === idx ? { ...x, ai: e.target.checked } : x)))
                          }
                        />
                        AI
                      </label>
                    </div>
                  ))}
                </div>

                <SeedInputRow value={seedInput} onChange={setSeedInput} />
                <button type="button" className="rb-go" disabled={duplicate} onClick={startLocal}>
                  Begin Rebirth ({MAPS[mapId].name})
                </button>
                {duplicate ? <p className="rb-err">Each player must choose a distinct Clan.</p> : null}
              </>
            ) : (
              <div className="rb-lan-form">
                <p className="rb-muted">
                  Play Scotland or Ireland live over your local network with private tiles and private Cathedral missions on each player&apos;s own screen.
                </p>
                <label className="rb-field">
                  <span>Your Name</span>
                  <input value={lanName} onChange={(e) => setLanName(e.target.value)} />
                </label>
                <label className="rb-field">
                  <span>Room Code (optional when hosting)</span>
                  <input
                    value={lanRoomInput}
                    onChange={(e) => setLanRoomInput(e.target.value.toUpperCase())}
                    placeholder="e.g. RB42"
                  />
                </label>
                <div className="rb-chip-row">
                  <button type="button" className="rb-go" onClick={() => void handleCreateLan()}>
                    Create LAN Room
                  </button>
                  <button
                    type="button"
                    className="rb-btn"
                    disabled={!lanRoomInput.trim()}
                    onClick={() => void handleJoinLan()}
                  >
                    Join Room
                  </button>
                </div>
                {lan.error ? <p className="rb-err">{lan.error}</p> : null}
              </div>
            )}
          </div>
        </div>

        <ZoomModal data={zoom} activeTab={zoomTab} setActiveTab={setZoomTab} onClose={() => setZoom(null)} />
      </div>
    );
  }

  // ==================== ACTIVE GAME VIEW ====================
  const map = mapById(game.mapId);
  const viewerPlayer = game.players[viewerSeat] ?? game.players[0]!;
  const unclaimedLanSeats = isLan
    ? game.players.filter((p) => !p.ai && !lan.seatOwners[String(p.id)])
    : [];

  return (
    <div
      className="rb"
      style={{ '--rb-tabletop-bg': `url(${REBIRTH_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
    >
      <SetupStageToast setup={setupAnim} />

      <header className="rb-top">
        <button
          type="button"
          className="rb-back"
          onClick={() => {
            if (isLan) void lan.leaveRoom();
            onBackHome();
          }}
        >
          <ArrowLeft size={16} /> Hub
        </button>

        <div className="rb-top-title">
          <div className="rb-kicker-row">
            <span className="rb-kicker">Rebirth · {map.name}</span>
            {isLan ? (
              <span className={`rb-conn ${lan.connected ? 'is-ok' : ''}`}>
                <Wifi size={12} /> {lan.roomId} ({lan.clientsCount})
              </span>
            ) : null}
          </div>
          <h1>{promptLine(game)}</h1>
        </div>

        <div className="rb-top-right">
          <button type="button" className="rb-btn rb-btn-sm" onClick={() => openAidGallery(game.mapId)}>
            <BookOpen size={14} /> Player Aids
          </button>
          <SeedBadge seed={game.seed} />
        </div>
      </header>

      {isLan && myLanSeat == null && unclaimedLanSeats.length > 0 ? (
        <div className="rb-claim-banner">
          <span>Spectating LAN game — claim an open clan:</span>
          {unclaimedLanSeats.map((p) => (
            <button
              key={p.id}
              type="button"
              className="rb-btn rb-btn-sm"
              onClick={() => void lan.claimSeat(String(p.id))}
            >
              Claim {p.name} ({CLAN_META[p.clan].name})
            </button>
          ))}
        </div>
      ) : null}

      <div className="rb-play">
        {game.phase === 'game-over' ? (
          <FinalScorePanel
            game={game}
            onZoomMission={(id, title) => setZoom({ title, image: missionArt(id) })}
            onAgain={() => {
              if (isLan) void lan.leaveRoom();
              setGame(null);
            }}
          />
        ) : showCurtain && activePlayer ? (
          <div className="rb-curtain rb-card">
            <img src={clanBoardArt(activePlayer.clan)} alt={CLAN_META[activePlayer.clan].name} className="rb-curtain-img" />
            <span className="rb-kicker">Pass the table to</span>
            <h2 style={{ color: CLAN_META[activePlayer.clan].color }}>{activePlayer.name}</h2>
            <p className="rb-muted">{CLAN_META[activePlayer.clan].name}</p>
            <button type="button" className="rb-go" onClick={() => setSeenSeat(activeSeat)}>
              I&apos;m {activePlayer.name}
            </button>
          </div>
        ) : (
          <div className="rb-layout">
            {/* ===== LEFT: REAL SCOTLAND / IRELAND HEX BOARD ===== */}
            <div className="rb-board-col">
              {/* Ireland Public Mission Strip above the board */}
              {game.mapId === 'ireland' ? (
                <section className={`rb-public-missions ${setupAnim.waveClass('landmarks', 'slide')}`}>
                  <div className="rb-pm-head">
                    <span className="rb-kicker">
                      Ireland Public Missions ({game.publicMissions.length})
                      {game.phase === 'pick-double-mission' && canActLocally
                        ? ' — Click a Mission to place your ×2 Doubling Marker!'
                        : ''}
                    </span>
                  </div>
                  <div className="rb-pm-row">
                    {game.publicMissions.map((pm, pmIdx) => {
                      const def = irelandMissionById(pm.missionId);
                      const canDouble =
                        game.phase === 'pick-double-mission' &&
                        canActLocally &&
                        pm.firstWinner !== activeSeat &&
                        !pm.laterWinners.includes(activeSeat);
                      return (
                        <div
                          key={pm.missionId}
                          className={`rb-pm-card ${canDouble ? 'is-pickable' : ''} ${setupAnim.waveClass('landmarks', 'deal')}`}
                          style={setupAnim.itemStyle('landmarks', pmIdx, 60)}
                          onClick={() =>
                            canDouble && dispatch({ type: 'pick-double-mission', missionId: pm.missionId })
                          }
                          role={canDouble ? 'button' : undefined}
                          tabIndex={canDouble ? 0 : undefined}
                        >
                          <div className="rb-pm-img-wrap">
                            <img src={missionArt(pm.missionId)} alt={def.title} loading="lazy" />
                            <button
                              type="button"
                              className="rb-zoom-fab"
                              aria-label={`Inspect ${def.title}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setZoom({
                                  title: def.title,
                                  subtitle: `First: ${def.firstPoints} VP · Later: ${def.laterPoints} VP — ${def.description}`,
                                  image: missionArt(pm.missionId),
                                });
                              }}
                            >
                              <ZoomIn size={11} />
                            </button>
                          </div>
                          <div className="rb-pm-markers">
                            {pm.firstWinner != null ? (
                              <span
                                className="rb-pm-dot is-first"
                                style={{ background: CLAN_META[game.players[pm.firstWinner]!.clan].color }}
                                title={`1st (${def.firstPoints} VP): ${game.players[pm.firstWinner]!.name}`}
                              >
                                {def.firstPoints}
                              </span>
                            ) : (
                              <span className="rb-pm-dot is-open">{def.firstPoints}</span>
                            )}
                            {pm.laterWinners.map((s) => (
                              <span
                                key={s}
                                className="rb-pm-dot"
                                style={{ background: CLAN_META[game.players[s]!.clan].color }}
                                title={`Completed (${def.laterPoints} VP): ${game.players[s]!.name}`}
                              >
                                {def.laterPoints}
                              </span>
                            ))}
                            {pm.doubledBy.map((s) => (
                              <img
                                key={`x2-${s}`}
                                src={tileArt(game.players[s]!.clan, 'x2')}
                                alt="x2"
                                className="rb-pm-x2"
                                title={`×2 Doubled by ${game.players[s]!.name}`}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              <div className={`rb-board-frame ${setupAnim.waveClass('board', 'slide')}`}>
                <img src={BOARD_ART[game.mapId]} alt={map.name} className="rb-board-img" />

                <button
                  type="button"
                  className="rb-zoom-fab rb-board-zoom"
                  title="Inspect clean board"
                  onClick={() => setZoom({ title: `${map.name} Board`, image: BOARD_ART[game.mapId] })}
                >
                  <ZoomIn size={14} />
                </button>

                {/* Hex Interactive Layer */}
                <div className="rb-hex-layer">
                  {map.hexes.map((hex, hexIdx) => {
                    const placed = game.board[hex.id];
                    const isLegal = legalHexSet.has(hex.id);
                    const isLast = game.lastPlacedHex === hex.id;
                    const castleOwner = hex.terrain === 'castle' ? game.castleOwners[hex.id] : undefined;
                    const cathStack = hex.terrain === 'cathedral' ? game.cathedralStacks[hex.id] : undefined;
                    const towerBonus = hex.terrain === 'tower' ? game.towerBonuses[hex.id] : undefined;

                    // Landmark Hexes (Castles, Cathedrals, Round Towers)
                    if (hex.terrain === 'castle' || hex.terrain === 'cathedral' || hex.terrain === 'tower') {
                      return (
                        <div
                          key={hex.id}
                          className={`rb-landmark is-${hex.terrain} ${setupAnim.waveClass('landmarks', 'drop')}`}
                          style={{
                            left: `${hex.xPct}%`,
                            top: `${hex.yPct}%`,
                            width: `${map.hexRadiusPct}%`,
                            ...setupAnim.itemStyle('landmarks', hexIdx % 8, 45),
                          }}
                          title={
                            hex.terrain === 'tower' && towerBonus
                              ? `${hex.name} — ${TOWER_BONUS_META[towerBonus].name}: ${TOWER_BONUS_META[towerBonus].detail}`
                              : hex.name ?? hex.terrain
                          }
                        >
                          {castleOwner != null ? (
                            <img
                              src={REBIRTH_DELUXE_ASSETS.castles[game.players[castleOwner]!.clan]}
                              alt={`${CLAN_META[game.players[castleOwner]!.clan].name} Castle`}
                              className="rb-castle-piece"
                              title={`${hex.name} controlled by ${game.players[castleOwner]!.name} (+5 VP)`}
                            />
                          ) : null}

                          {cathStack && cathStack.length > 0 ? (
                            <div className="rb-cath-dots">
                              {cathStack.map((s) => (
                                <img
                                  key={s}
                                  src={REBIRTH_DELUXE_ASSETS.cathedrals[game.players[s]!.clan]}
                                  alt={`${CLAN_META[game.players[s]!.clan].name} Cathedral`}
                                  className="rb-cath-piece"
                                  title={`Visited by ${game.players[s]!.name}`}
                                />
                              ))}
                            </div>
                          ) : null}

                          {towerBonus ? (
                            <div className="rb-tower-wrap">
                              <img
                                src={towerBonusArt(towerBonus)}
                                alt={TOWER_BONUS_META[towerBonus].name}
                                className="rb-tower-tile"
                              />
                              <div className="rb-cath-dots">
                                {game.players
                                  .filter((p) => p.visitedTowers.includes(hex.id))
                                  .map((p) => (
                                    <span
                                      key={p.id}
                                      className="rb-cath-dot"
                                      style={{ background: CLAN_META[p.clan].color }}
                                    />
                                  ))}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      );
                    }

                    // Playable Terrain Hexes
                    return (
                      <button
                        key={hex.id}
                        type="button"
                        className={[
                          'rb-hex-btn',
                          isLegal ? 'is-legal' : '',
                          placed ? 'is-occupied' : '',
                          isLast ? 'is-last' : '',
                        ].join(' ')}
                        style={{
                          left: `${hex.xPct}%`,
                          top: `${hex.yPct}%`,
                          width: `${map.hexRadiusPct * 0.94}%`,
                        }}
                        disabled={!isLegal}
                        onClick={() =>
                          isLegal &&
                          dispatch({
                            type: 'place-tile',
                            hexId: hex.id,
                            handIndex: selectedHandIdx,
                          })
                        }
                        title={
                          placed
                            ? placed.kind === 'blocked'
                              ? 'Blocked space (2P)'
                              : `${game.players[placed.owner]?.name}: ${tileLabel(placed.kind)}`
                            : `${hex.terrain.toUpperCase()}${hex.port ? ' (+1 Port/Offshore)' : ''}${hex.englishBorder ? ' (English Border)' : ''}`
                        }
                      >
                        {placed ? (
                          <img
                            src={tileArt(placed.clan, placed.kind === 'blocked' ? 'back' : placed.kind)}
                            alt={placed.kind}
                            className="rb-placed-tile"
                          />
                        ) : isLegal && activePlayer && activeTileKind ? (
                          <span className="rb-legal-ring">
                            <img
                              src={tileArt(activePlayer.clan, activeTileKind)}
                              alt=""
                              className="rb-hover-ghost"
                            />
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* ===== RIGHT SIDEBAR: HAND, CLANS, PRIVATE MISSIONS & LOG ===== */}
            <aside className="rb-side">
              {/* Active Hand & Turn Panel */}
              <section className="rb-card rb-hand-card">
                <div className="rb-hand-head">
                  <div>
                    <span className="rb-kicker">
                      {canActLocally ? 'Your Turn' : activePlayer?.ai ? 'AI Thinking…' : `Waiting for ${activePlayer?.name}`}
                    </span>
                    <h3 style={{ color: CLAN_META[viewerPlayer.clan].color }}>{viewerPlayer.name}</h3>
                  </div>
                  <img
                    src={clanBoardArt(viewerPlayer.clan)}
                    alt=""
                    className="rb-mini-castle"
                    title="Inspect Clan Board"
                    onClick={() =>
                      setZoom({
                        title: CLAN_META[viewerPlayer.clan].name,
                        image: clanBoardArt(viewerPlayer.clan),
                      })
                    }
                  />
                </div>

                {note ? <p className="rb-err">{note}</p> : null}

                {game.phase === 'place-bonus-tile' && game.bonusTileInHand && activeSeat === viewerSeat ? (
                  <div className="rb-active-hand">
                    <span className="rb-kicker">Bonus Tile from Clan Board!</span>
                    <div className="rb-hand-tiles">
                      <div className="rb-hand-tile is-selected">
                        <img src={tileArt(viewerPlayer.clan, game.bonusTileInHand)} alt="" />
                        <span>{tileLabel(game.bonusTileInHand)}</span>
                      </div>
                    </div>
                  </div>
                ) : game.phase === 'pick-double-mission' && activeSeat === viewerSeat ? (
                  <div className="rb-active-hand">
                    <p className="rb-hint">
                      Click any incomplete Public Mission above the map to place your ×2 Doubling Marker!
                    </p>
                    <button
                      type="button"
                      className="rb-btn rb-btn-sm"
                      onClick={() => dispatch({ type: 'pick-double-mission', missionId: null })}
                    >
                      Skip Doubling
                    </button>
                  </div>
                ) : (
                  <div className={`rb-active-hand ${setupAnim.waveClass('tile', 'slide')}`}>
                    <span className="rb-kicker">
                      {viewerPlayer.hand.length > 1
                        ? 'Draw-3 Tower Active — Choose 1 Tile to Place'
                        : 'Tile in Hand'}
                    </span>
                    <div className="rb-hand-tiles">
                      {viewerPlayer.hand.map((kind, idx) => (
                        <button
                          key={`${kind}-${idx}`}
                          type="button"
                          className={`rb-hand-tile ${selectedHandIdx === idx ? 'is-selected' : ''} ${setupAnim.waveClass('tile', 'deal')}`}
                          style={setupAnim.itemStyle('tile', idx, 80)}
                          onClick={() => setSelectedHandIdx(idx)}
                        >
                          <img src={tileArt(viewerPlayer.clan, kind)} alt={tileLabel(kind)} />
                          <span>{tileLabel(kind)}</span>
                        </button>
                      ))}
                    </div>
                    <small className="rb-muted">
                      {viewerPlayer.supply.length} tiles left in supply · Click any glowing hex on the map to place.
                    </small>
                  </div>
                )}

                {/* Peek at private set-aside Clan Board tiles */}
                <div className={`rb-reserve-wrap ${setupAnim.waveClass('clans', 'slide')}`}>
                  <button
                    type="button"
                    className="rb-btn rb-btn-xs"
                    onClick={() => setShowReserve((v) => !v)}
                  >
                    {showReserve ? <EyeOff size={12} /> : <Eye size={12} />}
                    {showReserve ? 'Hide' : 'Peek'} Clan Board ({viewerPlayer.clanBoardTiles.length} set aside)
                  </button>
                  {showReserve ? (
                    <div className="rb-reserve-row">
                      {viewerPlayer.clanBoardTiles.map((k, i) => (
                        <img
                          key={i}
                          src={tileArt(viewerPlayer.clan, k)}
                          alt={tileLabel(k)}
                          title={tileLabel(k)}
                          className="rb-reserve-tok"
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              </section>

              {/* Clan Scoreboard */}
              <section className={`rb-card rb-scores-card ${setupAnim.waveClass('clans', 'slide')}`}>
                <span className="rb-kicker">Clans &amp; Live Scores</span>
                <div className="rb-clan-scores">
                  {game.players.map((p, pIdx) => {
                    const castles = Object.values(game.castleOwners).filter((o) => o === p.id).length;
                    const milestone = p.score >= 300 ? 300 : p.score >= 200 ? 200 : p.score >= 100 ? 100 : null;
                    return (
                      <div
                        key={p.id}
                        className={`rb-srow ${p.id === activeSeat ? 'is-turn' : ''} ${setupAnim.waveClass('clans', 'drop')}`}
                        style={{
                          ...({ '--cc': CLAN_META[p.clan].color } as React.CSSProperties),
                          ...setupAnim.itemStyle('clans', pIdx, 75),
                        }}
                      >
                        <img src={tileArt(p.clan, 'back')} alt="" className="rb-srow-tok" />
                        <div className="rb-srow-info">
                          <strong>
                            {p.name}
                            {p.ai ? <span className="rb-tag">AI</span> : null}
                          </strong>
                          <small>
                            Castles: <b>{castles}</b> (+{castles * 5}) · Supply: <b>{p.supply.length + p.hand.length}</b>
                            {game.mapId === 'scotland'
                              ? ` · Missions: ${p.privateMissions.length}`
                              : ` · Towers: ${p.visitedTowers.length}`}
                          </small>
                        </div>
                        {milestone ? (
                          <img
                            src={airshipArt(p.clan, milestone)}
                            alt={`${milestone}+`}
                            className="rb-airship-badge"
                          />
                        ) : null}
                        <div className="rb-srow-pts">
                          <b>{p.score}</b>
                          <span>VP</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Private Missions (Scotland Cathedrals or Ireland Private Tower) */}
              <section className={`rb-card rb-missions-card ${setupAnim.waveClass('landmarks', 'slide')}`}>
                <div className="rb-missions-head">
                  <span className="rb-kicker">
                    <Sparkles size={12} /> Your Private Missions ({viewerPlayer.privateMissions.length})
                  </span>
                </div>
                {viewerPlayer.privateMissions.length === 0 ? (
                  <p className="rb-muted">
                    {game.mapId === 'scotland'
                      ? 'Place a tile adjacent to any Cathedral to draw a secret Mission Card.'
                      : 'Visit the Private Mission Round Tower to draw a secret bonus Mission.'}
                  </p>
                ) : (
                  <div className="rb-priv-grid">
                    {viewerPlayer.privateMissions.map((mid, i) => {
                      const isScot = game.mapId === 'scotland';
                      const def = isScot ? scotlandMissionById(mid) : irelandMissionById(mid);
                      const met = isScot
                        ? evaluateScotlandMission(game, viewerPlayer.id, mid)
                        : evaluateIrelandMission(game, viewerPlayer.id, mid);
                      const pts = isScot ? scotlandMissionById(mid).points : irelandMissionById(mid).firstPoints;
                      return (
                        <div key={`${mid}-${i}`} className={`rb-priv-card ${met ? 'is-met' : ''}`}>
                          <div className="rb-priv-img-wrap">
                            <img src={missionArt(mid)} alt={def.title} loading="lazy" />
                            <button
                              type="button"
                              className="rb-zoom-fab"
                              aria-label={`Inspect ${def.title}`}
                              onClick={() =>
                                setZoom({
                                  title: def.title,
                                  subtitle: `${pts} VP — ${def.description}`,
                                  image: missionArt(mid),
                                })
                              }
                            >
                              <ZoomIn size={11} />
                            </button>
                          </div>
                          <span className="rb-priv-status">
                            {met ? `✓ Met (+${pts})` : `Pending (${pts})`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Move Log */}
              <section className="rb-card rb-log-card">
                <span className="rb-kicker">Chronicle</span>
                <div className="rb-log-lines">
                  {game.log.slice(0, 14).map((line, i) => (
                    <span key={`${i}-${line}`}>{line}</span>
                  ))}
                </div>
              </section>
            </aside>
          </div>
        )}
      </div>

      <ZoomModal data={zoom} activeTab={zoomTab} setActiveTab={setZoomTab} onClose={() => setZoom(null)} />
    </div>
  );
};

const FinalScorePanel: React.FC<{
  game: RebirthState;
  onZoomMission: (id: string, title: string) => void;
  onAgain: () => void;
}> = ({ game, onZoomMission, onAgain }) => {
  const winnersNames = game.winners.map((s) => game.players[s]!.name).join(' & ');
  return (
    <div className="rb-card rb-final">
      <span className="rb-kicker">Rebirth · {MAPS[game.mapId].name} Complete</span>
      <h2>{winnersNames} Triumphs!</h2>

      <div className="rb-final-table">
        <div className="rb-final-row is-head">
          <span>Clan</span>
          <span>In-Game</span>
          <span>Inc. Sett.</span>
          <span>Castles</span>
          <span>Missions</span>
          <span>Total</span>
        </div>
        {game.finalScores.map((row, idx) => {
          const p = game.players[row.seat]!;
          const isWin = game.winners.includes(row.seat);
          return (
            <div key={row.seat} className={`rb-final-row ${isWin ? 'is-winner' : ''}`}>
              <span className="rb-final-who">
                <img src={tileArt(p.clan, 'back')} alt="" className="rb-srow-tok" />
                <b>
                  #{idx + 1} {p.name}
                </b>
              </span>
              <span>{row.duringGame}</span>
              <span>+{row.incompleteSettlements}</span>
              <span>+{row.castles}</span>
              <span>+{row.missions}</span>
              <b className="rb-final-tot">{row.total} VP</b>
            </div>
          );
        })}
      </div>

      {/* Reveal all players' Private Missions */}
      <div className="rb-final-missions">
        {game.finalScores.map((row) => {
          const p = game.players[row.seat]!;
          if (row.missionDetails.length === 0) return null;
          return (
            <div key={row.seat} className="rb-final-mgroup">
              <strong style={{ color: CLAN_META[p.clan].color }}>{p.name}&apos;s Revealed Missions</strong>
              <div className="rb-chip-row">
                {row.missionDetails.map((m, i) => (
                  <button
                    key={`${m.id}-${i}`}
                    type="button"
                    className={`rb-btn rb-btn-xs ${m.completed ? 'is-on' : ''}`}
                    onClick={() => onZoomMission(m.id, m.title)}
                  >
                    {m.completed ? '✓ ' : '✗ '}
                    {m.title} ({m.completed ? `+${m.points}` : '0'})
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <button type="button" className="rb-go" onClick={onAgain}>
        Play Again
      </button>
    </div>
  );
};

const ZoomModal: React.FC<{
  data: ZoomModalData | null;
  activeTab: string | null;
  setActiveTab: (id: string) => void;
  onClose: () => void;
}> = ({ data, activeTab, setActiveTab, onClose }) => {
  if (!data) return null;
  const gItem = data.gallery?.find((g) => g.id === activeTab);
  const img = gItem ? gItem.image : data.image;
  const title = gItem ? gItem.label : data.title;
  return (
    <div className="rb-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="rb-modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="rb-modal-head">
          <div>
            <h3>{title}</h3>
            {data.subtitle && !gItem ? <p>{data.subtitle}</p> : null}
          </div>
          <button type="button" className="rb-modal-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        {data.gallery ? (
          <div className="rb-modal-tabs">
            {data.gallery.map((g) => (
              <button
                key={g.id}
                type="button"
                className={activeTab === g.id ? 'rb-btn rb-btn-sm is-on' : 'rb-btn rb-btn-sm'}
                onClick={() => setActiveTab(g.id)}
              >
                {g.label}
              </button>
            ))}
          </div>
        ) : null}
        <div className="rb-modal-body">
          <img src={img} alt={title} className="rb-modal-img" />
        </div>
      </div>
    </div>
  );
};

export const _unusedBacks = { SCOTLAND_MISSION_BACK, IRELAND_MISSION_BACK };
