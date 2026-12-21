import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Compass,
  Copy,
  Crown,
  Hammer,
  Info,
  Keyboard,
  Map,
  RotateCcw,
  RotateCw,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Users,
  Wifi,
  X,
  ZoomIn,
} from 'lucide-react';
import { copyTextToClipboard } from '../../hub/clipboard';
import { buildRoomInviteUrl, generateRoomCode } from '../../hub/lanNetwork';
import { CardHandFan } from '../../hub/CardHandFan';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { SeedInputRow } from '../../hub/SeedControls';
import { GameMenu } from '../../hub/GameMenu';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { resolveGameSeed } from '../../hub/random';
import { useLanRoom } from '../../hub/useLanRoom';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupChoreographyResult,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import {
  BOARD_ART,
  CASTLE_TOWER_ART,
  FACTION_CARD_ART,
  FACTION_FIG_ART,
  FORGE_CHIP_ART,
  MADNESS_CHIP_ART,
  MADNESS_SHARD_ART,
  POISON_CUP_ART,
  QUEST_BACK_ART,
  REGION_ART,
  SHIELD_ART,
  STARTING_BATTLE_ART,
  TEA_CLOTH_BOARD_ART,
  TEA_TABLE_ART,
  WONDER_ART,
  WONDER_FIG_ART,
  WONDERLAND_MAP_CANVAS_ART,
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
import type { Action, Chip, FactionId, RegionId, TeaCard, TrackId, WonderState } from './types';
import { FACTION_TAG, WonderlandHelpCard, type HelpTarget } from './WonderlandHelpCard';
import {
  ChipToken,
  TeaPlateCard,
  WonderCardView,
  ZoomReaderModal,
  type ZoomItem,
} from './WonderlandVisuals';
import './wonderland.css';

const FACTIONS: FactionId[] = ['alice', 'hatter', 'queen', 'jabberwock', 'cheshire'];

const WONDERLAND_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Unfolding Wonderland Storybook Table…', delayMs: 0 },
  { id: 'regions', label: 'Revealing 5 Battle Regions & VP Tiles…', delayMs: 380 },
  { id: 'tea', label: 'Setting the Tea Party Table & Wonderlandian Market…', delayMs: 940 },
  { id: 'hand', label: 'Dealing Faction Leaders, Secret Quests & War Bags…', delayMs: 1520 },
];

const ROMAN_ROUND: Record<number, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
};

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

interface BattleFx {
  chipId: string | null;
  seat: number;
  label: string;
  tone: 'good' | 'mad' | 'bust' | 'forge';
  bustSeat: number | null;
}

interface HandItem {
  id: string;
  kind: 'leader' | 'quest' | 'wonder';
  title: string;
  subtitle: string;
  badge?: string;
  badgeTone?: 'good' | 'gold' | 'muted';
  image: string;
  accent?: string;
  detail1?: string;
  detail2?: string;
  helpTarget: HelpTarget;
}

function freshRows(count: number, aiOthers = true): SeatRow[] {
  return Array.from({ length: count }, (_, index) => ({
    name: index === 0 ? 'Player 1' : aiOthers ? `Bot ${index}` : `Player ${index + 1}`,
    faction: FACTIONS[index] ?? 'alice',
    ai: aiOthers ? index > 0 : false,
  }));
}

function spot(index: number, count: number): React.CSSProperties {
  const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
  return {
    left: `${50 + Math.cos(angle) * 43.2}%`,
    top: `${50 + Math.sin(angle) * 40.5}%`,
  };
}

/** Grid cell (0-4, 0-4) of a cup on the phone layout: the 16 cups walk the rim of a 5x5 square, clockwise from top centre. */
function ringCell(index: number): { col: number; row: number } {
  const i = (index + 2) % 16;
  if (i < 5) return { col: i, row: 0 };
  if (i < 9) return { col: 4, row: i - 4 };
  if (i < 13) return { col: 12 - i, row: 4 };
  return { col: 0, row: 16 - i };
}

function ringPlateStyle(index: number): React.CSSProperties {
  const { col, row } = ringCell(index);
  return { gridColumn: col + 1, gridRow: row + 1 };
}

/** Leaders stand just inside the rim, beside their cup, so they never hide its rewards. */
function ringStandeeStyle(index: number): React.CSSProperties {
  const { col, row } = ringCell(index);
  const x = col === 0 ? 1.28 : col === 4 ? 3.72 : col + 0.5;
  const y = row === 0 ? 1.72 : row === 4 ? 3.94 : row + 0.85;
  return { left: `${x * 20}%`, top: `${y * 20}%` };
}

/** Prompts are written for a mouse; on touch the boards sit above the prompt dock and nothing hovers. */
function touchWords(text: string, touch: boolean): string {
  if (!touch) return text;
  return text
    .replace(/Hover and pick/g, 'Pick')
    .replace(/\bClick\b/g, 'Tap')
    .replace(/\bclick\b/g, 'tap')
    .replace(/ in the Market below/g, '')
    .replace(/ below\b/g, '');
}

type PhoneTab = 'table' | 'hand' | 'players';

function phasePillInfo(phase: WonderState['phase']): { group: 'tea' | 'war' | 'end'; label: string } {
  if (phase === 'tea') return { group: 'tea', label: 'Tea Party · Draft' };
  if (phase === 'venture') return { group: 'tea', label: 'Tea Party · Venture' };
  if (phase === 'wager') return { group: 'war', label: 'War · Wagers' };
  if (phase === 'battle') return { group: 'war', label: 'War · Battle' };
  if (phase === 'award') return { group: 'war', label: 'War · Spoils' };
  if (phase === 'forge') return { group: 'war', label: 'War · Forge' };
  return { group: 'end', label: 'Final Scores' };
}

function contextualPrompt(game: WonderState, picked: number | null): string {
  const pending = game.pending;
  const active = game.players[game.active];
  const battleRegion = game.battle ? REGION_NAME[game.battle.region] : REGION_NAME[game.token];

  if (game.phase === 'game-over') return 'The war for Wonderland is decided. Review the final scores below.';
  if (pending?.kind === 'poison') {
    return 'Jabberwock Power: Click any glowing Tea Cup on the table to poison it.';
  }
  if (pending?.kind === 'supporters') {
    return pending.split
      ? `Deploy ${pending.left} Supporter${pending.left === 1 ? '' : 's'} — click glowing Regions (you may split your drop).`
      : `Deploy ${pending.left} Supporter${pending.left === 1 ? '' : 's'} — click any glowing Region below.`;
  }
  if (pending?.kind === 'figure') {
    const wName = wonderById(pending.wonderId)?.name ?? 'Wonderlandian';
    return `Deploy ${wName} — click any glowing Region below to place this standee.`;
  }
  if (pending?.kind === 'castle') {
    return 'Build a Castle — click a glowing Region where you do not yet hold a Castle.';
  }
  if (pending?.kind === 'unlock') return 'House Secret: Choose a Leader Table Upgrade to unlock.';
  if (pending?.kind === 'wonder') return 'Recruit a Wonderlandian — click any glowing Wonder Card in the Market below.';
  if (pending?.kind === 'quest') return 'Errand Choice: Hover and pick 1 Secret Quest Card to keep.';
  if (pending?.kind === 'ally') return 'Supply empty for that ally — choose another Ally Chip of the same tier.';
  if (pending?.kind === 'cheshire') return 'Cheshire Cat: The Shard Die rolled 2 or 3 — hand 1 Shard to a rival, or keep them.';
  const actor = actorSeat(game);
  const actingPlayer = actor != null ? game.players[actor] : null;
  if (actingPlayer?.ai) {
    return `${actingPlayer.name} (${FACTION_NAME[actingPlayer.faction]}) is taking their turn…`;
  }
  if (pending?.kind === 'shield') {
    return pending.chip.kind === 'poison'
      ? 'Poison Chip Drawn! Spend your Faction Shield to return it to your bag?'
      : 'Madness Chip Drawn! Spend your Faction Shield to return it to your bag?';
  }
  if (pending?.kind === 'soldier') return 'Card Soldier Drawn! Double its strength, or return an exhausted chip to your bag.';
  if (pending?.kind === 'award') return `Victory in ${battleRegion}! Claim Region VP or Build a Castle.`;
  if (pending?.kind === 'forge') return 'Forge Upgrade: Select an active chip, then choose a Leader track or ★ Star Slot (+4 VP).';
  if (game.phase === 'venture') {
    return `${active?.name ?? 'Leader'} has 4 Tea Cards! Click a glowing Region below to deploy your Leader.`;
  }
  if (game.phase === 'wager') {
    return `Wager on ${battleRegion}: Bet on which fighter will win this battle.`;
  }
  if (game.phase === 'battle') {
    return `Battle in ${battleRegion}: Draw a Chip from your War Bag, or Halt before 4 Madness busts you!`;
  }
  if (game.phase === 'tea') {
    const pickedCard = picked != null ? game.plates[picked]?.card : null;
    if (pickedCard) {
      return `Selected "${pickedCard.label}" — click "Draft This Cup" to confirm, or pick another glowing cup.`;
    }
    const dir = active && moveDir(active.faction) === -1 ? 'counter-clockwise' : 'clockwise';
    return `Move ${active?.name ?? 'your Leader'} ${dir} around the Tea Party table & draft a glowing cup.`;
  }
  return promptLine(game);
}

