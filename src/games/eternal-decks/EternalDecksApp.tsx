import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Gem,
  Heart,
  HelpCircle,
  Keyboard,
  Link2,
  Lock,
  Map as MapIcon,
  Play,
  Radio,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Waves,
  Wifi,
  X,
  ZoomIn,
} from 'lucide-react';
import { copyTextToClipboard } from '../../hub/clipboard';
import { buildRoomInviteUrl, generateNumericRoomCode } from '../../hub/lanNetwork';
import { CardHandFan } from '../../hub/CardHandFan';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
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
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import { ED_CUTOUT_ASSETS } from './edCutoutAssets';
import {
  COLOR_HEX,
  COLOR_NAME,
  ED_ASSETS,
  ETERNAL_BY_ID,
  FIELD_NAME,
  presetById,
  recipeById,
  ROW_IDS,
  RULE_LINE,
  modesFor,
  RIVER_RECIPES,
  STAGE_PRESETS,
  stageTitle,
  STAR_LABEL,
  suitColors,
  suitLabel,
  type EternalDef,
} from './data';
import {
  activeCurses as cursesFor,
  actorSeat,
  apply,
  bonusOptions,
  canSoloDraw,
  createGame,
  discProblem,
  isOpenSkull,
  jewelTargets,
  legalFaces,
  openRecipes,
  placeProblem,
  promptLine,
  recipeWorks,
  revivedSlots,
  riverProblem,
  rowNeed,
  stageOf,
  starsInPlay,
  takeAiTurn,
  twoCardProblem,
  whiteSkullSpots,
  witchOffers,
  witchRiverOffers,
  type RevivedSlot,
} from './engine';
import {
  cardImage,
  cardTitle,
  ChoiceBar,
  EVENT_BADGE,
  EventDetails,
  eventImage,
  leadEvent,
  SPECIAL_TEXT,
  StagePicker,
  StageStrip,
} from './StagePanels';
import { EternalHelpCard, type HelpTarget } from './EternalHelpCard';
import type {
  Action,
  Card,
  Color,
  EternalState,
  Face,
  FieldRule,
  GameEvent,
  ModeId,
  PlacedCard,
  RecipeId,
  RiverRecipeId,
  RowId,
  Signal,
  StageId,
  StagePresetId,
} from './types';
import './eternal.css';

const GAME_ID = 'eternal-decks';

const ETERNAL_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '9'], label: 'Select / deselect card in your Hand' },
  { keys: ['P'], label: 'Peek Board during Eternal Awakening / Gem cutscene' },
  { keys: ['L'], label: 'Toggle Chronicle Log drawer' },
  { keys: ['G'], label: 'Open Field & Eternal Guide' },
  { keys: ['C'], label: 'Toggle Action Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals, log, or clear selected card' },
];

/** One play can cause several events; they share one cutscene. */
interface EternalClashEvent {
  lead: GameEvent;
  events: GameEvent[];
}

const ETERNAL_DECKS_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Unfolding Ouroboros Table & Revival Altar…', delayMs: 0 },
  { id: 'lanes', label: 'Laying 3 Woodblock Field Lanes…', delayMs: 380 },
  { id: 'eternals', label: 'Placing Sleeping Eternals & Flowing River…', delayMs: 940 },
  { id: 'hand', label: 'Dealing Opening Woodblock Hand…', delayMs: 1520 },
];

const ENERGY: Record<Color, string> = {
  red: 'Passion',
  blue: 'Calm',
  green: 'Harmony',
  yellow: 'Challenge',
  purple: 'Inspiration',
};

const FIELD_SHORT_TAG: Record<FieldRule, string> = {
  mountain: '↑ 1→9',
  cave: '↓ 9→1',
  camp: '◎ Open',
  valley: 'Evens 2·4·6·8',
  riverbank: 'Odds 1·3·5·7·9',
  forest: 'No neighbours ±1',
  desert: 'Steps of 1',
  grassland: '1–4 & 8–9',
  labyrinth: 'Mirror 8·5·5·8',
  lake: 'R→B→G→Y',
  swamp: 'R→B→G→Y, 1–5',
  castle: '↑ one colour',
  fog: 'One number',
  'lost-forest': 'One colour, 3 apart',
  festival: 'Open, 1–2 cards',
};

