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
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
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

import {
  chooseRegion,
  FACTIONS,
  freshRows,
  phasePillInfo,
  randomRoomCode,
  ROMAN_ROUND,
  touchWords,
  WONDERLAND_HOTKEYS,
  WONDERLAND_SETUP_WAVES,
  type BattleFx,
  type HandItem,
  type PhoneTab,
  type SeatRow,
  type WonderClashEvent,
} from './viewHelpers';
import { WonderlandLanLobby, WonderlandSetup } from './components/WonderlandSetup';
import { PromptRibbon } from './components/WonderlandPromptRibbon';
import { RegionStrip, ScoreSheet, TeaTable, WarTable } from './components/WonderlandTables';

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
  useSeedForOneGame(game, lan.roomId, setSeedInput);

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
    return (
      <WonderlandLanLobby
        lan={lan}
        isLanHost={isLanHost}
        isTouch={isTouch}
        lanAiBots={lanAiBots}
        setLanAiBots={setLanAiBots}
        seedInput={seedInput}
        setSeedInput={setSeedInput}
        note={note}
        linkCopyState={linkCopyState}
        helpTarget={helpTarget}
        setHelpTarget={setHelpTarget}
        zoomItem={zoomItem}
        setZoomItem={setZoomItem}
        onCopyShareLink={copyShareLink}
        onStartLan={() => void handleStartLan()}
        onOpenReference={openReferenceGallery}
        onBackHome={onBackHome}
      />
    );
  }

  // ==================== VISUAL SETUP / INVITE VIEW ====================
  if (!game) {
    return (
      <WonderlandSetup
        setupMode={setupMode}
        count={count}
        setCount={setCount}
        rows={rows}
        setRows={setRows}
        editingSeat={editingSeat}
        setEditingSeat={setEditingSeat}
        isTouch={isTouch}
        lanPlayerName={lanPlayerName}
        setLanPlayerName={setLanPlayerName}
        lanRoomInput={lanRoomInput}
        setLanRoomInput={setLanRoomInput}
        lanError={lan.error}
        seedInput={seedInput}
        setSeedInput={setSeedInput}
        helpTarget={helpTarget}
        setHelpTarget={setHelpTarget}
        zoomItem={zoomItem}
        setZoomItem={setZoomItem}
        onSwitchSetupMode={switchSetupMode}
        onAssignFactionToSeat={assignFactionToSeat}
        onStartLocal={startLocal}
        onCreateLan={() => void handleCreateLan()}
        onJoinLan={() => void handleJoinLan()}
        onOpenReference={openReferenceGallery}
        onBackHome={onBackHome}
      />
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