function randomRoomCode(): string {
  return generateRoomCode('WW');
}

const WONDERLAND_HOTKEYS: HotkeySpec[] = [
  { keys: ['D'], label: 'Draw Chip from War Bag (during Battle)' },
  { keys: ['H'], label: 'Halt & Lock Strength (during Battle)' },
  { keys: ['P'], label: 'Peek Board during Battle Clash cutscene' },
  { keys: ['L'], label: 'Toggle Chronicle Log drawer' },
  { keys: ['G'], label: 'Open Faction, Chip & Rules Guide' },
  { keys: ['C'], label: 'Toggle Combat Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals, drawers, or clear card pick' },
];

interface WonderClashEvent {
  id: number;
  kind: 'bust' | 'battle-win' | 'battle-tie';
  region: RegionId;
  title: string;
  subtitle: string;
  leftSeat: number;
  rightSeat: number;
  leftStrength: number;
  rightStrength: number;
  leftMadness: number;
  rightMadness: number;
  bustedSeat: number | null;
  winnerSeat: number | null;
}

export const WonderlandApp: React.FC<{
  initialRoomCode: string | null;
  onBackHome: () => void;
}> = ({ initialRoomCode, onBackHome }) => {
  const [setupMode, setSetupMode] = useState<'ai' | 'local' | 'lan'>(initialRoomCode ? 'lan' : 'ai');
  const [count, setCount] = useState(3);
  const [rows, setRows] = useState<SeatRow[]>(() => freshRows(3, true));
  const [editingSeat, setEditingSeat] = useState(0);
  const [game, setGame] = useState<WonderState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [seen, setSeen] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [splitCount, setSplitCount] = useState(1);
  const [forgeId, setForgeId] = useState<string | null>(null);
  const [armRefill, setArmRefill] = useState(false);
  const [note, setNote] = useState('');
  const [seedInput, setSeedInput] = useState('');
  const [zoomItem, setZoomItem] = useState<ZoomItem | null>(null);
  const [helpTarget, setHelpTarget] = useState<HelpTarget | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [openBagSeat, setOpenBagSeat] = useState<number | null>(null);
  const [battleFx, setBattleFx] = useState<BattleFx | null>(null);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('wonderlands-war');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('table');
  const playRef = useRef<HTMLDivElement>(null);
  // Phone: a new tab, table (tea / war / scores) or battle starts at its top instead of the old scroll offset.
  const phoneScene = isPhone && game ? `${phoneTab}-${phasePillInfo(game.phase).group}-${game.battle?.region ?? ''}` : '';
  useEffect(() => {
    if (phoneScene && playRef.current) playRef.current.scrollTop = 0;
  }, [phoneScene]);
  const [clashEvent, setClashEvent] = useState<WonderClashEvent | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  const clashSeqRef = useRef(0);
  const lastBattleDoneKeyRef = useRef<string | null>(null);
  const wwHotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});

  // LAN setup controls
  const [lanPlayerName, setLanPlayerName] = useState('Alice Fan');
  const [lanRoomInput, setLanRoomInput] = useState(initialRoomCode || '');
  const [lanAiBots, setLanAiBots] = useState(0);
  const [linkCopyState, setLinkCopyState] = useState<'copied' | 'failed' | null>(null);

  const prevBattleRef = useRef<{
    region: RegionId | null;
    draws: number;
    activeIds: Set<string>;
    busted: Set<number>;
  }>({ region: null, draws: 0, activeIds: new Set(), busted: new Set() });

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

  // Staged tabletop setup animation
  const setupAnim = useSetupChoreography({
    matchKey: game ? `${game.seed}-${setupRunSeq}` : null,
    waves: WONDERLAND_SETUP_WAVES,
    enabled: Boolean(game && game.round === 1 && game.phase !== 'game-over'),
    settleDurationMs: 560,
  });

  const actor = game ? actorSeat(game) : null;
  const actorPlayer = actor != null ? game?.players[actor] : undefined;
  // Phone: when the prompt asks for a region or a cup, bring that part of the table into view.
  const pendingKind = game?.pending?.kind;
  const phoneFocus =
    !isPhone || !game || phoneTab !== 'table' || actorPlayer?.ai
      ? ''
      : pendingKind === 'supporters' || pendingKind === 'figure' || pendingKind === 'castle' || (game.phase === 'venture' && !pendingKind)
        ? '.ww-regions'
        : (game.phase === 'tea' && !pendingKind) || pendingKind === 'poison'
          ? '.ww-tea-stage'
          : '';
  useEffect(() => {
    if (phoneFocus) playRef.current?.querySelector(phoneFocus)?.scrollIntoView({ block: phoneFocus === '.ww-regions' ? 'nearest' : 'start' });
  }, [phoneFocus, phoneScene]);

  const canActLocally = useMemo(() => {
    if (!game || game.phase === 'game-over' || actor == null || setupAnim.isAnimating) return false;
    if (actorPlayer?.ai) return false;
    if (!isLan) return true;
    return myLanSeat === actor;
  }, [game, actor, actorPlayer, isLan, myLanSeat, setupAnim.isAnimating]);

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
    setArmRefill(false);
  }, [game?.phase, game?.pending?.kind, game?.active, game?.battle?.region]);

  // Tactile Battle Draw / Bust Feedback (StrictMode-safe & respects prefers-reduced-motion)
  useEffect(() => {
    const battle = game?.battle ?? null;
    if (!game || !battle) {
      prevBattleRef.current = { region: null, draws: 0, activeIds: new Set(), busted: new Set() };
      setBattleFx(null);
      return;
    }

    const prev = prevBattleRef.current;
    const currentActiveIds = new Set<string>();
    const newlyDrawn: { seat: number; chip: Chip }[] = [];

    for (const seat of battle.participants) {
      const p = game.players[seat];
      if (!p) continue;
      for (const chip of p.active) {
        currentActiveIds.add(chip.id);
        if (prev.region === battle.region && !prev.activeIds.has(chip.id)) {
          newlyDrawn.push({ seat, chip });
        }
      }
    }

    const currentBusted = new Set(battle.busted);
    const newlyBusted =
      prev.region === battle.region
        ? battle.busted.find((seat) => !prev.busted.has(seat)) ?? null
        : null;

    prevBattleRef.current = {
      region: battle.region,
      draws: battle.draws,
      activeIds: currentActiveIds,
      busted: currentBusted,
    };

    // Clear stale battle toast when moving to a new battle region
    if (prev.region !== battle.region) {
      setBattleFx(null);
    }

    if (newlyBusted != null) {
      const bustedPlayer = game.players[newlyBusted];
      const madCount = bustedPlayer?.madnessTrack.length ?? 0;
      const bustedByMadness = madCount >= 4;
      setBattleFx({
        chipId: newlyDrawn[0]?.chip.id ?? null,
        seat: newlyBusted,
        label: bustedByMadness
          ? `${bustedPlayer?.name ?? 'Leader'} BUSTED at 4 Madness!`
          : `${bustedPlayer?.name ?? 'Leader'} BUSTED — All Units Eliminated!`,
        tone: 'bust',
        bustSeat: newlyBusted,
      });
      if (cutscenesEnabled && battle.participants.length > 0) {
        const rival =
          battle.participants.find((s) => s !== newlyBusted) ?? newlyBusted;
        clashSeqRef.current += 1;
        setClashEvent({
          id: clashSeqRef.current,
          kind: 'bust',
          region: battle.region,
          title: `${bustedPlayer?.name ?? 'Leader'} BUSTED in ${REGION_NAME[battle.region]}!`,
          subtitle: bustedByMadness
            ? `4 Madness reached — Battle Strength drops to 0 and Leader withdraws!`
            : `All remaining supporters eliminated (${madCount}/4 Madness) — Battle Strength drops to 0!`,
          leftSeat: newlyBusted,
          rightSeat: rival,
          leftStrength: battle.strength[newlyBusted] ?? 0,
          rightStrength: battle.strength[rival] ?? 0,
          leftMadness: madCount,
          rightMadness: game.players[rival]?.madnessTrack.length ?? 0,
          bustedSeat: newlyBusted,
          winnerSeat: null,
        });
        setClashPeek(false);
      }
    } else if (battle.done && battle.participants.length > 0) {
      const doneKey = `${game.round}_${battle.region}_${battle.winner ?? 'tie'}`;
      if (cutscenesEnabled && lastBattleDoneKeyRef.current !== doneKey) {
        lastBattleDoneKeyRef.current = doneKey;
        const sorted = [...battle.participants].sort(
          (a, b) => (battle.strength[b] ?? 0) - (battle.strength[a] ?? 0)
        );
        const topSeat = battle.winner ?? sorted[0]!;
        const runnerSeat = sorted.find((s) => s !== topSeat) ?? topSeat;
        const winnerPlayer = game.players[topSeat];
        clashSeqRef.current += 1;
        setClashEvent({
          id: clashSeqRef.current,
          kind: battle.tied ? 'battle-tie' : 'battle-win',
          region: battle.region,
          title: battle.tied
            ? `Deadlock in ${REGION_NAME[battle.region]}!`
            : `${winnerPlayer?.name ?? 'Leader'} Wins ${REGION_NAME[battle.region]}!`,
          subtitle: battle.tied
            ? 'Tied battle strength — rewards split across Wonderland!'
            : `Victorious with ${battle.strength[topSeat] ?? 0} Battle Strength!`,
          leftSeat: topSeat,
          rightSeat: runnerSeat,
          leftStrength: battle.strength[topSeat] ?? 0,
          rightStrength: battle.strength[runnerSeat] ?? 0,
          leftMadness: game.players[topSeat]?.madnessTrack.length ?? 0,
          rightMadness: game.players[runnerSeat]?.madnessTrack.length ?? 0,
          bustedSeat: null,
          winnerSeat: battle.tied ? null : topSeat,
        });
        setClashPeek(false);
      }
      return;
    } else if (newlyDrawn.length > 0) {
      const last = newlyDrawn[newlyDrawn.length - 1]!;
      const drawer = game.players[last.seat];
      const chip = last.chip;
      const tone: BattleFx['tone'] =
        chip.kind === 'madness' || chip.kind === 'poison'
          ? 'mad'
          : chip.kind === 'forge'
            ? 'forge'
            : 'good';
      const detail =
        chip.kind === 'madness'
          ? `Madness +${chip.madness ?? 1}`
          : chip.kind === 'poison'
            ? '☠ Poison!'
            : chip.kind === 'forge'
              ? `⚒ Forge (+${chip.strength})`
              : `${chip.name} (+${chip.strength} STR)`;
      setBattleFx({
        chipId: chip.id,
        seat: last.seat,
        label: `${drawer?.name ?? 'Fighter'} drew ${detail}`,
        tone,
        bustSeat: null,
      });
    } else {
      return;
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setBattleFx(null), reduced ? 900 : 1850);
    return () => window.clearTimeout(timer);
  }, [game, cutscenesEnabled]);

  useEffect(() => {
    if (!cutscenesEnabled) {
      setClashEvent(null);
      setClashPeek(false);
    }
  }, [cutscenesEnabled]);

  useEffect(() => {
    if (game) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [Boolean(game)]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => wwHotkeyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Global Escape/Space: skip setup animation; Escape closes help card / zoom modal / chronicle drawer / active selection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (setupAnim.isAnimating && (e.key === 'Escape' || e.key === ' ')) {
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
        return;
      }
      if (e.key !== 'Escape') return;
      if (helpTarget) {
        setHelpTarget(null);
      } else if (zoomItem) {
        setZoomItem(null);
      } else if (logOpen) {
        setLogOpen(false);
      } else if (picked != null) {
        setPicked(null);
      } else if (forgeId != null) {
        setForgeId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [helpTarget, zoomItem, logOpen, picked, forgeId, setupAnim.isAnimating, setupAnim.skip]);

  // AI turn driver (in LAN, only the host drives AI turns so clients never collide; paused while setup or clash cutscene animates)
  useEffect(() => {
    if (!game || game.phase === 'game-over' || setupAnim.isAnimating || clashEvent) return;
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
  }, [game, isLan, isLanHost, lan, setupAnim.isAnimating]);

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

  const switchSetupMode = useCallback(
    (mode: 'ai' | 'local' | 'lan') => {
      setSetupMode(mode);
      if (mode === 'ai') {
        setEditingSeat(0);
        setRows((current) =>
          current.map((row, idx) => ({
            ...row,
            ai: idx > 0,
            name: idx === 0 && row.name.startsWith('Bot ') ? 'Player 1' : idx > 0 && row.name.startsWith('Player ') ? `Bot ${idx}` : row.name,
          }))
        );
      } else if (mode === 'local') {
        setRows((current) =>
          current.map((row, idx) => ({
            ...row,
            ai: false,
            name: row.name.startsWith('Bot ') ? `Player ${idx + 1}` : row.name,
          }))
        );
      }
    },
    []
  );

  const assignFactionToSeat = useCallback((targetSeat: number, faction: FactionId) => {
    setRows((current) => {
      const next = [...current];
      const existingIdx = next.findIndex((r, idx) => idx !== targetSeat && r.faction === faction);
      const prevFaction = next[targetSeat]?.faction ?? 'alice';
      if (next[targetSeat]) {
        next[targetSeat] = { ...next[targetSeat]!, faction };
      }
      if (existingIdx >= 0 && next[existingIdx]) {
        next[existingIdx] = { ...next[existingIdx]!, faction: prevFaction };
      }
      return next;
    });
  }, []);

  // Build viewer's fanned storybook hand (Leader reference + Secret Quests + Recruited Wonders)
  const viewerHandItems = useMemo<HandItem[]>(() => {
    if (!game) return [];
    const seat = viewerSeat ?? actor ?? 0;
    const p = game.players[seat];
    if (!p) return [];
    const counts = bagCounts(p);
    const items: HandItem[] = [
      {
        id: `leader-${p.faction}`,
        kind: 'leader',
        title: FACTION_NAME[p.faction],
        subtitle: FACTION_TAG[p.faction],
        badge: `Bag ${counts.total}`,
        badgeTone: 'gold',
        image: FACTION_CARD_ART[p.faction],
        accent: FACTION_COLOR[p.faction],
        detail1: `Leader STR ${p.leaderStrength} · ${p.castles.length} Castle${p.castles.length === 1 ? '' : 's'}`,
        detail2: `${counts.madness} Madness · ${p.shards} Shard${p.shards === 1 ? '' : 's'}`,
        helpTarget: { kind: 'faction', faction: p.faction, playerSeat: p.id },
      },
    ];

    if (viewerSeat === p.id) {
      for (const q of p.quests) {
        const def = questById(q.id);
        if (!def) continue;
        items.push({
          id: `quest-${q.id}`,
          kind: 'quest',
          title: def.title,
          subtitle: 'Secret Quest Card',
          badge: q.feat ? '✓ Feat +3' : 'Up to 9 VP',
          badgeTone: q.feat ? 'good' : 'gold',
          image: QUEST_BACK_ART,
          detail1: `Feat: ${def.feat}`,
          detail2: `Goal: ${def.objective}`,
          helpTarget: { kind: 'quest', questId: q.id, featDone: q.feat },
        });
      }
    }

    for (const w of p.wonders) {
      const def = wonderById(w.id);
      if (!def) continue;
      items.push({
        id: `wonder-${w.id}-${w.region}`,
        kind: 'wonder',
        title: def.name,
        subtitle: REGION_NAME[w.region],
        badge: `+${def.strength} STR`,
        badgeTone: 'muted',
        image: WONDER_ART[w.id] ?? WONDER_FIG_ART[w.id] ?? QUEST_BACK_ART,
        detail1: def.blurb,
        helpTarget: { kind: 'wonder', wonderId: w.id },
      });
    }

    return items;
  }, [game, viewerSeat, actor]);

  function startLocal() {
    setSeen(null);
    setPicked(null);
    setPhoneTab('table');
    setLogOpen(false);
    setNote('');
    setSetupRunSeq((n) => n + 1);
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
    setSetupRunSeq((n) => n + 1);
    await lan.startGame(initial, seatOwners);
  }

  async function copyShareLink() {
    if (!lan.roomId) return;
    const ok = await copyTextToClipboard(buildRoomInviteUrl());
    setLinkCopyState(ok ? 'copied' : 'failed');
    window.setTimeout(() => setLinkCopyState(null), 2200);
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

        <WonderlandHelpCard
          target={helpTarget}
          game={null}
          onClose={() => setHelpTarget(null)}
          onSelectTarget={setHelpTarget}
          onOpenReference={openReferenceGallery}
        />
        <ZoomReaderModal item={zoomItem} onClose={() => setZoomItem(null)} />
      </div>
    );
  }

  // ==================== VISUAL SETUP / INVITE VIEW ====================
  if (!game) {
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
            <button type="button" className="ww-btn ww-btn-sm" onClick={() => openReferenceGallery('board')}>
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
                onClick={() => openReferenceGallery('board')}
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
                onClick={() => switchSetupMode('ai')}
              >
                <Swords size={15} /> vs AI
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={setupMode === 'local'}
                className={setupMode === 'local' ? 'ww-mode-tab is-on' : 'ww-mode-tab'}
                onClick={() => switchSetupMode('local')}
              >
                <Users size={15} /> Local
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={setupMode === 'lan'}
                className={setupMode === 'lan' ? 'ww-mode-tab is-on' : 'ww-mode-tab'}
                onClick={() => switchSetupMode('lan')}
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
                          onClick={() => assignFactionToSeat(setupMode === 'ai' ? 0 : safeEditSeat, fid)}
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
                  <button type="button" className="ww-go ww-start-cta" disabled={duplicate} onClick={startLocal}>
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
          onOpenReference={openReferenceGallery}
        />
        <ZoomReaderModal item={zoomItem} onClose={() => setZoomItem(null)} />
      </div>
    );
  }

  // ==================== ACTIVE GAME VIEW ====================
  const unclaimedLanSeats = isLan
    ? game.players.filter((p) => !p.ai && !lan.seatOwners[String(p.id)])
    : [];
  const phaseInfo = phasePillInfo(game.phase);
  const viewerPlayer = viewerSeat != null ? game.players[viewerSeat] : null;
  const activePlayer = actorPlayer ?? game.players[game.active];

  return (
    <div className="ww ww-active">
      <SetupStageToast setup={setupAnim} />
      {/* 1. SLIM TOP FLOW BAR */}
      <header className="ww-flowbar">
        <div className="ww-flow-left">
          <div className="ww-round-badge" title={`Round ${game.round} of 3`}>
            <span>{isPhone ? `R ${ROMAN_ROUND[game.round] ?? game.round}` : `Round ${ROMAN_ROUND[game.round] ?? game.round}`}</span>
            <span className="ww-pips" aria-label={`Round ${game.round} of 3`}>
              {[1, 2, 3].map((r) => (
                <i key={r} className={r <= game.round ? 'ww-pip is-on' : 'ww-pip'} />
              ))}
            </span>
          </div>

          <span className={`ww-phase-pill is-${phaseInfo.group}`}>
            {phaseInfo.group === 'tea' ? <Compass size={13} /> : <Swords size={13} />}
            {phaseInfo.label}
          </span>

          {activePlayer && game.phase !== 'game-over' ? (
            <button
              type="button"
              className="ww-active-leader-pill"
              style={{ '--fc': FACTION_COLOR[activePlayer.faction] } as React.CSSProperties}
              onClick={() =>
                setHelpTarget({ kind: 'faction', faction: activePlayer.faction, playerSeat: activePlayer.id })
              }
              title={`Active Leader: ${activePlayer.name} (${FACTION_NAME[activePlayer.faction]}) — click to inspect`}
            >
              <img src={FACTION_FIG_ART[activePlayer.faction]} alt={activePlayer.name} />
              <span>{activePlayer.name}</span>
              {activePlayer.ai ? (
                <em className="ww-mini-badge">AI</em>
              ) : canActLocally ? (
                <em className="ww-mini-badge is-you">TURN</em>
              ) : null}
            </button>
          ) : null}
        </div>

        {/* Inline Scoreboard & Madness Pips */}
        <div className="ww-flow-scores" aria-label="Scoreboard and Madness Shards">
          {game.players.map((p) => {
            const sc = breakdown(game, p.id);
            const isTurn = p.id === actor;
            return (
              <button
                key={p.id}
                type="button"
                className={`ww-score-pill ${isTurn ? 'is-turn' : ''}`}
                style={{ '--fc': FACTION_COLOR[p.faction] } as React.CSSProperties}
                onClick={() => setHelpTarget({ kind: 'faction', faction: p.faction, playerSeat: p.id })}
                title={`${p.name} (${FACTION_NAME[p.faction]}): ${sc.total} VP · ${p.shards} Madness Shards — click to inspect`}
              >
                <img src={FACTION_FIG_ART[p.faction]} alt="" />
                <span className="ww-sp-vp">{sc.total}</span>
                <span className="ww-sp-mad" title={`${p.shards} Madness Shards`}>
                  <img src={MADNESS_SHARD_ART} alt="" className="ww-inline-tok" />
                  {p.shards}
                </span>
              </button>
            );
          })}
        </div>

        <div className="ww-flow-right">
          <button
            type="button"
            className={`ww-log-toggle ${logOpen ? 'is-on' : ''}`}
            onClick={() => setLogOpen((v) => !v)}
            aria-label="Toggle Chronicle Log"
            title="Open Chronicle Log"
          >
            <ScrollText size={14} />
            <span className="ww-log-toggle-label">Chronicle</span>
            <span className="ww-log-count">{game.log.length}</span>
          </button>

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
            infoItems={
              isLan && myLanSeat != null && game.players[myLanSeat]
                ? [
                    {
                      id: 'seat',
                      icon: <Crown size={14} />,
                      label: `You: ${FACTION_NAME[game.players[myLanSeat]!.faction]}`,
                    },
                  ]
                : undefined
            }
            actions={[
              {
                id: 'cutscenes',
                label: 'Combat Cutscenes',
                icon: <Swords size={15} />,
                badge: cutscenesEnabled ? 'ON' : 'OFF',
                keepOpen: true,
                onClick: toggleCutscenes,
              },
              ...(isTouch
                ? []
                : [
                    {
                      id: 'hotkeys',
                      label: 'Keyboard Hotkeys',
                      icon: <Keyboard size={15} />,
                      badge: '?',
                      onClick: () => setShowHotkeys(true),
                    },
                  ]),
              {
                id: 'guide',
                label: 'Faction, Chip & Rules Guide',
                icon: <BookOpen size={15} />,
                onClick: () =>
                  setHelpTarget({
                    kind: 'guide',
                    tab: game.phase === 'tea' || game.phase === 'venture' ? 'tea' : 'war',
                  }),
              },
              {
                id: 'chronicle',
                label: logOpen ? 'Hide Chronicle Log' : 'Chronicle Log',
                icon: <ScrollText size={15} />,
                badge: String(game.log.length),
                onClick: () => setLogOpen((v) => !v),
              },
              {
                id: 'reference',
                label: 'Official TTS Reference Sheets',
                icon: <ZoomIn size={15} />,
                onClick: () => openReferenceGallery('ally-a'),
              },
            ]}
            onNewGame={() => {
              if (isLan) void lan.leaveRoom();
              setGame(null);
              setSeen(null);
              setPicked(null);
              setLogOpen(false);
              setNote('');
            }}
            newGameLabel={isLan ? 'Leave room' : 'New game'}
            onBackHome={() => {
              if (isLan) void lan.leaveRoom();
              onBackHome();
            }}
          />
        </div>
      </header>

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

      {/* 2. CONTEXTUAL PHASE PROMPT RIBBON */}
      {game.phase !== 'game-over' && !curtain ? (
        <PromptRibbon
          game={game}
          picked={picked}
          onClearPicked={() => setPicked(null)}
          splitCount={splitCount}
          setSplitCount={setSplitCount}
          forgeId={forgeId}
          setForgeId={setForgeId}
          armRefill={armRefill}
          setArmRefill={setArmRefill}
          canAct={canActLocally}
          setupLabel={
            setupAnim.isAnimating
              ? `${setupAnim.currentLabel} (${isTouch ? 'Tap Skip' : 'Press Space or Skip'} to start immediately)`
              : null
          }
          act={act}
          note={note}
          onHelp={setHelpTarget}
          onZoom={setZoomItem}
          isPhone={isPhone}
          isTouch={isTouch}
        />
      ) : null}

      {/* PHONE: the tabletop is split into tabs. The prompt and action dock stays visible under all of them. */}
      {isPhone && game.phase !== 'game-over' && !curtain ? (
        <div className="ww-tabs" role="tablist" aria-label="Tabletop areas">
          {(
            [
              ['table', phaseInfo.group === 'tea' ? 'Tea Table & Map' : 'Battle & Map'],
              ['hand', 'Hand & Market'],
              ['players', 'Players & Bag'],
            ] as Array<[PhoneTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={phoneTab === id}
              className={phoneTab === id ? 'ww-tab is-on' : 'ww-tab'}
              onClick={() => setPhoneTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {/* 3. BOARD-FIRST STORYBOOK TABLETOP */}
      <div ref={playRef} className={`ww-play ${setupAnim.waveClass('board', 'slide')}`}>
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
          <div className="ww-layout" data-tab={phoneTab}>
            <div className="ww-main">
              {game.phase === 'tea' || game.phase === 'venture' ? (
                <TeaTable
                  game={game}
                  picked={picked}
                  locked={!canActLocally}
                  isPhone={isPhone}
                  setupAnim={setupAnim}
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
                <WarTable game={game} battleFx={battleFx} onInspectChip={(chip, ownerFaction) => setHelpTarget({ kind: 'chip', chip, ownerFaction })} onInspectRegion={(r) => setHelpTarget({ kind: 'region', region: r })} />
              )}

              {/* 5 Wonderland Battle Regions */}
              <RegionStrip
                game={game}
                locked={!canActLocally}
                setupAnim={setupAnim}
                onRegion={(region) => {
                  if (!canActLocally) return;
                  chooseRegion(game, region, splitCount, act);
                }}
                onInspectRegion={(region) => setHelpTarget({ kind: 'region', region })}
              />

              {/* Shared CardHandFan Dock: Player Quests/Hand & Wonderlandian Market */}
              <div className="ww-hand-shelf">
                <section className="ww-hand-panel">
                  <div className="ww-hand-panel-head">
                    <span className="ww-kicker">
                      {viewerPlayer ? `${viewerPlayer.name}'s Hand & Quests` : 'Active Leader Hand'}
                    </span>
                    <small>{isTouch ? 'Tap any card to inspect' : 'Hover to fan · Click any card to inspect'}</small>
                  </div>
                  <CardHandFan
                    items={viewerHandItems}
                    getKey={(item) => item.id}
                    maxStepDeg={3.2}
                    maxHalfSpreadDeg={9}
                    overlapPx={viewerHandItems.length <= 3 ? 6 : -8}
                    ariaLabel="Player hand and quests"
                    className="ww-fan-hand"
                    getSlotClassName={() => setupAnim.waveClass('hand', 'deal')}
                    getSlotStyle={(_, idx) => setupAnim.itemStyle('hand', idx, 75)}
                    renderItem={(item) => (
                      <button
                        type="button"
                        className={`ww-story-card is-${item.kind}`}
                        style={item.accent ? ({ '--fc': item.accent } as React.CSSProperties) : undefined}
                        onClick={() => setHelpTarget(item.helpTarget)}
                      >
                        <div className="ww-story-card-art">
                          <img src={item.image} alt={item.title} loading="lazy" />
                          {item.badge ? (
                            <span className={`ww-story-badge is-${item.badgeTone ?? 'gold'}`}>
                              {item.badge}
                            </span>
                          ) : null}
                        </div>
                        <div className="ww-story-card-body">
                          <strong>{item.title}</strong>
                          <small className="ww-story-sub">{item.subtitle}</small>
                          {item.detail1 ? <p>{item.detail1}</p> : null}
                          {item.detail2 ? <p className="ww-story-p2">{item.detail2}</p> : null}
                        </div>
                      </button>
                    )}
                  />
                </section>

                {game.market.length > 0 ? (
                  <section
                    className={`ww-market ${canActLocally && game.pending?.kind === 'wonder' ? 'is-active-pick' : ''} ${setupAnim.waveClass('tea', 'slide')}`}
                  >
                    <div className="ww-market-head">
                      <span className="ww-kicker">Wonderlandian Market</span>
                      <small>{game.wonderDeck.length} left in deck</small>
                    </div>
                    <CardHandFan
                      items={game.market}
                      getKey={(w) => w.id}
                      isPlayable={() => Boolean(canActLocally && game.pending?.kind === 'wonder')}
                      maxStepDeg={2.4}
                      maxHalfSpreadDeg={7}
                      overlapPx={6}
                      ariaLabel="Wonderlandian Market"
                      className="ww-fan-market"
                      getSlotClassName={() => setupAnim.waveClass('tea', 'deal')}
                      getSlotStyle={(_, idx) => setupAnim.itemStyle('tea', idx, 75)}
                      renderItem={(cardItem) => (
                        <WonderCardView
                          wonder={cardItem}
                          compact
                          selectable={canActLocally && game.pending?.kind === 'wonder'}
                          onSelect={() => act({ type: 'wonder', id: cardItem.id })}
                          onInspect={() => setHelpTarget({ kind: 'wonder', wonderId: cardItem.id })}
                          onZoom={setZoomItem}
                        />
                      )}
                    />
                  </section>
                ) : null}
              </div>
            </div>

            {/* Compact Right Player Rail */}
            <aside className="ww-rail">
              {game.players.map((player, playerIdx) => {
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
                    className={`ww-who ${isTurn ? 'is-turn' : ''} ${setupAnim.waveClass('hand', 'slide')}`}
                    style={{
                      ...setupAnim.itemStyle('hand', playerIdx, 80),
                      ['--fc' as string]: FACTION_COLOR[player.faction],
                    }}
                  >
                    <header className="ww-who-head">
                      <button
                        type="button"
                        className="ww-who-avatar"
                        title={`Inspect ${FACTION_NAME[player.faction]} Leader & Upgrades`}
                        onClick={() =>
                          setHelpTarget({ kind: 'faction', faction: player.faction, playerSeat: player.id })
                        }
                      >
                        <img src={FACTION_CARD_ART[player.faction]} alt={FACTION_NAME[player.faction]} />
                        <span className="ww-who-avatar-zoom">
                          <Info size={11} />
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
                      <div
                        className="ww-who-vp"
                        title={`Battles ${score.vp} · Castles ${score.castles * score.castleValue} · Quests ${score.quests} · Shards -${score.shards}`}
                      >
                        <strong>{score.total}</strong>
                        <span>VP</span>
                      </div>
                    </header>

                    <div className="ww-who-stats">
                      <span title="Leader Battle Strength">
                        <Swords size={12} /> Ldr {player.leaderStrength}
                      </span>
                      <span title="Castles placed & VP value each">
                        <img src={CASTLE_TOWER_ART} alt="Castles" className="ww-inline-tok" /> {player.castles.length}×{player.castleValue}
                      </span>
                      <span title="Madness Shards (negative VP at end)">
                        <img src={MADNESS_SHARD_ART} alt="Shards" className="ww-inline-tok" /> {player.shards}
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
                        {counts.poison ? (
                          <>
                            {' '}
                            · Poison <b>{counts.poison}</b>
                          </>
                        ) : null}
                        {player.exhausted.length ? (
                          <>
                            {' '}
                            · Exh <b>{player.exhausted.length}</b>
                          </>
                        ) : null}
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
                            onClick={() =>
                              setHelpTarget({ kind: 'chip', chip, ownerFaction: player.faction })
                            }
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
                                  setHelpTarget({ kind: 'quest', questId: q.id, featDone: q.feat })
                                }
                              >
                                <span>
                                  {q.feat ? '✓ ' : ''}
                                  {def.title}
                                </span>
                                <Info size={11} />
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
                {touchWords('Click any portrait, chip, quest, or region info icon for its storybook guide.', isTouch)}
              </p>
            </aside>
          </div>
        )}
      </div>

      {/* SLIDE-OVER CHRONICLE LOG DRAWER */}
      {logOpen ? (
        <div className="ww-drawer-backdrop" onClick={() => setLogOpen(false)} role="presentation">
          <aside
            className="ww-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Chronicle Log"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="ww-drawer-head">
              <div>
                <span className="ww-kicker">Wonderland Chronicle</span>
                <h3>Table Event Log</h3>
              </div>
              <button
                type="button"
                className="ww-modal-close"
                onClick={() => setLogOpen(false)}
                aria-label="Close Chronicle Log"
              >
                <X size={18} />
              </button>
            </header>
            <div className="ww-drawer-body">
              {game.log.length === 0 ? (
                <p className="ww-sub">No events recorded yet. Begin drafting Tea Cards!</p>
              ) : (
                <ol className="ww-chronicle-list">
                  {game.log.map((line, idx) => (
                    <li key={`${idx}-${line}`} className={idx === 0 ? 'is-latest' : ''}>
                      <span className="ww-chronicle-num">{game.log.length - idx}</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </aside>
        </div>
      ) : null}

      {(() => {
        wwHotkeyRef.current = (e: KeyboardEvent) => {
          if (isTypingInInput(e)) return;
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (setupAnim.isAnimating || clashEvent || showHotkeys) return;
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
            setLogOpen((v) => !v);
            return;
          }
          if (k === 'g') {
            e.preventDefault();
            setHelpTarget((cur) =>
              cur
                ? null
                : {
                    kind: 'guide',
                    tab: game.phase === 'tea' || game.phase === 'venture' ? 'tea' : 'war',
                  }
            );
            return;
          }
          if (helpTarget || zoomItem || !canActLocally) return;
          if (game.phase === 'battle' && !game.pending) {
            if (k === 'd') {
              e.preventDefault();
              act({ type: 'draw' });
            } else if (k === 'h') {
              e.preventDefault();
              act({ type: 'halt' });
            }
          }
        };
        return null;
      })()}

      {/* WONDERLAND BATTLE / BUST CUTSCENE POP-UP */}
      {clashEvent && cutscenesEnabled && game.phase !== 'game-over' && (() => {
        const leftP = game.players[clashEvent.leftSeat];
        const rightP = game.players[clashEvent.rightSeat];
        if (!leftP || !rightP) return null;
        return (
          <CombatCutsceneModal
            kicker={
              clashEvent.kind === 'bust'
                ? `MADNESS BUST · ${REGION_NAME[clashEvent.region].toUpperCase()}`
                : `WONDERLAND BATTLE · ${REGION_NAME[clashEvent.region].toUpperCase()}`
            }
            title={clashEvent.title}
            subtitle={clashEvent.subtitle}
            accentColor={FACTION_COLOR[leftP.faction]}
            peekBoard={clashPeek}
            onTogglePeek={() => setClashPeek((v) => !v)}
            onDisableCutscenes={() => setCutscenesEnabled(false)}
            onClose={() => {
              setClashEvent(null);
              setClashPeek(false);
            }}
            leftSide={{
              roleLabel:
                clashEvent.kind === 'bust'
                  ? 'BUSTED LEADER'
                  : clashEvent.kind === 'battle-win'
                  ? 'BATTLE VICTOR'
                  : 'TIED CONTENDER',
              name: leftP.name,
              sublabel: FACTION_NAME[leftP.faction],
              accentColor: FACTION_COLOR[leftP.faction],
              imageUrl: FACTION_FIG_ART[leftP.faction],
              imageFit: 'contain',
              badgeText: `STR ${clashEvent.leftStrength}`,
              stats: [
                { label: 'Madness', value: `${clashEvent.leftMadness}/4`, tone: clashEvent.leftMadness >= 4 ? 'bad' : 'neutral' },
                { label: 'VP', value: `${leftP.vp}`, tone: 'gold' },
              ],
              stamp:
                clashEvent.kind === 'bust'
                  ? { text: 'BUSTED!', tone: 'destroyed' }
                  : clashEvent.kind === 'battle-win'
                  ? { text: 'VICTORIOUS', tone: 'victory' }
                  : { text: 'TIED', tone: 'gold' },
            }}
            rightSide={{
              roleLabel: clashEvent.leftSeat === clashEvent.rightSeat ? 'REGION BATTLEGROUND' : 'RIVAL CONTENDER',
              name:
                clashEvent.leftSeat === clashEvent.rightSeat
                  ? REGION_NAME[clashEvent.region]
                  : rightP.name,
              sublabel:
                clashEvent.leftSeat === clashEvent.rightSeat
                  ? 'Solo Battle Control'
                  : FACTION_NAME[rightP.faction],
              accentColor: FACTION_COLOR[rightP.faction],
              imageUrl:
                clashEvent.leftSeat === clashEvent.rightSeat
                  ? REGION_ART[clashEvent.region]
                  : FACTION_FIG_ART[rightP.faction],
              imageFit: clashEvent.leftSeat === clashEvent.rightSeat ? 'cover' : 'contain',
              badgeText:
                clashEvent.leftSeat === clashEvent.rightSeat
                  ? REGION_NAME[clashEvent.region]
                  : `STR ${clashEvent.rightStrength}`,
              stats:
                clashEvent.leftSeat === clashEvent.rightSeat
                  ? undefined
                  : [
                      { label: 'Madness', value: `${clashEvent.rightMadness}/4`, tone: clashEvent.rightMadness >= 4 ? 'bad' : 'neutral' },
                      { label: 'VP', value: `${rightP.vp}`, tone: 'gold' },
                    ],
            }}
            centerBadge={{
              primary:
                clashEvent.kind === 'bust'
                  ? clashEvent.leftMadness >= 4
                    ? '4 MADNESS'
                    : '0 UNITS LEFT'
                  : `${clashEvent.leftStrength} vs ${clashEvent.rightStrength}`,
              secondary: REGION_NAME[clashEvent.region],
              tone: clashEvent.kind === 'bust' ? 'danger' : 'gold',
            }}
          />
        );
      })()}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Wonderland's War — Keyboard Hotkeys"
          subtitle="Draw War Bag chips, Halt before Madness busts you, and toggle Battle Cutscenes."
          accentColor="#c084fc"
          shortcuts={WONDERLAND_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      <WonderlandHelpCard
        target={helpTarget}
        game={game}
        onClose={() => setHelpTarget(null)}
        onSelectTarget={setHelpTarget}
        onOpenReference={openReferenceGallery}
      />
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

function PromptRibbon({
  game,
  picked,
  onClearPicked,
  splitCount,
  setSplitCount,
  forgeId,
  setForgeId,
  armRefill,
  setArmRefill,
  canAct,
  setupLabel,
  act,
  note,
  onHelp,
  onZoom,
  isPhone,
  isTouch,
}: {
  game: WonderState;
  picked: number | null;
  onClearPicked: () => void;
  splitCount: number;
  setSplitCount: (n: number) => void;
  forgeId: string | null;
  setForgeId: (id: string | null) => void;
  armRefill: boolean;
  setArmRefill: (v: boolean) => void;
  canAct: boolean;
  setupLabel?: string | null;
  act: (action: Action) => void;
  note: string;
  onHelp: (target: HelpTarget) => void;
  onZoom: (item: ZoomItem) => void;
  isPhone: boolean;
  isTouch: boolean;
}) {
  const pending = game.pending;
  const card = picked != null ? game.plates[picked]?.card : null;
  const active = game.players[game.active];
  const actor = actorSeat(game);
  const actorPlayer = actor != null ? game.players[actor] : undefined;
  const aiTurn = Boolean(actorPlayer?.ai);
  const counts = actorPlayer ? bagCounts(actorPlayer) : null;

  return (
    <section
      className="ww-prompt-ribbon"
      style={
        actorPlayer ? ({ '--fc': FACTION_COLOR[actorPlayer.faction] } as React.CSSProperties) : undefined
      }
      aria-live="polite"
    >
      <div className="ww-ribbon-main">
        <div className="ww-ribbon-copy">
          {actorPlayer ? (
            <img
              src={FACTION_FIG_ART[actorPlayer.faction]}
              alt={actorPlayer.name}
              className="ww-ribbon-fig"
            />
          ) : null}
          <div>
            <p className="ww-ribbon-text">{setupLabel ?? touchWords(contextualPrompt(game, picked), isTouch)}</p>
            {picked != null && card ? (
              <p className="ww-ribbon-detail">
                <strong>{card.label}:</strong> {describe(card)}
                {isPhone && active && picked != null && crossesHead(active.pos, picked, moveDir(active.faction), game.plates.length) ? (
                  <em className="ww-ribbon-warn"> Passes the Head: cups refill and you roll the Shard Die.</em>
                ) : null}
                {isPhone && picked != null && game.plates[picked]?.poison ? (
                  <em className="ww-ribbon-warn"> Poisoned: adds a Poison chip to your bag.</em>
                ) : null}
              </p>
            ) : pending?.kind === 'figure' ? (
              <p className="ww-ribbon-detail">
                <strong>{wonderById(pending.wonderId)?.name}:</strong> {wonderById(pending.wonderId)?.blurb}
              </p>
            ) : null}
            {note ? <p className="ww-note">{note}</p> : null}
          </div>
        </div>

        <div className="ww-ribbon-actions">
          {setupLabel ? (
            <span className="ww-wait-pill">Setting up table…</span>
          ) : aiTurn ? (
            <span className="ww-wait-pill">
              {actorPlayer ? `${actorPlayer.name} (AI) is thinking…` : 'AI is choosing…'}
            </span>
          ) : !canAct ? (
            <span className="ww-wait-pill">Waiting for {actorPlayer?.name ?? 'other player'}…</span>
          ) : (
            <>
              {pending?.kind === 'supporters' && pending.split && isTouch ? (
                <div className="ww-step ww-stepper" role="group" aria-label="Supporters to drop">
                  <span>Drop</span>
                  <button
                    type="button"
                    className="ww-btn"
                    aria-label="One fewer"
                    disabled={Math.min(splitCount, pending.left) <= 1}
                    onClick={() => setSplitCount(Math.max(1, Math.min(splitCount, pending.left) - 1))}
                  >
                    −
                  </button>
                  <b>{Math.min(splitCount, pending.left)}</b>
                  <button
                    type="button"
                    className="ww-btn"
                    aria-label="One more"
                    disabled={splitCount >= pending.left}
                    onClick={() => setSplitCount(Math.min(pending.left, splitCount + 1))}
                  >
                    +
                  </button>
                  <span>of {pending.left}</span>
                </div>
              ) : pending?.kind === 'supporters' && pending.split ? (
                <label className="ww-step">
                  Drop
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
                    Keep shards
                  </button>
                </>
              ) : null}

              {pending?.kind === 'shield' ? (
                <>
                  <button
                    type="button"
                    className="ww-go ww-battle-btn ww-btn-chip"
                    onClick={() => act({ type: 'shield', use: true })}
                  >
                    <img src={SHIELD_ART.ready} alt="Shield" className="ww-btn-tok" />
                    <span>
                      {pending.chip.kind === 'poison'
                        ? 'Spend Shield (Block Poison)'
                        : 'Spend Shield (Block Madness)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ww-btn"
                    onClick={() => act({ type: 'shield', use: false })}
                  >
                    {pending.chip.kind === 'poison' ? 'Take the Poison' : 'Take the Madness'}
                  </button>
                </>
              ) : null}

              {pending?.kind === 'soldier' ? (
                <>
                  <button
                    type="button"
                    className="ww-go ww-battle-btn"
                    onClick={() => act({ type: 'soldier', mode: 'double' })}
                  >
                    Double Card Soldier
                  </button>
                  <button
                    type="button"
                    className="ww-btn"
                    disabled={!game.players[pending.seat]?.exhausted.length}
                    onClick={() => act({ type: 'soldier', mode: 'return' })}
                  >
                    Return Exhausted Chip
                  </button>
                </>
              ) : null}

              {pending?.kind === 'award'
                ? pending.options.map((choice) => (
                    <button
                      key={choice}
                      type="button"
                      className="ww-go ww-battle-btn"
                      onClick={() => act({ type: 'award', choice })}
                    >
                      {choice === 'vp' ? 'Claim Region VP' : 'Build a Castle'}
                    </button>
                  ))
                : null}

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
                          Bet on <b>{p.name}</b> ({game.battle?.strength[seat] ?? 0} STR)
                        </span>
                      </button>
                    );
                  })
                : null}

              {game.phase === 'battle' && !pending ? (
                <>
                  <button
                    type="button"
                    className="ww-go ww-battle-btn ww-draw-bag-btn"
                    onClick={() => act({ type: 'draw' })}
                  >
                    <Sparkles size={15} />
                    <span>Draw Chip from Bag</span>
                    {counts ? (
                      <em className="ww-bag-odds">
                        {counts.total} left · {counts.madness} Mad
                      </em>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    className="ww-btn ww-battle-btn"
                    onClick={() => act({ type: 'halt' })}
                  >
                    <Shield size={14} /> Halt / Pass
                  </button>
                </>
              ) : null}

              {game.phase === 'tea' && !pending && card && picked != null && active ? (
                <>
                  <TeaConfirm
                    card={card}
                    hatter={active.faction === 'hatter' && !active.hatterRefilled}
                    refill={armRefill}
                    setRefill={setArmRefill}
                    isPhone={isPhone}
                    onTake={(action) => act({ ...action, plate: picked })}
                  />
                  <button type="button" className="ww-btn ww-btn-sm" onClick={onClearPicked}>
                    Cancel
                  </button>
                </>
              ) : null}

              {pending?.kind === 'poison' ? (
                <span className="ww-hint-pill">
                  <img src={POISON_CUP_ART} alt="" className="ww-mini-tok" /> {touchWords('Click a glowing cup on the table', isTouch)}
                </span>
              ) : null}

              {game.phase === 'venture' && !pending ? (
                <span className="ww-hint-pill">{touchWords('Click a glowing Region below', isTouch)}</span>
              ) : null}

              {(pending?.kind === 'supporters' || pending?.kind === 'figure' || pending?.kind === 'castle') ? (
                <span className="ww-hint-pill">{touchWords('Click a glowing Region below', isTouch)}</span>
              ) : null}

              {pending?.kind === 'wonder' ? (
                <span className="ww-hint-pill">{touchWords('Click a glowing Wonder in the Market below', isTouch)}</span>
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* Expandable sub-tray for Forge or Quest Fan Selection */}
      {canAct && !aiTurn && pending?.kind === 'forge' ? (
        <div className="ww-ribbon-sub">
          <div className="ww-forge-box">
            <div className="ww-forge-chips">
              <span className="ww-kicker">
                <Hammer size={12} /> 1. Pick chip to forge:
              </span>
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
                  className="ww-btn is-accent"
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
        </div>
      ) : null}

      {isPhone && canAct && !aiTurn && pending?.kind === 'wonder' ? (
        <div className="ww-ribbon-sub ww-dock-market" aria-label="Wonderlandian Market">
          {game.market.map((wonder) => (
            <WonderCardView
              key={wonder.id}
              wonder={wonder}
              compact
              selectable
              onSelect={() => act({ type: 'wonder', id: wonder.id })}
              onInspect={() => onHelp({ kind: 'wonder', wonderId: wonder.id })}
              onZoom={onZoom}
            />
          ))}
        </div>
      ) : null}

      {canAct && !aiTurn && pending?.kind === 'quest' ? (
        <div className="ww-ribbon-sub">
          <CardHandFan
            items={pending.options}
            getKey={(id) => id}
            isPlayable={() => true}
            maxStepDeg={3}
            overlapPx={10}
            ariaLabel="Choose a Quest Card"
            className="ww-fan-quest-pick"
            renderItem={(id) => {
              const q = questById(id);
              if (!q) return null;
              return (
                <div className="ww-quest-pick-card">
                  <button
                    type="button"
                    className="ww-quest-pick-btn"
                    onClick={() => act({ type: 'quest', id })}
                  >
                    <span className="ww-kicker">Keep This Quest</span>
                    <strong>{q.title}</strong>
                    <small>
                      <b>Feat (+3 VP):</b> {q.feat}
                    </small>
                    <small>
                      <b>Goal (+3 VP):</b> {q.objective}
                    </small>
                  </button>
                  <button
                    type="button"
                    className="ww-zoom-fab"
                    aria-label={`Inspect ${q.title}`}
                    onClick={() => onHelp({ kind: 'quest', questId: id, featDone: false })}
                  >
                    <Info size={12} />
                  </button>
                </div>
              );
            }}
          />
        </div>
      ) : null}
    </section>
  );
}

function TeaTable({
  game,
  picked,
  locked,
  isPhone,
  setupAnim,
  onPick,
  onZoom,
}: {
  game: WonderState;
  picked: number | null;
  locked: boolean;
  isPhone: boolean;
  setupAnim?: Pick<SetupChoreographyResult, 'waveClass' | 'itemStyle'>;
  onPick: (index: number) => void;
  onZoom: (item: ZoomItem) => void;
}) {
  const active = game.players[game.active];
  const isPoisonPending = game.pending?.kind === 'poison';
  const canPickPlate = !locked && ((game.phase === 'tea' && !game.pending) || isPoisonPending);
  const ccw = active ? moveDir(active.faction) === -1 : false;

  return (
    <div className={`ww-table ww-tea-stage ${setupAnim ? setupAnim.waveClass('tea', 'slide') : ''}`}>
      <div className="ww-tea-backdrop" aria-hidden="true">
        <img src={TEA_CLOTH_BOARD_ART} alt="" />
        <div className="ww-tea-scrim" />
      </div>

      <div className="ww-head-badge" title="Crossing the Head refills empty cups and rolls the Shard Die">
        <span>{isPhone ? 'Head' : 'Head of Table'}</span>
      </div>

      {active ? (
        <div
          className="ww-dir-badge"
          style={{ borderColor: FACTION_COLOR[active.faction] }}
          title={ccw ? 'Alice walks counter-clockwise' : 'Walks clockwise around the Tea Party table'}
        >
          {ccw ? <RotateCcw size={13} /> : <RotateCw size={13} />}
          <span>
            {isPhone ? '' : `${FACTION_NAME[active.faction]} · `}
            {ccw ? 'Counter-Clockwise' : 'Clockwise'}
          </span>
        </div>
      ) : null}

      <div className="ww-plates">
        {game.plates.map((plate, index) => {
          const crosses =
            !!active &&
            !!plate.card &&
            crossesHead(active.pos, index, moveDir(active.faction), game.plates.length);
          const isLegal = canPickPlate && Boolean(plate.card) && (!isPoisonPending || !plate.poison);
          return (
            <TeaPlateCard
              key={index}
              card={plate.card}
              round={game.round}
              poison={plate.poison}
              picked={picked === index}
              crosses={crosses}
              locked={!isLegal}
              legal={isLegal}
              poisonMode={isPoisonPending}
              style={isPhone ? ringPlateStyle(index) : spot(index, game.plates.length)}
              tapInspect={isPhone}
              onPick={() => plate.card && onPick(index)}
              onZoom={onZoom}
            />
          );
        })}
      </div>

      {game.players.map((player, index) => {
        const atHead = player.pos < 0;
        const posStyle = isPhone
          ? atHead
            ? { left: `${29 + index * 10.5}%`, top: '58%' }
            : ringStandeeStyle(player.pos)
          : atHead
          ? { left: `${40 + index * 6.5}%`, top: '49%' }
          : spot(player.pos, game.plates.length);
        const offsetX = atHead ? 0 : (index - 1.5) * 9;
        return (
          <div
            key={player.id}
            className={`ww-standee${atHead ? ' is-at-head' : ''}${player.id === game.active ? ' is-active' : ''}`}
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

function WarTable({
  game,
  battleFx,
  onInspectChip,
  onInspectRegion,
}: {
  game: WonderState;
  battleFx: BattleFx | null;
  onInspectChip: (chip: Chip, ownerFaction?: FactionId) => void;
  onInspectRegion: (region: RegionId) => void;
}) {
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
              {battle ? `War Battle in ${REGION_NAME[battle.region]}` : 'Preparing Next Battle'}
            </p>
            <div className="ww-war-title-row">
              <h2 className="ww-region-name">{region ? REGION_NAME[region] : 'War Phase'}</h2>
              {region ? (
                <button
                  type="button"
                  className="ww-btn ww-btn-sm"
                  onClick={() => onInspectRegion(region)}
                  aria-label={`Inspect ${REGION_NAME[region]}`}
                >
                  <Info size={13} /> Region Info
                </button>
              ) : null}
            </div>
          </div>

          <div className="ww-war-head-right">
            {battleFx ? (
              <div className={`ww-draw-callout is-${battleFx.tone}`} role="status">
                {battleFx.label}
              </div>
            ) : null}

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
                const isActiveDrawer = battle.pulse === seat && !busted && !halted;
                const isJustBusted = battleFx?.bustSeat === seat;
                const status = busted ? 'BUST' : halted ? 'HALTED' : isActiveDrawer ? 'DRAWING' : 'READY';
                return (
                  <div
                    key={seat}
                    className={[
                      'ww-fighter',
                      busted ? 'is-bust' : halted ? 'is-halt' : '',
                      isActiveDrawer ? 'is-pulse-turn' : '',
                      isJustBusted ? 'is-just-busted' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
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
                        <span>{player.madnessTrack.length}/4</span>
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
                            className={battleFx?.chipId === chip.id ? 'is-just-drawn' : ''}
                            onClick={() => onInspectChip(chip, player.faction)}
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
  setupAnim,
  onRegion,
  onInspectRegion,
}: {
  game: WonderState;
  locked: boolean;
  setupAnim?: Pick<SetupChoreographyResult, 'waveClass' | 'itemStyle'>;
  onRegion: (region: RegionId) => void;
  onInspectRegion: (region: RegionId) => void;
}) {
  const choosing =
    game.pending?.kind === 'supporters' ||
    game.pending?.kind === 'figure' ||
    game.pending?.kind === 'castle' ||
    (game.phase === 'venture' && !game.pending);

  const targetActionTag =
    game.pending?.kind === 'supporters'
      ? 'Deploy Supporters'
      : game.pending?.kind === 'figure'
        ? 'Place Wonder'
        : game.pending?.kind === 'castle'
          ? 'Build Castle'
          : game.phase === 'venture' && !game.pending
            ? 'Deploy Leader'
            : null;

  return (
    <div
      className="ww-regions ww-map-cloth-frame"
      style={{ backgroundImage: `url(${WONDERLAND_MAP_CANVAS_ART})` }}
    >
      {REGION_ORDER.map((region, regionIdx) => {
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
          <div
            key={region}
            className={`ww-region-cell ${setupAnim ? setupAnim.waveClass('regions', 'drop') : ''}`}
            style={setupAnim?.itemStyle('regions', regionIdx, 85)}
          >
            <button
              type="button"
              className={[
                'ww-region',
                quiet ? 'is-quiet' : '',
                isCurrent ? 'is-now' : '',
                clickable ? 'is-target' : '',
              ]
                .filter(Boolean)
                .join(' ')}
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
                {clickable && targetActionTag ? (
                  <span className="ww-region-cta-pill">{targetActionTag}</span>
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
                          {castle ? (
                            <img
                              src={CASTLE_TOWER_ART}
                              alt="Castle"
                              className="ww-p-castle ww-inline-tok"
                            />
                          ) : null}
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

            <button
              type="button"
              className="ww-region-info-btn"
              aria-label={`Inspect ${REGION_NAME[region]} details`}
              title={`Inspect ${REGION_NAME[region]}`}
              onClick={() => onInspectRegion(region)}
            >
              <Info size={12} />
            </button>
          </div>
        );
      })}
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
  isPhone,
  onTake,
}: {
  card: TeaCard;
  hatter: boolean;
  refill: boolean;
  setRefill: (value: boolean) => void;
  isPhone: boolean;
  onTake: (action: Extract<Action, { type: 'take' | 'hatter' }>) => void;
}) {
  const halves: Array<0 | 1 | undefined> = card.choice ? [0, 1] : [undefined];
  const corrupts: Array<boolean | undefined> = card.corrupt ? [true, false] : [undefined];
  return (
    <>
      {hatter ? (
        <label className="ww-check">
          <input type="checkbox" checked={refill} onChange={(event) => setRefill(event.target.checked)} />
          Hatter Power: Refill &amp; take free
        </label>
      ) : null}
      {halves.flatMap((half) =>
        corrupts.map((corrupt) => {
          const label = [
            half != null && isPhone && card.choice
              ? card.choice[half].map(rewardLabel).join(' + ')
              : half == null ? 'Draft This Cup' : half === 0 ? 'Take First Choice' : 'Take Second Choice',
            corrupt == null ? '' : corrupt ? '+ Roll Shards' : '(No Shards)',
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
