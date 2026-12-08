import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Gem,
  HelpCircle,
  Link2,
  Map as MapIcon,
  Play,
  Radio,
  Sparkles,
  Trophy,
  Users,
  Waves,
  Wifi,
  X,
  ZoomIn,
} from 'lucide-react';
import { CardHandFan } from '../../hub/CardHandFan';
import { GameMenu } from '../../hub/GameMenu';
import {
  ActiveRoomSummary,
  fetchActiveRooms,
  sanitizeRoomCode,
  setUrlParams,
} from '../../hub/lanSync';
import { resolveGameSeed } from '../../hub/random';
import { SeedInputRow } from '../../hub/SeedControls';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import {
  COLOR_HEX,
  COLOR_NAME,
  DECK_NOTE,
  ED_ASSETS,
  ETERNAL_BY_ID,
  ETERNALS,
  FIELD_NAME,
  presetById,
  recipeById,
  ROW_IDS,
  RULE_LINE,
  STAGE_PRESETS,
  STAR_LABEL,
  STAR_ORDER,
  suitColors,
  suitLabel,
} from './data';
import {
  actorSeat,
  apply,
  createGame,
  legalFaces,
  promptLine,
  recipeWorks,
  takeAiTurn,
} from './engine';
import type {
  Action,
  Card,
  Color,
  EternalId,
  EternalState,
  Face,
  PlacedCard,
  RecipeId,
  RowId,
  Signal,
  StagePresetId,
} from './types';
import './eternal.css';

const GAME_ID = 'eternal-decks';

const ENERGY: Record<Color, string> = {
  red: 'Passion',
  blue: 'Calm',
  green: 'Harmony',
  yellow: 'Challenge',
  purple: 'Inspiration',
};

interface SeatDraft {
  name: string;
  ai: boolean;
}

function draftsFor(count: number): SeatDraft[] {
  if (count === 1) return [{ name: 'You', ai: false }];
  return Array.from({ length: count }, (_, index) => ({
    name: `Player ${index + 1}`,
    ai: index > 0,
  }));
}

function nextSignal(at: Signal): Signal {
  const order: Signal[] = [null, 'top', 'mid', 'bot', 'river'];
  return order[(order.indexOf(at) + 1) % order.length] ?? null;
}

function placedFace(slot: PlacedCard): Face {
  if (slot.card.kind !== 'number') return 'a';
  const [first, second] = suitColors(slot.card.suit);
  return slot.left === second && first !== second ? 'b' : 'a';
}

function WoodblockCard({
  card,
  face = 'a',
  wild,
  compact,
}: {
  card: Card;
  face?: Face;
  wild?: boolean;
  compact?: boolean;
}) {
  const isRare = Boolean(wild || card.kind === 'rare');
  const isDual = card.kind === 'number' && suitColors(card.suit)[0] !== suitColors(card.suit)[1];
  const imgSrc =
    card.kind === 'ability'
      ? ED_ASSETS.ability(card.eternal)
      : isRare || card.kind !== 'number'
      ? ED_ASSETS.rare
      : ED_ASSETS.card(card.suit, card.n);

  const [cA, cB]: [Color, Color] =
    card.kind === 'number' ? suitColors(card.suit) : ['yellow', 'yellow'];
  const leftC: Color = face === 'b' ? cB : cA;
  const rightC: Color = face === 'b' ? cA : cB;

  return (
    <div
      className={`ed-card-art${isDual && face === 'b' ? ' is-flipped' : ''}`}
      title={
        card.kind === 'ability'
          ? `${ETERNAL_BY_ID[card.eternal].name} Ability — ${ETERNAL_BY_ID[card.eternal].abilityDesc}`
          : isRare || card.kind !== 'number'
          ? 'Rare Card — Wild color & number!'
          : `${suitLabel(card.suit)} ${card.n}`
      }
    >
      <img
        src={imgSrc}
        alt={card.kind === 'number' ? `${card.suit} ${card.n}` : card.kind}
        draggable={false}
      />
      {!compact && (
        <span className="ed-card-badge">
          {card.kind === 'ability'
            ? wild
              ? `${ETERNAL_BY_ID[card.eternal].name} (Wild)`
              : ETERNAL_BY_ID[card.eternal].name
            : isRare || card.kind !== 'number'
            ? 'RARE (Wild)'
            : isDual
            ? `${COLOR_NAME[leftC][0]}|${COLOR_NAME[rightC][0]} · ${card.n}`
            : `${COLOR_NAME[leftC]} ${card.n}`}
        </span>
      )}
    </div>
  );
}