const DIFF_CLASS: Record<StagePresetId, string> = {
  beginner: 'is-intro',
  valleys: 'is-standard',
  wilds: 'is-tactical',
  labyrinth: 'is-expert',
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

/** Why the selected card cannot enter this row, in a few words. */
function getLaneBlockReason(state: EternalState, card: Card, rowId: RowId): string | null {
  const blocked = twoCardProblem(state);
  if (blocked) return blocked;
  const problems = (['a', 'b'] as Face[]).map((face) => placeProblem(state, card, rowId, face));
  return problems.includes(null) ? null : problems[0]!;
}

/** Compact curse summary for small phone chips, e.g. "No 5s · 7s" or "No Red · R/G". */
function shortCurse(et: EternalDef): string {
  if (et.power) return et.family === 'E' ? 'Once only' : 'Helps';
  if (et.curseRare) return 'No Rares';
  if (et.curseNumbers.length) return `No ${et.curseNumbers.map((n) => `${n}s`).join(' · ')}`;
  return `No ${et.curseSuits
    .map((suit) => (suit === 'red-green' ? 'R/G' : suit === 'blue-yellow' ? 'B/Y' : COLOR_NAME[suit]))
    .join(' · ')}`;
}

function WoodblockCard({
  card,
  face = 'a',
  wild,
  compact,
  short,
}: {
  card: Card;
  face?: Face;
  wild?: boolean;
  compact?: boolean;
  /** Phone lanes: a letter-and-number badge that stays readable on a narrow card. */
  short?: boolean;
}) {
  const isRare = Boolean(wild || card.kind === 'rare');
  const isDual = card.kind === 'number' && suitColors(card.suit)[0] !== suitColors(card.suit)[1];
  const imgSrc = cardImage(card);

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
          : card.kind === 'special'
          ? `${SPECIAL_TEXT[card.power].name} — ${SPECIAL_TEXT[card.power].text}`
          : isRare
          ? 'Rare Card — Wild color & number!'
          : cardTitle(card)
      }
    >
      <img
        src={imgSrc}
        alt={card.kind === 'number' ? `${card.suit} ${card.n}` : card.kind}
        draggable={false}
      />
      {!compact && short && (
        <span className="ed-card-badge is-short">
          {wild || card.kind === 'rare'
            ? 'Wild'
            : card.kind !== 'number'
            ? card.kind === 'ability'
              ? ETERNAL_BY_ID[card.eternal].name
              : card.kind === 'skull'
              ? 'Skull'
              : 'Key'
            : isDual
            ? `${COLOR_NAME[leftC][0]}|${COLOR_NAME[rightC][0]} ${card.n}`
            : `${COLOR_NAME[leftC][0]} ${card.n}`}
        </span>
      )}
      {!compact && !short && (
        <span className="ed-card-badge">
          {card.kind === 'ability'
            ? wild
              ? `${ETERNAL_BY_ID[card.eternal].name} (Wild)`
              : ETERNAL_BY_ID[card.eternal].name
            : card.kind === 'skull' || card.kind === 'special'
            ? cardTitle(card)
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

function EternalCutscene({
  game,
  clash,
  peek,
  footer,
  onPeek,
  onDisable,
  onClose,
}: {
  game: EternalState;
  clash: EternalClashEvent;
  peek: boolean;
  footer: string;
  onPeek: () => void;
  onDisable: () => void;
  onClose: () => void;
}) {
  const { lead, events } = clash;
  const player = lead.seat != null ? game.players[lead.seat] : undefined;
  const accent = player ? COLOR_HEX[player.color] : COLOR_HEX.purple;
  return (
    <CombatCutsceneModal
      kicker={`ETERNAL DECKS · ${EVENT_BADGE[lead.kind]}`}
      title={lead.title}
      subtitle={lead.text}
      accentColor={accent}
      peekBoard={peek}
      onTogglePeek={onPeek}
      onDisableCutscenes={onDisable}
      onClose={onClose}
      leftSide={
        player
          ? {
              roleLabel: 'SEEKER',
              name: player.name,
              sublabel: COLOR_NAME[player.color],
              accentColor: accent,
              imageUrl: ED_ASSETS.tokens.disc[player.color],
              imageFit: 'contain',
            }
          : { roleLabel: 'OPPONENT', name: 'Gate Keeper', accentColor: accent, imageUrl: ED_ASSETS.gatekeeper, imageFit: 'contain' }
      }
      rightSide={{
        roleLabel: EVENT_BADGE[lead.kind],
        name: lead.eternal ? ETERNAL_BY_ID[lead.eternal].name : lead.title,
        accentColor: '#f59e0b',
        imageUrl: eventImage(lead, game),
        imageFit: 'contain',
      }}
      centerBadge={{ primary: EVENT_BADGE[lead.kind], secondary: footer, tone: lead.seat == null ? 'danger' : 'gold' }}
    >
      <EventDetails events={events} lead={lead} />
    </CombatCutsceneModal>
  );
}

export function EternalDecksApp({ initialRoomCode, onBackHome }: GameAppProps) {
  const [setupMode, setSetupMode] = useState<'local' | 'lan'>(initialRoomCode ? 'lan' : 'local');
  const [count, setCount] = useState(2);
  const [preset, setPreset] = useState<StagePresetId>('beginner');
  // null keeps the custom field presets; a letter uses the official Stage Setup Table.
  const [stage, setStage] = useState<StageId | null>(null);
  const [stageMode, setStageMode] = useState<ModeId>('beginner');
  const [golems, setGolems] = useState(false);
  const [swapSecond, setSwapSecond] = useState(false);
  const [drafts, setDrafts] = useState<SeatDraft[]>(() => draftsFor(2));
  const [seedInput, setSeedInput] = useState('');
  const [game, setGame] = useState<EternalState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [seen, setSeen] = useState<number | null>(null);

  // LAN setup state
  const [lanPlayerName, setLanPlayerName] = useState('Seeker');
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoomCode ?? '');
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [linkCopyState, setLinkCopyState] = useState<'copied' | 'failed' | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  // Turn interaction state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [jewelOn, setJewelOn] = useState(false);
  const [jewelIds, setJewelIds] = useState<string[]>([]);
  const [jewelRecipe, setJewelRecipe] = useState<RecipeId | null>(null);
  const [riverPick, setRiverPick] = useState<RiverRecipeId | null>(null);
  const [note, setNote] = useState('');

  // Modals, drawers & contextual help inspector
  const [helpTarget, setHelpTarget] = useState<HelpTarget | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [showDiscard, setShowDiscard] = useState(false);
  const [zoomBoard, setZoomBoard] = useState(false);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('eternal-decks');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [clashEvent, setClashEvent] = useState<EternalClashEvent | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  const seenEventRef = useRef<number | null>(null);
  const edHotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});

  // Phone / touch layout switches (desktop renders exactly as before when both are false)
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();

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
    return () => {
      if (copyTimerRef.current != null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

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

  const isFreshInitialState = Boolean(
    game &&
      !game.outcome &&
      game.log.length <= 1 &&
      game.stageCards === 0 &&
      game.river.length === 0 &&
      game.rows.top.cards.length === 0 &&
      game.rows.mid.cards.length === 0 &&
      game.rows.bot.cards.length === 0
  );

  // Staged tabletop setup animation (bypasses automatically on mid-game LAN joins)
  const setupAnim = useSetupChoreography({
    matchKey: game ? `${game.seed}-${setupRunSeq}` : null,
    waves: ETERNAL_DECKS_SETUP_WAVES,
    enabled: isFreshInitialState,
    settleDurationMs: 560,
  });

  // Setup-screen Escape fallback (when live game is active, edHotkeyRef handles Escape cleanly in capture phase)
  useEffect(() => {
    if (game) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (helpTarget) setHelpTarget(null);
      else if (zoomBoard) setZoomBoard(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [game, helpTarget, zoomBoard]);

  const myLanSeat =
    lan.roomId && lan.controlledPlayerId != null ? Number(lan.controlledPlayerId) : null;
  const actor = game ? actorSeat(game) : null;
  const actorPlayer = actor != null ? game?.players[actor] : undefined;
  const humanCount = game ? (game.solo ? 1 : game.players.filter((player) => !player.ai).length) : 0;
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
      !setupAnim.isAnimating &&
      actor != null &&
      actorPlayer &&
      !actorPlayer.ai &&
      !curtain &&
      (!lan.roomId || myLanSeat === actor)
  );
  // A second card (Pegasus, Festival) is played from the hand like the first one.
  const second = game?.pending?.kind === 'second';
  const choosing = Boolean(game?.pending) && !second;

  const viewer = useMemo(() => {
    if (!game) return null;
    if (lan.roomId && myLanSeat != null) return myLanSeat;
    if (game.solo) return game.active;
    if (humanCount === 1) return game.players.find((player) => !player.ai)?.id ?? null;
    return seen;
  }, [game, humanCount, seen, lan.roomId, myLanSeat]);

  useEffect(() => {
    setSelectedId(null);
    setJewelOn(false);
    setJewelIds([]);
    setJewelRecipe(null);
    setRiverPick(null);
  }, [game?.active, game?.pending?.kind, game?.outcome]);

  // Cutscenes follow the engine's event list. Events from before this screen opened are skipped.
  useEffect(() => {
    if (!game) {
      seenEventRef.current = null;
      setClashEvent(null);
      setClashPeek(false);
      return;
    }
    const latest = game.eventSeq ?? 0;
    const last = seenEventRef.current;
    seenEventRef.current = latest;
    if (last === null || latest <= last || !cutscenesEnabled) return;
    const fresh = (game.events ?? []).filter((event) => event.id > last);
    if (!fresh.length) return;
    setClashEvent({ lead: leadEvent(fresh), events: fresh });
    setClashPeek(false);
  }, [game, cutscenesEnabled]);

  useEffect(() => {
    if (!cutscenesEnabled) {
      setClashEvent(null);
      setClashPeek(false);
    }
  }, [cutscenesEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => edHotkeyRef.current(e);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Smooth AI partner turns (local/solo mode; paused while setup or awakening cutscene animates)
  useEffect(() => {
    if (!game || game.outcome || lan.roomId || setupAnim.isAnimating || clashEvent) return;
    const seat = actorSeat(game);
    if (seat == null || !game.players[seat]?.ai) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced || game.players.every((player) => player.ai) ? 40 : 420;
    let alive = true;
    const timer = window.setTimeout(() => {
      if (!alive) return;
      setGame((current) => {
        if (!current || current.outcome) return current;
        const now = actorSeat(current);
        if (now == null || !current.players[now]?.ai) return current;
        try {
          return takeAiTurn(current);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'The partner cannot move.';
          window.setTimeout(() => {
            if (alive) setNote(message);
          }, 0);
          return current;
        }
      });
    }, delay);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [game, lan.roomId, setupAnim.isAnimating, clashEvent]);

  function showPrivate(seat: number): boolean {
    if (!game) return false;
    if (game.reveal || game.solo) return true;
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
        setRiverPick(null);
      }
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'That play is not available.');
    }
  }

  function layoutOptions() {
    return stage ? { stage, mode: modesFor(stage).includes(stageMode) ? stageMode : modesFor(stage)[0]! } : { preset };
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
      seed: resolveGameSeed(seedInput),
      ...layoutOptions(),
      solo: golems,
      swapSecond: count === 2 && swapSecond,
    });
    const humans = next.players.filter((player) => !player.ai);
    setSetupRunSeq((n) => n + 1);
    setGame(next);
    setSeen(next.solo ? 0 : humans.length === 1 ? humans[0]!.id : null);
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
      ...layoutOptions(),
      seed: resolveGameSeed(seedInput),
    });
    const owners: Record<string, string> = {};
    members.forEach((m, idx) => {
      owners[String(idx)] = m.clientId;
    });
    setSetupRunSeq((n) => n + 1);
    await lan.startGame(next, owners);
  }

  async function handleResetToSetup() {
    if (lan.roomId) await lan.leaveRoom();
    setGame(null);
    setSeen(null);
    setShowLog(false);
    setNote('');
  }

  function setSeatCount(next: number) {
    setGolems(false);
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

  function playRow(rowId: RowId, face?: Face, index?: number) {
    if (!game || !canAct || !selected) return;
    if (index != null) {
      act({ type: 'field', cardId: selected.id, row: rowId, index });
      return;
    }
    const faces = legalFaces(game, selected, rowId);
    if (!faces.length) return;
    if (!face && faces.length > 1) {
      setNote('Choose which color faces the card on the left.');
      return;
    }
    act({ type: 'field', cardId: selected.id, row: rowId, face: face ?? faces[0] });
  }

  // ============================================================================
  // MODALS & SLIDE-OVER DRAWERS
  // ============================================================================
  const renderModals = () => (
    <>
      {helpTarget && (
        <EternalHelpCard
          target={helpTarget}
          game={game}
          onSelectTarget={setHelpTarget}
          onClose={() => setHelpTarget(null)}
        />
      )}

      {showDiscard && game && (
        <div
          className="ed-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Shared discard pile"
          onClick={() => setShowDiscard(false)}
        >
          <div className="ed-modal-card" style={{ width: 'min(660px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <div className="ed-modal-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong className="font-display" style={{ fontSize: 19, color: '#f2d48a' }}>
                Shared Discard Pile ({game.discard.length} cards)
              </strong>
              <button type="button" className="ed-btn ed-modal-close" aria-label="Close discard pile" onClick={() => setShowDiscard(false)}>
                <X size={15} />
              </button>
            </div>
            {game.discard.length === 0 ? (
              <div style={{ fontSize: 13, color: '#94a3b8' }}>No cards have been discarded yet.</div>
            ) : (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[...game.discard].reverse().map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    className="ed-discard-card"
                    style={{ width: 82, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                    onClick={() => {
                      setShowDiscard(false);
                      setHelpTarget({ kind: 'card', card });
                    }}
                  >
                    <WoodblockCard card={card} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {zoomBoard && (
        <div
          className="ed-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Official Eternal Decks Ouroboros Board"
          onClick={() => setZoomBoard(false)}
        >
          <div className="ed-modal-card" style={{ width: 'min(860px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <div className="ed-modal-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong className="font-display" style={{ fontSize: 19, color: '#f2d48a' }}>
                Official Eternal Decks Ouroboros Board
              </strong>
              <button type="button" className="ed-btn ed-modal-close" aria-label="Close board preview" onClick={() => setZoomBoard(false)}>
                <X size={15} />
              </button>
            </div>
            <img
              src={ED_ASSETS.board}
              alt="Eternal Decks Official Board"
              style={{ width: '100%', maxHeight: '76dvh', objectFit: 'contain', borderRadius: 8 }}
            />
          </div>
        </div>
      )}

      {/* SLIDE-OVER RIGHT-HAND CHRONICLE LOG DRAWER */}
      {showLog && game && (
        <div
          className="ed-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Table Chronicle Log"
          onClick={() => setShowLog(false)}
        >
          <aside className="ed-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="ed-drawer-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ScrollText size={16} color="#f2d48a" />
                <strong className="font-display" style={{ fontSize: 17, color: '#f2d48a' }}>
                  Table Chronicle
                </strong>
                <span className="ed-log-count">{game.log.length}</span>
              </div>
              <button
                type="button"
                className="ed-btn ed-modal-close"
                aria-label="Close chronicle log"
                onClick={() => setShowLog(false)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="ed-drawer-list">
              {game.log.map((line, i) => (
                <div key={i} className={`ed-log-entry${i === 0 ? ' is-latest' : ''}`}>
                  <span className="ed-log-index" style={{ fontSize: 10, fontWeight: 800, color: '#94a3b8', marginRight: 6 }}>
                    #{game.log.length - i}
                  </span>
                  {line}
                </div>
              ))}
            </div>
          </aside>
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
              Private hands on every device · Coordinate with Communication Discs
            </p>
            {isHost && (
              <p style={{ margin: '4px 0 0', fontSize: 13, color: '#f2d48a', fontWeight: 700 }}>
                {stage ? stageTitle(stage, layoutOptions().mode) : presetById(preset).name}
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
              <button type="button" className="ed-btn" onClick={handleResetToSetup}>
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
  // VISUAL SETUP SCREEN (ZERO WALLS OF TEXT + VISUAL FIELD STAGE PICKER)
  // ============================================================================
  if (!game) {
    return (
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
                  onClick={sit}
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
  }

  // ============================================================================
  // ACTIVE BOARD-FIRST TABLETOP SCREEN
  // ============================================================================
  const stageNow = stageOf(game);
  const tableTitle = game.stage ? stageTitle(game.stage, game.mode) : presetById(game.preset).name;
  const shortPresetName = tableTitle.replace(game.stage ? /^Stage / : /^Stage A · /, '');
  const activeCurses = cursesFor(game, viewer ?? game.active).filter((slot) => !ETERNAL_BY_ID[slot.eternal].power);
  const bonusLeft = bonusOptions(game);
  const bonusCount = game.rarePile + (game.purplePile?.length ?? 0);
  const noBonus = bonusLeft.length === 0;
  const riverDanger = noBonus && !game.dragon && game.river.length >= 3;
  const riverFatal = noBonus && !game.dragon && game.river.length >= 4;
  const twoBlocked = twoCardProblem(game);
  const selectedJewelCards = viewerPlayer
    ? jewelIds.flatMap((id) => {
        const c = viewerPlayer.hand.find((item) => item.id === id);
        return c ? [c] : [];
      })
    : [];

  // Contextual Prompt Ribbon summary & tone
  const ribbonTone = game.pending
    ? 'is-pending'
    : jewelOn
    ? 'is-jewel'
    : selected?.kind === 'ability'
    ? 'is-ability'
    : '';

  // Mouse wording becomes touch wording where a finger is the pointer.
  const tapWord = isTouch ? 'tap' : 'click';
  // On a phone in a LAN room the ribbon must not claim "YOUR TURN" while a teammate is acting.
  const waitingOnTeammate = Boolean(
    isPhone && !canAct && !aiThinking && !game.outcome && !setupAnim.isAnimating && actorPlayer
  );

  const ribbonTag = setupAnim.isAnimating
    ? `SETUP ${setupAnim.stepNumber}/${setupAnim.totalSteps}`
    : game.outcome
    ? game.outcome === 'win'
      ? 'VICTORY'
      : 'STAGE ENDED'
    : game.pending?.kind === 'revive'
    ? 'AWAKEN'
    : game.pending?.kind === 'camp'
    ? 'CAMP MARK'
    : game.pending?.kind === 'swap'
    ? 'MINOTAUR SWAP'
    : game.pending?.kind === 'witch'
    ? 'WITCH JEWEL'
    : second
    ? 'SECOND CARD'
    : game.pending
    ? 'CHOOSE'
    : jewelOn
    ? 'JEWEL FORGE'
    : selected?.kind === 'ability'
    ? 'ABILITY'
    : selected
    ? 'PLAY CARD'
    : aiThinking
    ? 'AI TURN'
    : waitingOnTeammate
    ? 'WAITING'
    : 'YOUR TURN';

  const ribbonPromptText = setupAnim.isAnimating
    ? isTouch
      ? `${setupAnim.currentLabel} (tap Skip to start now)`
      : `${setupAnim.currentLabel} (Press Space or Skip to start immediately)`
    : aiThinking
    ? `${actorPlayer?.name ?? 'Partner'} is planning a play…`
    : waitingOnTeammate
    ? game.pending
      ? `${actorPlayer?.name ?? 'A teammate'} is deciding: ${promptLine(game)}`
      : `${actorPlayer?.name ?? 'A teammate'} is taking a turn…`
    : game.pending && !(second && selected)
    ? promptLine(game)
    : jewelOn
    ? isPhone
      ? `Pick hand cards (${jewelIds.length} chosen), choose a ✓ recipe, then seal an Eternal.`
      : `Pick cards in hand (${jewelIds.length} chosen), select a glowing recipe, then ${tapWord} an unsealed Eternal.`
    : selected
    ? selected.kind === 'ability'
      ? `${ETERNAL_BY_ID[selected.eternal].name} Ability — ${ETERNAL_BY_ID[selected.eternal].abilityDesc}`
      : selected.kind === 'special'
      ? `${SPECIAL_TEXT[selected.power].name}: ${SPECIAL_TEXT[selected.power].text}`
      : selected.kind === 'skull'
      ? selected.suit === 'white'
        ? `White Skull: ${tapWord} any coloured Skull on the field. Any colour may then cover it.`
        : `${cardTitle(selected)}: ${tapWord} a glowing lane. A matching number must cover it later.`
      : selected.kind === 'rare'
      ? isPhone
        ? 'Wild Rare — tap a glowing lane or the River, or pass it for 1 Heart.'
        : `Wild Rare selected — ${tapWord} any glowing Field Lane, the River, or pass to a teammate.`
      : isPhone
      ? `${suitLabel(selected.suit)} ${selected.n} — tap a glowing lane or the River, or pass it for 1 Heart.`
      : `${suitLabel(selected.suit)} ${selected.n} selected — ${tapWord} a glowing Field Lane, the River, or pass with 1 Heart.`
    : isPhone && canAct && !game.outcome
    ? 'Tap a card in your hand to play it.'
    : promptLine(game);

  const riverBlock = selected ? twoBlocked ?? riverProblem(game, selected) : null;
  const riverClickable = Boolean(
    selected && !choosing && canAct && selected.kind !== 'ability' && selected.kind !== 'special' && !riverBlock
  );

  /** What clicking this awake Eternal would do now, or null. */
  const sealAction = (ref: number): Action | null => {
    if (!canAct) return null;
    const pending = game.pending;
    const recipe: RecipeId = jewelRecipe ?? 'any3';
    if (pending?.kind === 'gk-jewel') return jewelTargets(game, 'triple').includes(ref) ? { type: 'target', target: ref } : null;
    if ((pending?.kind === 'witch' || pending?.kind === 'river-recipe') && riverPick) {
      return jewelTargets(game, 'any3').includes(ref) ? { type: 'river-recipe', recipe: riverPick, target: ref } : null;
    }
    if (!jewelRecipe || !jewelTargets(game, recipe).includes(ref)) return null;
    if (pending?.kind === 'witch') return { type: 'witch', recipe, target: ref };
    if (!pending && jewelOn && recipeWorks(recipe, selectedJewelCards)) return { type: 'jewel', recipe, cardIds: jewelIds, target: ref };
    return null;
  };
  const sealable = revivedSlots(game).filter(({ ref }) => sealAction(ref));

  // Phone: the Chronicle drawer covers the table, so the newest line also rides under the prompt.
  const lastMove =
    isPhone && !selected && !jewelOn && !game.pending && !game.outcome && !setupAnim.isAnimating
      ? game.log[0] ?? null
      : null;

  // Touch has no hover tooltips: the Star and Heart meters open the rules they summarise instead.
  const meterTapProps = isTouch
    ? {
        role: 'button' as const,
        tabIndex: 0,
        onClick: () => setHelpTarget({ kind: 'guide', tab: 'rules' }),
      }
    : {};

  // The buttons for the current step. Desktop shows them in the prompt ribbon; on a phone
  // they ride in a tray above the hand, in thumb reach (rendered in the hand dock below).
  const promptActions = (
    <div className="ed-prompt-actions">
      {/* Pending: Revive */}
      {game.pending?.kind === 'revive' &&
        game.pending.options.map((etId) => (
          <button
            key={etId}
            type="button"
            className="ed-btn ed-btn-gold"
            disabled={!canAct}
            onClick={() => act({ type: 'revive', eternal: etId })}
          >
            <Sparkles size={13} /> Wake {ETERNAL_BY_ID[etId].name}
          </button>
        ))}

      {/* Pending: Camp */}
      {game.pending?.kind === 'camp' &&
        game.pending.options.map((rid) => (
          <button
            key={rid}
            type="button"
            className="ed-btn ed-btn-gold"
            disabled={!canAct}
            onClick={() => act({ type: 'camp', row: rid })}
          >
            Place Camp on {FIELD_NAME[game.rows[rid].rule]}
          </button>
        ))}

      <ChoiceBar
        key={`${game.eventSeq ?? 0}-${game.pending?.kind ?? 'none'}`}
        game={game}
        canAct={canAct}
        act={act}
        riverPick={riverPick}
        onRiverPick={setRiverPick}
      />

      {/* Selected Card Quick Actions */}
      {!choosing && selected && (
        <>
          {!second && selected.kind === 'special' && (
            <button
              type="button"
              className="ed-btn ed-btn-ability"
              disabled={!canAct}
              onClick={() => act({ type: 'ability', cardId: selected.id })}
            >
              <Sparkles size={13} /> Use {SPECIAL_TEXT[selected.power].name}
            </button>
          )}
          {!second && selected.kind === 'ability' && (
            <button
              type="button"
              className="ed-btn ed-btn-ability"
              disabled={!canAct}
              onClick={() => act({ type: 'ability', cardId: selected.id })}
            >
              <Sparkles size={13} /> Trigger {ETERNAL_BY_ID[selected.eternal].name}
            </button>
          )}

          {ROW_IDS.map((rid) =>
            (twoBlocked ? [] : legalFaces(game, selected, rid)).map((face) => (
              <button
                key={`${rid}-${face}`}
                type="button"
                className="ed-btn ed-btn-gold ed-act-lane"
                disabled={!canAct}
                data-testid={`ed-play-${rid}-${face}`}
                onClick={() => playRow(rid, face)}
              >
                {FIELD_NAME[game.rows[rid].rule]}
                {selected.kind === 'number' &&
                suitColors(selected.suit)[0] !== suitColors(selected.suit)[1]
                  ? ` (${COLOR_NAME[face === 'b' ? suitColors(selected.suit)[1] : suitColors(selected.suit)[0]][0]}←)`
                  : ''}
              </button>
            ))
          )}

          <button
            type="button"
            className={`ed-btn ed-act-river${riverFatal && !riverBlock ? ' ed-btn-danger' : ''}`}
            disabled={!canAct || !!riverBlock}
            title={riverBlock ?? undefined}
            onClick={() => act({ type: 'river', cardId: selected.id })}
          >
            <Waves size={12} /> {riverBlock ?? (riverFatal ? 'River (LOSES!)' : 'River')}
          </button>

          {!second &&
            game.hearts > 0 &&
            game.players.length > 1 &&
            game.players.map((p) =>
              p.id === actor ? null : (
                <button
                  key={p.id}
                  type="button"
                  className="ed-btn ed-act-pass"
                  disabled={!canAct}
                  onClick={() => act({ type: 'give', cardId: selected.id, to: p.id })}
                >
                  <Heart size={11} color="#f87171" /> Pass → {p.name}
                </button>
              )
            )}

          <button
            type="button"
            className="ed-btn ed-ribbon-inspect"
            onClick={() => setHelpTarget({ kind: 'card', card: selected })}
            title="Inspect selected card"
          >
            <ZoomIn size={12} /> Inspect
          </button>

          <button
            type="button"
            className="ed-btn ed-ribbon-clear"
            aria-label={isTouch ? 'Clear selection' : undefined}
            onClick={() => setSelectedId(null)}
            title="Clear selection (Esc)"
          >
            <X size={12} />
          </button>
        </>
      )}

      {/* Forge a Jewel Mode Toggle */}
      {!game.pending && !selected && revivedSlots(game).some(({ slot }) => !slot.jewel) && openRecipes(game).length > 0 && (
        <button
          type="button"
          className={`ed-btn ed-act-forge${jewelOn ? ' ed-btn-gold' : ''}`}
          aria-pressed={jewelOn}
          disabled={!canAct}
          onClick={() => {
            setJewelOn((on) => !on);
            setSelectedId(null);
            setJewelIds([]);
            setJewelRecipe(null);
          }}
        >
          <Gem size={13} />{' '}
          {jewelOn
            ? isTouch
              ? 'Cancel Jewel Forge'
              : 'Cancel Jewel Forge (Esc)'
            : `Forge a Jewel (${openRecipes(game).length} left)`}
        </button>
      )}
    </div>
  );

  const sealButtons = (label: string) =>
    sealable.length > 0 && (
      <>
        <span className="ed-jewel-label is-seal" style={{ fontSize: 11, fontWeight: 800, color: '#bbf7d0', marginLeft: 4 }}>
          {label}
        </span>
        {sealable.map(({ ref, slot, owner }) => (
          <button
            key={ref}
            type="button"
            className="ed-btn ed-btn-gold ed-seal-btn"
            style={{ padding: '3px 8px', fontSize: 11 }}
            data-testid="ed-seal"
            onClick={() => act(sealAction(ref)!)}
          >
            <Gem size={11} /> Seal {ETERNAL_BY_ID[slot.eternal].name}
            {owner != null && ` (${game.players[owner]!.name})`}
          </button>
        ))}
      </>
    );

  /** One awake Eternal: opens its deck, or takes the Jewel when one is ready. */
  const renderChip = ({ ref, slot }: RevivedSlot) => {
    const et = ETERNAL_BY_ID[slot.eternal];
    const seal = sealAction(ref);
    const canSealNow = Boolean(seal);
    return (
      <button
        key={`${slot.eternal}-${ref}`}
        type="button"
        className={`ed-eternal-chip${slot.jewel ? ' is-sealed' : ''}${canSealNow ? ' is-target' : ''}`}
        onClick={() => {
          if (seal) {
            act(seal);
          } else {
            setHelpTarget({ kind: 'eternal', eternalId: slot.eternal });
          }
        }}
        title={
          canSealNow
            ? `Click to seal ${et.name}'s curse with a Jewel!`
            : `${et.name}: ${slot.jewel ? 'Curse sealed by Jewel!' : et.curse} (Click to inspect)`
        }
      >
        <img
          src={ED_ASSETS.eternal(slot.eternal)}
          alt={et.name}
          style={{ width: '100%', display: 'block', aspectRatio: '0.78', objectFit: 'cover', objectPosition: 'top' }}
        />
        {!canSealNow && (
          <span className="ed-inspect-corner" aria-hidden="true">
            <ZoomIn size={11} />
          </span>
        )}
        {slot.jewel && (
          <img src={ED_ASSETS.tokens.jewel} alt="Jewel Sealed" className="ed-jewel-stamp" />
        )}
        <div
          className="ed-chip-label"
          style={{
            padding: '3px 4px',
            fontSize: 9.5,
            fontWeight: 800,
            textAlign: 'center',
            background: canSealNow
              ? 'rgba(180, 130, 12, 0.96)'
              : slot.jewel
              ? 'rgba(22,101,52,0.88)'
              : et.power
              ? 'rgba(30,58,95,0.95)'
              : 'rgba(127,29,29,0.92)',
            color: canSealNow ? '#161005' : slot.jewel ? '#bbf7d0' : et.power ? '#dbeafe' : '#fecaca',
            lineHeight: 1.2,
          }}
        >
          <div>{et.name}</div>
          <div className="ed-chip-status" style={{ fontSize: 8.5, fontWeight: 700, opacity: 0.95 }}>
            {canSealNow
              ? '✨ SEAL NOW'
              : slot.jewel
              ? 'Sealed ✓'
              : isPhone
              ? shortCurse(et)
              : et.power
              ? shortCurse(et)
              : et.curse.split(' ')[0] + ' blocked'}
          </div>
        </div>
      </button>
    );
  };

  // Jewel recipe pickers: the Witch's free Jewel, and Forge a Jewel mode.
  const jewelBars = (
    <>
      {/* Pending: Witch Free Jewel Picker Bar */}
      {game.pending?.kind === 'witch' && (
        <div className="ed-jewel-ribbon-bar">
          <span className="ed-jewel-label" style={{ fontSize: 11, fontWeight: 800, color: '#fde68a' }}>
            1. Pick free recipe:
          </span>
          {witchOffers(game).map((id) => (
            <button
              key={id}
              type="button"
              className={`ed-btn ed-recipe-btn${jewelRecipe === id ? ' ed-btn-gold' : ''}`}
              style={{ padding: '3px 8px', fontSize: 11 }}
              disabled={!canAct}
              onClick={() => {
                setRiverPick(null);
                setJewelRecipe(id);
              }}
            >
              {recipeById(id).name}
            </button>
          ))}
          {witchRiverOffers(game).map((id) => (
            <button
              key={id}
              type="button"
              className={`ed-btn ed-recipe-btn${riverPick === id ? ' ed-btn-gold' : ''}`}
              style={{ padding: '3px 8px', fontSize: 11 }}
              disabled={!canAct}
              onClick={() => {
                setJewelRecipe(null);
                setRiverPick(id);
              }}
            >
              River: {RIVER_RECIPES.find((recipe) => recipe.id === id)!.name}
            </button>
          ))}
          {sealButtons('2. Seal Eternal:')}
        </div>
      )}

      {/* Pending: a Jewel without a recipe to pick */}
      {(game.pending?.kind === 'gk-jewel' || (game.pending?.kind === 'river-recipe' && riverPick)) && (
        <div className="ed-jewel-ribbon-bar">{sealButtons('Seal Eternal:')}</div>
      )}

      {/* Active Jewel Forge Recipe Bar */}
      {!choosing && jewelOn && (
        <div className="ed-jewel-ribbon-bar">
          <span className="ed-jewel-label" style={{ fontSize: 11, fontWeight: 800, color: '#bbf7d0' }}>
            Recipes:
          </span>
          {openRecipes(game).map((rid) => {
            const def = recipeById(rid);
            const valid = recipeWorks(rid, selectedJewelCards);
            return (
              <button
                key={rid}
                type="button"
                disabled={!valid || !canAct}
                className={`ed-btn ed-recipe-btn${jewelRecipe === rid ? ' ed-btn-gold' : ''}`}
                style={{
                  padding: '3px 8px',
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
          {sealButtons(isTouch ? 'Tap a glowing Eternal or:' : 'Click a glowing Eternal or:')}
        </div>
      )}
    </>
  );

  // TACTILE FANNED HAND DOCK + PERSONAL DECK & SHARED DISCARD
  // Desktop keeps it at the foot of the table; a phone docks it under the table (see the return).
  const handDock = (() => {
    const handVisible = Boolean(viewerPlayer && showPrivate(viewerPlayer.id));
    const handCards = viewerPlayer?.hand ?? [];
    const handTotal = handCards.length;
    const isViewerTurn = Boolean(canAct && !choosing && viewerPlayer && viewer === actor);
    const anyRecipeAcceptsAbility = openRecipes(game).some((rid) => rid === 'any2' || rid === 'any3' || rid === 'ghost');
    const topDiscard = game.discard[game.discard.length - 1] ?? null;
    const discardedRareCount = game.discard.filter((c) => c.kind === 'rare').length;

    const isCardPlayable = (card: Card) => {
      if (!isViewerTurn) return false;
      const acts = card.kind === 'ability' || card.kind === 'special';
      if (jewelOn) return card.kind !== 'skull' && (!acts || anyRecipeAcceptsAbility);
      if (acts) return !second || riverProblem(game, card) === null;
      return !twoBlocked && ROW_IDS.some((rid) => legalFaces(game, card, rid).length > 0);
    };

    const isCardMarked = (card: Card) =>
      jewelOn ? jewelIds.includes(card.id) : selectedId === card.id;

    const handStatusText = !viewerPlayer
      ? 'Spectating'
      : !handVisible
      ? 'Private Hand'
      : choosing
      ? 'Resolve prompt above'
      : !isViewerTurn
      ? isTouch
        ? 'Tap ⓘ on a card to inspect'
        : 'Hover cards to inspect'
      : jewelOn
      ? `Jewel Forge · ${jewelIds.length} picked`
      : selected
      ? selected.kind === 'ability'
        ? `Selected: ${ETERNAL_BY_ID[selected.eternal].name} Ability`
        : selected.kind === 'special'
        ? `Selected: ${cardTitle(selected)}`
        : selected.kind === 'skull'
        ? `Selected: ${cardTitle(selected)} — ${tapWord} a glowing lane`
        : selected.kind === 'rare'
        ? `Selected: Wild Rare — ${tapWord} a glowing lane or River`
        : `Selected: ${suitLabel(selected.suit)} ${selected.n} — ${tapWord} a glowing lane or River`
      : 'Your Turn — Pick a woodblock card';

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
              {viewerPlayer
                ? viewerPlayer.name === 'You'
                  ? `YOUR HAND (${handTotal})`
                  : `${viewerPlayer.name.toUpperCase()}'S HAND (${handTotal})`
                : 'HAND'}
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

        {/* Phone: this step's buttons ride above the hand instead of in the top ribbon. */}
        {isPhone && canAct && (
          <div className="ed-action-tray">
            {promptActions}
            {jewelBars}
          </div>
        )}

        <div className="ed-hand-dock">
          {/* Personal Draw Deck Stack */}
          {viewerPlayer && (
            <div
              className={`ed-pile-stack is-deck${
                viewerPlayer.deck.length > 0 ? ' has-cards' : ' is-empty'
              } ${setupAnim.waveClass('hand', 'slide')}`}
              title={`${viewerPlayer.name === 'You' ? 'Your' : `${viewerPlayer.name}'s`} Draw Deck (${viewerPlayer.deck.length} cards remaining)`}
            >
              {viewerPlayer.deck.length > 0 ? (
                <div className="ed-pile-cardback">
                  <img
                    src={ED_CUTOUT_ASSETS.cardBackEternal}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                  />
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
            getSlotClassName={() => setupAnim.waveClass('hand', 'deal')}
            getSlotStyle={(_, idx) => setupAnim.itemStyle('hand', idx, 75)}
            getCardClassName={(card) => {
              const marked = isCardMarked(card);
              return [
                'ed-fan-card',
                isCardPlayable(card) ? 'is-playable' : '',
                !isViewerTurn ? 'is-standby' : '',
                card.kind === 'ability' || card.kind === 'special' ? 'is-ability' : '',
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
              const cardAriaLabel =
                card.kind === 'ability'
                  ? `${ETERNAL_BY_ID[card.eternal].name} Ability`
                  : card.kind === 'rare'
                  ? 'Wild Rare Card'
                  : cardTitle(card);
              return (
                <>
                  <button
                    type="button"
                    className="ed-fan-card-btn"
                    data-testid="ed-card"
                    aria-label={cardAriaLabel}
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
                  <button
                    type="button"
                    className="ed-fan-inspect-btn"
                    aria-label="Inspect card details"
                    title="Inspect card"
                    onClick={(e) => {
                      e.stopPropagation();
                      setHelpTarget({ kind: 'card', card });
                    }}
                  >
                    <ZoomIn size={11} />
                  </button>
                </>
              );
            }}
          />

          {/* Shared Discard Pile Stack */}
          <button
            type="button"
            className={`ed-pile-stack is-discard is-clickable${
              game.discard.length > 0 ? ' has-cards' : ' is-empty'
            } ${setupAnim.waveClass('hand', 'slide')}`}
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
  })();

  return (
    <div className="ed ed-match" data-testid="ed-root">
      <SetupStageToast setup={setupAnim} />
      {/* SLIM TOP FLOW BAR */}
      <header className="ed-topbar">
        <div className="ed-topbar-left">
          <span className="font-display ed-brand">ETERNAL DECKS</span>

          {/* Field Stage / Ouroboros Progress Pill */}
          <button
            type="button"
            className="ed-stage-pill"
            onClick={() => setZoomBoard(true)}
            aria-label={
              isPhone
                ? stageNow === 'A'
                  ? `Stage Cards ${game.stageCards} of 3 — view the Ouroboros Board`
                  : `${game.keys ?? 0} of 4 Keys — view the Ouroboros Board`
                : undefined
            }
            title={`${tableTitle} — Click to view Ouroboros Board`}
          >
            <Sparkles size={12} />
            <span>{shortPresetName}</span>
            <span style={{ opacity: 0.6 }}>·</span>
            <span>
              {stageNow === 'A' ? (isPhone ? null : 'Stage Cards ') : isPhone ? null : 'Keys '}
              {stageNow === 'A' ? `${game.stageCards}/3` : `${game.keys ?? 0}/4`}
            </span>
          </button>

          {/* Active Player Badge */}
          {actorPlayer && !game.outcome && (
            <span
              className="ed-turn-pill"
              style={{ borderColor: COLOR_HEX[actorPlayer.color] }}
            >
              <img
                src={ED_ASSETS.tokens.disc[actorPlayer.color]}
                alt={actorPlayer.color}
                style={{ width: 15, height: 15 }}
              />
              <span>
                {actorPlayer.ai
                  ? `${actorPlayer.name} (AI)`
                  : actorPlayer.name === 'You'
                  ? 'Your Turn'
                  : `${actorPlayer.name}'s Turn`}
              </span>
            </span>
          )}
        </div>

        <div className="ed-topbar-right">
          {/* Ouroboros Stars Meter */}
          <div
            className="ed-hud-meter is-stars"
            aria-label={`${game.stars.length} of ${stageNow === 'A' || stageNow === 'F' ? 4 : starsInPlay(game).length} stars`}
            title={
              stageNow === 'A'
                ? `Light 4 of ${starsInPlay(game).length} Stars together to win`
                : stageNow === 'F'
                ? 'Four Stars earn a Key'
                : 'Stars give a Star Bonus'
            }
            {...meterTapProps}
          >
            {starsInPlay(game).map((star) => {
              const lit = game.stars.includes(star);
              return (
                <img
                  key={star}
                  src={ED_ASSETS.tokens.star}
                  alt={STAR_LABEL[star]}
                  title={`${lit ? '✓ EARNED: ' : ''}${STAR_LABEL[star]}`}
                  style={{
                    width: 19,
                    height: 19,
                    opacity: lit ? 1 : 0.24,
                    filter: lit ? 'drop-shadow(0 0 6px rgba(250,204,21,0.9))' : 'grayscale(1)',
                  }}
                />
              );
            })}
            <strong style={{ color: '#fde047', marginLeft: 3 }}>{game.stars.length}/{stageNow === 'A' || stageNow === 'F' ? 4 : starsInPlay(game).length}</strong>
          </div>

          {/* Hearts Meter */}
          <div
            className="ed-hud-meter is-hearts"
            title="Shared Hearts — Spend 1 Heart to pass a card to a teammate"
            {...meterTapProps}
          >
            {[0, 1, 2].map((i) => (
              <img
                key={i}
                src={ED_ASSETS.tokens.heart}
                alt="Heart"
                style={{
                  width: 17,
                  height: 17,
                  opacity: i < game.hearts ? 1 : 0.2,
                  filter: i < game.hearts ? undefined : 'grayscale(1)',
                }}
              />
            ))}
          </div>

          {/* Ghost / Curse & River Danger Pips */}
          <button
            type="button"
            className={`ed-danger-pill${
              riverDanger ? ' is-critical' : activeCurses.length > 0 ? ' is-curse' : ''
            }`}
            onClick={() => setHelpTarget({ kind: 'guide', tab: 'eternals' })}
            aria-label={
              isPhone
                ? `${activeCurses.length} active ${activeCurses.length === 1 ? 'curse' : 'curses'} — open the Eternals guide`
                : undefined
            }
            title={
              activeCurses.length > 0
                ? `Active Curses: ${activeCurses.map((r) => `${ETERNAL_BY_ID[r.eternal].name} (${ETERNAL_BY_ID[r.eternal].curse})`).join(' · ')} — Click to inspect`
                : 'No active Eternal curses — Click to inspect all Eternals'
            }
          >
            {activeCurses.length > 0 || riverDanger ? (
              <AlertTriangle size={12} />
            ) : (
              <ShieldCheck size={12} />
            )}
            <span>
              {isPhone
                ? activeCurses.length
                : activeCurses.length > 0
                ? `${activeCurses.length} Curse${activeCurses.length > 1 ? 's' : ''}`
                : '0 Curses'}
            </span>
            {riverDanger && (
              <span style={{ borderLeft: '1px solid rgba(255,255,255,0.35)', paddingLeft: 5 }}>
                Rare ×{bonusCount}
              </span>
            )}
          </button>

          {/* Chronicle Log Drawer Toggle Badge */}
          <button
            type="button"
            className={`ed-log-toggle${showLog ? ' is-open' : ''}`}
            onClick={() => setShowLog((v) => !v)}
            aria-expanded={showLog}
            title="Toggle Table Chronicle log drawer"
          >
            <ScrollText size={13} />
            <span>Log</span>
            <span className="ed-log-count">{game.log.length}</span>
          </button>

          {/* Shared Hub GameMenu */}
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
                label: tableTitle,
              },
            ]}
            actions={[
              {
                id: 'cutscenes',
                label: 'Action Cutscenes',
                icon: <Swords size={15} />,
                badge: cutscenesEnabled ? 'ON' : 'OFF',
                keepOpen: true,
                onClick: toggleCutscenes,
              },
              {
                id: 'hotkeys',
                label: 'Keyboard Hotkeys',
                icon: <Keyboard size={15} />,
                badge: '?',
                onClick: () => setShowHotkeys(true),
              },
              {
                id: 'guide',
                label: 'Field & Eternal Guide',
                icon: <HelpCircle size={15} />,
                onClick: () => setHelpTarget({ kind: 'guide', tab: 'rules' }),
              },
              {
                id: 'board',
                label: 'Inspect Ouroboros Board',
                icon: <MapIcon size={15} />,
                onClick: () => setZoomBoard(true),
              },
              {
                id: 'log',
                label: showLog ? 'Close Chronicle Log' : 'Open Chronicle Log',
                icon: <ScrollText size={15} />,
                badge: String(game.log.length),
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
        <>
          {/* CONTEXTUAL CO-OP PROMPT RIBBON (RIGHT BELOW TOP FLOW BAR) */}
          <div
            className={`ed-prompt-ribbon ${ribbonTone}${canAct ? ' is-acting' : ''}${lastMove ? ' has-last-move' : ''}`}
            data-testid="ed-dock"
          >
            <div className="ed-prompt-main">
              <div className="ed-prompt-text-wrap">
                <span className="ed-prompt-step-tag">{ribbonTag}</span>
                <span className="ed-prompt-text" data-testid="ed-prompt">
                  {ribbonPromptText}
                </span>
              </div>

              {!isPhone && promptActions}
            </div>

            {lastMove && (
              <div className="ed-last-move">
                <ScrollText size={11} aria-hidden="true" />
                <span>{lastMove}</span>
              </div>
            )}

            {note && (
              <div role="alert" className="ed-prompt-alert">
                {note}
              </div>
            )}

            {!isPhone && jewelBars}
          </div>

          {/* FULL-WIDTH BOARD-FIRST TABLETOP WORKSPACE */}
          <main className={`ed-workspace ${setupAnim.waveClass('board', 'slide')}`}>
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
                  {game.outcome === 'win' ? (
                    <Trophy size={30} color="#fde047" />
                  ) : (
                    <AlertTriangle size={30} color="#fca5a5" />
                  )}
                  <div>
                    <strong className="font-display" style={{ fontSize: 22, color: game.outcome === 'win' ? '#fde68a' : '#fecaca' }}>
                      {game.outcome === 'win' ? (stageNow === 'A' ? 'Victory! Four Stars Lit!' : 'Victory! Four Keys Found!') : 'The Eternal Cycle Stops'}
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

            <StageStrip game={game} viewer={viewer} chip={renderChip} />

            {/* REVIVAL ALTAR (AWAKENED ETERNALS & ACTIVE CURSES) */}
            <div className="ed-panel ed-altar" style={{ padding: '8px 12px' }}>
              <div className="ed-section-label ed-altar-label" style={{ marginBottom: 7 }}>
                {isPhone ? (
                  <span>
                    <Gem size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                    Altar
                    <span className="ed-altar-count">
                      {game.revival.length}{stageNow === 'A' ? '/9' : ''} awake
                      {game.revival.length > 0 && ` · ${game.revival.filter((r) => r.jewel).length} sealed`}
                    </span>
                  </span>
                ) : (
                  <span>
                    <Gem size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                    REVIVAL ALTAR ({game.revival.length}{stageNow === 'A' ? '/9' : ''} AWAKENED · {game.revival.filter((r) => r.jewel).length} SEALED)
                  </span>
                )}
                <span className="ed-altar-hint" style={{ fontSize: 10, color: '#94a3b8' }}>
                  Click any portrait to inspect its 8-card deck &amp; ability
                </span>
              </div>

              {game.revival.length === 0 ? (
                <div className="ed-altar-empty" style={{ fontSize: 12, color: '#94a3b8', padding: '2px 2px' }}>
                  {isPhone
                    ? 'No Eternals awake yet. Fill a lane to wake one and put its 8 cards under your deck.'
                    : 'No Eternals awake yet. Fill a Field Lane to wake one and put its 8 cards under your deck.'}
                </div>
              ) : (
                <div className="ed-revival-strip">
                  {game.revival.map((slot, ref) => renderChip({ ref, slot, owner: null }))}
                </div>
              )}
            </div>

            {/* 3 ILLUSTRATED FIELD LANES */}
            <div className="ed-lanes" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {ROW_IDS.map((rowId, rowIdx) => {
                const row = game.rows[rowId];
                const need = row.closed ? Math.max(4, row.cards.length) : rowNeed(game, rowId);
                const white = selected?.kind === 'skull' && selected.suit === 'white';
                const faces = selected && !choosing && canAct && !twoBlocked ? legalFaces(game, selected, rowId) : [];
                // Numbers, Rares and the Camp card go onto the first open Skull.
                const coverAt = selected?.kind === 'skull' && !white ? -1 : row.cards.findIndex((placed) => isOpenSkull(placed));
                const whiteAt = white && canAct && !choosing ? whiteSkullSpots(game).flatMap((spot) => (spot.row === rowId ? [spot.index] : [])) : [];
                const hasPit = !row.closed && row.cards.length < need;
                const canPlayHere = faces.length > 0;
                const blockReason =
                  selected && !choosing && canAct && !canPlayHere
                    ? getLaneBlockReason(game, selected, rowId)
                    : null;
                const isWakingRow = game.pending?.kind === 'revive' && game.pending.row === rowId;
                const isCampChoice = game.pending?.kind === 'camp' && game.pending.options.includes(rowId);

                const showInteractiveSlot =
                  hasPit && (((canPlayHere || isCampChoice) && coverAt < 0) || Boolean(blockReason));

                return (
                  <article
                    key={rowId}
                    className={`ed-lane${canPlayHere || isWakingRow || isCampChoice ? ' is-legal' : ''}${
                      blockReason && !row.closed ? ' is-blocked' : ''
                    }${row.closed ? ' is-closed' : ''}${isWakingRow && canAct ? ' is-choosing-wake' : ''} ${setupAnim.waveClass('lanes', 'slide')}`}
                    data-cells={need}
                    style={{ ...setupAnim.itemStyle('lanes', rowIdx, 100), ['--ed-n' as string]: need }}
                  >
                    {/* Official Field Rule Card (Clickable to inspect in EternalHelpCard) */}
                    <div className="ed-lane-field">
                      <button
                        type="button"
                        className="ed-field-card-box"
                        title={`${FIELD_NAME[row.rule]} — ${RULE_LINE[row.rule]} (Click to inspect Field Card)`}
                        onClick={() => setHelpTarget({ kind: 'field', rule: row.rule, rowId })}
                      >
                        <img src={ED_ASSETS.field(row.rule)} alt={FIELD_NAME[row.rule]} />
                        <span className="ed-inspect-corner" aria-hidden="true">
                          <ZoomIn size={11} />
                        </span>
                      </button>
                      <div className="ed-lane-info" style={{ textAlign: 'center', marginTop: 4 }}>
                        <div className="ed-lane-name" style={{ fontSize: 11.5, fontWeight: 850, color: '#f2d48a' }}>
                          {FIELD_NAME[row.rule]}
                        </div>
                        <div className="ed-lane-rule" style={{ fontSize: 9.5, color: '#cbd5e1', lineHeight: 1.2 }}>
                          {RULE_LINE[row.rule]}
                        </div>
                        <div
                          className="ed-lane-lap"
                          style={{
                            fontSize: 10,
                            fontWeight: 800,
                            color: row.closed ? '#94a3b8' : '#7dd3fc',
                            marginTop: 1,
                          }}
                        >
                          {row.closed ? 'Closed' : `Lap ${row.lap}/4`}
                          {!row.closed && Boolean(row.stack?.length) && ` · ${row.stack!.length} more below`}
                        </div>
                        {canPlayHere && (
                          <span className="ed-lane-status-chip is-legal">✓ Legal Play</span>
                        )}
                        {isCampChoice && (
                          <span className="ed-lane-status-chip is-legal">✦ Camp Target</span>
                        )}
                        {blockReason && !row.closed && (
                          <span className="ed-lane-status-chip is-blocked">
                            <Lock size={9} /> {hasPit ? 'Blocked' : blockReason}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Card slots: 4, 5, 6, then 7 */}
                    <div className="ed-slots">
                      {row.cards.map((slot, index) => {
                        const body =
                          slot.kind === 'mark' ? (
                            <div
                              className="ed-pit"
                              style={{ borderStyle: 'solid', borderColor: '#f2d48a', color: '#f2d48a' }}
                            >
                              <img
                                src={ED_ASSETS.field('camp')}
                                alt="Camp Mark"
                                style={{ width: '80%', borderRadius: 4 }}
                              />
                            </div>
                          ) : (
                            <WoodblockCard
                              card={slot.card}
                              face={slot.card.kind === 'number' ? placedFace(slot) : 'a'}
                              wild={slot.wild}
                              short={isPhone}
                            />
                          );
                        const covers =
                          whiteAt.includes(index) || (coverAt === index && !white && (canPlayHere || (isCampChoice && canAct)));
                        if (covers) {
                          const options = whiteAt.includes(index) || isCampChoice ? [null] : faces;
                          return (
                            <div key={`${rowId}-${index}`} className="ed-cover-target">
                              {body}
                              <div className="ed-cover-buttons">
                                {options.map((face) => (
                                  <button
                                    key={face ?? 'only'}
                                    type="button"
                                    className="ed-btn ed-btn-gold"
                                    data-testid={`ed-cover-${rowId}-${index}`}
                                    onClick={() =>
                                      isCampChoice
                                        ? act({ type: 'camp', row: rowId })
                                        : playRow(rowId, face ?? undefined, face ? undefined : index)
                                    }
                                  >
                                    {isCampChoice
                                      ? 'Camp'
                                      : options.length > 1 && selected?.kind === 'number'
                                      ? `${COLOR_NAME[suitColors(selected.suit)[face === 'b' ? 1 : 0]]} ←`
                                      : 'Cover'}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        }
                        if (game.pending?.kind === 'swap' && slot.kind === 'card') {
                          return (
                            <button
                              key={`${rowId}-${index}`}
                              type="button"
                              disabled={!canAct}
                              className="ed-swap-target"
                              data-testid={`ed-swap-${rowId}-${index}`}
                              onClick={() => act({ type: 'swap', row: rowId, index })}
                            >
                              <span className="ed-swap-badge">⇄ Swap</span>
                              {body}
                            </button>
                          );
                        }
                        if (slot.kind === 'card') {
                          return (
                            <button
                              key={`${rowId}-${index}`}
                              type="button"
                              className="ed-placed-card-wrap"
                              onClick={() => setHelpTarget({ kind: 'card', card: slot.card })}
                              title="Click to inspect card"
                            >
                              {body}
                              <span className="ed-inspect-corner" aria-hidden="true">
                                <ZoomIn size={11} />
                              </span>
                            </button>
                          );
                        }
                        return <div key={`${rowId}-${index}`}>{body}</div>;
                      })}

                      {/* Direct-Click Camp Mark Target */}
                      {hasPit && isCampChoice && coverAt < 0 && (
                        <button
                          type="button"
                          className="ed-pit is-play-slot"
                          disabled={!canAct}
                          onClick={() => act({ type: 'camp', row: rowId })}
                        >
                          <Sparkles size={15} />
                          <span>Place Camp</span>
                        </button>
                      )}

                      {/* Direct-Click Glowing Play Slot */}
                      {hasPit && canPlayHere && !isCampChoice && coverAt < 0 && !white && (
                        faces.length === 1 ? (
                          <button
                            type="button"
                            className="ed-pit is-play-slot"
                            data-testid={`ed-play-${rowId}`}
                            onClick={() => playRow(rowId, faces[0])}
                          >
                            <Sparkles size={16} />
                            <span>Play Here</span>
                          </button>
                        ) : (
                          <div className="ed-pit is-play-slot is-dual-slot" style={{ padding: 4, cursor: 'default' }}>
                            <span className="ed-dual-label" style={{ fontSize: 9.5 }}>Flip Dual:</span>
                            {faces.map((f) => {
                              const [cA, cB]: [Color, Color] =
                                selected?.kind === 'number' ? suitColors(selected.suit) : ['red', 'green'];
                              const leftCol: Color = f === 'b' ? cB : cA;
                              return (
                                <button
                                  key={f}
                                  type="button"
                                  className="ed-btn ed-btn-gold ed-dual-btn"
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

                      {/* Clear Lock Reason Pill when Blocked */}
                      {hasPit && !canPlayHere && !isCampChoice && blockReason && (
                        <div className="ed-pit is-locked-slot" title={blockReason}>
                          <Lock size={14} />
                          <span>{blockReason}</span>
                        </div>
                      )}

                      {/* Remaining Empty Pits */}
                      {Array.from(
                        { length: Math.max(0, need - row.cards.length - (showInteractiveSlot ? 1 : 0)) },
                        (_, idx) => (
                          <div key={`pit_${idx}`} className="ed-pit">
                            <span>{row.cards.length + idx + 1 + (showInteractiveSlot ? 1 : 0)}</span>
                          </div>
                        )
                      )}
                    </div>

                    {/* Sleeping Eternals Shelf */}
                    <div className={`ed-sleeping-row${game.sleeping[rowId].length > 3 ? ' is-four' : ''}`}>
                      {game.sleeping[rowId].length === 0 ? (
                        <span className="ed-sleeping-note" style={{ fontSize: 10.5, color: '#94a3b8', fontStyle: 'italic' }}>
                          {row.closed
                            ? 'Row complete'
                            : rowId === 'bot'
                            ? game.egg
                              ? 'Lap 4 → ★ and the Dragon'
                              : 'Lap 4 → ★ Star!'
                            : rowId === 'mid'
                            ? 'Lap 4 → ❤️ All Hearts!'
                            : 'Lap 4 → Camp Mark!'}
                        </span>
                      ) : (
                        game.sleeping[rowId].map((etId, etIdx) => {
                          const et = ETERNAL_BY_ID[etId];
                          const wakeClick = isWakingRow && canAct;
                          return (
                            <button
                              key={etId}
                              type="button"
                              className={`ed-sleeping-card${wakeClick ? ' is-waking' : ''} ${setupAnim.waveClass('eternals', 'drop')}`}
                              style={setupAnim.itemStyle('eternals', rowIdx * 3 + etIdx, 70)}
                              title={
                                wakeClick
                                  ? `Click to Awaken ${et.name}! (${et.curse})`
                                  : `${et.name} — ${et.curse} (Click to inspect 8-card deck)`
                              }
                              onClick={() => {
                                if (wakeClick) act({ type: 'revive', eternal: etId });
                                else setHelpTarget({ kind: 'eternal', eternalId: etId });
                              }}
                            >
                              <img
                                src={ED_ASSETS.eternal(etId)}
                                alt={et.name}
                                style={{ width: '100%', display: 'block', aspectRatio: '0.72', objectFit: 'cover' }}
                              />
                              {!wakeClick && (
                                <span className="ed-inspect-corner" aria-hidden="true">
                                  <ZoomIn size={10} />
                                </span>
                              )}
                              <div
                                className="ed-sleeping-name"
                                style={{
                                  padding: '2px 3px',
                                  fontSize: 9.5,
                                  fontWeight: 850,
                                  textAlign: 'center',
                                  color: wakeClick ? '#161005' : '#e2dcd0',
                                  background: wakeClick ? '#facc15' : 'rgba(8,11,17,0.9)',
                                }}
                              >
                                {wakeClick ? `✨ Wake ${et.name}` : et.name}
                                {/* No hover tooltip on a phone: show what waking this Eternal will curse. */}
                                {wakeClick && isPhone && <span className="ed-wake-curse">{shortCurse(et)}</span>}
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

            {/* MIDDLE HORIZONTAL STRIP: FLOWING RIVER + TEAMMATES & SIGNAL DISCS */}
            <div className="ed-mid-strip">
              {/* FLOWING RIVER */}
              <div
                className={`ed-river-bar${
                  riverClickable ? (riverFatal ? ' is-danger-target' : ' is-target') : ''
                } ${setupAnim.waveClass('eternals', 'slide')}`}
                style={setupAnim.itemStyle('eternals', 1, 90)}
              >
                <div className="ed-river-head" style={{ minWidth: 112 }}>
                  <div className="ed-section-label" style={{ color: '#7dd3fc' }}>
                    <span>
                      <Waves size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                      RIVER ({game.river.length}/5)
                    </span>
                  </div>
                  <div className="ed-river-sub" style={{ fontSize: 10.5, color: riverDanger || (noBonus && !game.dragon) ? '#fca5a5' : '#cbd5e1', marginTop: 2 }}>
                    {noBonus
                      ? game.dragon
                        ? 'The Dragon stops a loss'
                        : isPhone
                        ? '⚠ 5th card LOSES!'
                        : '⚠ No bonus left — 5th card LOSES!'
                      : game.purplePile
                      ? '5th card → pick a bonus'
                      : '5th card → Wild Rare'}
                  </div>
                </div>

                <div className="ed-river-slots" aria-label="River">
                  {game.river.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      className="ed-river-card"
                      style={{ width: 58, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                      onClick={() => setHelpTarget({ kind: 'card', card })}
                      title="Click to inspect River card"
                    >
                      <WoodblockCard card={card} compact />
                    </button>
                  ))}
                  {Array.from({ length: Math.max(0, 5 - game.river.length) }, (_, idx) => {
                    const isNextRiver = idx === 0 && riverClickable;
                    return isNextRiver ? (
                      <button
                        key="riv_play"
                        type="button"
                        data-testid="ed-river"
                        className={`ed-river-slot ${riverFatal ? 'is-danger-river' : 'is-play-river'}`}
                        onClick={() => selected && act({ type: 'river', cardId: selected.id })}
                      >
                        <Waves size={13} />
                        <span>
                          {riverFatal
                            ? '⚠ Lose'
                            : game.river.length === 4 && !noBonus
                            ? '★ Bonus'
                            : '+ River'}
                        </span>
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
                  className="ed-rare-pile"
                  style={{
                    marginLeft: 'auto',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '5px 9px',
                    borderRadius: 8,
                    background: noBonus ? 'rgba(127,29,29,0.55)' : 'rgba(10,16,26,0.75)',
                    border: `1.5px solid ${noBonus ? '#ef4444' : 'rgba(242,212,138,0.45)'}`,
                  }}
                >
                  <img
                    src={noBonus && game.dragon ? ED_ASSETS.dragon : game.purplePile?.length ? ED_ASSETS.card('purple', game.purplePile[0]!) : ED_ASSETS.rare}
                    alt="River Bonus"
                    style={{ width: 32, borderRadius: 4, opacity: noBonus && !game.dragon ? 0.25 : 1 }}
                  />
                  <div className="ed-rare-text">
                    <div className="ed-rare-label" style={{ fontSize: 9.5, fontWeight: 800, color: '#f2d48a' }}>{game.purplePile ? 'BONUS' : 'RARES'}</div>
                    <div className="ed-rare-count" style={{ fontSize: 15, fontWeight: 900, color: noBonus ? '#fca5a5' : '#fff' }}>
                      {game.purplePile ? bonusLeft.map((value) => (value === 'rare' ? 'R' : value)).join(' ') || '0' : `×${game.rarePile}`}
                    </div>
                  </div>
                </div>
              </div>

              {/* TEAMMATES & COMMUNICATION DISCS STRIP */}
              <div
                className={`ed-panel ed-teammates-panel ${setupAnim.waveClass('eternals', 'slide')}`}
                style={setupAnim.itemStyle('eternals', 2, 90)}
              >
                <div className="ed-section-label">
                  <span>
                    <Users size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                    TEAMMATES &amp; SIGNAL DISCS
                  </span>
                  {game.reveal && (
                    <span className="ed-reveal-flag" style={{ fontSize: 10, color: '#c4b5fd' }}>👁 Hands Revealed</span>
                  )}
                </div>
                <div className="ed-teammates-grid">
                  {game.players.map((p) => {
                    const isTurn = p.id === actor && !game.outcome;
                    return (
                      <div
                        key={p.id}
                        className={`ed-seat-pill${isTurn ? ' is-turn' : ''}`}
                        style={{ borderColor: isTurn ? '#fde047' : COLOR_HEX[p.color] }}
                      >
                        <div className="ed-seat-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 800, fontSize: 12 }}>
                            <img src={ED_ASSETS.tokens.disc[p.color]} alt={p.color} style={{ width: 16, height: 16 }} />
                            {p.name}
                          </span>
                          <span className="ed-seat-stats" style={{ fontSize: 10, color: '#cbd5e1' }}>
                            {isPhone ? (
                              `Hand ${p.hand.length} · Deck ${p.deck.length}`
                            ) : (
                              <>
                                H:{p.hand.length} · D:{p.deck.length}
                              </>
                            )}
                          </span>
                        </div>
                        {showPrivate(p.id) && p.id !== viewer ? (
                          <div className="ed-seat-hand" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            {p.hand.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                className="ed-seat-card"
                                style={{ width: 42, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
                                onClick={() => setHelpTarget({ kind: 'card', card: c })}
                              >
                                <WoodblockCard card={c} compact />
                              </button>
                            ))}
                          </div>
                        ) : p.id !== viewer && p.hand.length > 0 ? (
                          <div
                            className="ed-seat-hand"
                            style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}
                            aria-label={`${p.name} has ${p.hand.length} face-down ${p.hand.length === 1 ? 'card' : 'cards'}`}
                          >
                            {p.hand.map((c) => (
                              <img
                                key={c.id}
                                src={ED_CUTOUT_ASSETS.cardBackEternal}
                                alt=""
                                aria-hidden="true"
                                draggable={false}
                                className="ed-mini-cardback"
                              />
                            ))}
                          </div>
                        ) : null}
                        <div className="ed-seat-discs" style={{ display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
                          {game.solo && (
                            <button
                              type="button"
                              className="ed-btn ed-disc-btn"
                              style={{ padding: '2px 6px', fontSize: 9.5 }}
                              disabled={!canAct || !canSoloDraw(game, p.id)}
                              title={p.deck.length ? 'Spend a disc: this Golem draws 1 card. Not a turn.' : 'The deck is empty'}
                              data-testid={`ed-solo-draw-${p.id}`}
                              onClick={() => act({ type: 'solo-draw', seat: p.id })}
                            >
                              Draw 1 ({p.draws} {p.draws === 1 ? 'disc' : 'discs'})
                            </button>
                          )}
                          {!game.solo && ([0, 1] as const).map((slot) => (
                            <button
                              key={slot}
                              type="button"
                              className="ed-btn ed-disc-btn"
                              style={{ padding: '2px 6px', fontSize: 9.5 }}
                              disabled={!canAct || Boolean(game.pending) || p.id !== actor || Boolean(discProblem(game, slot))}
                              title={discProblem(game, slot) ?? 'Click to move your Communication Disc to signal a lane or the River'}
                              onClick={() => act({ type: 'disc', slot, at: nextSignal(p.discs[slot]) })}
                            >
                              {discProblem(game, slot) ? 'Locked' : signalLabelForState(p.discs[slot])}
                            </button>
                          ))}
                          {isTouch && p.id === actor && canAct && !game.pending && !game.solo && (
                            <span className="ed-disc-hint">
                              Signal discs — tap to point teammates at a lane or the River
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* TACTILE FANNED HAND DOCK + PERSONAL DECK & SHARED DISCARD */}
            {!isPhone && handDock}
          </main>

          {/* Phone: the hand and its action tray dock under the table, in thumb reach. */}
          {isPhone && handDock}
        </>
      )}

      {(() => {
        edHotkeyRef.current = (e: KeyboardEvent) => {
          if (isTypingInInput(e)) return;
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (setupAnim.isAnimating && (e.key === 'Escape' || e.key === ' ')) {
            e.preventDefault();
            setupAnim.skip();
            return;
          }
          if (clashEvent) return;
          if (e.key === 'Escape') {
            if (showHotkeys) {
              e.preventDefault();
              setShowHotkeys(false);
            } else if (helpTarget) {
              e.preventDefault();
              setHelpTarget(null);
            } else if (zoomBoard) {
              e.preventDefault();
              setZoomBoard(false);
            } else if (showDiscard) {
              e.preventDefault();
              setShowDiscard(false);
            } else if (showLog) {
              e.preventDefault();
              setShowLog(false);
            } else if (jewelOn) {
              e.preventDefault();
              setJewelOn(false);
              setJewelIds([]);
              setJewelRecipe(null);
            } else if (selectedId) {
              e.preventDefault();
              setSelectedId(null);
            }
            return;
          }
          if (showHotkeys) return;
          const k = e.key.toLowerCase();
          if (e.key === '?' || k === '/') {
            e.preventDefault();
            setShowHotkeys(true);
            return;
          }
          if (k === 'c') {
            e.preventDefault();
            toggleCutscenes();
            return;
          }
          if (k === 'l') {
            e.preventDefault();
            setShowLog((v) => !v);
            return;
          }
          if (k === 'g') {
            e.preventDefault();
            setHelpTarget((cur) => (cur ? null : { kind: 'guide', tab: 'rules' }));
            return;
          }
          if (helpTarget || zoomBoard || showDiscard || !actorPlayer) return;
          if (/^[1-9]$/.test(k)) {
            const card = actorPlayer.hand[Number(k) - 1];
            if (card) {
              e.preventDefault();
              setSelectedId((cur) => (cur === card.id ? null : card.id));
            }
          }
        };
        return null;
      })()}

      {clashEvent && cutscenesEnabled && !game.outcome && (
        <EternalCutscene
          game={game}
          clash={clashEvent}
          peek={clashPeek}
          footer={tableTitle}
          onPeek={() => setClashPeek((v) => !v)}
          onDisable={() => setCutscenesEnabled(false)}
          onClose={() => {
            setClashEvent(null);
            setClashPeek(false);
          }}
        />
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Eternal Decks — Keyboard Hotkeys"
          subtitle="Select hand cards, inspect the Chronicle & Guide, and toggle Awakening Cutscenes."
          accentColor="#f59e0b"
          shortcuts={ETERNAL_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {renderModals()}
    </div>
  );
}
