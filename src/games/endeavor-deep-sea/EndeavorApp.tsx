import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Compass,
  Copy,
  HelpCircle,
  Info,
  Keyboard,
  Layers,
  Map as MapIcon,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Wifi,
  X,
  ZoomIn,
} from 'lucide-react';
import { copyTextToClipboard } from '../../hub/clipboard';
import { buildRoomInviteUrl, generateRoomCode } from '../../hub/lanNetwork';
import { CardHandFan } from '../../hub/CardHandFan';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { SeedInputRow } from '../../hub/SeedControls';
import { resolveGameSeed } from '../../hub/random';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import { takeAiStep } from './ai';
import {
  DISC_ART,
  PLAYER_BOARD_ART,
  SCENARIO_ART,
  SUB_ART,
  WAVE_ART,
  bonusGoalArt,
  diveTokenArt,
  setbackArt,
  teamLeaderArt,
  zoneArt,
} from './assets';
import {
  ATTR_META,
  ATTRIBUTES,
  BONUS_GOALS,
  DEPTH_NAMES,
  FACTION_META,
  FACTIONS,
  FIELD_META,
  COLUMN_LETTERS,
  SCENARIOS,
  SETBACKS,
  SPECIALISTS,
  attributeLevel,
  attributeVp,
  diveTokenById,
  journalById,
  rewardText,
  scenarioById,
  scenarioFor,
  specialistById,
  zoneById,
  zoneFor,
} from './data';
import {
  activeActor,
  applyAction,
  availableImpactHexes,
  activeGoalScoring,
  canReachSite,
  conserveDiscCost,
  discoverLock,
  availableSpecialistsForPlayer,
  computeAllScores,
  createGame,
  evaluateCoopGoals,
  goalValueForPlayer,
  legalColsForDepth,
  legalColsForZone,
  legalDiscoverDepths,
  legalImpactMoves,
  openDiveSites,
  promptSummary,
  reachableZonesForVessel,
} from './engine';
import { ENDEAVOR_DELUXE_ASSETS } from './endeavorCutoutAssets';
import {
  EndeavorHelpCard,
  type HelpTarget,
} from './EndeavorHelpCard';
import {
  ImpactBoardView,
  JournalCardTile,
  OceanZoneTile,
  SpecialistCardTile,
  ZoomReaderModal,
  referenceGalleryZoom,
  type ZoneDirectActions,
  type ZoomSpec,
} from './EndeavorVisuals';
import { PrintedImpactBoard, impactSourceText } from './PrintedImpactBoard';
import type {
  ActionChoice,
  CoopDifficulty,
  EndeavorState,
  FactionId,
  GameAction,
  GameMode,
  ScenarioDef,
} from './types';
import './endeavorDeepSea.css';

import {
  defaultSeats,
  ENDEAVOR_HOTKEYS,
  ENDEAVOR_SETUP_WAVES,
  PHASE_STEPS,
  randomRoomCode,
  type EndeavorClashEvent,
  type SeatConfig,
} from './viewHelpers';
import { EndeavorLanLobby, EndeavorSetup } from './components/EndeavorSetup';
import { EndeavorOceanMap } from './components/EndeavorOceanMap';
import { EndGameScoreboard } from './components/EndeavorScoreboard';