export function EternalDecksApp({ initialRoomCode, onBackHome }: GameAppProps) {
  const [setupMode, setSetupMode] = useState<'local' | 'lan'>(initialRoomCode ? 'lan' : 'local');
  const [count, setCount] = useState(2);
  const [preset, setPreset] = useState<StagePresetId>('beginner');
  const [drafts, setDrafts] = useState<SeatDraft[]>(() => draftsFor(2));
  const [seedInput, setSeedInput] = useState('');
  const [game, setGame] = useState<EternalState | null>(null);
  const [seen, setSeen] = useState<number | null>(null);

  // LAN setup state
  const [lanPlayerName, setLanPlayerName] = useState('Seeker');
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoomCode ?? '');
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

  // Turn interaction state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [jewelOn, setJewelOn] = useState(false);
  const [jewelIds, setJewelIds] = useState<string[]>([]);
  const [jewelRecipe, setJewelRecipe] = useState<RecipeId | null>(null);
  const [note, setNote] = useState('');

  // Modals & inspector
  const [showGuide, setShowGuide] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showDiscard, setShowDiscard] = useState(false);
  const [inspectedEternal, setInspectedEternal] = useState<EternalId | null>(null);
  const [zoomBoard, setZoomBoard] = useState(false);

  const lan = useLanRoom<EternalState>({
    gameType: GAME_ID,
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setGame,
    onStateSync: (nextState) => {
      if (nextState) setGame(nextState);
    },
  });

  useEffect(() => {
    if (game || lan.phase === 'lobby') return;
    let alive = true;
    const load = async () => {
      const rooms = await fetchActiveRooms(GAME_ID);
      if (alive) setActiveRooms(rooms);
    };
    load();
    const t = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [game, lan.phase]);

  const myLanSeat =
    lan.roomId && lan.controlledPlayerId != null ? Number(lan.controlledPlayerId) : null;
  const actor = game ? actorSeat(game) : null;
  const actorPlayer = actor != null ? game?.players[actor] : undefined;
  const humanCount = game ? game.players.filter((player) => !player.ai).length : 0;
  const curtain = Boolean(
    !lan.roomId &&
      game &&
      !game.outcome &&
      humanCount > 1 &&
      actor != null &&
      actorPlayer &&
      !actorPlayer.ai &&
      seen !== actor
  );
  const aiThinking = Boolean(game && !game.outcome && actorPlayer?.ai);
  const canAct = Boolean(
    game &&
      !game.outcome &&
      actor != null &&
      actorPlayer &&
      !actorPlayer.ai &&
      !curtain &&
      (!lan.roomId || myLanSeat === actor)
  );
  const choosing = Boolean(game?.pending);

  const viewer = useMemo(() => {
    if (!game) return null;
    if (lan.roomId && myLanSeat != null) return myLanSeat;
    if (humanCount === 1) return game.players.find((player) => !player.ai)?.id ?? null;
    return seen;
  }, [game, humanCount, seen, lan.roomId, myLanSeat]);

  useEffect(() => {
    setSelectedId(null);
    setJewelOn(false);
    setJewelIds([]);
    setJewelRecipe(null);
  }, [game?.active, game?.pending?.kind, game?.outcome]);

  // Smooth AI partner turns (local/solo mode)
  useEffect(() => {
    if (!game || game.outcome || lan.roomId) return;
    const seat = actorSeat(game);
    if (seat == null || !game.players[seat]?.ai) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced || game.players.every((player) => player.ai) ? 40 : 420;
    const timer = window.setTimeout(() => {
      setGame((current) => {
        if (!current || current.outcome) return current;
        const now = actorSeat(current);
        if (now == null || !current.players[now]?.ai) return current;
        try {
          return takeAiTurn(current);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'The partner cannot move.';
          window.setTimeout(() => setNote(message), 0);
          return current;
        }
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [game, lan.roomId]);

  function showPrivate(seat: number): boolean {
    if (!game) return false;
    if (game.reveal) return true;
    if (!lan.roomId && aiThinking && humanCount > 1) return false;
    return viewer === seat;
  }

  function act(action: Action) {
    if (!game || !canAct) return;
    try {
      // Validate synchronously first so errors show cleanly
      apply(game, action);
      setNote('');
      lan.mutateShared((curr) => apply(curr, action));
      if (action.type !== 'disc') {
        setSelectedId(null);
        setJewelOn(false);
        setJewelIds([]);
        setJewelRecipe(null);
      }
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'That play is not available.');
    }
  }

  function sit() {
    const seats =
      count === 1
        ? [
            { name: drafts[0]?.name || 'You', ai: false },
            { name: 'Partner A', ai: true },
            { name: 'Partner B', ai: true },
          ]
        : drafts.map((row) => ({ name: row.name, ai: row.ai }));
    const next = createGame({
      players: seats,
      preset,
      seed: resolveGameSeed(seedInput),
    });
    const humans = next.players.filter((player) => !player.ai);
    setGame(next);
    setSeen(humans.length === 1 ? humans[0]!.id : null);
    setNote('');
    setUrlParams(GAME_ID, null);
  }

  async function startLanMatch() {
    if (!lan.lobby || lan.lobby.members.length < 2) {
      lan.setError('Need 2 to 4 players in the lobby to launch.');
      return;
    }
    const members = lan.lobby.members.slice(0, 4);
    const next = createGame({
      players: members.map((m) => ({ name: m.name, ai: false })),
      preset,
      seed: resolveGameSeed(seedInput),
    });
    const owners: Record<string, string> = {};
    members.forEach((m, idx) => {
      owners[String(idx)] = m.clientId;
    });
    await lan.startGame(next, owners);
  }

  async function handleResetToSetup() {
    if (lan.roomId) await lan.leaveRoom();
    setGame(null);
    setSeen(null);
    setNote('');
  }

  function setSeatCount(next: number) {
    setCount(next);
    setDrafts((current) =>
      draftsFor(next).map((row, index) => {
        const previous = current[index];
        if (!previous) return row;
        return { name: previous.name, ai: next === 1 ? false : previous.ai };
      })
    );
  }

  const viewerPlayer = viewer != null ? game?.players[viewer] : undefined;
  const selected = viewerPlayer?.hand.find((card) => card.id === selectedId) ?? null;

  function signalLabelForState(at: Signal): string {
    if (!game) return 'Open';
    if (at === 'top') return FIELD_NAME[game.rows.top.rule];
    if (at === 'mid') return FIELD_NAME[game.rows.mid.rule];
    if (at === 'bot') return FIELD_NAME[game.rows.bot.rule];
    if (at === 'river') return 'River';
    return 'Open';
  }

  function playRow(rowId: RowId, face?: Face) {
    if (!game || !canAct || !selected) return;
    const faces = legalFaces(game, selected, rowId);
    if (!faces.length) return;
    if (!face && faces.length > 1) {
      setNote('Choose which color faces the card on the left.');
      return;
    }
    act({ type: 'field', cardId: selected.id, row: rowId, face: face ?? faces[0] });
  }

  // ============================================================================
  // MODALS (Rules & Eternals Compendium / Eternal Zoom / Full Board Zoom)
  // ============================================================================
  const renderModals = () => (
    <>
      {showGuide && (
        <div className="ed-modal-backdrop" onClick={() => setShowGuide(false)}>
          <div className="ed-modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <strong className="font-display" style={{ fontSize: 20, color: '#f2d48a' }}>
                Eternal Decks — Official Rules &amp; Eternals Compendium
              </strong>
              <button type="button" className="ed-btn" onClick={() => setShowGuide(false)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, lineHeight: 1.5, color: '#e2dcd0', marginBottom: 14 }}>
              <div>
                <strong>Goal:</strong> Work together to light <strong>4 of the 6 Stars</strong> before any player cannot
                take a turn or the River runs out of Rare cards!
              </div>
              <div>
                <strong>On Your Turn (1 Action):</strong> Play a card to a <strong>Field Lane</strong>, play to the{' '}
                <strong>River</strong> (every 5th River card grants a wild Rare card), use an{' '}
                <strong>Eternal Ability Card</strong>, <strong>Forge a Jewel</strong> to seal an Eternal’s curse, or
                spend 1 ❤️ Heart to <strong>Pass a card</strong> to a teammate.
              </div>
              <div>
                <strong>Touch Rules:</strong> Adjacent cards in a lane can never share the same <strong>Color</strong> or
                the same <strong>Number</strong>, plus each lane enforces its printed Field Card rule.
              </div>
              <div>
                <strong>Communication:</strong> Number cards stay private! Place your 2 colored{' '}
                <strong>Communication Discs</strong> on lanes or the River to hint where you want to play.
              </div>
            </div>
            <div className="ed-section-label" style={{ marginBottom: 8 }}>
              ALL 9 ETERNALS — PRINTED DECKS, CURSES &amp; ABILITIES
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 8 }}>
              {ETERNALS.map((et) => (
                <div
                  key={et.id}
                  style={{
                    display: 'flex',
                    gap: 8,
                    padding: 8,
                    borderRadius: 8,
                    background: 'rgba(10,14,22,0.8)',
                    border: '1px solid rgba(218,185,114,0.25)',
                  }}
                >
                  <img
                    src={ED_ASSETS.eternal(et.id)}
                    alt={et.name}
                    style={{ width: 62, borderRadius: 6, objectFit: 'cover', cursor: 'zoom-in' }}
                    onClick={() => setInspectedEternal(et.id)}
                  />
                  <div style={{ fontSize: 11, lineHeight: 1.35 }}>
                    <strong style={{ color: '#f2d48a', fontSize: 12.5 }}>
                      {et.code} · {et.name}
                    </strong>
                    <div style={{ color: '#fca5a5', marginTop: 2 }}>Curse: {et.curse}</div>
                    <div style={{ color: '#cbd5e1', marginTop: 3 }}>Ability: {et.abilityDesc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {inspectedEternal && (() => {
        const et = ETERNAL_BY_ID[inspectedEternal];
        return (
          <div className="ed-modal-backdrop" onClick={() => setInspectedEternal(null)}>
            <div className="ed-modal-card" style={{ width: 'min(540px, 100%)' }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong className="font-display" style={{ fontSize: 20, color: '#f2d48a' }}>
                  {et.code} · {et.name}
                </strong>
                <button type="button" className="ed-btn" onClick={() => setInspectedEternal(null)}>
                  <X size={15} />
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', gap: 14, alignItems: 'start' }}>
                <img
                  src={ED_ASSETS.eternal(et.id)}
                  alt={et.name}
                  style={{ width: '100%', borderRadius: 10, border: '1.5px solid rgba(218,185,114,0.5)' }}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
                  <div style={{ padding: 8, borderRadius: 7, background: 'rgba(185,28,28,0.2)', border: '1px solid rgba(239,68,68,0.5)', color: '#fecaca' }}>
                    <strong>Curse while unsealed:</strong> {et.curse}
                  </div>
                  <div style={{ padding: 8, borderRadius: 7, background: 'rgba(24,34,50,0.8)', border: '1px solid rgba(218,185,114,0.35)' }}>
                    <strong>Ability Card:</strong> {et.abilityDesc}
                  </div>
                  <div>
                    <strong style={{ color: '#f2d48a', fontSize: 11 }}>8-CARD PRINTED DECK:</strong>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 5 }}>
                      {et.deck.map((spec, i) => (
                        <span
                          key={i}
                          style={{
                            padding: '2px 7px',
                            borderRadius: 5,
                            fontSize: 11,
                            fontWeight: 800,
                            background:
                              spec.kind === 'ability'
                                ? '#1c1917'
                                : spec.kind === 'rare'
                                ? '#f2d48a'
                                : COLOR_HEX[suitColors(spec.suit!)[0]],
                            color: spec.kind === 'rare' ? '#1c1205' : '#fff',
                            border: '1px solid rgba(255,255,255,0.22)',
                          }}
                        >
                          {spec.kind === 'ability'
                            ? '★ Ability'
                            : spec.kind === 'rare'
                            ? 'Rare'
                            : `${suitLabel(spec.suit!)} ${spec.n}`}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {showDiscard && game && (
        <div className="ed-modal-backdrop" onClick={() => setShowDiscard(false)}>
          <div className="ed-modal-card" style={{ width: 'min(640px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong className="font-display" style={{ fontSize: 19, color: '#f2d48a' }}>
                Shared Discard Pile ({game.discard.length} cards)
              </strong>
              <button type="button" className="ed-btn" onClick={() => setShowDiscard(false)}>
                <X size={15} />
              </button>
            </div>
            {game.discard.length === 0 ? (
              <div style={{ fontSize: 13, color: '#94a3b8' }}>No cards have been discarded yet.</div>
            ) : (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[...game.discard].reverse().map((card) => (
                  <div key={card.id} style={{ width: 82 }}>
                    <WoodblockCard card={card} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {zoomBoard && (
        <div className="ed-modal-backdrop" onClick={() => setZoomBoard(false)}>
          <div className="ed-modal-card" style={{ width: 'min(860px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ color: '#f2d48a' }}>Official Eternal Decks Ouroboros Board</strong>
              <button type="button" className="ed-btn" onClick={() => setZoomBoard(false)}>
                <X size={15} />
              </button>
            </div>
            <img
              src={ED_ASSETS.board}
              alt="Eternal Decks Official Board"
              style={{ width: '100%', maxHeight: '76vh', objectFit: 'contain', borderRadius: 8 }}
            />
          </div>
        </div>
      )}
    </>
  );

  // ============================================================================
  // LAN LOBBY SCREEN
  // ============================================================================
  if (lan.roomId && lan.phase === 'lobby' && lan.lobby) {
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
              Each player sees only their own private hand on their device. Coordinate with Communication Discs!
            </p>
          </div>
          <div className="ed-panel" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <span style={{ color: '#86efac', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Wifi size={15} /> {lan.lobby.members.length}/4 Players ({lan.clientsCount} online)
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="ed-btn ed-btn-gold"
                onClick={() => {
                  navigator.clipboard?.writeText(window.location.href).catch(() => {});
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 1800);
                }}
              >
                {copiedLink ? <Check size={14} /> : <Link2 size={14} />}
                {copiedLink ? 'Invite Copied!' : 'Copy Invite Link'}
              </button>
              <button type="button" className="ed-btn" onClick={handleResetToSetup}>
                Leave Lobby
              </button>
            </div>
          </div>
          <div className="ed-panel" style={{ padding: 16 }}>
            <div className="ed-section-label" style={{ marginBottom: 10 }}>SEATED PLAYERS</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
              {lan.lobby.members.map((m, idx) => (
                <div key={m.clientId} style={{ padding: 10, borderRadius: 8, background: 'rgba(10,14,22,0.8)', border: `1.5px solid ${COLOR_HEX[['red', 'blue', 'green', 'yellow'][idx] as Color]}` }}>
                  <div style={{ fontSize: 11, color: '#e6c982', fontWeight: 800 }}>Seat {idx + 1}</div>
                  <div style={{ fontSize: 14, fontWeight: 800 }}>{m.name}</div>
                </div>
              ))}
            </div>
            {lan.error && <p style={{ color: '#fca5a5', marginTop: 10, fontSize: 12.5 }}>{lan.error}</p>}
            <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
              {isHost ? (
                <button type="button" className="ed-btn ed-btn-gold" disabled={!canStart} onClick={startLanMatch}>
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
  }

  // ============================================================================
  // SETUP SCREEN
  // ============================================================================
  if (!game) {
    return (
      <div className="ed" data-testid="ed-root">
        <div className="ed-setup-wrap">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="ed-btn" data-testid="ed-back" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Board Game Hub
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="ed-btn" onClick={() => setShowGuide(true)}>
                <BookOpen size={14} /> Rules &amp; Eternals
              </button>
              <button type="button" className="ed-btn" onClick={() => setZoomBoard(true)}>
                <MapIcon size={14} /> Ouroboros Board
              </button>
            </div>
          </div>

          <div className="ed-hero" style={{ backgroundImage: `url(${ED_ASSETS.cover})` }}>
            <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.14em', color: '#f2d48a', textTransform: 'uppercase' }}>
              Cooperative Deck-Expansion &amp; Card Placement • 1–4 Players
            </div>
            <h1 className="font-display" style={{ margin: '5px 0 8px', fontSize: 34, color: '#fff' }}>
              Eternal Decks
            </h1>
            <p style={{ margin: 0, maxWidth: 640, fontSize: 13.5, color: '#e2dcd0', lineHeight: 1.5 }}>
              {DECK_NOTE}
            </p>
          </div>

          {/* Field Board Preset Selector (Official Workshop Field Cards!) */}
          <div className="ed-panel" style={{ padding: 15 }}>
            <div className="ed-section-label" style={{ marginBottom: 10 }}>
              <span>SELECT FIELD LANE LAYOUT</span>
              <span style={{ fontSize: 10.5, color: '#94a3b8' }}>Official Workshop Field Cards</span>
            </div>
            <div className="ed-preset-grid">
              {STAGE_PRESETS.map((p) => {
                const isSel = preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`ed-preset-card${isSel ? ' is-selected' : ''}`}
                    onClick={() => setPreset(p.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 12.5, color: isSel ? '#fde68a' : '#f3ece0' }}>{p.name}</strong>
                      <span style={{ fontSize: 9.5, fontWeight: 800, padding: '1px 6px', borderRadius: 99, background: 'rgba(218,185,114,0.18)', color: '#f2d48a' }}>
                        {p.difficulty}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 5, marginBottom: 6 }}>
                      {ROW_IDS.map((rid) => (
                        <img
                          key={rid}
                          src={ED_ASSETS.field(p.lanes[rid])}
                          alt={FIELD_NAME[p.lanes[rid]]}
                          style={{ width: 46, borderRadius: 5, border: '1px solid rgba(218,185,114,0.4)' }}
                        />
                      ))}
                    </div>
                    <div style={{ fontSize: 11, color: '#b9b4a8', lineHeight: 1.35 }}>{p.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode Tabs */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button
              type="button"
              className="ed-panel"
              onClick={() => setSetupMode('local')}
              style={{
                padding: '11px 14px',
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
              className="ed-panel"
              onClick={() => setSetupMode('lan')}
              style={{
                padding: '11px 14px',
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
            <div className="ed-panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <span className="ed-section-label">SEATS</span>
                <div style={{ display: 'flex', gap: 6 }} role="group" aria-label="How many seats">
                  {[1, 2, 3, 4].map((seatCount) => (
                    <button
                      key={seatCount}
                      type="button"
                      className={`ed-btn${count === seatCount ? ' ed-btn-gold' : ''}`}
                      aria-pressed={count === seatCount}
                      onClick={() => setSeatCount(seatCount)}
                    >
                      {seatCount === 1 ? 'Solo (+2 AI)' : `${seatCount} Players`}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
                {drafts.map((row, index) => {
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
                        <label style={{ fontSize: 11.5, color: '#cbd5e1', display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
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

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="ed-btn ed-btn-gold"
                  data-testid="ed-sit"
                  style={{ padding: '10px 22px', fontSize: 14 }}
                  onClick={sit}
                >
                  <Play size={16} /> Sit at the Table
                </button>
              </div>
            </div>
          ) : (
            <div className="ed-panel" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ed-section-label">HOST OR JOIN A LAN CO-OP ROOM</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  value={lanPlayerName}
                  onChange={(e) => setLanPlayerName(e.target.value)}
                  placeholder="Your display name"
                  style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid rgba(218,185,114,0.35)', background: '#0a0e16', color: '#fff', fontSize: 13 }}
                />
                <button
                  type="button"
                  className="ed-btn ed-btn-gold"
                  onClick={() => {
                    const code = sanitizeRoomCode(joinCodeInput || `ETD${Math.floor(100 + Math.random() * 900)}`);
                    void lan.createLobby(code, lanPlayerName.trim() || 'Host');
                  }}
                >
                  <Radio size={14} /> Host New Room
                </button>
                <input
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(sanitizeRoomCode(e.target.value))}
                  placeholder="ROOM CODE"
                  style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid rgba(218,185,114,0.35)', background: '#0a0e16', color: '#fff', fontSize: 13, width: 125, textTransform: 'uppercase' }}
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
  }

  // ============================================================================
  // ACTIVE TABLETOP SCREEN
  // ============================================================================
  const activePreset = presetById(game.preset);
  const selectedJewelCards = viewerPlayer
    ? jewelIds.flatMap((id) => {
        const c = viewerPlayer.hand.find((item) => item.id === id);
        return c ? [c] : [];
      })
    : [];

  return (
    <div className="ed" data-testid="ed-root">
      {/* TOP BAR WITH SHARED SPIRIT-ISLAND-STYLE MENU */}
      <header className="ed-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="font-display" style={{ fontSize: 18, fontWeight: 900, color: '#f2d48a', letterSpacing: '0.06em' }}>
            ETERNAL DECKS
          </span>
          <span
            style={{
              padding: '3px 9px',
              borderRadius: 99,
              background: 'rgba(218,185,114,0.16)',
              border: '1px solid rgba(218,185,114,0.4)',
              color: '#f2d48a',
              fontSize: 11,
              fontWeight: 800,
            }}
          >
            {activePreset.name}
          </span>
          {actorPlayer && !game.outcome && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '3px 9px',
                borderRadius: 99,
                background: 'rgba(15,23,42,0.85)',
                border: `1.5px solid ${COLOR_HEX[actorPlayer.color]}`,
                fontSize: 11.5,
                fontWeight: 800,
              }}
            >
              <img src={ED_ASSETS.tokens.disc[actorPlayer.color]} alt={actorPlayer.color} style={{ width: 15, height: 15 }} />
              {actorPlayer.name}
              {actorPlayer.ai ? ' (AI…)' : "'s Turn"}
            </span>
          )}
        </div>

        {/* Visual Star & Heart Meters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '3px 9px',
              borderRadius: 8,
              background: 'rgba(242,212,138,0.1)',
              border: '1px solid rgba(242,212,138,0.32)',
            }}
            aria-label={`${game.stars.length} of 4 stars`}
          >
            {STAR_ORDER.map((star) => {
              const lit = game.stars.includes(star);
              return (
                <img
                  key={star}
                  src={ED_ASSETS.tokens.star}
                  alt={STAR_LABEL[star]}
                  title={`${lit ? '✓ EARNED: ' : ''}${STAR_LABEL[star]}`}
                  style={{
                    width: 21,
                    height: 21,
                    opacity: lit ? 1 : 0.24,
                    filter: lit ? 'drop-shadow(0 0 6px rgba(250,204,21,0.9))' : 'grayscale(1)',
                  }}
                />
              );
            })}
            <strong style={{ color: '#fde047', fontSize: 12.5, marginLeft: 4 }}>{game.stars.length}/4</strong>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '3px 8px',
              borderRadius: 8,
              background: 'rgba(239,68,68,0.12)',
              border: '1px solid rgba(239,68,68,0.32)',
            }}
            title="Shared Hearts — Spend 1 Heart to pass a card to a teammate"
          >
            {[0, 1, 2].map((i) => (
              <img
                key={i}
                src={ED_ASSETS.tokens.heart}
                alt="Heart"
                style={{
                  width: 19,
                  height: 19,
                  opacity: i < game.hearts ? 1 : 0.2,
                  filter: i < game.hearts ? undefined : 'grayscale(1)',
                }}
              />
            ))}
          </div>

          <span style={{ fontSize: 11.5, fontWeight: 800, color: '#e2dcd0' }} title="Stage Cards played (Phoenix, Mermaid, King abilities)">
            Stage Cards: <strong style={{ color: '#f2d48a' }}>{game.stageCards}/3</strong>
          </span>

          <GameMenu
            theme="temple"
            lan={
              lan.roomId
                ? {
                    roomId: lan.roomId,
                    connected: lan.connected,
                    clientsCount: lan.clientsCount,
                  }
                : null
            }
            seed={game.seed}
            infoItems={[
              {
                id: 'preset',
                icon: <Sparkles size={14} />,
                label: activePreset.name,
              },
            ]}
            actions={[
              {
                id: 'guide',
                label: 'Rules & Eternals Compendium',
                icon: <HelpCircle size={15} />,
                onClick: () => setShowGuide(true),
              },
              {
                id: 'board',
                label: 'Inspect Ouroboros Board',
                icon: <MapIcon size={15} />,
                onClick: () => setZoomBoard(true),
              },
              {
                id: 'log',
                label: showLog ? 'Hide Turn Log' : 'Show Turn Log',
                icon: <BookOpen size={15} />,
                onClick: () => setShowLog((v) => !v),
              },
            ]}
            onNewGame={handleResetToSetup}
            newGameLabel={lan.roomId ? 'Leave room' : 'New game'}
            onBackHome={onBackHome}
          />
        </div>
      </header>

      {/* HOTSEAT PRIVACY CURTAIN */}
      {curtain && actorPlayer ? (
        <section className="ed-curtain">
          <img
            src={ED_ASSETS.tokens.disc[actorPlayer.color]}
            alt={actorPlayer.color}
            style={{ width: 54, height: 54, marginBottom: 8 }}
          />
          <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.14em', color: '#f2d48a', textTransform: 'uppercase' }}>
            Pass the Tabletop
          </div>
          <h2 className="font-display" style={{ margin: '6px 0 8px', fontSize: 28 }}>
            {actorPlayer.name}
          </h2>
          <p style={{ color: '#cbd5e1', fontSize: 13.5, margin: '0 0 18px' }}>
            {COLOR_NAME[actorPlayer.color]} · {ENERGY[actorPlayer.color]}. Number cards stay private until you sit.
          </p>
          <button
            type="button"
            className="ed-btn ed-btn-gold"
            data-testid="ed-curtain"
            style={{ padding: '10px 22px', fontSize: 14 }}
            onClick={() => setSeen(actor)}
          >
            I&apos;m {actorPlayer.name}
          </button>
        </section>
      ) : (
        <div className="ed-workspace">
          {/* LEFT HERO BOARD: REVIVAL ALTAR + 3 ILLUSTRATED FIELD LANES + FLOWING RIVER */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* OUTCOME BANNER */}
            {game.outcome && (
              <div
                className="ed-panel"
                role="status"
                style={{
                  padding: '14px 18px',
                  borderColor: game.outcome === 'win' ? '#fde047' : '#ef4444',
                  background:
                    game.outcome === 'win'
                      ? 'linear-gradient(90deg, rgba(22, 68, 42, 0.92), rgba(38, 32, 16, 0.92))'
                      : 'linear-gradient(90deg, rgba(84, 20, 26, 0.92), rgba(28, 16, 22, 0.92))',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Trophy size={30} color={game.outcome === 'win' ? '#fde047' : '#fca5a5'} />
                  <div>
                    <strong className="font-display" style={{ fontSize: 22, color: game.outcome === 'win' ? '#fde68a' : '#fecaca' }}>
                      {game.outcome === 'win' ? 'Victory! Four Stars Lit!' : 'The Eternal Cycle Stops'}
                    </strong>
                    <div style={{ fontSize: 13, color: '#e2dcd0' }}>{game.reason}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="ed-btn ed-btn-gold" onClick={handleResetToSetup}>
                    Play Again
                  </button>
                  <button type="button" className="ed-btn" onClick={onBackHome}>
                    Back to Hub
                  </button>
                </div>
              </div>
            )}

            {/* REVIVAL ALTAR (AWAKENED ETERNALS & ACTIVE CURSES) */}
            <div className="ed-panel" style={{ padding: '9px 11px' }}>
              <div className="ed-section-label" style={{ marginBottom: 7 }}>
                <span>
                  <Gem size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                  REVIVAL ALTAR ({game.revival.length}/9 AWAKENED · {game.revival.filter((r) => r.jewel).length} SEALED)
                </span>
                <span style={{ fontSize: 10, color: '#94a3b8' }}>
                  Click any portrait to inspect its 8-card deck
                </span>
              </div>

              {game.revival.length === 0 ? (
                <div style={{ fontSize: 12, color: '#94a3b8', padding: '4px 2px' }}>
                  No Eternals awakened yet. Fill all 4 slots of any lane to awaken an Eternal and add their 8-card deck!
                </div>
              ) : (
                <div className="ed-revival-strip">
                  {game.revival.map((slot, index) => {
                    const et = ETERNAL_BY_ID[slot.eternal];
                    const canSealNow =
                      canAct &&
                      !slot.jewel &&
                      ((game.pending?.kind === 'witch' && Boolean(jewelRecipe)) ||
                        (jewelOn && Boolean(jewelRecipe) && recipeWorks(jewelRecipe!, selectedJewelCards)));
                    return (
                      <div
                        key={`${slot.eternal}-${index}`}
                        className={`ed-eternal-chip${slot.jewel ? ' is-sealed' : ''}${canSealNow ? ' is-target' : ''}`}
                        onClick={() => {
                          if (canSealNow && jewelRecipe) {
                            if (game.pending?.kind === 'witch') {
                              act({ type: 'witch', recipe: jewelRecipe, target: index });
                            } else {
                              act({ type: 'jewel', recipe: jewelRecipe, cardIds: jewelIds, target: index });
                            }
                          } else {
                            setInspectedEternal(slot.eternal);
                          }
                        }}
                        title={
                          canSealNow
                            ? `Click to seal ${et.name}'s curse with a Jewel!`
                            : `${et.name}: ${slot.jewel ? 'Curse sealed by Jewel!' : et.curse}`
                        }
                      >
                        <img src={ED_ASSETS.eternal(slot.eternal)} alt={et.name} style={{ width: '100%', display: 'block', aspectRatio: '0.78', objectFit: 'cover', objectPosition: 'top' }} />
                        {slot.jewel && <img src={ED_ASSETS.tokens.jewel} alt="Jewel Sealed" className="ed-jewel-stamp" />}
                        <div
                          style={{
                            padding: '3px 4px',
                            fontSize: 9.5,
                            fontWeight: 800,
                            textAlign: 'center',
                            background: slot.jewel ? 'rgba(22,101,52,0.85)' : 'rgba(127,29,29,0.9)',
                            color: slot.jewel ? '#bbf7d0' : '#fecaca',
                            lineHeight: 1.2,
                          }}
                        >
                          <div>{et.name}</div>
                          <div style={{ fontSize: 8.5, fontWeight: 600, opacity: 0.92 }}>
                            {canSealNow ? '✨ SEAL NOW' : slot.jewel ? 'Sealed ✓' : et.curse.split(' ')[0] + ' blocked'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3 ILLUSTRATED FIELD LANES */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {ROW_IDS.map((rowId) => {
                const row = game.rows[rowId];
                const faces = selected && !choosing && canAct ? legalFaces(game, selected, rowId) : [];
                const canPlayHere = faces.length > 0;
                const isWakingRow = game.pending?.kind === 'revive' && game.pending.row === rowId;
                const isCampChoice = game.pending?.kind === 'camp' && game.pending.options.includes(rowId);

                return (
                  <article
                    key={rowId}
                    className={`ed-lane${canPlayHere || isWakingRow || isCampChoice ? ' is-legal' : ''}${
                      row.closed ? ' is-closed' : ''
                    }`}
                  >
                    {/* Official Field Rule Card */}
                    <div>
                      <div
                        className="ed-field-card-box"
                        title={`${FIELD_NAME[row.rule]} — ${RULE_LINE[row.rule]}`}
                        onClick={() => setZoomBoard(true)}
                      >
                        <img src={ED_ASSETS.field(row.rule)} alt={FIELD_NAME[row.rule]} />
                      </div>
                      <div style={{ textAlign: 'center', marginTop: 4 }}>
                        <div style={{ fontSize: 11.5, fontWeight: 850, color: '#f2d48a' }}>{FIELD_NAME[row.rule]}</div>
                        <div style={{ fontSize: 9.5, color: '#cbd5e1', lineHeight: 1.2 }}>{RULE_LINE[row.rule]}</div>
                        <div style={{ fontSize: 10, fontWeight: 800, color: row.closed ? '#94a3b8' : '#7dd3fc', marginTop: 1 }}>
                          {row.closed ? 'Closed' : `Lap ${row.lap}/4`}
                        </div>
                      </div>
                    </div>

                    {/* 4 Card Slots */}
                    <div className="ed-slots">
                      {row.cards.map((slot, index) => {
                        const body =
                          slot.kind === 'mark' ? (
                            <div className="ed-pit" style={{ borderStyle: 'solid', borderColor: '#f2d48a', color: '#f2d48a' }}>
                              <img src={ED_ASSETS.field('camp')} alt="Camp Mark" style={{ width: '80%', borderRadius: 4 }} />
                            </div>
                          ) : (
                            <WoodblockCard
                              card={slot.card}
                              face={slot.card.kind === 'number' ? placedFace(slot) : 'a'}
                              wild={slot.wild}
                            />
                          );
                        if (game.pending?.kind === 'swap' && slot.kind === 'card' && !row.closed) {
                          return (
                            <button
                              key={`${rowId}-${index}`}
                              type="button"
                              disabled={!canAct}
                              data-testid={`ed-swap-${rowId}-${index}`}
                              onClick={() => act({ type: 'swap', row: rowId, index })}
                              style={{ padding: 0, background: 'transparent', border: '2px solid #fde047', borderRadius: 9, cursor: 'pointer' }}
                            >
                              {body}
                            </button>
                          );
                        }
                        return <div key={`${rowId}-${index}`}>{body}</div>;
                      })}

                      {/* Interactive Next Open Slot */}
                      {!row.closed && row.cards.length < 4 && canPlayHere && (
                        faces.length === 1 ? (
                          <button
                            type="button"
                            className="ed-pit is-play-slot"
                            data-testid={`ed-play-${rowId}`}
                            onClick={() => playRow(rowId, faces[0])}
                          >
                            <Sparkles size={15} />
                            <span>Play Here</span>
                          </button>
                        ) : (
                          <div className="ed-pit is-play-slot" style={{ padding: 4, cursor: 'default' }}>
                            <span style={{ fontSize: 9.5 }}>Flip Dual:</span>
                            {faces.map((f) => {
                              const [cA, cB]: [Color, Color] =
                                selected?.kind === 'number' ? suitColors(selected.suit) : ['red', 'green'];
                              const leftCol: Color = f === 'b' ? cB : cA;
                              return (
                                <button
                                  key={f}
                                  type="button"
                                  className="ed-btn ed-btn-gold"
                                  data-testid={`ed-play-${rowId}-${f}`}
                                  style={{ padding: '2px 5px', fontSize: 9.5, width: '100%' }}
                                  onClick={() => playRow(rowId, f)}
                                >
                                  {COLOR_NAME[leftCol]} ←
                                </button>
                              );
                            })}
                          </div>
                        )
                      )}

                      {/* Remaining Empty Pits */}
                      {Array.from(
                        { length: Math.max(0, 4 - row.cards.length - (!row.closed && canPlayHere ? 1 : 0)) },
                        (_, idx) => (
                          <div key={`pit_${idx}`} className="ed-pit">
                            <span>{row.cards.length + idx + 1 + (canPlayHere ? 1 : 0)}</span>
                          </div>
                        )
                      )}
                    </div>

                    {/* Sleeping Eternals Waiting on This Lane */}
                    <div className="ed-sleeping-row">
                      {game.sleeping[rowId].length === 0 ? (
                        <span style={{ fontSize: 10.5, color: '#94a3b8', fontStyle: 'italic' }}>
                          {row.closed
                            ? 'Row complete'
                            : rowId === 'bot'
                            ? 'Lap 4 → ★ Star!'
                            : rowId === 'mid'
                            ? 'Lap 4 → ❤️ All Hearts!'
                            : 'Lap 4 → Camp Mark!'}
                        </span>
                      ) : (
                        game.sleeping[rowId].map((etId) => {
                          const et = ETERNAL_BY_ID[etId];
                          const wakeClick = isWakingRow && canAct;
                          return (
                            <button
                              key={etId}
                              type="button"
                              className={`ed-sleeping-card${wakeClick ? ' is-waking' : ''}`}
                              title={wakeClick ? `Click to Awaken ${et.name}! (${et.curse})` : `${et.name} — ${et.curse} (Click to inspect)`}
                              onClick={() => {
                                if (wakeClick) act({ type: 'revive', eternal: etId });
                                else setInspectedEternal(etId);
                              }}
                            >
                              <img src={ED_ASSETS.eternal(etId)} alt={et.name} style={{ width: '100%', display: 'block', aspectRatio: '0.72', objectFit: 'cover' }} />
                              <div style={{ padding: '2px 3px', fontSize: 9.5, fontWeight: 800, textAlign: 'center', color: wakeClick ? '#fde047' : '#e2dcd0', background: 'rgba(8,11,17,0.9)' }}>
                                {wakeClick ? `Wake ${et.name}` : et.name}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* FLOWING RIVER BAR */}
            <div className="ed-river-bar">
              <div style={{ minWidth: 115 }}>
                <div className="ed-section-label" style={{ color: '#7dd3fc' }}>
                  <span>
                    <Waves size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                    THE RIVER ({game.river.length}/5)
                  </span>
                </div>
                <div style={{ fontSize: 10.5, color: game.rarePile === 0 ? '#fca5a5' : '#cbd5e1', marginTop: 2 }}>
                  {game.rarePile === 0 ? '⚠ 0 Rares left — 5th card LOSES!' : `5th card grants a Wild Rare`}
                </div>
              </div>

              <div className="ed-river-slots" aria-label="River">
                {game.river.map((card) => (
                  <div key={card.id} style={{ width: 60 }}>
                    <WoodblockCard card={card} compact />
                  </div>
                ))}
                {Array.from({ length: Math.max(0, 5 - game.river.length) }, (_, idx) => {
                  const isNextRiver = idx === 0 && Boolean(selected) && !choosing && canAct && selected?.kind !== 'ability';
                  return isNextRiver ? (
                    <button
                      key={`riv_play`}
                      type="button"
                      data-testid="ed-river"
                      className="ed-river-slot"
                      style={{
                        border: '2px solid #38bdf8',
                        background: 'rgba(56,189,248,0.18)',
                        color: '#e0f2fe',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                      onClick={() => selected && act({ type: 'river', cardId: selected.id })}
                    >
                      + River
                    </button>
                  ) : (
                    <div key={`riv_empty_${idx}`} className="ed-river-slot">
                      ≈
                    </div>
                  );
                })}
              </div>

              {/* River Rare Bonus Pile */}
              <div
                style={{
                  marginLeft: 'auto',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '5px 9px',
                  borderRadius: 8,
                  background: game.rarePile === 0 ? 'rgba(127,29,29,0.55)' : 'rgba(10,16,26,0.75)',
                  border: `1.5px solid ${game.rarePile === 0 ? '#ef4444' : 'rgba(242,212,138,0.45)'}`,
                }}
              >
                <img src={ED_ASSETS.rare} alt="Rare Pile" style={{ width: 34, borderRadius: 4, opacity: game.rarePile > 0 ? 1 : 0.25 }} />
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, color: '#f2d48a' }}>RARE PILE</div>
                  <div style={{ fontSize: 15, fontWeight: 900, color: game.rarePile === 0 ? '#fca5a5' : '#fff' }}>
                    ×{game.rarePile}
                  </div>
                </div>
              </div>
            </div>

            {/* TACTILE FANNED HAND DOCK + PERSONAL DECK & SHARED DISCARD */}
            {(() => {
              const handVisible = Boolean(viewerPlayer && showPrivate(viewerPlayer.id));
              const handCards = viewerPlayer?.hand ?? [];
              const handTotal = handCards.length;
              const isViewerTurn = Boolean(canAct && !choosing && viewerPlayer && viewer === actor);
              const anyRecipeAcceptsAbility = game.recipes.some((rid) => rid === 'any2' || rid === 'any3');
              const topDiscard = game.discard[game.discard.length - 1] ?? null;
              const discardedRareCount = game.discard.filter((c) => c.kind === 'rare').length;

              const isCardPlayable = (card: Card) => {
                if (!isViewerTurn) return false;
                if (jewelOn) return card.kind !== 'ability' || anyRecipeAcceptsAbility;
                return (
                  card.kind === 'ability' ||
                  ROW_IDS.some((rid) => legalFaces(game, card, rid).length > 0)
                );
              };

              const isCardMarked = (card: Card) =>
                jewelOn ? jewelIds.includes(card.id) : selectedId === card.id;

              const handStatusText = !viewerPlayer
                ? 'Spectating'
                : !handVisible
                ? 'Private Hand'
                : choosing
                ? 'Resolve prompt first'
                : !isViewerTurn
                ? 'Hover cards to inspect'
                : jewelOn
                ? `Jewel Forge · ${jewelIds.length} picked`
                : selected
                ? selected.kind === 'ability'
                  ? `Selected: ${ETERNAL_BY_ID[selected.eternal].name} Ability`
                  : selected.kind === 'rare'
                  ? 'Selected: Wild Rare — pick a glowing lane or River'
                  : `Selected: ${suitLabel(selected.suit)} ${selected.n} — pick a glowing lane or action`
                : 'Your Turn — Pick a card';

              return (
                <section
                  className={`ed-hand-dock-panel${isViewerTurn ? ' is-active-turn' : ''}`}
                  aria-label="Player hand"
                >
                  <div className="ed-hand-dock-header">
                    <div className="ed-section-label">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        {viewerPlayer && (
                          <img
                            src={ED_ASSETS.tokens.disc[viewerPlayer.color]}
                            alt={viewerPlayer.color}
                            style={{ width: 16, height: 16 }}
                          />
                        )}
                        {viewerPlayer ? `${viewerPlayer.name}'S HAND (${handTotal})` : 'HAND'}
                      </span>
                    </div>
                    <span
                      className={`ed-hand-status-pill${
                        jewelOn ? ' is-jewel' : isViewerTurn ? ' is-active' : ''
                      }`}
                    >
                      {handStatusText}
                    </span>
                  </div>

                  <div className="ed-hand-dock">
                    {/* Personal Draw Deck Stack */}
                    {viewerPlayer && (
                      <div
                        className={`ed-pile-stack is-deck${
                          viewerPlayer.deck.length > 0 ? ' has-cards' : ' is-empty'
                        }`}
                        title={`${viewerPlayer.name}'s Draw Deck (${viewerPlayer.deck.length} cards remaining)`}
                      >
                        {viewerPlayer.deck.length > 0 ? (
                          <div className="ed-pile-cardback">
                            <img src={ED_ASSETS.tokens.star} alt="" aria-hidden="true" draggable={false} />
                            <span style={{ fontSize: 8.5, fontWeight: 900, letterSpacing: '0.1em', color: '#f2d48a' }}>
                              ETERNAL
                            </span>
                          </div>
                        ) : (
                          <span className="ed-pile-empty-text">Empty</span>
                        )}
                        <span className="ed-pile-label">Deck {viewerPlayer.deck.length}</span>
                      </div>
                    )}

                    {/* Fanned Hand Cards (shared hub CardHandFan) */}
                    <CardHandFan
                      className="ed-hand-fan"
                      testId="ed-hand"
                      items={handVisible && viewerPlayer ? handCards : []}
                      getKey={(card) => card.id}
                      maxStepDeg={3.8}
                      arcDepth={2.2}
                      isSelected={isCardMarked}
                      isPlayable={isCardPlayable}
                      isDim={(card) => !isCardPlayable(card)}
                      getCardClassName={(card) => {
                        const marked = isCardMarked(card);
                        return [
                          'ed-fan-card',
                          isCardPlayable(card) ? 'is-playable' : '',
                          !isViewerTurn ? 'is-standby' : '',
                          card.kind === 'ability' ? 'is-ability' : '',
                          card.kind === 'rare' ? 'is-rare' : '',
                          marked && jewelOn ? 'is-jewel-pick' : '',
                        ]
                          .filter(Boolean)
                          .join(' ');
                      }}
                      empty={
                        <div className="ed-hand-hidden">
                          {handVisible && viewerPlayer
                            ? 'No cards remaining in hand.'
                            : 'Hands stay private while partners act.'}
                        </div>
                      }
                      renderItem={(card) => {
                        const marked = isCardMarked(card);
                        return (
                          <button
                            type="button"
                            className="ed-fan-card-btn"
                            data-testid="ed-card"
                            aria-disabled={!canAct || choosing}
                            aria-pressed={marked}
                            tabIndex={canAct && !choosing ? 0 : -1}
                            onClick={() => {
                              if (!canAct || choosing) return;
                              if (jewelOn) {
                                setJewelIds((ids) =>
                                  ids.includes(card.id)
                                    ? ids.filter((id) => id !== card.id)
                                    : [...ids, card.id]
                                );
                                return;
                              }
                              setSelectedId((cur) => (cur === card.id ? null : card.id));
                            }}
                          >
                            <WoodblockCard card={card} />
                            {marked && jewelOn && (
                              <span className="ed-fan-card-pip" aria-hidden="true">
                                ✦
                              </span>
                            )}
                          </button>
                        );
                      }}
                    />

                    {/* Shared Discard Pile Stack */}
                    <button
                      type="button"
                      className={`ed-pile-stack is-discard is-clickable${
                        game.discard.length > 0 ? ' has-cards' : ' is-empty'
                      }`}
                      onClick={() => setShowDiscard(true)}
                      title={`Shared Discard Pile (${game.discard.length} cards${
                        discardedRareCount > 0 ? `, including ${discardedRareCount} Rare` : ''
                      }) — click to inspect`}
                    >
                      {topDiscard ? (
                        <div className="ed-pile-top-card">
                          <WoodblockCard card={topDiscard} compact />
                        </div>
                      ) : (
                        <span className="ed-pile-empty-text">Discard</span>
                      )}
                      <span className="ed-pile-label">Discard {game.discard.length}</span>
                    </button>
                  </div>
                </section>
              );
            })()}
          </div>

          {/* RIGHT COMMAND COLUMN: ACTION DOCK + JEWEL FORGE + TEAMMATES */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* PROMPT & CONTEXTUAL ACTION DOCK */}
            <div className="ed-panel" data-testid="ed-dock" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div
                data-testid="ed-prompt"
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  color: '#fde68a',
                  lineHeight: 1.35,
                }}
              >
                {aiThinking ? `${actorPlayer?.name ?? 'Partner'} is planning a play…` : promptLine(game)}
              </div>

              {note && (
                <div role="alert" style={{ padding: '6px 9px', borderRadius: 6, background: 'rgba(127,29,29,0.65)', border: '1px solid #ef4444', fontSize: 11.5, color: '#fecaca' }}>
                  {note}
                </div>
              )}

              {/* Pending Choices */}
              {game.pending?.kind === 'revive' && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {game.pending.options.map((etId) => (
                    <button key={etId} type="button" className="ed-btn ed-btn-gold" disabled={!canAct} onClick={() => act({ type: 'revive', eternal: etId })}>
                      Wake {ETERNAL_BY_ID[etId].name}
                    </button>
                  ))}
                </div>
              )}

              {game.pending?.kind === 'camp' && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {game.pending.options.map((rid) => (
                    <button key={rid} type="button" className="ed-btn ed-btn-gold" disabled={!canAct} onClick={() => act({ type: 'camp', row: rid })}>
                      Place Camp on {FIELD_NAME[game.rows[rid].rule]}
                    </button>
                  ))}
                </div>
              )}

              {game.pending?.kind === 'witch' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ fontSize: 11, color: '#e2dcd0' }}>1. Pick a free Jewel recipe (not 1-5-9):</div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {game.recipes
                      .filter((id) => id !== 'one-five-nine')
                      .map((id) => (
                        <button
                          key={id}
                          type="button"
                          className={`ed-btn${jewelRecipe === id ? ' ed-btn-gold' : ''}`}
                          disabled={!canAct}
                          onClick={() => setJewelRecipe(id)}
                        >
                          {recipeById(id).name}
                        </button>
                      ))}
                  </div>
                  {jewelRecipe && (
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {game.revival.map((slot, index) =>
                        slot.jewel ? null : (
                          <button
                            key={index}
                            type="button"
                            className="ed-btn ed-btn-gold"
                            disabled={!canAct}
                            onClick={() => act({ type: 'witch', recipe: jewelRecipe, target: index })}
                          >
                            Seal {ETERNAL_BY_ID[slot.eternal].name}
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Selected Card Action Buttons */}
              {!choosing && selected && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {selected.kind === 'ability' && (
                    <div style={{ fontSize: 11.5, color: '#cbd5e1', background: 'rgba(10,14,22,0.7)', padding: '6px 8px', borderRadius: 6 }}>
                      <strong>{ETERNAL_BY_ID[selected.eternal].name}:</strong> {ETERNAL_BY_ID[selected.eternal].abilityDesc}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {selected.kind === 'ability' && (
                      <button
                        type="button"
                        className="ed-btn ed-btn-gold"
                        disabled={!canAct}
                        onClick={() => act({ type: 'ability', cardId: selected.id })}
                      >
                        <Sparkles size={13} /> Use {ETERNAL_BY_ID[selected.eternal].name}
                      </button>
                    )}
                    {ROW_IDS.map((rid) =>
                      legalFaces(game, selected, rid).map((face) => (
                        <button
                          key={`${rid}-${face}`}
                          type="button"
                          className="ed-btn ed-btn-gold"
                          disabled={!canAct}
                          data-testid={`ed-play-${rid}-${face}`}
                          onClick={() => playRow(rid, face)}
                        >
                          {FIELD_NAME[game.rows[rid].rule]}
                          {selected.kind === 'number' && suitColors(selected.suit)[0] !== suitColors(selected.suit)[1]
                            ? ` (${COLOR_NAME[face === 'b' ? suitColors(selected.suit)[1] : suitColors(selected.suit)[0]][0]}←)`
                            : ''}
                        </button>
                      ))
                    )}
                    <button
                      type="button"
                      className="ed-btn"
                      disabled={!canAct}
                      onClick={() => act({ type: 'river', cardId: selected.id })}
                    >
                      <Waves size={12} /> River
                    </button>
                    {game.hearts > 0 &&
                      game.players.length > 1 &&
                      game.players.map((p) =>
                        p.id === actor ? null : (
                          <button
                            key={p.id}
                            type="button"
                            className="ed-btn"
                            disabled={!canAct}
                            onClick={() => act({ type: 'give', cardId: selected.id, to: p.id })}
                          >
                            Pass → {p.name} (1❤️)
                          </button>
                        )
                      )}
                  </div>
                </div>
              )}

              {/* Forge a Jewel Mode Toggle */}
              {!choosing && game.revival.some((slot) => !slot.jewel) && (
                <div style={{ borderTop: '1px solid rgba(218,185,114,0.2)', paddingTop: 8 }}>
                  <button
                    type="button"
                    className={`ed-btn${jewelOn ? ' ed-btn-gold' : ''}`}
                    style={{ width: '100%' }}
                    aria-pressed={jewelOn}
                    disabled={!canAct}
                    onClick={() => {
                      setJewelOn((on) => !on);
                      setSelectedId(null);
                      setJewelIds([]);
                      setJewelRecipe(null);
                    }}
                  >
                    <Gem size={14} /> {jewelOn ? 'Cancel Jewel Forge' : `Forge a Jewel (${game.recipes.length} recipes left)`}
                  </button>

                  {jewelOn && (
                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ fontSize: 11, color: '#cbd5e1' }}>
                        Click cards in your hand ({jewelIds.length} picked), pick a matching recipe, then choose an unsealed Eternal:
                      </div>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {game.recipes.map((rid) => {
                          const def = recipeById(rid);
                          const valid = recipeWorks(rid, selectedJewelCards);
                          return (
                            <button
                              key={rid}
                              type="button"
                              disabled={!valid || !canAct}
                              className={`ed-btn${jewelRecipe === rid ? ' ed-btn-gold' : ''}`}
                              style={{
                                padding: '3px 7px',
                                fontSize: 10.5,
                                borderColor: valid ? '#4ade80' : undefined,
                              }}
                              onClick={() => setJewelRecipe(rid)}
                            >
                              {valid ? '✓ ' : ''}
                              {def.name}
                            </button>
                          );
                        })}
                      </div>
                      {jewelRecipe && recipeWorks(jewelRecipe, selectedJewelCards) && (
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          {game.revival.map((slot, index) =>
                            slot.jewel ? null : (
                              <button
                                key={index}
                                type="button"
                                className="ed-btn ed-btn-gold"
                                disabled={!canAct}
                                onClick={() =>
                                  act({ type: 'jewel', recipe: jewelRecipe, cardIds: jewelIds, target: index })
                                }
                              >
                                Seal {ETERNAL_BY_ID[slot.eternal].name}
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* TEAMMATES & COMMUNICATION DISCS */}
            <div className="ed-panel" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 7 }}>
              <div className="ed-section-label">
                <span>
                  <Users size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  TEAMMATES &amp; SIGNAL DISCS
                </span>
              </div>
              {game.players.map((p) => {
                const isTurn = p.id === actor && !game.outcome;
                return (
                  <div
                    key={p.id}
                    style={{
                      padding: '7px 9px',
                      borderRadius: 8,
                      background: 'rgba(10,14,22,0.8)',
                      border: `1.5px solid ${isTurn ? '#fde047' : COLOR_HEX[p.color]}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800, fontSize: 12.5 }}>
                        <img src={ED_ASSETS.tokens.disc[p.color]} alt={p.color} style={{ width: 18, height: 18 }} />
                        {p.name}
                      </span>
                      <span style={{ fontSize: 10.5, color: '#cbd5e1' }}>
                        Hand {p.hand.length} · Deck {p.deck.length}
                      </span>
                    </div>
                    {showPrivate(p.id) && p.id !== viewer && (
                      <div style={{ display: 'flex', gap: 5, marginTop: 6, flexWrap: 'wrap' }}>
                        {p.hand.map((c) => (
                          <div key={c.id} style={{ width: 52 }}>
                            <WoodblockCard card={c} compact />
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 5, marginTop: 6, alignItems: 'center' }}>
                      <span style={{ fontSize: 10, color: '#94a3b8' }}>Discs:</span>
                      {([0, 1] as const).map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          className="ed-btn"
                          style={{ padding: '2px 7px', fontSize: 10 }}
                          disabled={!canAct || choosing || p.id !== actor}
                          title="Click to move your Communication Disc to signal a lane or the River"
                          onClick={() => act({ type: 'disc', slot, at: nextSignal(p.discs[slot]) })}
                        >
                          {signalLabelForState(p.discs[slot])}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* CHRONICLE LOG */}
            {showLog && (
              <div className="ed-panel" style={{ padding: 10 }}>
                <div className="ed-section-label" style={{ marginBottom: 6 }}>TABLE CHRONICLE</div>
                <div style={{ maxHeight: 170, overflowY: 'auto', fontSize: 11, color: '#cbd5e1', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {game.log.map((line, i) => (
                    <div key={i} style={{ borderBottom: '1px solid rgba(218,185,114,0.12)', paddingBottom: 3 }}>
                      {line}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {renderModals()}
    </div>
  );
}