export const EndeavorDeepSeaApp: React.FC<{
  initialRoomCode: string | null;
  onBackHome: () => void;
}> = ({ initialRoomCode, onBackHome }) => {
  // Setup state (all hooks declared unconditionally at the top!)
  const [setupChannel, setSetupChannel] = useState<'ai' | 'local' | 'lan'>(
    initialRoomCode ? 'lan' : 'ai'
  );
  const [scenarioId, setScenarioId] = useState<ScenarioDef['id']>('mission-1');
  const [gameMode, setGameMode] = useState<GameMode>('competitive');
  const [coopDiff, setCoopDiff] = useState<CoopDifficulty>(5);
  const [playerCount, setPlayerCount] = useState(2);
  const [seats, setSeats] = useState<SeatConfig[]>(() => defaultSeats(2, true));
  const [seedInput, setSeedInput] = useState('');

  // Active game state & UI selections
  const [game, setGame] = useState<EndeavorState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [selectedVesselId, setSelectedVesselId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'institute' | 'tray' | 'journals' | 'impact'>('institute');
  const [discoverPickDepths, setDiscoverPickDepths] = useState<(1 | 2 | 3 | 4 | 5)[]>([]);
  const [selectedDiscoverZone, setSelectedDiscoverZone] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [zoomSpec, setZoomSpec] = useState<ZoomSpec | null>(null);
  const [helpTarget, setHelpTarget] = useState<HelpTarget | null>(null);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('endeavor-deep-sea');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [clashEvent, setClashEvent] = useState<EndeavorClashEvent | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  const clashSeqRef = useRef(0);
  const prevCutsceneLogRef = useRef<string | null>(null);
  const edsHotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  const [logOpen, setLogOpen] = useState(false);
  const [aiToast, setAiToast] = useState<string | null>(null);
  const workspaceRef = useRef<HTMLElement | null>(null);
  // Phones show one zone of the table at a time; 'panel' is the activeTab workspace.
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const tapWord = isTouch ? 'Tap' : 'Click';
  const [phoneView, setPhoneView] = useState<'ocean' | 'panel' | 'players'>('ocean');
  const playRef = useRef<HTMLDivElement | null>(null);

  const showPhoneView = useCallback((view: 'ocean' | 'panel' | 'players') => {
    setPhoneView(view);
    if (playRef.current) playRef.current.scrollTop = 0;
  }, []);
  const prevLogHeadRef = useRef<string | null>(null);

  const jumpToTab = useCallback((tab: 'institute' | 'tray' | 'journals' | 'impact') => {
    setActiveTab(tab);
    showPhoneView('panel');
    if (isPhone) return;
    window.requestAnimationFrame(() => {
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }, [isPhone, showPhoneView]);

  // LAN Setup state
  const [lanName, setLanName] = useState('Oceanographer');
  const [lanRoomInput, setLanRoomInput] = useState(initialRoomCode || '');
  const [lanAiBots, setLanAiBots] = useState(0);
  const [linkCopyState, setLinkCopyState] = useState<'copied' | 'failed' | null>(null);

  const onLanSync = useCallback((synced: EndeavorState | null) => {
    setGame(synced);
  }, []);

  const lan = useLanRoom<EndeavorState>({
    gameType: 'endeavor-deep-sea',
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setGame,
    onStateSync: onLanSync,
  });
  useSeedForOneGame(game, lan.roomId, setSeedInput);

  const isLan = Boolean(lan.roomId);
  const isLanHost = Boolean(isLan && lan.lobby && lan.lobby.hostClientId === lan.clientId);
  const myLanSeat = useMemo<number | null>(() => {
    if (!isLan || lan.controlledPlayerId == null) return null;
    const n = Number(lan.controlledPlayerId);
    return Number.isFinite(n) ? n : null;
  }, [isLan, lan.controlledPlayerId]);

  const actor = game ? activeActor(game) : null;
  const actorPlayer = actor != null ? game?.players[actor] : undefined;

  // Staged tabletop setup animation
  const setupAnim = useSetupChoreography({
    matchKey: game ? `${game.seed}-${setupRunSeq}` : null,
    waves: ENDEAVOR_SETUP_WAVES,
    enabled: Boolean(game && game.round === 1 && game.phase !== 'game-over'),
    settleDurationMs: 560,
  });

  const canActLocally = useMemo(() => {
    if (!game || game.phase === 'game-over' || actor == null || setupAnim.isAnimating) return false;
    if (actorPlayer?.ai) return false;
    if (!isLan) return true;
    return myLanSeat === actor;
  }, [game, actor, actorPlayer, isLan, myLanSeat, setupAnim.isAnimating]);

  const viewerSeat = useMemo<number>(() => {
    if (!game) return 0;
    if (isLan && myLanSeat != null) return myLanSeat;
    if (actor != null && !game.players[actor]?.ai) return actor;
    const firstHuman = game.players.find((p) => !p.ai);
    return firstHuman ? firstHuman.id : 0;
  }, [game, isLan, myLanSeat, actor]);

  const topPending = game?.pending[0] ?? null;

  // Global Escape/Space key handler: skip setup animation; Escape closes modals, log drawer, or selections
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
      if (zoomSpec) {
        setZoomSpec(null);
        return;
      }
      if (helpTarget) {
        setHelpTarget(null);
        return;
      }
      if (logOpen) {
        setLogOpen(false);
        return;
      }
      if (discoverPickDepths.length > 0) {
        setDiscoverPickDepths([]);
        return;
      }
      if (selectedDiscoverZone) {
        setSelectedDiscoverZone(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomSpec, helpTarget, logOpen, discoverPickDepths.length, selectedDiscoverZone, setupAnim.isAnimating, setupAnim.skip]);

  // The mission list is long: start the match at the top of the page
  const hasGame = game != null;
  useEffect(() => {
    if (hasGame) window.scrollTo(0, 0);
  }, [hasGame]);

  // Auto-switch helpful tab ONLY when the active/pending prompt belongs to the local human viewer
  useEffect(() => {
    if (!game || !canActLocally || isPhone) return;
    if (topPending?.kind === 'impact') setActiveTab('impact');
    else if (topPending?.kind === 'promote' || topPending?.kind === 'reassign') setActiveTab('institute');
    else if (game.phase === 'recruit' && !topPending) setActiveTab('tray');
  }, [game?.phase, topPending?.kind, canActLocally, isPhone]);

  // Show non-intrusive AI Action Spotlight toast & Deep Dive / Discovery Cutscene (unshift order: game.log[0] is newest)
  useEffect(() => {
    if (!game || game.log.length === 0) return;
    const head = game.log[0] ?? null;
    if (!head || head === prevLogHeadRef.current) return;
    const isInitial = prevLogHeadRef.current === null;
    prevLogHeadRef.current = head;

    if (!isInitial && cutscenesEnabled && head !== prevCutsceneLogRef.current) {
      const isDive = /\bdived\b|\bdive\b/i.test(head);
      const isDiscover = /\bdiscovered\b|\bsonar\b/i.test(head);
      const isJournal = /\bpublished\b|\bjournal\b/i.test(head);
      // Choices and bookkeeping lines only mention these words
      const isNote = /\b(chose|kept)\b/.test(head);
      if (!isNote && (isDive || isDiscover || isJournal)) {
        prevCutsceneLogRef.current = head;
        const p =
          game.players.find((pl) => head.startsWith(pl.name)) ??
          (actor != null ? game.players[actor] : null) ??
          game.players[0];
        if (p) {
          clashSeqRef.current += 1;
          setClashEvent({
            id: clashSeqRef.current,
            kind: isDive ? 'dive' : isJournal ? 'journal' : 'discover',
            title: isDive
              ? `${p.name} Completes Deep Dive!`
              : isJournal
              ? `${p.name} Publishes Ocean Journal!`
              : `${p.name} Discovers New Ocean Zone!`,
            subtitle: head,
            playerName: p.name,
            faction: p.faction,
            zoneId: p.vessels[0]?.zoneId ?? game.zones[0]?.zoneId ?? 'surface',
          });
          setClashPeek(false);
        }
      }
    }

    const aiActor = game.players.find((p) => p.ai && head.startsWith(p.name));
    if (!aiActor) return;
    setAiToast(head);
  }, [game, cutscenesEnabled, actor]);

  // Own timer, so a later non-AI log line cannot cancel it and leave the toast stuck on screen
  useEffect(() => {
    if (!aiToast) return;
    const timer = window.setTimeout(() => setAiToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [aiToast]);

  useEffect(() => {
    if (!cutscenesEnabled) {
      setClashEvent(null);
      setClashPeek(false);
    }
  }, [cutscenesEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => edsHotkeyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Reset / auto-prime discovery selection when prompt changes
  useEffect(() => {
    setDiscoverPickDepths([]);
    if (topPending?.kind === 'discover-place' && topPending.drawnIds.length > 0) {
      setSelectedDiscoverZone(topPending.drawnIds[0] ?? null);
    } else {
      setSelectedDiscoverZone(null);
    }
  }, [topPending]);

  // Auto-select first vessel of acting player
  useEffect(() => {
    if (!game || actor == null) return;
    const p = game.players[actor];
    if (!p) return;
    if (!selectedVesselId || !p.vessels.some((v) => v.id === selectedVesselId)) {
      setSelectedVesselId(p.vessels[0]?.id ?? null);
    }
    if (!selectedZoneId || !game.zones.some((z) => z.zoneId === selectedZoneId)) {
      setSelectedZoneId(p.vessels[0]?.zoneId ?? game.zones[0]?.zoneId ?? null);
    }
  }, [game, actor, selectedVesselId, selectedZoneId]);

  // AI step timer (host-driven in LAN rooms; paused while setup or dive cutscene animates)
  useEffect(() => {
    if (!game || game.phase === 'game-over' || setupAnim.isAnimating || clashEvent) return;
    if (isLan && !isLanHost) return;
    const seat = activeActor(game);
    if (seat == null || !game.players[seat]?.ai) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced || game.players.every((p) => p.ai) ? 50 : 340;
    const timer = window.setTimeout(() => {
      const step = (cur: EndeavorState): EndeavorState => {
        const who = activeActor(cur);
        if (who == null || !cur.players[who]?.ai) return cur;
        try {
          return takeAiStep(cur);
        } catch (err) {
          const next = structuredClone(cur);
          next.log = [err instanceof Error ? err.message : 'AI move failed.', ...next.log].slice(0, 60);
          return next;
        }
      };
      if (isLan) {
        void lan.mutateShared(step);
      } else {
        setGame((cur) => (cur ? step(cur) : cur));
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [game, isLan, isLanHost, lan, setupAnim.isAnimating, clashEvent]);

  const dispatch = useCallback(
    (action: GameAction) => {
      if (!game) return;
      if (isLan && !canActLocally) {
        setNote('Wait for your turn.');
        return;
      }
      try {
        const next = applyAction(game, action);
        setNote('');
        if (isLan) {
          void lan.mutateShared((cur) => applyAction(cur, action));
        } else {
          setGame(next);
        }
      } catch (err) {
        setNote(err instanceof Error ? err.message : 'Action not available.');
      }
    },
    [game, isLan, canActLocally, lan]
  );

  // Reachable zones for currently active Travel action step
  const activeTravelStep = useMemo(() => {
    if (!game || !canActLocally || topPending?.kind !== 'action-step') return null;
    const idx = topPending.remaining.findIndex((c) => c.options.includes('travel'));
    if (idx < 0) return null;
    return { stepIndex: idx, choice: topPending.remaining[idx]! };
  }, [game, canActLocally, topPending]);

  const reachableZoneIds = useMemo<Set<string>>(() => {
    if (!game || !activeTravelStep || actor == null || !selectedVesselId) return new Set();
    const player = game.players[actor]!;
    return new Set(
      reachableZonesForVessel(game, player, selectedVesselId, activeTravelStep.choice.techBonus ?? 0, activeTravelStep.choice)
    );
  }, [game, activeTravelStep, actor, selectedVesselId]);

  // A Travel that must start in one zone: select the Vessel that is there
  const travelFromZone = activeTravelStep?.choice.fromZone;
  useEffect(() => {
    if (!travelFromZone || !actorPlayer) return;
    if (actorPlayer.vessels.some((v) => v.id === selectedVesselId && v.zoneId === travelFromZone)) return;
    const there = actorPlayer.vessels.find((v) => v.zoneId === travelFromZone);
    if (there) setSelectedVesselId(there.id);
  }, [travelFromZone, actorPlayer, selectedVesselId]);

  // Direct legal on-board actions (Dive / Sonar / Conserve / Journal) per Ocean Zone
  const zoneDirectActionsMap = useMemo<Record<string, ZoneDirectActions>>(() => {
    const map: Record<string, ZoneDirectActions> = {};
    if (!game || !canActLocally || topPending?.kind !== 'action-step' || !actorPlayer) {
      return map;
    }

    for (const placed of game.zones) {
      const def = zoneFor(game, placed.zoneId);
      const conserveDiscs = conserveDiscCost(game, actorPlayer.id, placed);
      const entry: ZoneDirectActions = {
        dives: [],
        sonar: [],
        conserve: [],
        journal: [],
      };
      const seenSonar = new Set<string>();
      const seenConserve = new Set<string>();
      const seenJournal = new Set<string>();

      topPending.remaining.forEach((choice, stepIdx) => {
        if (entry.dives.length === 0 && choice.options.includes('dive')) {
          for (const site of openDiveSites(game, placed)) {
            if (!canReachSite(game, actorPlayer, placed, site.id, choice, 'dive')) continue;
            const nr = (def.diveSites ?? []).findIndex((d) => d.id === site.id) + 1;
            entry.dives.push({
              siteId: site.id,
              stepIndex: stepIdx,
              count: site.tokens,
              label: nr > 0 ? `Dive site ${nr}` : 'Dive',
              desc: nr > 0 ? site.bonus.map(rewardText).join(', ') : '',
            });
          }
        }

        if (
          choice.options.includes('sonar') &&
          canReachSite(game, actorPlayer, placed, undefined, choice, 'sonar') &&
          actorPlayer.stagingDiscs >= 1
        ) {
          def.sonarTracks.forEach((tr, ti) => {
            if (seenSonar.has(tr.id)) return;
            const nextSp = tr.spaces.find((sp) => placed.discs[sp.id] === undefined);
            if (!nextSp) return;
            seenSonar.add(tr.id);
            const desc = nextSp.discover
              ? `Discover D${nextSp.discover[0]}–${nextSp.discover[1]}`
              : (nextSp.rewards ?? []).map(rewardText).join(', ');
            entry.sonar.push({ trackId: tr.id, stepIndex: stepIdx, trackNum: ti + 1, desc });
          });
        }

        if (choice.options.includes('conserve') && actorPlayer.stagingDiscs >= conserveDiscs) {
          def.conserveSites.forEach((site) => {
            if (placed.discs[site.id] !== undefined) return;
            if (!canReachSite(game, actorPlayer, placed, site.id, choice, 'conserve')) return;
            const cost = Math.max(0, site.cost - (choice.discount ?? 0));
            const key = `${site.id}:${cost}`;
            if (seenConserve.has(key)) return;
            seenConserve.add(key);
            const desc =
              site.rewards.map(rewardText).join(', ') ||
              (site.discover ? `Discover D${site.discover[0]}–${site.discover[1]}` : 'Link');
            entry.conserve.push({
              siteId: site.id,
              stepIndex: stepIdx,
              cost,
              canPay: actorPlayer.research >= cost,
              desc,
            });
          });
        }

        if (choice.options.includes('journal') && actorPlayer.stagingDiscs >= 1) {
          def.journalSites.forEach((site) => {
            if (placed.discs[site.id] !== undefined) return;
            if (!canReachSite(game, actorPlayer, placed, site.id, choice, 'journal')) return;
            game.journalDisplay.forEach((jId) => {
              const jDef = journalById(jId);
              if (!jDef.fields.includes(site.field)) return;
              const key = `${site.id}:${jId}`;
              if (seenJournal.has(key)) return;
              seenJournal.add(key);
              entry.journal.push({
                siteId: site.id,
                journalId: jId,
                stepIndex: stepIdx,
                cost: jDef.cost,
                canPay: actorPlayer.research >= jDef.cost,
                title: jDef.title,
              });
            });
          });
        }
      });

      if (
        entry.dives.length > 0 ||
        entry.sonar.length > 0 ||
        entry.conserve.length > 0 ||
        entry.journal.length > 0
      ) {
        map[placed.zoneId] = entry;
      }
    }

    return map;
  }, [game, canActLocally, topPending, actorPlayer]);

  const liveScores = useMemo(() => (game ? computeAllScores(game) : []), [game]);
  const liveCoop = useMemo(
    () => (game && (game.mode === 'coop' || game.mode === 'solo') ? evaluateCoopGoals(game) : null),
    [game]
  );

  function switchSetupChannel(next: 'ai' | 'local' | 'lan') {
    setSetupChannel(next);
    if (next === 'ai') {
      setSeats((cur) =>
        cur.map((s, idx) => ({
          ...s,
          ai: idx > 0,
          name: idx === 0 ? s.name : s.name.includes('AI') ? s.name : `Expedition AI ${idx}`,
        }))
      );
    } else if (next === 'local') {
      if (gameMode === 'solo') setGameMode('competitive');
      setSeats((cur) =>
        cur.map((s, idx) => ({
          ...s,
          ai: false,
          name: s.name.includes('AI') ? `Captain ${idx + 1}` : s.name,
        }))
      );
    }
  }

  function startLocalGame() {
    const activeCount = gameMode === 'solo' ? 1 : playerCount;
    const list = seats.slice(0, activeCount).map((s, i) => ({
      ...s,
      ai: gameMode === 'solo' && i === 0 ? false : s.ai,
    }));
    setNote('');
    setLogOpen(false);
    setSetupRunSeq((n) => n + 1);
    setGame(
      createGame({
        players: list,
        scenarioId,
        mode: gameMode,
        coopDifficulty: coopDiff,
        seed: resolveGameSeed(seedInput),
      })
    );
  }

  async function handleCreateLan() {
    const code = lanRoomInput.trim() || randomRoomCode();
    await lan.createLobby(code, lanName.trim() || 'Captain 1', {
      scenarioId,
      mode: gameMode === 'solo' ? 'competitive' : gameMode,
      coopDifficulty: coopDiff,
    });
  }

  async function handleJoinLan() {
    if (!lanRoomInput.trim()) return;
    await lan.joinRoom(lanRoomInput.trim(), lanName.trim() || 'Explorer');
  }

  async function handleStartLan() {
    if (!lan.lobby) return;
    const members = lan.lobby.members;
    const taken = new Set<FactionId>();
    const players: SeatConfig[] = [];
    const owners: Record<string, string> = {};

    members.forEach((m, idx) => {
      const chosen = m.meta?.faction as FactionId | undefined;
      const faction = chosen && !taken.has(chosen) ? chosen : FACTIONS.find((f) => !taken.has(f)) ?? 'sharks';
      taken.add(faction);
      players.push({ name: m.name || `Captain ${idx + 1}`, faction, ai: false });
      owners[String(idx)] = m.clientId;
    });

    const bots = Math.min(lanAiBots, Math.max(0, 4 - players.length));
    for (let i = 0; i < bots; i++) {
      const faction = FACTIONS.find((f) => !taken.has(f));
      if (!faction) break;
      taken.add(faction);
      players.push({ name: `${FACTION_META[faction].name} AI`, faction, ai: true });
    }

    const scId = (lan.lobby.settings?.scenarioId as ScenarioDef['id'] | undefined) ?? scenarioId;
    const modeSetting = (lan.lobby.settings?.mode as GameMode | undefined) ?? 'competitive';
    const diffSetting = (lan.lobby.settings?.coopDifficulty as CoopDifficulty | undefined) ?? 5;

    const initial = createGame({
      players,
      scenarioId: scId,
      mode: players.length === 1 ? 'solo' : modeSetting,
      coopDifficulty: diffSetting,
      seed: resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    await lan.startGame(initial, owners);
  }

  async function copyInviteLink() {
    if (!lan.roomId) return;
    const ok = await copyTextToClipboard(buildRoomInviteUrl());
    setLinkCopyState(ok ? 'copied' : 'failed');
    window.setTimeout(() => setLinkCopyState(null), 2200);
  }

  // ==================== LAN LOBBY VIEW ====================
  if (isLan && lan.phase === 'lobby' && lan.lobby && !game) {
    return (
      <EndeavorLanLobby
        lan={lan}
        isLanHost={isLanHost}
        onBackHome={onBackHome}
        copyInviteLink={copyInviteLink}
        linkCopyState={linkCopyState}
        lanAiBots={lanAiBots}
        setLanAiBots={setLanAiBots}
        scenarioId={scenarioId}
        seedInput={seedInput}
        setSeedInput={setSeedInput}
        handleStartLan={handleStartLan}
        zoomSpec={zoomSpec}
        setZoomSpec={setZoomSpec}
        helpTarget={helpTarget}
        setHelpTarget={setHelpTarget}
      />
    );
  }

  // ==================== VISUAL SETUP / SCENARIO PICKER VIEW ====================
  if (!game) {
    return (
      <EndeavorSetup
        onBackHome={onBackHome}
        scenarioId={scenarioId}
        setScenarioId={setScenarioId}
        setupChannel={setupChannel}
        switchSetupChannel={switchSetupChannel}
        gameMode={gameMode}
        setGameMode={setGameMode}
        playerCount={playerCount}
        setPlayerCount={setPlayerCount}
        coopDiff={coopDiff}
        setCoopDiff={setCoopDiff}
        seats={seats}
        setSeats={setSeats}
        seedInput={seedInput}
        setSeedInput={setSeedInput}
        startLocalGame={startLocalGame}
        lan={lan}
        lanName={lanName}
        setLanName={setLanName}
        lanRoomInput={lanRoomInput}
        setLanRoomInput={setLanRoomInput}
        handleCreateLan={handleCreateLan}
        handleJoinLan={handleJoinLan}
        zoomSpec={zoomSpec}
        setZoomSpec={setZoomSpec}
        helpTarget={helpTarget}
        setHelpTarget={setHelpTarget}
      />
    );
  }

  // ==================== ACTIVE GAME VIEW ====================
  const scenario = scenarioFor(game);
  const viewerPlayer = game.players[viewerSeat] ?? game.players[0]!;
  const selectedPlaced = game.zones.find((z) => z.zoneId === selectedZoneId) ?? game.zones[0]!;
  const selectedDef = selectedPlaced ? zoneFor(game, selectedPlaced.zoneId) : null;
  const unclaimedLanSeats = isLan
    ? game.players.filter((p) => !p.ai && !lan.seatOwners[String(p.id)])
    : [];

  const activeStepChoices: ActionChoice[] =
    canActLocally && topPending?.kind === 'action-step' ? topPending.remaining : [];

  const phoneActs = selectedPlaced ? zoneDirectActionsMap[selectedPlaced.zoneId] : undefined;
  const phoneZoneActionCount = phoneActs
    ? phoneActs.dives.length + phoneActs.sonar.length + phoneActs.conserve.length + phoneActs.journal.length
    : 0;

  const phoneLocked: string[] = [];
  for (const [label, list] of [
    ['conserve', phoneActs?.conserve],
    ['publish', phoneActs?.journal],
  ] as const) {
    const costs = (list ?? []).filter((x) => !x.canPay).map((x) => x.cost);
    if (costs.length > 0) phoneLocked.push(`${label} needs ${[...new Set(costs)].sort((a, b) => a - b).join(' or ')}`);
  }

  const leaderScore = liveScores[0];
  const wavePlayerObj = game.players[game.wavePlayer];

  return (
    <div
      className="eds eds-match"
      style={{ '--eds-tabletop-bg': `url(${ENDEAVOR_DELUXE_ASSETS.tabletopBg})` } as React.CSSProperties}
    >
      <SetupStageToast setup={setupAnim} />
      {aiToast ? (
        <div className="eds-ai-toast" role="status" aria-live="polite">
          <Bot size={14} />
          <span>{aiToast}</span>
        </div>
      ) : null}
      {/* ===== SLIM TOP FLOW BAR WITH SHARED <GameMenu theme="maritime" /> ===== */}
      <header className="eds-flowbar">
        <div className="eds-flow-left">
          <div className="eds-flow-round" title={`${scenario.name} · Round ${game.round} of ${game.maxRounds}`}>
            <Compass size={15} />
            <span>
              R<b>{game.round}</b>/{game.maxRounds}
            </span>
          </div>

          <div className="eds-phase-stepper" aria-label="Round phase">
            {game.phase === 'game-over' ? (
              <span className="eds-phase-step is-active is-done">Expedition Complete</span>
            ) : (
              PHASE_STEPS.map((st) => (
                <span
                  key={st.id}
                  className={`eds-phase-step ${game.phase === st.id ? 'is-active' : ''}`}
                >
                  {st.label}
                </span>
              ))
            )}
          </div>
        </div>

        <div className="eds-flow-center">
          {actorPlayer ? (
            <div
              className="eds-active-crew-pill"
              style={{ '--fc': FACTION_META[actorPlayer.faction].color } as React.CSSProperties}
              title={`Active Institute: ${actorPlayer.name} (${FACTION_META[actorPlayer.faction].name})`}
            >
              <img src={DISC_ART[actorPlayer.faction]} alt="" className="eds-tiny-tok" />
              <strong>{actorPlayer.name}</strong>
              {actorPlayer.ai ? <span className="eds-tag">AI</span> : null}
              <span className="eds-crew-stat">
                <b>{actorPlayer.stagingDiscs}</b> disc{actorPlayer.stagingDiscs === 1 ? '' : 's'}
              </span>
              <span className="eds-crew-stat" title="Research">
                <img src={ENDEAVOR_DELUXE_ASSETS.tokens.research} alt="Research" className="eds-tiny-tok" />
                <b>{actorPlayer.research}</b>
              </span>
            </div>
          ) : null}

          {wavePlayerObj ? (
            <span className="eds-wave-pill" title={`Wave Start Player: ${wavePlayerObj.name}`}>
              <img src={WAVE_ART} alt="Wave" /> {wavePlayerObj.name}
            </span>
          ) : null}
        </div>

        <div className="eds-flow-right">
          <button
            type="button"
            className="eds-flow-badge is-goals"
            title="View Scenario Goals & Impact Board"
            onClick={() => setHelpTarget({ kind: 'scenario', scenarioId: game.scenarioId })}
          >
            <img src={ENDEAVOR_DELUXE_ASSETS.tokens.impactBadge} alt="" className="eds-tiny-tok" />
            {liveCoop ? (
              <span>
                Goals <b>{liveCoop.achieved}/{liveCoop.needed}</b>
              </span>
            ) : (
              isPhone ? (
              <span>
                <b>{liveScores.find((x) => x.seat === viewerPlayer.id)?.total ?? 0}</b> VP
              </span>
              ) : (
              <span>
                M{scenario.number}
                {leaderScore ? ` · Top ${leaderScore.total}VP` : ' · Goals'}
              </span>
              )
            )}
          </button>

          <button
            type="button"
            className={`eds-flow-badge ${logOpen ? 'is-on' : ''}`}
            aria-label="Toggle Expedition Log"
            title="Toggle Expedition Log Drawer"
            onClick={() => setLogOpen((v) => !v)}
          >
            <ScrollText size={14} />
            <span>Log</span>
            <b className="eds-count-dot">{game.log.length}</b>
          </button>

          <GameMenu
            theme="maritime"
            seed={game.seed}
            lan={
              isLan && lan.roomId
                ? {
                    roomId: lan.roomId,
                    connected: lan.connected,
                    clientsCount: lan.clientsCount,
                  }
                : null
            }
            infoItems={[
              {
                id: 'scenario',
                icon: <Compass size={14} />,
                label: `${scenario.name} (${game.mode.toUpperCase()})`,
              },
              {
                id: 'wave',
                icon: <Sparkles size={14} />,
                label: `Wave Player: ${wavePlayerObj?.name ?? '—'}`,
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
                label: 'Scenario & Specialist Guide',
                icon: <HelpCircle size={15} />,
                onClick: () => setHelpTarget({ kind: 'guide', tab: 'actions' }),
              },
              {
                id: 'sheets',
                label: 'Official Mission & Mat Sheets',
                icon: <MapIcon size={15} />,
                onClick: () => setZoomSpec(referenceGalleryZoom(game.scenarioId, viewerPlayer.faction)),
              },
              {
                id: 'log',
                label: logOpen ? 'Hide Expedition Log' : 'Show Expedition Log',
                icon: <ScrollText size={15} />,
                badge: String(game.log.length),
                onClick: () => setLogOpen((v) => !v),
              },
            ]}
            onNewGame={() => {
              if (isLan) void lan.leaveRoom();
              setLogOpen(false);
              setGame(null);
            }}
            newGameLabel={isLan ? 'Leave Room' : 'New Expedition'}
            onBackHome={() => {
              if (isLan) void lan.leaveRoom();
              onBackHome();
            }}
          />
        </div>
      </header>

      {isLan && myLanSeat == null && unclaimedLanSeats.length > 0 ? (
        <div className="eds-claim-banner">
          <span>Spectating LAN game — claim an open institute:</span>
          {unclaimedLanSeats.map((p) => (
            <button
              key={p.id}
              type="button"
              className="eds-btn eds-btn-sm"
              onClick={() => void lan.claimSeat(String(p.id))}
            >
              Claim {p.name} ({FACTION_META[p.faction].name})
            </button>
          ))}
        </div>
      ) : null}

      {/* ===== CONTEXTUAL EXPEDITION PROMPT RIBBON ===== */}
      {game.phase !== 'game-over' ? (
        <section className="eds-prompt-ribbon" aria-live="polite">
          <div className="eds-prompt-top">
            <div className="eds-prompt-lead">
              <span className="eds-prompt-pulse" aria-hidden="true" />
              <strong>
                {setupAnim.isAnimating
                  ? `${setupAnim.currentLabel} (${isTouch ? 'Tap Skip' : 'Press Space or Skip'} to start immediately)`
                  : promptSummary(game)}
              </strong>
              {note ? <span className="eds-err">{note}</span> : null}
            </div>

            {/* Crisp primary phase buttons right in the ribbon */}
            {canActLocally && !topPending && game.phase === 'activation' && actorPlayer ? (
              <div className="eds-chip-row">
                {actorPlayer.storedDiveToken ? (
                  <>
                    <button
                      type="button"
                      className="eds-btn eds-btn-sm"
                      onClick={() => dispatch({ type: 'use-stored-dive', mode: 'research' })}
                    >
                      🤿 +{diveTokenById(actorPlayer.storedDiveToken).research} Res
                    </button>
                    <button
                      type="button"
                      className="eds-btn eds-btn-sm"
                      onClick={() => dispatch({ type: 'use-stored-dive', mode: 'effect' })}
                    >
                      🤿 {diveTokenById(actorPlayer.storedDiveToken).effectLabel}
                    </button>
                  </>
                ) : null}
                {game.turnActivated ? (
                  <button
                    type="button"
                    className="eds-go eds-btn-sm"
                    onClick={() => dispatch({ type: 'end-turn' })}
                  >
                    End Turn
                  </button>
                ) : (
                  <button
                    type="button"
                    className="eds-btn eds-btn-sm"
                    onClick={() => dispatch({ type: 'pass' })}
                  >
                    <Shield size={13} /> Pass Round {game.round}
                  </button>
                )}
                {isPhone && !game.turnActivated && !(phoneView === 'panel' && activeTab === 'institute') ? (
                  <button type="button" className="eds-go" onClick={() => jumpToTab('institute')}>
                    Choose a Specialist
                  </button>
                ) : null}
              </div>
            ) : null}

            {canActLocally && topPending?.kind === 'action-step' ? (
              <div className="eds-chip-row">
                {topPending.remaining.map((c, idx) => (
                  <span key={idx} className="eds-step-pill">
                    {c.options.map((o) => o.toUpperCase()).join(' / ')}
                    {c.onlyZone ? ` in ${zoneFor(game, c.onlyZone).name}` : ''}
                    {c.fromZone ? ` from ${zoneFor(game, c.fromZone).name}` : ''}
                    {c.notToDepth ? `, not to depth ${c.notToDepth}` : ''}
                  </span>
                ))}
                {actorPlayer?.storedDiveToken ? (
                  <button
                    type="button"
                    className="eds-btn eds-btn-xs"
                    onClick={() => dispatch({ type: 'use-stored-dive', mode: 'research' })}
                    title="Spend stored Dive token for Research right now"
                  >
                    🤿 +{diveTokenById(actorPlayer.storedDiveToken).research} Res
                  </button>
                ) : null}
                <button
                  type="button"
                  className="eds-btn eds-btn-xs"
                  onClick={() => dispatch({ type: 'skip-action-step' })}
                >
                  Done / Skip
                </button>
              </div>
            ) : null}

            {canActLocally && topPending?.kind === 'reassign' ? (
              <button
                type="button"
                className="eds-go eds-btn-sm"
                onClick={() => dispatch({ type: 'reassign-done' })}
              >
                Finish Reassign
              </button>
            ) : null}

            {canActLocally && topPending?.kind === 'promote' ? (
              <button
                type="button"
                className="eds-btn eds-btn-sm"
                onClick={() => dispatch({ type: 'choose-promote', uid: null })}
              >
                Skip Promotion
              </button>
            ) : null}
          </div>

          {/* Contextual inline controls when player must pick or resolve */}
          {!canActLocally ? (
            <div className="eds-prompt-sub">
              <span className="eds-muted">
                {setupAnim.isAnimating
                  ? 'Setting up expedition table…'
                  : actorPlayer?.ai
                    ? `${actorPlayer.name} (AI) is executing expedition orders…`
                    : `Waiting for ${actorPlayer?.name ?? 'other player'}…`}
              </span>
            </div>
          ) : (
            <div className="eds-prompt-sub">
              {/* Phone: launch site confirm (map tiles only select on phones) */}
              {isPhone && topPending?.kind === 'pick-launch' && (
                <div className="eds-chip-row">
                  {selectedPlaced?.depth === 1 ? (
                    <button
                      type="button"
                      className="eds-go"
                      onClick={() => dispatch({ type: 'choose-launch', zoneId: selectedPlaced.zoneId })}
                    >
                      Launch at {zoneFor(game, selectedPlaced.zoneId).name}
                    </button>
                  ) : (
                    <span className="eds-hint">Tap a glowing zone on the Ocean map</span>
                  )}
                </div>
              )}

              {/* Pending: Attribute Choice */}
              {(topPending?.kind === 'any-attr' || topPending?.kind === 'lowest-attr') && (
                <div className="eds-chip-row">
                  {(topPending.kind === 'lowest-attr' ? topPending.options : ATTRIBUTES).map((attr) => (
                    <button
                      key={attr}
                      type="button"
                      className="eds-btn eds-btn-sm is-accent"
                      style={{ borderColor: ATTR_META[attr].color }}
                      onClick={() => dispatch({ type: 'choose-attr', attr })}
                    >
                      +1 {ATTR_META[attr].name} ({actorPlayer?.attributes[attr] ?? 0} →{' '}
                      {Math.min(12, (actorPlayer?.attributes[attr] ?? 0) + 1)})
                    </button>
                  ))}
                </div>
              )}

              {/* Pending: Promote Specialist */}
              {topPending?.kind === 'promote' && actorPlayer && (
                <div className="eds-chip-row">
                  <span className="eds-hint">
                    {isPhone ? 'Pick a Junior Specialist:' : 'Click a glowing Junior Specialist below or pick here:'}
                  </span>
                  {actorPlayer.specialists
                    .filter((s) => !s.senior)
                    .map((s) => {
                      const d = specialistById(s.defId);
                      return (
                        <button
                          key={s.uid}
                          type="button"
                          className="eds-btn eds-btn-xs is-accent"
                          onClick={() => dispatch({ type: 'choose-promote', uid: s.uid })}
                        >
                          ⭐ {d.juniorName} → {d.seniorName}
                        </button>
                      );
                    })}
                </div>
              )}

              {/* Pending: Impact Board Space */}
              {topPending?.kind === 'impact' && (
                <div className="eds-chip-row">
                  <span className="eds-hint">
                    {tapWord} any glowing space on the <b>Impact Board</b> {isPhone ? '' : 'below '}to place your Impact marker.
                  </span>
                  {scenario.printed ? (
                    <span className="eds-muted">{impactSourceText(game, topPending.source)}</span>
                  ) : null}
                  <button
                    type="button"
                    className="eds-go eds-btn-xs"
                    onClick={() => jumpToTab('impact')}
                  >
                    Jump to Impact Board
                  </button>
                  {scenario.printed && !scenario.printed.mustPlaceImpact ? (
                    <button
                      type="button"
                      className="eds-btn eds-btn-xs"
                      onClick={() => dispatch({ type: 'choose-impact', hexId: null })}
                    >
                      Skip this Impact
                    </button>
                  ) : null}
                </div>
              )}

              {/* Pending: scoring option of a mission goal */}
              {topPending?.kind === 'goal-option' && (
                <div className="eds-chip-row">
                  <span className="eds-hint">Your choice counts for all players:</span>
                  {scenario.goals
                    .find((g) => g.id === topPending.goalId)
                    ?.options?.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        className="eds-btn eds-btn-sm is-accent eds-goal-option"
                        onClick={() => dispatch({ type: 'choose-goal-option', optionId: o.id })}
                      >
                        <b>{o.label}</b> {o.description}
                      </button>
                    ))}
                </div>
              )}

              {/* Pending: keep one of two revealed Dive tokens */}
              {topPending?.kind === 'dive-keep' && (
                <div className="eds-chip-row">
                  <span className="eds-hint">Keep one token. The other is discarded:</span>
                  {topPending.tokenIds.map((id, index) => {
                    const tok = diveTokenById(id);
                    return (
                      <button
                        key={index}
                        type="button"
                        className="eds-btn eds-btn-sm is-accent eds-keep-dive"
                        onClick={() => dispatch({ type: 'keep-dive', index })}
                      >
                        <img src={diveTokenArt(id)} alt="" />
                        Keep {tok.name}: +{tok.research} Research or {tok.effectLabel}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Pending: move a zone out of the way of the Looking Glass */}
              {topPending?.kind === 'move-zone' && (() => {
                const moving = game.zones.find((z) => z.zoneId === topPending.zoneId);
                if (!moving) return null;
                return (
                  <div className="eds-chip-row">
                    <span className="eds-hint">
                      {zoneFor(game, topPending.placing).name} goes here. Move {zoneFor(game, moving.zoneId).name} with everything on it to:
                    </span>
                    {legalColsForDepth(game, moving.depth).map((col) => (
                      <button
                        key={col}
                        type="button"
                        className="eds-btn eds-btn-sm is-accent"
                        onClick={() => dispatch({ type: 'move-zone', col })}
                      >
                        {COLUMN_LETTERS[col]}{moving.depth}
                      </button>
                    ))}
                  </div>
                );
              })()}

              {/* Pending: Reassign */}
              {topPending?.kind === 'reassign' && actorPlayer && (
                <div className="eds-chip-row">
                  <span className="eds-hint">
                    Reclaim up to {topPending.remaining} occupied Specialist disc(s):
                  </span>
                  {actorPlayer.specialists
                    .filter((s) => s.occupied)
                    .map((s) => {
                      const d = specialistById(s.defId);
                      return (
                        <button
                          key={s.uid}
                          type="button"
                          className="eds-btn eds-btn-xs is-accent"
                          onClick={() => dispatch({ type: 'reassign-pick', uid: s.uid })}
                        >
                          Reclaim {s.senior ? d.seniorName : d.juniorName}
                        </button>
                      );
                    })}
                </div>
              )}

              {/* Pending: Dive Token Resolution */}
              {topPending?.kind === 'dive-resolve' && (() => {
                const tok = diveTokenById(topPending.tokenId);
                return (
                  <div className="eds-dive-resolve">
                    <img src={diveTokenArt(tok.id)} alt={tok.name} className="eds-dive-big" />
                    <div>
                      <strong>{tok.name}</strong>
                      <p className="eds-muted">
                        Choose +{tok.research} Research, trigger <b>{tok.effectLabel}</b>, or Store 1 on your mat.
                      </p>
                      <div className="eds-chip-row" style={{ marginTop: 6 }}>
                        <button
                          type="button"
                          className="eds-go eds-btn-sm"
                          onClick={() => dispatch({ type: 'resolve-dive', mode: 'research' })}
                        >
                          +{tok.research} Research
                        </button>
                        <button
                          type="button"
                          className="eds-btn eds-btn-sm is-accent"
                          onClick={() => dispatch({ type: 'resolve-dive', mode: 'effect' })}
                        >
                          Use: {tok.effectLabel}
                        </button>
                        <button
                          type="button"
                          className="eds-btn eds-btn-sm"
                          onClick={() => dispatch({ type: 'resolve-dive', mode: 'store' })}
                        >
                          Store for Later
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Pending: Discover Draw (Pick 2 depths) */}
              {topPending?.kind === 'discover-draw' && (() => {
                const depths = legalDiscoverDepths(game, topPending.minDepth, topPending.maxDepth, topPending.ignoreAbove);
                const locked = ([1, 2, 3, 4, 5] as const).filter(
                  (d) => d >= topPending.minDepth && d <= topPending.maxDepth && discoverLock(game, d) != null
                );
                return (
                  <div className="eds-chip-row">
                    <span className="eds-hint">
                      Draw 2 Ocean Zones ({discoverPickDepths.length}/2 picked):
                    </span>
                    {depths.map((d) => (
                      <button
                        key={d}
                        type="button"
                        className="eds-btn eds-btn-sm is-accent"
                        onClick={() => {
                          const next = [...discoverPickDepths, d];
                          if (next.length === 2) {
                            dispatch({ type: 'discover-draw', depths: [next[0]!, next[1]!] });
                            setDiscoverPickDepths([]);
                          } else {
                            setDiscoverPickDepths(next);
                          }
                        }}
                      >
                        Draw Depth {d} ({game.zoneDecks[d].length} left)
                      </button>
                    ))}
                    {locked.map((d) => (
                      <button key={`locked-${d}`} type="button" className="eds-btn eds-btn-sm" disabled>
                        Depth {d} opens at Cleanup {discoverLock(game, d)}
                      </button>
                    ))}
                    {discoverPickDepths.length > 0 ? (
                      <button
                        type="button"
                        className="eds-btn eds-btn-xs"
                        onClick={() => setDiscoverPickDepths([])}
                      >
                        Reset
                      </button>
                    ) : null}
                  </div>
                );
              })()}

              {/* Pending: Discover Place (Choose 1 of 2 drawn zones + click glowing Ocean slot) */}
              {topPending?.kind === 'discover-place' && (
                <div className="eds-discover-cards">
                  {topPending.drawnIds.map((zid) => {
                    const d = zoneFor(game, zid);
                    const cols = legalColsForZone(game, zid, topPending.ignoreAbove);
                    const isSel = selectedDiscoverZone === zid;
                    return (
                      <div
                        key={zid}
                        className={`eds-discover-card ${isSel ? 'is-on' : ''}`}
                        onClick={() => setSelectedDiscoverZone(zid)}
                      >
                        <img src={zoneArt(zid)} alt={d.name} />
                        <div className="eds-discover-card-info">
                          <strong>
                            {d.name} (D{d.depth})
                          </strong>
                          <small>
                            Discovery: {d.discoveryBonus.map(rewardText).join(', ') || 'None'}
                          </small>
                          <div className="eds-chip-row">
                            {isTouch ? (
                              <button
                                type="button"
                                className="eds-btn eds-btn-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setZoomSpec({
                                    title: d.name,
                                    subtitle: `Ocean Zone · Depth ${d.depth}`,
                                    image: zoneArt(zid),
                                    rules: [
                                      `Discovery Bonus: ${d.discoveryBonus.map(rewardText).join(', ') || 'None'}`,
                                      `Arrival Bonus: ${d.arrivalBonus.map(rewardText).join(', ') || 'None'}`,
                                      ...(d.specialRule ? [`Special Rule: ${d.specialRule}`] : []),
                                    ],
                                  });
                                }}
                              >
                                <ZoomIn size={13} /> View
                              </button>
                            ) : null}
                            {cols.map((col) => (
                              <button
                                key={col}
                                type="button"
                                className="eds-btn eds-btn-xs is-accent"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  dispatch({ type: 'discover-place', zoneId: zid, col });
                                }}
                              >
                                Place {COLUMN_LETTERS[col]}{d.depth}
                                {game.zones.some((z) => z.col === col && z.depth === d.depth) ? ' (moves the zone there)' : ''}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Pending: Copy Specialist */}
              {topPending?.kind === 'copy-specialist' && actorPlayer && (
                <div className="eds-chip-row">
                  {actorPlayer.specialists
                    .filter((s) => {
                      const d = specialistById(s.defId);
                      const acts = s.senior ? d.seniorActions : d.juniorActions;
                      return acts.length > 0 && !acts.some((a) => a.copySpecialist);
                    })
                    .map((s) => {
                      const d = specialistById(s.defId);
                      return (
                        <button
                          key={s.uid}
                          type="button"
                          className="eds-btn eds-btn-sm is-accent"
                          onClick={() => dispatch({ type: 'choose-copy', uid: s.uid })}
                        >
                          Copy {s.senior ? d.seniorName : d.juniorName}
                        </button>
                      );
                    })}
                </div>
              )}

              {/* Pending: Action Step controls (Vessel selector + Selected Zone site actions) */}
              {topPending?.kind === 'action-step' && actorPlayer && (
                <div className="eds-action-step-box">
                  {activeTravelStep && actorPlayer.vessels.length > 0 ? (
                    <div className="eds-chip-row">
                      {isPhone && actorPlayer.vessels.length < 2 ? null : (
                        <span className="eds-muted">Travel Submersible:</span>
                      )}
                      {(isPhone && actorPlayer.vessels.length < 2 ? [] : actorPlayer.vessels).map((v, i) => (
                        <button
                          key={v.id}
                          type="button"
                          className={`eds-btn eds-btn-xs ${selectedVesselId === v.id ? 'is-on' : ''}`}
                          onClick={() => setSelectedVesselId(v.id)}
                        >
                          <img src={SUB_ART[actorPlayer.faction]} alt="" className="eds-tiny-sub" />
                          Sub #{i + 1} ({zoneFor(game, v.zoneId).name})
                        </button>
                      ))}
                      {isPhone ? (
                        reachableZoneIds.has(selectedPlaced?.zoneId ?? '') && selectedVesselId ? (
                          <button
                            type="button"
                            className="eds-go"
                            onClick={() =>
                              dispatch({
                                type: 'do-travel',
                                vesselId: selectedVesselId,
                                targetZoneId: selectedPlaced!.zoneId,
                                stepIndex: activeTravelStep.stepIndex,
                              })
                            }
                          >
                            Travel to {selectedDef?.name}
                          </button>
                        ) : (
                          <small className="eds-hint">To travel, tap a glowing zone on the Ocean map</small>
                        )
                      ) : (
                        <small className="eds-hint">→ Click any glowing Ocean Zone below</small>
                      )}
                    </div>
                  ) : null}

                  {selectedPlaced &&
                  selectedDef &&
                  !(isPhone && activeStepChoices.every((c) => c.options.every((o) => o === 'travel'))) ? (
                    <div className="eds-chip-row">
                      <span className="eds-kicker">
                        {selectedDef.name} (D{selectedDef.depth}):
                      </span>
                      {isPhone && phoneZoneActionCount === 0 ? (
                        <span className="eds-hint">
                          {actorPlayer.vessels.some((v) => v.zoneId === selectedPlaced.zoneId)
                            ? actorPlayer.stagingDiscs < 1
                              ? 'No site action here (sites need a staging disc)'
                              : 'No open site for this action here'
                            : 'No site action here. Select a zone with your sub'}
                        </span>
                      ) : null}
                      {activeStepChoices.map((choice, stepIdx) => {
                        const reach = (siteId: string | undefined, act: 'dive' | 'sonar' | 'conserve' | 'journal') =>
                          canReachSite(game, actorPlayer, selectedPlaced, siteId, choice, act);
                        const conserveDiscs = conserveDiscCost(game, actorPlayer.id, selectedPlaced);
                        const btns: React.ReactNode[] = [];

                        if (choice.options.includes('dive')) openDiveSites(game, selectedPlaced).forEach((site) => {
                          if (!reach(site.id, 'dive')) return;
                          const nr = (selectedDef.diveSites ?? []).findIndex((d) => d.id === site.id) + 1;
                          btns.push(
                            <button
                              key={`dive-${stepIdx}-${site.id ?? ''}`}
                              type="button"
                              className="eds-btn eds-btn-xs is-accent"
                              onClick={() =>
                                dispatch({
                                  type: 'do-dive',
                                  zoneId: selectedPlaced.zoneId,
                                  stepIndex: stepIdx,
                                  ...(site.id ? { siteId: site.id } : {}),
                                })
                              }
                            >
                              🤿 Dive{nr > 0 ? ` site ${nr}` : ''} ({site.tokens} left)
                              {nr > 0 && site.bonus.length > 0 ? `: ${site.bonus.map(rewardText).join(', ')}` : ''}
                            </button>
                          );
                        });

                        if (
                          choice.options.includes('sonar') &&
                          reach(undefined, 'sonar') &&
                          actorPlayer.stagingDiscs >= 1
                        ) {
                          selectedDef.sonarTracks.forEach((tr, ti) => {
                            const nextSp = tr.spaces.find((sp) => selectedPlaced.discs[sp.id] === undefined);
                            if (!nextSp) return;
                            const desc = nextSp.discover
                              ? `Discover D${nextSp.discover[0]}–${nextSp.discover[1]}`
                              : (nextSp.rewards ?? []).map(rewardText).join(', ');
                            btns.push(
                              <button
                                key={`sonar-${stepIdx}-${tr.id}`}
                                type="button"
                                className="eds-btn eds-btn-xs is-accent"
                                onClick={() =>
                                  dispatch({
                                    type: 'do-sonar',
                                    zoneId: selectedPlaced.zoneId,
                                    trackId: tr.id,
                                    stepIndex: stepIdx,
                                  })
                                }
                              >
                                📡 Sonar T{ti + 1}: {desc}
                              </button>
                            );
                          });
                        }

                        if (
                          choice.options.includes('conserve') &&
                          actorPlayer.stagingDiscs >= conserveDiscs
                        ) {
                          selectedDef.conserveSites.forEach((site, ci) => {
                            if (selectedPlaced.discs[site.id] !== undefined || !reach(site.id, 'conserve')) return;
                            const cost = Math.max(0, site.cost - (choice.discount ?? 0));
                            const canPay = actorPlayer.research >= cost;
                            if (isPhone && !canPay) return; // summarised below
                            const rw =
                              site.rewards.map(rewardText).join(', ') ||
                              (site.discover ? `Discover D${site.discover[0]}–${site.discover[1]}` : 'Link');
                            btns.push(
                              <button
                                key={`cons-${stepIdx}-${site.id}`}
                                type="button"
                                className="eds-btn eds-btn-xs is-accent"
                                disabled={!canPay}
                                onClick={() =>
                                  dispatch({
                                    type: 'do-conserve',
                                    zoneId: selectedPlaced.zoneId,
                                    siteId: site.id,
                                    stepIndex: stepIdx,
                                  })
                                }
                              >
                                🐢 Conserve #{ci + 1} ({cost}🧬): {rw}
                                {conserveDiscs === 0 ? ' · Cleanup +1, no disc' : ''}
                                {isTouch && !canPay ? ` · have ${actorPlayer.research}` : ''}
                              </button>
                            );
                          });
                        }

                        if (
                          choice.options.includes('journal') &&
                          actorPlayer.stagingDiscs >= 1
                        ) {
                          selectedDef.journalSites.forEach((site) => {
                            if (selectedPlaced.discs[site.id] !== undefined || !reach(site.id, 'journal')) return;
                            game.journalDisplay.forEach((jId) => {
                              const jDef = journalById(jId);
                              if (!jDef.fields.includes(site.field)) return;
                              const canPay = actorPlayer.research >= jDef.cost;
                              if (isPhone && !canPay) return; // summarised below
                              btns.push(
                                <button
                                  key={`j-${stepIdx}-${site.id}-${jId}`}
                                  type="button"
                                  className="eds-btn eds-btn-xs is-accent"
                                  disabled={!canPay}
                                  title={`Publish "${jDef.title}" (${jDef.cost} Research · ${jDef.vp} VP)`}
                                  onClick={() =>
                                    dispatch({
                                      type: 'do-journal',
                                      zoneId: selectedPlaced.zoneId,
                                      siteId: site.id,
                                      journalId: jId,
                                      stepIndex: stepIdx,
                                    })
                                  }
                                >
                                  📓 Publish &ldquo;{jDef.title}&rdquo; ({jDef.cost}🧬{isTouch ? ` · ${jDef.vp} VP` : ''})
                                  {isTouch && !canPay ? ` · have ${actorPlayer.research}` : ''}
                                </button>
                              );
                            });
                          });
                        }
                        return btns;
                      })}
                      {isPhone && phoneLocked.length > 0 ? (
                        <small className="eds-hint eds-phone-locked">
                          Not enough research (have {actorPlayer.research}): {phoneLocked.join(', ')}
                        </small>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}

              {/* Idle Recruitment hint */}
              {!topPending && game.phase === 'recruit' && !(isPhone && phoneView === 'panel' && activeTab === 'tray') && (
                <div className="eds-chip-row">
                  <span className="eds-hint eds-wide-only">
                    Recruit any glowing Specialist in the <b>Specialist Tray</b> (up to Tier{' '}
                    {attributeLevel(actorPlayer?.attributes.reputation ?? 0)}).
                  </span>
                  <button
                    type="button"
                    className="eds-go eds-btn-xs"
                    onClick={() => jumpToTab('tray')}
                  >
                    Open Specialist Tray
                  </button>
                </div>
              )}

              {/* Idle Activation hint */}
              {!isPhone && !topPending && game.phase === 'activation' && !game.turnActivated && (
                <div className="eds-chip-row">
                  <span className="eds-hint">
                    Spend 1 Staging Disc on a ready Specialist in <b>My Institute</b> or a Journal slot, spend a Dive Token, or Pass.
                  </span>
                  <button
                    type="button"
                    className="eds-btn eds-btn-xs is-accent"
                    onClick={() => jumpToTab('institute')}
                  >
                    View My Crew
                  </button>
                </div>
              )}

              {/* Phone: the map is on another tab, so offer a way to it when the step needs it */}
              {isPhone &&
              phoneView !== 'ocean' &&
              (activeTravelStep || topPending?.kind === 'pick-launch' || topPending?.kind === 'action-step') ? (
                <button type="button" className="eds-btn eds-show-map" onClick={() => showPhoneView('ocean')}>
                  <MapIcon size={14} /> Show Ocean Map
                </button>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      {/* ===== PHONE TAB STRIP (one table zone at a time) ===== */}
      {isPhone && game.phase !== 'game-over' ? (
        <nav className="eds-phone-tabs" aria-label="Table views">
          {(
            [
              ['ocean', 'Ocean', <MapIcon key="i" size={16} />, activeTravelStep || topPending?.kind === 'pick-launch' || topPending?.kind === 'discover-place'],
              ['institute', 'Crew', <Sparkles key="i" size={16} />, topPending?.kind === 'promote' || topPending?.kind === 'reassign' || (!topPending && game.phase === 'activation' && !game.turnActivated)],
              ['tray', 'Recruit', <Layers key="i" size={16} />, game.phase === 'recruit' && !topPending],
              ['journals', 'Journals', <BookOpen key="i" size={16} />, false],
              ['impact', 'Impact', <Trophy key="i" size={16} />, topPending?.kind === 'impact'],
              ['players', 'Players', <Users key="i" size={16} />, false],
            ] as const
          ).map(([id, label, icon, hot]) => {
            const on = id === 'ocean' || id === 'players' ? phoneView === id : phoneView === 'panel' && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                className={`eds-phone-tab ${on ? 'is-on' : ''} ${hot && canActLocally ? 'is-hot' : ''}`}
                aria-pressed={on}
                onClick={() => {
                  if (id === 'ocean' || id === 'players') showPhoneView(id);
                  else {
                    setActiveTab(id);
                    showPhoneView('panel');
                  }
                }}
              >
                {icon}
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      ) : null}

      {/* ===== MAIN FULL-WIDTH BOARD-FIRST PLAYFIELD ===== */}
      <div ref={playRef} className="eds-play" data-view={phoneView}>
        {game.phase === 'game-over' ? (
          <EndGameScoreboard
            game={game}
            onAgain={() => {
              if (isLan) void lan.leaveRoom();
              setGame(null);
            }}
          />
        ) : (
          <div className="eds-stage">
            {/* Compact Horizontal Crew Status Strip */}
            <section className="eds-crew-strip" aria-label="Institutes overview">
              {game.players.map((p, pIdx) => {
                const sc = liveScores.find((s) => s.seat === p.id);
                const isAct = actor === p.id;
                return (
                  <article
                    key={p.id}
                    className={`eds-pcard ${isAct ? 'is-turn' : ''} ${p.passed ? 'is-passed' : ''} ${setupAnim.waveClass('crew', 'slide')}`}
                    style={{
                      ...setupAnim.itemStyle('crew', pIdx, 80),
                      ['--fc' as string]: FACTION_META[p.faction].color,
                    }}
                  >
                    <header className="eds-pcard-head">
                      <img src={DISC_ART[p.faction]} alt="" className="eds-pcard-emblem" />
                      <div className="eds-pcard-who">
                        <strong>
                          {p.name}
                          {p.ai ? <span className="eds-tag">AI</span> : null}
                          {p.passed ? <span className="eds-tag">PASS</span> : null}
                        </strong>
                        <small>{FACTION_META[p.faction].name}</small>
                      </div>
                      <div
                        className="eds-pcard-vp"
                        title={
                          sc
                            ? `VP Breakdown — Attributes: ${sc.attributes} · Impact: ${sc.impact} · Journals: ${sc.journals} · Tier 5: ${sc.tier5} · Goals: ${sc.goals.reduce((a, b) => a + b, 0)} · Leftovers (Res+Discs)/3: ${sc.leftovers}`
                            : undefined
                        }
                      >
                        <b>{sc?.total ?? 0}</b>
                        <span>VP</span>
                      </div>
                    </header>
                    {isPhone && sc ? (
                      <div className="eds-pcard-meta">
                        <span>Tracks <b>{sc.attributes}</b></span>
                        <span>Impact <b>{sc.impact}</b></span>
                        <span>Journals <b>{sc.journals}</b></span>
                        <span>Tier 5 <b>{sc.tier5}</b></span>
                        <span>Goals <b>{sc.goals.reduce((a, b) => a + b, 0)}</b></span>
                        <span>Leftovers <b>{sc.leftovers}</b></span>
                      </div>
                    ) : null}
                    <div className="eds-pcard-attrs">
                      {ATTRIBUTES.map((at) => (
                        <span key={at} style={{ color: ATTR_META[at].color }} title={ATTR_META[at].name}>
                          {ATTR_META[at].short} <b>{p.attributes[at]}</b>
                        </span>
                      ))}
                    </div>
                    <div className="eds-pcard-meta">
                      <span>Discs <b>{p.stagingDiscs}</b></span>
                      <span>Res <b>{p.research}</b></span>
                      <span>Subs <b>{p.vessels.length}</b></span>
                      <span>Crew <b>{p.specialists.length}</b></span>
                    </div>
                  </article>
                );
              })}
            </section>

            {/* HERO: MODULAR 5x5 OCEAN MAP */}
            <EndeavorOceanMap
              game={game}
              scenario={scenario}
              isPhone={isPhone}
              setupAnim={setupAnim}
              selectedZoneId={selectedZoneId}
              setSelectedZoneId={setSelectedZoneId}
              selectedPlaced={selectedPlaced}
              selectedDef={selectedDef}
              canActLocally={canActLocally}
              topPending={topPending}
              activeTravelStep={activeTravelStep}
              reachableZoneIds={reachableZoneIds}
              selectedVesselId={selectedVesselId}
              selectedDiscoverZone={selectedDiscoverZone}
              zoneDirectActionsMap={zoneDirectActionsMap}
              dispatch={dispatch}
              setZoomSpec={setZoomSpec}
              setHelpTarget={setHelpTarget}
            />

            {/* LOWER WORKSPACE: MY INSTITUTE (CardHandFan) / SPECIALIST TRAY / JOURNALS / IMPACT BOARD */}
            <section ref={workspaceRef} className="eds-subpanel">
              <div className={`eds-subtabs ${setupAnim.waveClass('tray', 'slide')}`}>
                <button
                  type="button"
                  className={activeTab === 'institute' ? 'eds-tab is-on' : 'eds-tab'}
                  onClick={() => setActiveTab('institute')}
                >
                  <Sparkles size={14} /> My Institute ({viewerPlayer.name})
                </button>
                <button
                  type="button"
                  className={activeTab === 'tray' ? 'eds-tab is-on' : 'eds-tab'}
                  onClick={() => setActiveTab('tray')}
                >
                  <Layers size={14} /> Specialist Tray
                  {game.phase === 'recruit' && !topPending && canActLocally ? ' ●' : ''}
                </button>
                <button
                  type="button"
                  className={activeTab === 'journals' ? 'eds-tab is-on' : 'eds-tab'}
                  onClick={() => setActiveTab('journals')}
                >
                  <BookOpen size={14} /> Journals ({game.journalDisplay.length} open)
                </button>
                <button
                  type="button"
                  className={activeTab === 'impact' ? 'eds-tab is-on' : 'eds-tab'}
                  onClick={() => setActiveTab('impact')}
                >
                  <Trophy size={14} /> Impact Board &amp; Goals
                  {topPending?.kind === 'impact' && canActLocally ? ' ●' : ''}
                </button>
              </div>

              {/* TAB 1: MY INSTITUTE */}
              {activeTab === 'institute' && (
                <div className="eds-institute">
                  <div className="eds-tracks-grid">
                    {ATTRIBUTES.map((attr) => {
                      const val = viewerPlayer.attributes[attr];
                      const lvl = attributeLevel(val);
                      const vp = attributeVp(val);
                      return (
                        <div
                          key={attr}
                          className="eds-track-card"
                          style={{ '--tc': ATTR_META[attr].color } as React.CSSProperties}
                        >
                          <div className="eds-track-head">
                            <strong>{ATTR_META[attr].name}</strong>
                            <div className="eds-track-head-r">
                              <span>
                                Lvl <b>{lvl}</b> · {vp} VP
                              </span>
                              <button
                                type="button"
                                className="eds-icon-btn"
                                aria-label={`Inspect ${ATTR_META[attr].name} track`}
                                title={`${ATTR_META[attr].name} track rules & brackets`}
                                onClick={() => setHelpTarget({ kind: 'track', attr })}
                              >
                                <Info size={12} />
                              </button>
                            </div>
                          </div>
                          <div className="eds-track-pips">
                            {Array.from({ length: 13 }, (_, idx) => (
                              <span
                                key={idx}
                                className={[
                                  'eds-tpip',
                                  idx <= val ? 'is-on' : '',
                                  idx === val ? 'is-cur' : '',
                                  idx === 10 ? 'is-imp' : '',
                                  attr === 'ingenuity' && (idx === 2 || idx === 7) ? 'is-sub' : '',
                                ].join(' ')}
                                title={`Space ${idx}`}
                              >
                                {idx === 10 ? '★' : attr === 'ingenuity' && (idx === 2 || idx === 7) ? '⚓' : idx}
                              </span>
                            ))}
                          </div>
                          <small>{ATTR_META[attr].effect}</small>
                        </div>
                      );
                    })}
                  </div>

                  <div className={`eds-res-bar ${setupAnim.waveClass('crew', 'slide')}`}>
                    <div className="eds-res-pill">
                      <span>Staging Discs</span>
                      <div className="eds-disc-row">
                        <img src={DISC_ART[viewerPlayer.faction]} alt="" className="eds-tiny-tok" />
                        <b>{viewerPlayer.stagingDiscs}</b>
                      </div>
                    </div>
                    <div className="eds-res-pill">
                      <span>Research (max 12)</span>
                      <b>🧬 {viewerPlayer.research} / 12</b>
                    </div>
                    <div className="eds-res-pill">
                      <span>Vessels Active</span>
                      <b>
                        <img src={SUB_ART[viewerPlayer.faction]} alt="" className="eds-tiny-sub" />{' '}
                        {viewerPlayer.vessels.length} / 3
                      </b>
                    </div>
                    <div className="eds-res-pill">
                      <span>Stored Dive Token</span>
                      {viewerPlayer.storedDiveToken ? (
                        <div className="eds-stored-dive">
                          <img
                            src={diveTokenArt(viewerPlayer.storedDiveToken)}
                            alt=""
                            className="eds-stored-img"
                          />
                          <small>{diveTokenById(viewerPlayer.storedDiveToken).name}</small>
                        </div>
                      ) : (
                        <small className="eds-muted">Empty</small>
                      )}
                    </div>
                    <button
                      type="button"
                      className="eds-btn eds-btn-sm"
                      onClick={() =>
                        setZoomSpec({
                          title: `${FACTION_META[viewerPlayer.faction].name} Player Mat`,
                          subtitle: 'Official attribute tracks, scoring brackets, and vessel unlocks',
                          image: PLAYER_BOARD_ART[viewerPlayer.faction],
                        })
                      }
                    >
                      <ZoomIn size={13} /> Mat Art
                    </button>
                  </div>

                  {/* Fanned Specialist Hand using shared CardHandFan */}
                  <div className="eds-spec-section">
                    <div className="eds-spec-section-head">
                      <span className="eds-kicker">
                        Your Specialists ({viewerPlayer.specialists.length}){isTouch ? '' : ' — Click a ready Specialist to activate'}
                      </span>
                      <small className="eds-muted">{isTouch ? 'Tap a card to enlarge it' : 'Click ⓘ on any card to inspect Junior & Senior abilities'}</small>
                    </div>
                    <div className="eds-hand-wrap eds-hand-flat">
                      <div className="eds-card-grid" role="list" aria-label="Your Specialists">
                        {viewerPlayer.specialists.map((sp, idx) => {
                          const canActivate = Boolean(
                            canActLocally &&
                              actor === viewerPlayer.id &&
                              game.phase === 'activation' &&
                              !topPending &&
                              !game.turnActivated &&
                              !sp.occupied &&
                              viewerPlayer.stagingDiscs >= 1
                          );
                          const canPromote = Boolean(
                            canActLocally &&
                              actor === viewerPlayer.id &&
                              topPending?.kind === 'promote' &&
                              !sp.senior
                          );
                          const canReassign = Boolean(
                            canActLocally &&
                              actor === viewerPlayer.id &&
                              topPending?.kind === 'reassign' &&
                              sp.occupied
                          );
                          return (
                            <div
                              key={sp.uid}
                              role="listitem"
                              className={setupAnim.waveClass('crew', 'deal')}
                              style={setupAnim.itemStyle('crew', idx, 75)}
                            >
                              <SpecialistCardTile
                                defId={sp.defId}
                                senior={sp.senior}
                                occupied={sp.occupied}
                                faction={viewerPlayer.faction}
                                selectable={canActivate || canPromote || canReassign}
                                highlightLabel={
                                  canPromote
                                    ? 'Promote'
                                    : canReassign
                                      ? 'Reclaim'
                                      : canActivate
                                        ? 'Activate'
                                        : undefined
                                }
                                onClick={() => {
                                  if (canPromote) dispatch({ type: 'choose-promote', uid: sp.uid });
                                  else if (canReassign) dispatch({ type: 'reassign-pick', uid: sp.uid });
                                  else if (canActivate) dispatch({ type: 'activate-specialist', uid: sp.uid });
                                }}
                                onZoom={setZoomSpec}
                                onInspect={() =>
                                  setHelpTarget({
                                    kind: 'specialist',
                                    defId: sp.defId,
                                    senior: sp.senior,
                                    faction: viewerPlayer.faction,
                                  })
                                }
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Published Journals in CardHandFan */}
                  {viewerPlayer.journals.length > 0 ? (
                    <div className="eds-spec-section">
                      <span className="eds-kicker">Published Journals ({viewerPlayer.journals.length})</span>
                      <div className="eds-hand-wrap">
                        <CardHandFan
                          items={viewerPlayer.journals}
                          getKey={(j) => j.defId}
                          ariaLabel="Published Journals"
                          className="eds-journal-fan"
                          getSlotClassName={() => setupAnim.waveClass('crew', 'deal')}
                          getSlotStyle={(_, idx) => setupAnim.itemStyle('crew', idx, 75)}
                          maxStepDeg={2.2}
                          maxHalfSpreadDeg={6}
                          arcDepth={1.2}
                          maxDropPx={10}
                          overlapPx={8}
                          renderItem={(j) => {
                            const canSlot = Boolean(
                              canActLocally &&
                                actor === viewerPlayer.id &&
                                game.phase === 'activation' &&
                                !topPending &&
                                !game.turnActivated &&
                                viewerPlayer.stagingDiscs >= 1
                            );
                            return (
                              <JournalCardTile
                                journalId={j.defId}
                                usedSlots={j.usedSlots}
                                faction={viewerPlayer.faction}
                                onSlotClick={
                                  canSlot
                                    ? (slotIndex) =>
                                        dispatch({
                                          type: 'activate-journal',
                                          journalId: j.defId,
                                          slotIndex,
                                        })
                                    : undefined
                                }
                                onZoom={setZoomSpec}
                                onInspect={() => setHelpTarget({ kind: 'journal', journalId: j.defId })}
                              />
                            );
                          }}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              )}

              {/* TAB 2: SPECIALIST TRAY (Tiers 1–5 with fanned cards) */}
              {activeTab === 'tray' && (() => {
                const legalIds =
                  canActLocally && game.phase === 'recruit' && !topPending && actor != null
                    ? new Set(availableSpecialistsForPlayer(game, actor))
                    : new Set<string>();
                const repLvl = attributeLevel(actorPlayer?.attributes.reputation ?? 0);
                return (
                  <div className="eds-tray-tiered">
                    {([1, 2, 3, 4] as const).map((tier) => {
                      const tierSpecs = SPECIALISTS.filter((s) => s.tier === tier);
                      const unlocked = tier <= repLvl;
                      return (
                        <div key={tier} className={`eds-tray-tier-band ${unlocked ? 'is-unlocked' : 'is-locked'}`}>
                          <div className="eds-tray-tier-label">
                            <span className="eds-kicker">Tier {tier}</span>
                            <small>{unlocked ? 'Available' : `Need REP Lvl ${tier}`}</small>
                          </div>
                          <div className="eds-tray-card-row" role="list" aria-label={`Tier ${tier} Specialists`}>
                            {tierSpecs.map((sp, idx) => {
                              const left = game.specialistSupply[sp.id] ?? 0;
                              const pickable = legalIds.has(sp.id);
                              const isDim = left === 0 || (!unlocked && game.phase === 'recruit');
                              return (
                                <div
                                  key={sp.id}
                                  role="listitem"
                                  className={`${setupAnim.waveClass('tray', 'deal')} ${isDim ? 'eds-card-dim' : ''}`}
                                  style={setupAnim.itemStyle('tray', idx, 65)}
                                >
                                  <SpecialistCardTile
                                    defId={sp.id}
                                    supplyCount={left}
                                    selectable={pickable}
                                    highlightLabel={pickable ? 'Recruit' : undefined}
                                    onClick={() => pickable && dispatch({ type: 'recruit', defId: sp.id })}
                                    onZoom={setZoomSpec}
                                    onInspect={() =>
                                      setHelpTarget({
                                        kind: 'specialist',
                                        defId: sp.id,
                                        senior: false,
                                        faction: viewerPlayer.faction,
                                      })
                                    }
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}

                    <div className={`eds-tray-tier-band ${repLvl >= 5 ? 'is-unlocked' : 'is-locked'}`}>
                      <div className="eds-tray-tier-label">
                        <span className="eds-kicker">Tier 5</span>
                        <small>{repLvl >= 5 ? 'Unique' : 'Need REP Lvl 5'}</small>
                      </div>
                      <div className="eds-tray-card-row" role="list" aria-label="Tier 5 Specialists">
                        {game.tier5Pockets.map((pocket, pi) => {
                          const topId = pocket[0];
                          if (!topId) {
                            return (
                              <div key={`t5-${pi}`} role="listitem" className="eds-empty-slot">
                                Empty
                              </div>
                            );
                          }
                          const pickable = legalIds.has(topId);
                          return (
                            <div
                              key={`${pi}-${topId}`}
                              role="listitem"
                              className={setupAnim.waveClass('tray', 'deal')}
                              style={setupAnim.itemStyle('tray', pi, 65)}
                            >
                              <SpecialistCardTile
                                defId={topId}
                                supplyCount={pocket.length}
                                selectable={pickable}
                                highlightLabel={pickable ? 'Recruit' : undefined}
                                onClick={() => pickable && dispatch({ type: 'recruit', defId: topId })}
                                onZoom={setZoomSpec}
                                onInspect={() =>
                                  setHelpTarget({
                                    kind: 'specialist',
                                    defId: topId,
                                    senior: false,
                                    faction: viewerPlayer.faction,
                                  })
                                }
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* TAB 3: JOURNAL DISPLAY (CardHandFan) */}
              {activeTab === 'journals' && (
                <div className="eds-journals-tab">
                  <div className="eds-ocean-head">
                    <span className="eds-kicker">
                      Available Journals ({game.journalDeck.length} left in deck)
                    </span>
                    <small className="eds-muted">
                      Match a Field symbol on an unoccupied Journal site in a zone with your Vessel.
                    </small>
                  </div>
                  <div className="eds-hand-wrap eds-hand-flat">
                    <div className="eds-journal-grid" role="list" aria-label="Available Journals">
                      {game.journalDisplay.map((jId, idx) => {
                        const jDef = journalById(jId);
                        const hasMatchingSite = game.zones.some((z) => {
                          const zd = zoneFor(game, z.zoneId);
                          return zd.journalSites.some(
                            (site) =>
                              z.discs[site.id] === undefined &&
                              jDef.fields.includes(site.field) &&
                              canReachSite(game, viewerPlayer, z, site.id, { options: ['journal'] }, 'journal')
                          );
                        });
                        const hasResearch = viewerPlayer.research >= jDef.cost;
                        const statusTag = hasMatchingSite && hasResearch
                          ? { label: 'Ready to Publish', ready: true }
                          : !hasResearch
                            ? { label: `Need ${jDef.cost}🧬 (have ${viewerPlayer.research})`, ready: false }
                            : { label: 'Move vessel to matching Field site', ready: false };
                        return (
                          <div
                            key={jId}
                            role="listitem"
                            className={setupAnim.waveClass('tray', 'deal')}
                            style={setupAnim.itemStyle('tray', idx, 65)}
                          >
                            <JournalCardTile
                              journalId={jId}
                              statusTag={statusTag}
                              onZoom={setZoomSpec}
                              onInspect={() => setHelpTarget({ kind: 'journal', journalId: jId })}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: IMPACT BOARD & MISSION GOALS */}
              {activeTab === 'impact' && (
                <div className={`eds-impact-tab ${setupAnim.waveClass('zones', 'slide')}`}>
                  {scenario.printed ? (
                    <PrintedImpactBoard
                      state={game}
                      seat={topPending?.kind === 'impact' ? topPending.seat : viewerPlayer.id}
                      canPick={Boolean(canActLocally && topPending?.kind === 'impact')}
                      moves={topPending?.kind === 'impact' ? legalImpactMoves(game, topPending.seat, topPending.source) : []}
                      source={topPending?.kind === 'impact' ? topPending.source : undefined}
                      onPick={(hexId, fromHexId) =>
                        dispatch({ type: 'choose-impact', hexId, ...(fromHexId ? { fromHexId } : {}) })
                      }
                      onZoomMission={() =>
                        setZoomSpec(referenceGalleryZoom(game.scenarioId, viewerPlayer.faction))
                      }
                      onInspectImpact={() => setHelpTarget({ kind: 'impact', scenarioId: game.scenarioId })}
                    />
                  ) : (
                  <ImpactBoardView
                    state={game}
                    canPick={Boolean(canActLocally && topPending?.kind === 'impact')}
                    legalHexIds={availableImpactHexes(game)}
                    onPickHex={(hexId) => dispatch({ type: 'choose-impact', hexId })}
                    onZoomMission={() =>
                      setZoomSpec(referenceGalleryZoom(game.scenarioId, viewerPlayer.faction))
                    }
                    onInspectImpact={() => setHelpTarget({ kind: 'impact', scenarioId: game.scenarioId })}
                  />
                  )}

                  <div className="eds-goals-grid">
                    {scenario.goals.map((g) => (
                      <div key={g.id} className="eds-goal-card">
                        <div className="eds-goal-card-head">
                          <strong>{g.title}</strong>
                          <button
                            type="button"
                            className="eds-icon-btn"
                            aria-label={`Inspect ${g.title}`}
                            onClick={() =>
                              setHelpTarget({
                                kind: 'scenario',
                                scenarioId: game.scenarioId,
                                goalId: g.id,
                              })
                            }
                          >
                            <Info size={12} />
                          </button>
                        </div>
                        <small>{g.description}</small>
                        {g.options ? (
                          <small className="eds-goal-choice">
                            {(() => {
                              const picked = game.mission?.goalChoices[g.id];
                              const option = activeGoalScoring(game, g);
                              if (!picked || !option || !('label' in option)) return 'Not chosen yet';
                              return `${option.label}: ${option.description} (chosen by ${game.players[picked.seat]?.name})`;
                            })()}
                          </small>
                        ) : null}
                        <div className="eds-goal-bars">
                          {game.players.map((p) => (
                            <span
                              key={p.id}
                              style={{ borderColor: FACTION_META[p.faction].color }}
                            >
                              {p.name}: <b>{goalValueForPlayer(game, p.id, g)}</b>
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>

                  {liveCoop ? (
                    <div className="eds-coop-panel">
                      <h4>
                        Co-op / Solo Mission Progress ({liveCoop.achieved}/{liveCoop.needed} Goals Met)
                      </h4>
                      <div className="eds-coop-list">
                        {liveCoop.details.map((d, i) => (
                          <div key={i} className={`eds-coop-row ${d.met ? 'is-met' : ''}`}>
                            <span>
                              {d.met ? '✓ ' : '○ '}
                              {d.title}
                            </span>
                            <b>
                              {d.note ?? `${d.current} / ${d.target}`}
                            </b>
                          </div>
                        ))}
                      </div>
                      {game.activeBonusGoals.length > 0 ? (
                        <div className="eds-coop-cards">
                          {game.activeBonusGoals.map((bgId) => {
                            const bg = BONUS_GOALS.find((b) => b.id === bgId);
                            return (
                              <button
                                key={bgId}
                                type="button"
                                className="eds-mini-coop-card"
                                onClick={() =>
                                  setZoomSpec({
                                    title: bg?.title ?? bgId,
                                    subtitle: 'Co-op Bonus Goal',
                                    image: bonusGoalArt(bgId),
                                  })
                                }
                              >
                                <img src={bonusGoalArt(bgId)} alt={bg?.title ?? bgId} />
                              </button>
                            );
                          })}
                          {game.triggeredSetbacks.map((sbId) => {
                            const sb = SETBACKS.find((s) => s.id === sbId);
                            return (
                              <button
                                key={sbId}
                                type="button"
                                className="eds-mini-coop-card"
                                onClick={() =>
                                  setZoomSpec({
                                    title: sb?.title ?? sbId,
                                    subtitle: 'Setback Card',
                                    image: setbackArt(sbId),
                                  })
                                }
                              >
                                <img src={setbackArt(sbId)} alt={sb?.title ?? sbId} />
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* ===== COLLAPSIBLE RIGHT-HAND EXPEDITION LOG DRAWER ===== */}
      {logOpen ? (
        <div
          className="eds-drawer-backdrop"
          onClick={() => setLogOpen(false)}
          aria-hidden="true"
        />
      ) : null}
      <aside
        className={`eds-log-drawer ${logOpen ? 'is-open' : ''}`}
        aria-label="Expedition Log"
        aria-hidden={!logOpen}
      >
        <header className="eds-drawer-head">
          <div>
            <span className="eds-kicker">Mission Telemetry</span>
            <h3>Expedition Log</h3>
          </div>
          <button
            type="button"
            className="eds-modal-close"
            onClick={() => setLogOpen(false)}
            aria-label="Close Expedition Log"
          >
            <X size={16} />
          </button>
        </header>
        <div className="eds-drawer-list">
          {game.log.map((line, i) => (
            <div key={`${i}-${line}`} className={`eds-log-entry ${i === 0 ? 'is-latest' : ''}`}>
              <span className="eds-log-num">#{game.log.length - i}</span>
              <span>{line}</span>
            </div>
          ))}
        </div>
      </aside>

      {(() => {
        edsHotkeyRef.current = (e: KeyboardEvent) => {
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
            setHelpTarget((cur) => (cur ? null : { kind: 'guide', tab: 'actions' }));
            return;
          }
          if (helpTarget || zoomSpec) return;
          if (k === '1') { e.preventDefault(); setActiveTab('institute'); }
          else if (k === '2') { e.preventDefault(); setActiveTab('tray'); }
          else if (k === '3') { e.preventDefault(); setActiveTab('journals'); }
          else if (k === '4') { e.preventDefault(); setActiveTab('impact'); }
        };
        return null;
      })()}

      {clashEvent && cutscenesEnabled && game.phase !== 'game-over' && (
        <CombatCutsceneModal
          kicker={`ENDEAVOR: DEEP SEA · ${clashEvent.kind.toUpperCase()}`}
          title={clashEvent.title}
          subtitle={clashEvent.subtitle}
          accentColor={FACTION_META[clashEvent.faction].color}
          peekBoard={clashPeek}
          onTogglePeek={() => setClashPeek((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setClashEvent(null);
            setClashPeek(false);
          }}
          leftSide={{
            roleLabel: 'RESEARCH SUBMERSIBLE',
            name: clashEvent.playerName,
            sublabel: FACTION_META[clashEvent.faction].name,
            accentColor: FACTION_META[clashEvent.faction].color,
            imageUrl: SUB_ART[clashEvent.faction],
            imageFit: 'contain',
            badgeText: `Round ${game.round}/${game.maxRounds}`,
          }}
          rightSide={{
            roleLabel: 'OCEAN EXPEDITION',
            name: zoneFor(game, clashEvent.zoneId)?.name ?? 'Deep Sea Sector',
            accentColor: '#38bdf8',
            imageUrl: zoneArt(clashEvent.zoneId),
            imageFit: 'cover',
            stamp: {
              text: clashEvent.kind === 'dive' ? 'DIVE COMPLETE' : clashEvent.kind === 'journal' ? 'PUBLISHED' : 'DISCOVERED',
              tone: 'gold',
            },
          }}
          centerBadge={{
            primary: clashEvent.kind === 'dive' ? 'DEEP DIVE' : clashEvent.kind === 'journal' ? 'JOURNAL' : 'SONAR',
            secondary: `Round ${game.round}`,
            tone: 'info',
          }}
        />
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Endeavor: Deep Sea — Keyboard Hotkeys"
          subtitle="Switch console views, inspect the Expedition Log, and toggle Dive Cutscenes."
          accentColor="#38bdf8"
          shortcuts={ENDEAVOR_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      <ZoomReaderModal item={zoomSpec} onClose={() => setZoomSpec(null)} />
      <EndeavorHelpCard
        target={helpTarget}
        state={game}
        activeScenarioId={game.scenarioId}
        viewerFaction={viewerPlayer.faction}
        onClose={() => setHelpTarget(null)}
        onSelectTarget={setHelpTarget}
        onOpenFullSheet={() => {
          setHelpTarget(null);
          setZoomSpec(referenceGalleryZoom(game.scenarioId, viewerPlayer.faction));
        }}
      />
    </div>
  );
};
