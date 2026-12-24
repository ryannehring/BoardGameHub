import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  Eye,
  Factory,
  Film,
  Hammer,
  HandCoins,
  Info,
  Keyboard,
  Maximize2,
  Minus,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  ScrollText,
  Shuffle,
  SkipForward,
  Sparkles,
  TrainFront,
  TrendingUp,
  Wifi,
  Wrench,
  X,
} from 'lucide-react';
import { CombatCutsceneModal, HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import type { PanZoomHandle, PanZoomRect } from '../../hub/PanZoomStage';
import { SeedInputRow } from '../../hub/SeedControls';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import type { GameAppProps } from '../../hub/types';
import { BRASS_ASSETS } from './assets';
import {
  BrassBoard,
  edgeFocusRect,
  locationFocusRect,
  type LegalSlotHighlight,
  type MapResourceHighlight,
} from './BrassBoard';
import { BrassHelpCard } from './BrassHelpCard';
import {
  ALL_INDUSTRY_TYPES,
  EDGE_BY_ID,
  INDUSTRY_META,
  INDUSTRY_TILES,
  LINK_EDGES,
  LOCATION_BY_ID,
  PLAYER_PALETTES,
  highestSpaceForIncomeLevel,
  marketNextBuyPrice,
} from './data';
import {
  applyAction,
  canDevelopIndustry,
  canScout,
  canTakeLoan,
  checkBuildLegality,
  checkNetworkLegality,
  createInitialState,
  estimateCurrentEraScoring,
  getActivePlayer,
  getIncomeBracketProgress,
  getLegalBuildTargetsForCard,
  getLegalSingleNetworkEdges,
  getLowestTileDef,
  getPlayerNetworkLocations,
  getSellableOptions,
  pickDefaultBeerSourcesForSale,
  planIronSupply,
} from './engine';
import { chooseAiAction } from './ai';
import type {
  BeerSourceChoice,
  BrassAction,
  BrassCutsceneEvent,
  BrassState,
  CardDef,
  IndustryType,
  PlayerSetupConfig,
  SellTileSelection,
} from './types';
import './brass.css';

import {
  DEFAULT_SEATS,
  DOCK_INDUSTRY_ORDER,
  getCardArtUrl,
  getCardBannerColor,
  HOTKEY_SPECS,
  renderMarketTube,
  ROMAN,
  shortCardBannerTitle,
  type ActionMode,
} from './viewHelpers';
import { BrassSetupScreen } from './components/BrassSetup';
import { BrassRadialBuild } from './components/BrassRadialBuild';
import {
  BrassIncomeTrackModal,
  BrassIndustriesModal,
  BrassLogDrawer,
} from './components/BrassModals';

export const BrassApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  // Setup state
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(3);
  const [seats, setSeats] = useState<PlayerSetupConfig[]>(DEFAULT_SEATS);
  const [seedInput, setSeedInput] = useState<string>('');
  const [lanRoomInput, setLanRoomInput] = useState<string>('');
  const [lanPlayerName, setLanPlayerName] = useState<string>('Industrialist');

  // Game state
  const [state, setState] = useState<BrassState | null>(null);

  // UI & Preferences
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('brass-birmingham');
  const [zoom, setZoom] = useState<number>(1);
  // Phones get a pinch / drag map, a docked hand and slide-up market tubes instead of floating HUDs.
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const mapRef = useRef<PanZoomHandle>(null);
  const [showPhoneMarkets, setShowPhoneMarkets] = useState<boolean>(false);
  const [tappedCardId, setTappedCardId] = useState<string | null>(null);
  const [handPinnedOpen, setHandPinnedOpen] = useState<boolean>(false);
  const [handHovered, setHandHovered] = useState<boolean>(false);
  const [showLogDrawer, setShowLogDrawer] = useState<boolean>(false);
  const [showIndustriesModal, setShowIndustriesModal] = useState<boolean>(false);
  const [matTabPlayerId, setMatTabPlayerId] = useState<string | null>(null);
  const [showIncomeModal, setShowIncomeModal] = useState<boolean>(false);
  const [showHotkeys, setShowHotkeys] = useState<boolean>(false);
  const [highlightResource, setHighlightResource] = useState<MapResourceHighlight>(null);
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [helpState, setHelpState] = useState<{
    open: boolean;
    tab: 'rules' | 'industries' | 'markets' | 'inspect';
    locationId: string | null;
  }>({ open: false, tab: 'rules', locationId: null });

  // Active turn interaction state
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<ActionMode>('idle');
  const [selectedNetworkEdges, setSelectedNetworkEdges] = useState<string[]>([]);
  const [preferredCoalKey, setPreferredCoalKey] = useState<string | null>(null);
  const [preferredIronKey, setPreferredIronKey] = useState<string | null>(null);
  const [selectedDevelopIndustries, setSelectedDevelopIndustries] = useState<IndustryType[]>([]);
  const [selectedScoutCardIds, setSelectedScoutCardIds] = useState<string[]>([]);
  const [selectedSellKeys, setSelectedSellKeys] = useState<Set<string>>(new Set());
  const [sellDraft, setSellDraft] = useState<SellTileSelection[]>([]);
  const [focusedTargetIdx, setFocusedTargetIdx] = useState<number>(-1);
  const [actionError, setActionError] = useState<string | null>(null);

  // Steam-Edition Radial City Build Overlay + Explicit Choice Modals
  const [radialBuildCityId, setRadialBuildCityId] = useState<string | null>(null);
  const [doubleRailBeerModal, setDoubleRailBeerModal] = useState<{
    edgeIds: string[];
    sources: Array<{ locationId: string; slotIndex: number; ownerId: string }>;
  } | null>(null);
  const [sellBeerChoiceModal, setSellBeerChoiceModal] = useState<{
    locationId: string;
    slotIndex: number;
  } | null>(null);
  const [choicePeekBoard, setChoicePeekBoard] = useState<boolean>(false);

  // Cutscene & AI Toast state
  const [activeCutscene, setActiveCutscene] = useState<BrassCutsceneEvent | null>(null);
  const [cutscenePeek, setCutscenePeek] = useState<boolean>(false);
  const lastCutsceneIdRef = useRef<number>(0);
  const [aiToast, setAiToast] = useState<{ text: string; color: string } | null>(null);
  const aiToastTimerRef = useRef<number | null>(null);

  // LAN Room integration
  const lan = useLanRoom<BrassState>({
    gameType: 'brass-birmingham',
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setState,
    onStateSync: (synced) => {
      if (synced) setState(synced);
    },
  });
  useSeedForOneGame(state, lan.roomId, setSeedInput);

  const isLanActive = Boolean(lan.roomId);
  const isLanHost = !isLanActive || lan.lobby?.hostClientId === lan.clientId;

  const commitAction = useCallback(
    (action: BrassAction) => {
      if (!state) return;
      setActionError(null);
      let validatedNext: BrassState;
      try {
        validatedNext = applyAction(state, action);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : String(err));
        return;
      }

      if (lan.roomId) {
        lan.mutateShared((prev) => {
          if (!prev) return prev;
          try {
            return applyAction(prev, action);
          } catch (err) {
            setActionError(err instanceof Error ? err.message : String(err));
            return prev;
          }
        });
      } else {
        setState(validatedNext);
      }

      setActionMode('idle');
      setSelectedNetworkEdges([]);
      setSelectedDevelopIndustries([]);
      setSelectedScoutCardIds([]);
      setSelectedSellKeys(new Set());
      setSellDraft([]);
      setRadialBuildCityId(null);
      setDoubleRailBeerModal(null);
      setSellBeerChoiceModal(null);
      setChoicePeekBoard(false);
      setFocusedTargetIdx(-1);
    },
    [state, lan]
  );

  // Trigger Cutscene popup from structured engine event (deferred while Gloucester Free Develop is pending!)
  useEffect(() => {
    if (!state?.lastCutscene) return;
    if (state.pendingGloucesterDevelop) return;
    if (state.lastCutscene.id <= lastCutsceneIdRef.current) return;
    lastCutsceneIdRef.current = state.lastCutscene.id;
    if (cutscenesEnabled) {
      setActiveCutscene(state.lastCutscene);
      setCutscenePeek(false);
    }
  }, [state?.lastCutscene, state?.pendingGloucesterDevelop, cutscenesEnabled]);

  const activePlayer = state ? getActivePlayer(state) : null;
  const gloucesterPlayer =
    state?.pendingGloucesterDevelop
      ? state.players.find((p) => p.id === state.pendingGloucesterDevelop!.playerId) ?? null
      : null;
  const actingPlayer = gloucesterPlayer ?? activePlayer;

  const canActLocally = useMemo(() => {
    if (!state || state.phase === 'game-over' || !actingPlayer) return false;
    if (actingPlayer.ai) return false;
    if (lan.roomId && lan.controlledPlayerId && lan.controlledPlayerId !== actingPlayer.id) {
      return false;
    }
    return true;
  }, [state, actingPlayer, lan.roomId, lan.controlledPlayerId]);

  const viewedPlayer = useMemo(() => {
    if (!state) return null;
    if (lan.roomId && lan.controlledPlayerId) {
      return state.players.find((p) => p.id === lan.controlledPlayerId) ?? state.players[0];
    }
    if (actingPlayer && !actingPlayer.ai) return actingPlayer;
    return state.players.find((p) => !p.ai) ?? state.players[0];
  }, [state, actingPlayer, lan.roomId, lan.controlledPlayerId]);

  const matPlayer = useMemo(() => {
    if (!state) return null;
    if (matTabPlayerId) {
      const found = state.players.find((p) => p.id === matTabPlayerId);
      if (found) return found;
    }
    return viewedPlayer ?? state.players[0];
  }, [state, matTabPlayerId, viewedPlayer]);

  useEffect(() => {
    if (!viewedPlayer) return;
    if (!selectedCardId || !viewedPlayer.hand.some((c) => c.id === selectedCardId)) {
      setSelectedCardId(viewedPlayer.hand[0]?.id ?? null);
    }
  }, [viewedPlayer, selectedCardId]);

  // AI Turn Driver (Host-only in LAN, paused while Cutscene is open!)
  useEffect(() => {
    if (!state || state.phase === 'game-over' || !actingPlayer || !actingPlayer.ai) return;
    if (!isLanHost) return;
    if (activeCutscene) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const allAi = state.players.every((p) => p.ai);
    const delayMs = prefersReduced ? 120 : allAi ? 240 : 620;

    const timer = window.setTimeout(() => {
      try {
        const aiAction = chooseAiAction(state);
        const nextState = applyAction(state, aiAction);
        const latestLog = nextState.log[0]?.text ?? `${actingPlayer.name} acted.`;

        if (lan.roomId) {
          lan.pushState(nextState);
        } else {
          setState(nextState);
        }

        setAiToast({ text: latestLog, color: actingPlayer.color });
        if (aiToastTimerRef.current) window.clearTimeout(aiToastTimerRef.current);
        aiToastTimerRef.current = window.setTimeout(() => setAiToast(null), 3200);
      } catch (err) {
        console.error('Brass AI step error:', err);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [state, actingPlayer, isLanHost, activeCutscene, lan]);

  const selectedCard = useMemo(() => {
    if (!viewedPlayer || !selectedCardId) return null;
    return viewedPlayer.hand.find((c) => c.id === selectedCardId) ?? null;
  }, [viewedPlayer, selectedCardId]);

  // Check which cards in hand can legally build right now so Build button is never falsely disabled!
  const firstBuildableCardId = useMemo(() => {
    if (!state || !canActLocally || !activePlayer) return null;
    if (selectedCard && getLegalBuildTargetsForCard(state, activePlayer.id, selectedCard).length > 0) {
      return selectedCard.id;
    }
    for (const c of activePlayer.hand) {
      if (getLegalBuildTargetsForCard(state, activePlayer.id, c).length > 0) return c.id;
    }
    return null;
  }, [state, canActLocally, activePlayer, selectedCard]);

  const legalBuildSlots = useMemo<LegalSlotHighlight[]>(() => {
    if (!state || !canActLocally || !activePlayer || !selectedCard) return [];
    const raw = getLegalBuildTargetsForCard(state, activePlayer.id, selectedCard);
    const bySlot = new Map<string, LegalSlotHighlight>();
    for (const item of raw) {
      const key = `${item.locationId}:${item.slotIndex}`;
      const existing = bySlot.get(key);
      if (existing) {
        if (!existing.industries.includes(item.industryType)) {
          existing.industries.push(item.industryType);
        }
        existing.minCost = Math.min(existing.minCost, item.check.totalCost);
      } else {
        bySlot.set(key, {
          locationId: item.locationId,
          slotIndex: item.slotIndex,
          industries: [item.industryType],
          minCost: item.check.totalCost,
        });
      }
    }
    return Array.from(bySlot.values());
  }, [state, canActLocally, activePlayer, selectedCard]);

  const legalNetworkEdges = useMemo<Set<string>>(() => {
    if (!state || !canActLocally || !activePlayer) return new Set();
    // On touch a Canal waits for a confirm tap, so the other choices stay open until then.
    if (selectedNetworkEdges.length === 0 || (isTouch && state.era === 'canal')) {
      return new Set(getLegalSingleNetworkEdges(state, activePlayer.id));
    }
    if (state.era === 'canal' || selectedNetworkEdges.length >= 2) {
      return new Set();
    }
    const legal = new Set<string>();
    for (const edge of LINK_EDGES) {
      if (selectedNetworkEdges.includes(edge.id)) continue;
      const chk = checkNetworkLegality(state, activePlayer.id, [selectedNetworkEdges[0], edge.id]);
      if (chk.ok) legal.add(edge.id);
    }
    return legal;
  }, [state, canActLocally, activePlayer, selectedNetworkEdges, isTouch]);

  const sellableOptions = useMemo(() => {
    if (!state || !canActLocally || !activePlayer) return [];
    return getSellableOptions(state, activePlayer.id);
  }, [state, canActLocally, activePlayer]);

  const sellableTileKeys = useMemo(
    () => new Set(sellableOptions.map((o) => `${o.locationId}:${o.slotIndex}`)),
    [sellableOptions]
  );

  const eraProjections = useMemo(
    () => (state ? estimateCurrentEraScoring(state) : {}),
    [state]
  );

  const playerNetworkLocations = useMemo(() => {
    if (!state || !viewedPlayer) return new Set<string>();
    return getPlayerNetworkLocations(state, viewedPlayer.id);
  }, [state, viewedPlayer]);

  const hoveredCard = useMemo(() => {
    if (!viewedPlayer || !hoveredCardId) return null;
    return viewedPlayer.hand.find((c) => c.id === hoveredCardId) ?? null;
  }, [viewedPlayer, hoveredCardId]);

  const hoveredCardLocationId =
    hoveredCard?.kind === 'location' ? (hoveredCard.locationId ?? null) : null;

  const hoveredBuildSlotKeys = useMemo(() => {
    if (!state || !canActLocally || !activePlayer || !hoveredCard) return new Set<string>();
    const targets = getLegalBuildTargetsForCard(state, activePlayer.id, hoveredCard);
    return new Set(targets.map((t) => `${t.locationId}:${t.slotIndex}`));
  }, [state, canActLocally, activePlayer, hoveredCard]);

  // Keyboard target cycling
  const keyboardTargetKeys = useMemo<string[]>(() => {
    if (!state) return [];
    if (actionMode === 'build') {
      return legalBuildSlots.map((s) => `slot:${s.locationId}:${s.slotIndex}`);
    }
    if (actionMode === 'network') {
      return Array.from(legalNetworkEdges).map((eid) => `edge:${eid}`);
    }
    if (actionMode === 'sell') {
      return Array.from(sellableTileKeys).map((k) => `slot:${k}`);
    }
    return [];
  }, [state, actionMode, legalBuildSlots, legalNetworkEdges, sellableTileKeys]);

  const focusedTargetKey =
    focusedTargetIdx >= 0 && focusedTargetIdx < keyboardTargetKeys.length
      ? keyboardTargetKeys[focusedTargetIdx]
      : null;

  // Phone map: glide to whatever the player can act on now. Null never moves their view.
  const mapFocusRect = useMemo<PanZoomRect | null>(() => {
    if (!isPhone || !state || !canActLocally) return null;
    if (actionMode === 'build') return locationFocusRect(legalBuildSlots.map((s) => s.locationId));
    if (actionMode === 'network') return edgeFocusRect(Array.from(legalNetworkEdges));
    if (actionMode === 'sell') return locationFocusRect(sellableOptions.map((o) => o.locationId));
    if (actionMode === 'idle' && tappedCardId && tappedCardId === selectedCard?.id) {
      return locationFocusRect(selectedCard.locationId ? [selectedCard.locationId] : []);
    }
    return null;
  }, [
    isPhone,
    state,
    canActLocally,
    actionMode,
    legalBuildSlots,
    legalNetworkEdges,
    sellableOptions,
    tappedCardId,
    selectedCard,
  ]);

  const parsedCoalPref = useMemo(
    () =>
      preferredCoalKey
        ? [{ locationId: preferredCoalKey.split(':')[0], slotIndex: Number(preferredCoalKey.split(':')[1]) }]
        : undefined,
    [preferredCoalKey]
  );
  const parsedIronPref = useMemo(
    () =>
      preferredIronKey
        ? [{ locationId: preferredIronKey.split(':')[0], slotIndex: Number(preferredIronKey.split(':')[1]) }]
        : undefined,
    [preferredIronKey]
  );

  // Radial City Build options: checks selectedCard first, or auto-matches another legal card in hand!
  const radialCityOptions = useMemo(() => {
    if (!state || !radialBuildCityId || !activePlayer || !selectedCard) return [];
    const loc = LOCATION_BY_ID[radialBuildCityId];
    if (!loc || loc.isMerchant) return [];

    const cards: Array<{
      key: string;
      slotIndex: number;
      industry: IndustryType;
      cardToUse: CardDef;
      check: ReturnType<typeof checkBuildLegality>;
      tileDef: ReturnType<typeof getLowestTileDef>;
    }> = [];

    const pref = { coalSources: parsedCoalPref, ironSources: parsedIronPref };
    for (const slot of loc.slots) {
      const existing = state.boardTiles[loc.id]?.[slot.slotIndex];
      const candidates: IndustryType[] = existing ? [existing.type] : slot.allowed;
      for (const ind of candidates) {
        let bestCard = selectedCard;
        let bestCheck = checkBuildLegality(state, activePlayer.id, selectedCard, loc.id, slot.slotIndex, ind, pref);
        if (!bestCheck.ok) {
          // Prefer exact location -> exact industry -> wild cards in hand
          const orderedHand = [...activePlayer.hand].sort((a, b) => {
            const rank = (c: CardDef) =>
              c.kind === 'location' ? 0 : c.kind === 'industry' ? 1 : 2;
            return rank(a) - rank(b);
          });
          for (const alt of orderedHand) {
            const altCheck = checkBuildLegality(state, activePlayer.id, alt, loc.id, slot.slotIndex, ind, pref);
            if (altCheck.ok) {
              bestCard = alt;
              bestCheck = altCheck;
              break;
            }
          }
        }
        const tileDef = getLowestTileDef(activePlayer, ind);
        cards.push({
          key: `${slot.slotIndex}-${ind}`,
          slotIndex: slot.slotIndex,
          industry: ind,
          cardToUse: bestCard,
          check: bestCheck,
          tileDef,
        });
      }
    }
    return cards;
  }, [state, radialBuildCityId, activePlayer, selectedCard, parsedCoalPref, parsedIronPref]);

  const handleClickCityForBuild = useCallback(
    (locationId: string) => {
      if (!state || !canActLocally || !activePlayer || !selectedCard) return;
      setRadialBuildCityId(locationId);
      setPreferredCoalKey(null);
      setPreferredIronKey(null);
      setChoicePeekBoard(false);
    },
    [state, canActLocally, activePlayer, selectedCard]
  );

  const handleSlotClick = useCallback(
    (locationId: string, slotIndex: number) => {
      if (!state || !canActLocally || !activePlayer || !selectedCard) return;

      if (actionMode === 'sell') {
        const key = `${locationId}:${slotIndex}`;
        if (!sellableTileKeys.has(key)) return;
        if (selectedSellKeys.has(key)) {
          const nextKeys = new Set(selectedSellKeys);
          nextKeys.delete(key);
          setSelectedSellKeys(nextKeys);
          setSellDraft((prev) =>
            prev.filter((s) => !(s.locationId === locationId && s.slotIndex === slotIndex))
          );
          return;
        }
        setSellBeerChoiceModal({ locationId, slotIndex });
        setChoicePeekBoard(false);
        return;
      }

      handleClickCityForBuild(locationId);
    },
    [state, canActLocally, activePlayer, selectedCard, actionMode, sellableTileKeys, selectedSellKeys, handleClickCityForBuild]
  );

  const handleEdgeClick = useCallback(
    (edgeId: string) => {
      if (!state || !canActLocally || !activePlayer || !selectedCard || actionMode !== 'network') return;

      if (selectedNetworkEdges.includes(edgeId)) {
        setSelectedNetworkEdges((prev) => prev.filter((id) => id !== edgeId));
        return;
      }

      if (state.era === 'canal' && isTouch) {
        setSelectedNetworkEdges([edgeId]);
        return;
      }

      if (state.era === 'canal') {
        commitAction({
          type: 'network',
          playerId: activePlayer.id,
          cardId: selectedCard.id,
          edgeIds: [edgeId],
        });
        return;
      }

      if (selectedNetworkEdges.length === 0) {
        setSelectedNetworkEdges([edgeId]);
      } else if (selectedNetworkEdges.length === 1) {
        const pair = [selectedNetworkEdges[0], edgeId];
        const chk = checkNetworkLegality(state, activePlayer.id, pair);
        if (!chk.ok) {
          setActionError(chk.reason ?? 'Cannot pair these two rails.');
          return;
        }
        setSelectedNetworkEdges(pair);
      }
    },
    [state, canActLocally, activePlayer, selectedCard, actionMode, selectedNetworkEdges, commitAction, isTouch]
  );

  const confirmNetworkRails = useCallback(() => {
    if (!state || !canActLocally || !activePlayer || !selectedCard || selectedNetworkEdges.length === 0) return;
    if (selectedNetworkEdges.length === 1) {
      commitAction({
        type: 'network',
        playerId: activePlayer.id,
        cardId: selectedCard.id,
        edgeIds: selectedNetworkEdges,
      });
      return;
    }
    const chk = checkNetworkLegality(state, activePlayer.id, selectedNetworkEdges);
    if (!chk.ok) {
      setActionError(chk.reason ?? 'Illegal Double Rail.');
      return;
    }
    setDoubleRailBeerModal({
      edgeIds: selectedNetworkEdges,
      sources: chk.legalBeerSources,
    });
    setChoicePeekBoard(false);
  }, [state, canActLocally, activePlayer, selectedCard, selectedNetworkEdges, commitAction]);

  const enterActionMode = useCallback(
    (mode: ActionMode) => {
      if (!state || !canActLocally || !activePlayer) return;
      setActionError(null);
      setFocusedTargetIdx(-1);
      setSelectedNetworkEdges([]);
      setSelectedDevelopIndustries([]);
      setSelectedSellKeys(new Set());
      setSellDraft([]);
      setRadialBuildCityId(null);

      if (mode === 'build') {
        if (firstBuildableCardId && selectedCardId !== firstBuildableCardId && legalBuildSlots.length === 0) {
          setSelectedCardId(firstBuildableCardId);
        }
        setActionMode('build');
        return;
      }
      if (mode === 'scout') {
        const chk = canScout(state, activePlayer);
        if (!chk.ok) {
          setActionError(chk.reason ?? 'Cannot Scout.');
          return;
        }
        setSelectedScoutCardIds(selectedCardId ? [selectedCardId] : []);
        setHandPinnedOpen(true); // Pop up hand automatically so user can pick 3 cards!
        setActionMode('scout');
        return;
      }
      if (mode === 'loan') {
        const chk = canTakeLoan(activePlayer);
        if (!chk.ok) {
          setActionError(chk.reason ?? 'Cannot take Loan.');
          return;
        }
        setActionMode('loan');
        return;
      }
      setActionMode(mode);
    },
    [state, canActLocally, activePlayer, selectedCardId, firstBuildableCardId, legalBuildSlots.length]
  );

  // Global Keyboard Hotkeys (guarded with isTypingInInput)
  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (activeCutscene) return;

      const k = e.key.toLowerCase();
      const hasChoiceModal = Boolean(
        radialBuildCityId ||
          doubleRailBeerModal ||
          sellBeerChoiceModal ||
          (state.pendingGloucesterDevelop && canActLocally)
      );

      if (k === 'p' && hasChoiceModal) {
        e.preventDefault();
        setChoicePeekBoard((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        if (choicePeekBoard) {
          e.preventDefault();
          setChoicePeekBoard(false);
          return;
        }
        if (showHotkeys) {
          e.preventDefault();
          setShowHotkeys(false);
          return;
        }
        if (helpState.open) {
          e.preventDefault();
          e.stopPropagation();
          setHelpState((h) => ({ ...h, open: false }));
          return;
        }
        if (radialBuildCityId || doubleRailBeerModal || sellBeerChoiceModal) {
          e.preventDefault();
          setRadialBuildCityId(null);
          setDoubleRailBeerModal(null);
          setSellBeerChoiceModal(null);
          return;
        }
        if (showIndustriesModal) {
          e.preventDefault();
          setShowIndustriesModal(false);
          return;
        }
        if (showIncomeModal) {
          e.preventDefault();
          setShowIncomeModal(false);
          return;
        }
        if (showLogDrawer) {
          e.preventDefault();
          setShowLogDrawer(false);
          return;
        }
        if (actionMode !== 'idle') {
          e.preventDefault();
          setActionMode('idle');
          setSelectedNetworkEdges([]);
          setSelectedDevelopIndustries([]);
          setSelectedScoutCardIds([]);
          setSelectedSellKeys(new Set());
          setSellDraft([]);
          setFocusedTargetIdx(-1);
          return;
        }
        if (handPinnedOpen) {
          e.preventDefault();
          setHandPinnedOpen(false);
        }
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShowHotkeys((v) => !v);
        return;
      }
      if (k === 'l') {
        e.preventDefault();
        setShowLogDrawer((v) => !v);
        return;
      }
      if (k === 'm') {
        e.preventDefault();
        setShowIndustriesModal((v) => !v);
        return;
      }
      if (k === 't') {
        e.preventDefault();
        setShowIncomeModal((v) => !v);
        return;
      }
      if (k === 'h') {
        e.preventDefault();
        setHandPinnedOpen((v) => !v);
        return;
      }
      if (k === 'g') {
        e.preventDefault();
        setHelpState((h) => ({ open: !h.open, tab: 'rules', locationId: null }));
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(1.4, +(z + 0.1).toFixed(2)));
        return;
      }
      if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => Math.max(0.8, +(z - 0.1).toFixed(2)));
        return;
      }
      if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
        return;
      }

      if (!canActLocally || !activePlayer || hasChoiceModal) return;

      if (e.key >= '1' && e.key <= '8') {
        const idx = Number(e.key) - 1;
        const card = activePlayer.hand[idx];
        if (card) {
          e.preventDefault();
          if (actionMode === 'scout') {
            setSelectedScoutCardIds((prev) =>
              prev.includes(card.id)
                ? prev.filter((id) => id !== card.id)
                : prev.length < 3
                ? [...prev, card.id]
                : prev
            );
          } else {
            setSelectedCardId(card.id);
          }
        }
        return;
      }

      if (k === 'b') {
        e.preventDefault();
        enterActionMode('build');
      } else if (k === 'n') {
        e.preventDefault();
        enterActionMode('network');
      } else if (k === 'd') {
        e.preventDefault();
        enterActionMode('develop');
      } else if (k === 's') {
        e.preventDefault();
        enterActionMode('sell');
      } else if (k === 'o') {
        e.preventDefault();
        enterActionMode('loan');
      } else if (k === 'c') {
        e.preventDefault();
        enterActionMode('scout');
      } else if (k === 'x') {
        e.preventDefault();
        enterActionMode('pass');
      } else if (
        (e.key === 'ArrowRight' || e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) &&
        keyboardTargetKeys.length > 0
      ) {
        e.preventDefault();
        setFocusedTargetIdx((idx) => (idx + 1) % keyboardTargetKeys.length);
      } else if (
        (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) &&
        keyboardTargetKeys.length > 0
      ) {
        e.preventDefault();
        setFocusedTargetIdx((idx) =>
          idx <= 0 ? keyboardTargetKeys.length - 1 : idx - 1
        );
      } else if (e.key === 'Enter' && focusedTargetKey) {
        e.preventDefault();
        const parts = focusedTargetKey.split(':');
        if (parts[0] === 'slot') {
          handleSlotClick(parts[1], Number(parts[2]));
        } else if (parts[0] === 'edge') {
          handleEdgeClick(parts[1]);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    state,
    activeCutscene,
    radialBuildCityId,
    doubleRailBeerModal,
    sellBeerChoiceModal,
    canActLocally,
    choicePeekBoard,
    showHotkeys,
    helpState.open,
    showIndustriesModal,
    showIncomeModal,
    showLogDrawer,
    actionMode,
    handPinnedOpen,
    activePlayer,
    focusedTargetKey,
    keyboardTargetKeys,
    enterActionMode,
    handleSlotClick,
    handleEdgeClick,
  ]);

  const handleStartLocal = () => {
    const chosen = seats.slice(0, playerCount).map((s, idx) => ({
      ...s,
      id: `p${idx + 1}`,
      name: s.name.trim() || `Industrialist ${idx + 1}`,
    }));
    const fresh = createInitialState(chosen, seedInput);
    lastCutsceneIdRef.current = 0;
    setActiveCutscene(null);
    setActionMode('idle');
    setMatTabPlayerId(null);
    setHandPinnedOpen(false);
    setState(fresh);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleStartLanGame = async () => {
    if (!lan.lobby) return;
    const members = lan.lobby.members;
    const total = Math.max(2, Math.min(4, Math.max(members.length, playerCount))) as 2 | 3 | 4;
    const configs: PlayerSetupConfig[] = [];
    const owners: Record<string, string> = {};
    for (let i = 0; i < total; i++) {
      const pid = `p${i + 1}`;
      const member = members[i];
      if (member) {
        configs.push({ id: pid, name: member.name, ai: false });
        owners[pid] = member.clientId;
      } else {
        configs.push({ id: pid, name: `${PLAYER_PALETTES[i].characterName.split(' ')[1]} AI`, ai: true });
      }
    }
    const fresh = createInitialState(configs, seedInput);
    lastCutsceneIdRef.current = 0;
    setActiveCutscene(null);
    await lan.startGame(fresh, owners);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const swapSeats = (idxA: number, idxB: number) => {
    setSeats((prev) => {
      const next = [...prev];
      const tmp = next[idxA];
      next[idxA] = next[idxB];
      next[idxB] = tmp;
      return next;
    });
  };

  // ---------------------------------------------------------------------------
  // RENDER 1: Setup & LAN Lobby Screen
  // ---------------------------------------------------------------------------
  if (!state) {
    return (
      <BrassSetupScreen
        lan={lan}
        isLanHost={isLanHost}
        playerCount={playerCount}
        setPlayerCount={setPlayerCount}
        seats={seats}
        setSeats={setSeats}
        seedInput={seedInput}
        setSeedInput={setSeedInput}
        lanPlayerName={lanPlayerName}
        setLanPlayerName={setLanPlayerName}
        lanRoomInput={lanRoomInput}
        setLanRoomInput={setLanRoomInput}
        onSwapSeats={swapSeats}
        onStartLocal={handleStartLocal}
        onStartLanGame={handleStartLanGame}
        onBackHome={onBackHome}
      />
    );
  }

  // ---------------------------------------------------------------------------
  // RENDER 2: Full-Bleed Brass: Birmingham Steam Digital Edition Tabletop
  // ---------------------------------------------------------------------------
  const developIronCost = planIronSupply(state, Math.max(1, selectedDevelopIndustries.length)).totalCost;
  const minDevelopCost = planIronSupply(state, 1).totalCost;
  const canAffordAnyDevelop = Boolean(
    activePlayer &&
      activePlayer.money >= minDevelopCost &&
      ALL_INDUSTRY_TYPES.some((ind) => canDevelopIndustry(activePlayer, ind).ok)
  );
  const loanInfo = activePlayer ? canTakeLoan(activePlayer) : null;
  const scoutInfo = activePlayer ? canScout(state, activePlayer) : null;
  const legalNetworkCount = activePlayer ? getLegalSingleNetworkEdges(state, activePlayer.id).length : 0;
  const handExpanded = handPinnedOpen || handHovered || actionMode === 'scout';

  const hasGloucesterModal = Boolean(
    state.pendingGloucesterDevelop &&
      canActLocally &&
      activePlayer &&
      state.pendingGloucesterDevelop.playerId === activePlayer.id
  );

  const sellOptionForModal = sellBeerChoiceModal
    ? sellableOptions.find(
        (o) =>
          o.locationId === sellBeerChoiceModal.locationId &&
          o.slotIndex === sellBeerChoiceModal.slotIndex
      ) ?? null
    : null;

  const totalDeckCards = state.playerCount === 2 ? 40 : state.playerCount === 3 ? 54 : 64;

  return (
    <div
      className="bb-shell bb-steam-viewport"
      style={{ backgroundImage: `url(${BRASS_ASSETS.playmat})` }}
    >
      {/* 1. FULL-BLEED CENTERPIECE WEST MIDLANDS BOARD (100% viewport hero) */}
      <BrassBoard
        state={state}
        zoom={zoom}
        phoneMap={isPhone}
        phoneMapRef={mapRef}
        phoneFocusRect={mapFocusRect}
        actionMode={actionMode}
        canActLocally={canActLocally}
        legalBuildSlots={legalBuildSlots}
        legalNetworkEdges={legalNetworkEdges}
        selectedNetworkEdges={selectedNetworkEdges}
        sellableTileKeys={sellableTileKeys}
        selectedSellKeys={selectedSellKeys}
        focusedTargetKey={focusedTargetKey}
        highlightResource={highlightResource}
        playerNetworkLocations={playerNetworkLocations}
        hoveredCardLocationId={hoveredCardLocationId}
        hoveredBuildSlotKeys={hoveredBuildSlotKeys}
        onClickCityForBuild={handleClickCityForBuild}
        onClickSlot={handleSlotClick}
        onClickEdge={handleEdgeClick}
        onInspectLocation={(locId) =>
          setHelpState({ open: true, tab: 'inspect', locationId: locId })
        }
      />

      {/* 2. FLOATING TOP HUD OVERLAYS (Exact Screenshot #1 Top Bar) */}
      <header className="bb-steam-top-hud">
        {/* Top-Left Ornate Era / Round / Deck Plaque + GameMenu */}
        <div className="bb-top-left-plaque">
          <GameMenu
            theme="industrial"
            seed={state.seed}
            lan={
              lan.roomId
                ? { roomId: lan.roomId, connected: lan.connected, clientsCount: lan.clientsCount }
                : null
            }
            infoItems={[
              {
                id: 'era',
                icon: <TrainFront size={14} />,
                label: `${state.era === 'canal' ? 'Canal Era' : 'Rail Era'} · Round ${state.round}/${state.maxRoundsPerEra}`,
              },
            ]}
            actions={[
              {
                id: 'cutscenes',
                label: 'Scoring & Trade Cutscenes',
                icon: <Film size={15} />,
                badge: cutscenesEnabled ? 'ON' : 'OFF',
                keepOpen: true,
                onClick: toggleCutscenes,
              },
              {
                id: 'industries',
                label: 'Industries Courtyard Mat',
                icon: <Factory size={15} />,
                badge: 'M',
                onClick: () => setShowIndustriesModal(true),
              },
              {
                id: 'income',
                label: 'Income Track & VP Overview',
                icon: <TrendingUp size={15} />,
                badge: 'T',
                onClick: () => setShowIncomeModal(true),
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
                id: 'rules',
                label: 'Rules & 45-Tile Catalog',
                icon: <BookOpen size={15} />,
                badge: 'G',
                onClick: () => setHelpState({ open: true, tab: 'rules', locationId: null }),
              },
              {
                id: 'log',
                label: 'Game Log',
                icon: <ScrollText size={15} />,
                badge: 'L',
                onClick: () => setShowLogDrawer((v) => !v),
              },
            ]}
            onNewGame={() => {
              if (lan.roomId) lan.leaveRoom();
              setState(null);
            }}
            onBackHome={onBackHome}
          />

          <div className="bb-era-plaque">
            <span className="bb-era-label">{state.era === 'canal' ? 'CANAL ERA' : 'RAIL ERA'}</span>
            <span className="bb-era-sep">·</span>
            <span className="bb-era-round">
              ROUND <strong>{state.round}/{state.maxRoundsPerEra}</strong>
            </span>
          </div>

          <div className="bb-deck-plaque" title="Remaining draw deck, Wild City, and Wild Industry supply">
            <span>Deck <strong>{state.drawDeck.length}/{totalDeckCards}</strong></span>
            <span>Wild City <strong>{state.wildLocationSupply}</strong></span>
            <span>Wild Ind <strong>{state.wildIndustrySupply}</strong></span>
          </div>
        </div>

        {isPhone && (
          <div className="bb-phone-status">
            {state.turnOrder.map((pid) => {
              const p = state.players.find((pl) => pl.id === pid)!;
              const isAct = state.phase === 'playing' && activePlayer?.id === p.id;
              return (
                <button
                  key={pid}
                  type="button"
                  className={`bb-phone-chip${isAct ? ' is-active' : ''}${p.id === viewedPlayer?.id ? ' is-me' : ''}`}
                  style={{ ['--p-color' as string]: p.color }}
                  aria-label={`${p.name}: £${p.money}, ${p.vp} VP. Open standings`}
                  onClick={() => setShowIncomeModal(true)}
                >
                  <span className="bb-phone-chip-name">{p.name}</span>
                  <span className="bb-phone-chip-nums">
                    £{p.money} · {p.vp}★
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              className={`bb-phone-chip is-market${showPhoneMarkets ? ' is-active' : ''}`}
              aria-expanded={showPhoneMarkets}
              onClick={() => setShowPhoneMarkets((v) => !v)}
            >
              <span className="bb-phone-chip-name">Market</span>
              <span className="bb-phone-chip-nums">
                <img src={BRASS_ASSETS.tokens.coal} alt="Coal" />£
                {marketNextBuyPrice(state.coalMarket.cubes, state.coalMarket.maxCubes, state.coalMarket.overflowPrice)}
                <img src={BRASS_ASSETS.tokens.iron} alt="Iron" />£
                {marketNextBuyPrice(state.ironMarket.cubes, state.ironMarket.maxCubes, state.ironMarket.overflowPrice)}
              </span>
            </button>
            <button
              type="button"
              className="bb-phone-chip is-tiles"
              onClick={() => {
                setMatTabPlayerId(viewedPlayer?.id ?? null);
                setShowIndustriesModal(true);
              }}
            >
              <Factory size={16} aria-hidden="true" />
              <span className="bb-phone-chip-nums">Tiles</span>
            </button>
          </div>
        )}

        {/* Top-Right Cream Parchment Ribbons: INCOME TRACK | GAME LOG | TIPS */}
        <div className="bb-top-right-ribbons">
          <button
            type="button"
            className="bb-parchment-ribbon"
            onClick={() => setShowIncomeModal(true)}
            title="Open Income Track & VP Breakdown (T)"
          >
            INCOME TRACK
          </button>
          <button
            type="button"
            className={`bb-parchment-ribbon${showLogDrawer ? ' is-open' : ''}`}
            onClick={() => setShowLogDrawer((v) => !v)}
            title="Toggle Game Log Chronicle (L)"
          >
            GAME LOG
          </button>
          <button
            type="button"
            className="bb-iron-icon-btn"
            onClick={() => setHelpState({ open: true, tab: 'rules', locationId: null })}
            aria-label="Rules and Reference"
            title="Rules & 45-Tile Reference (G)"
          >
            <BookOpen size={14} />
          </button>
          <button
            type="button"
            className="bb-iron-icon-btn"
            onClick={() => setShowHotkeys(true)}
            aria-label="Keyboard Hotkeys"
            title="Keyboard Hotkeys (?)"
          >
            <Keyboard size={14} />
          </button>
        </div>
      </header>

      {/* 3. LEFT FLOATING INDUSTRIALIST PORTRAIT PLAQUES (Exact Screenshot #1 Left Column) */}
      <aside className="bb-left-portraits" aria-label="Industrialist standings">
        {state.turnOrder.map((pid) => {
          const p = state.players.find((pl) => pl.id === pid)!;
          const seatIdx = state.players.findIndex((pl) => pl.id === pid);
          const isAct = state.phase === 'playing' && activePlayer?.id === p.id;
          const inc = getIncomeBracketProgress(p.incomeSpace);
          const nextBracketCap = highestSpaceForIncomeLevel(inc.level);
          const est = eraProjections[p.id] ?? { linkVp: 0, industryVp: 0, total: 0 };

          return (
            <button
              key={p.id}
              type="button"
              className={`bb-portrait-plaque${isAct ? ' is-active' : ''}`}
              style={{ ['--p-color' as string]: p.color }}
              title={`Click to inspect ${p.name}'s Industries Mat · Est. Era VP: +${est.total} (${est.linkVp} links + ${est.industryVp} industries)`}
              onClick={() => {
                setMatTabPlayerId(p.id);
                setShowIndustriesModal(true);
              }}
            >
              <div className="bb-plaque-name">{p.name}</div>
              <div className="bb-plaque-body">
                <span className="bb-portrait-ring">
                  <img
                    src={BRASS_ASSETS.portraits[seatIdx % 4]}
                    alt={p.name}
                    className="bb-portrait-img"
                    draggable={false}
                  />
                </span>
                <div className="bb-plaque-stats">
                  <span className="bb-ps-row is-vp">
                    <i>VP</i> <strong>{p.vp}</strong>
                    {est.total > 0 && <small>+{est.total}</small>}
                  </span>
                  <span className="bb-ps-row is-money">
                    <i>£</i> <strong>{p.money}</strong>
                  </span>
                  <span className={`bb-ps-row ${inc.level < 0 ? 'is-inc-neg' : 'is-inc'}`}>
                    <i>{inc.level < 0 ? '−' : '+'}</i> <strong>{Math.abs(inc.level)}</strong>
                  </span>
                  <span className="bb-ps-row is-space">
                    <i>▲</i> <span>{p.incomeSpace}/{nextBracketCap}</span>
                  </span>
                </div>
                <span className="bb-spent-medallion" title="Money spent this round (lowest goes first next round)">
                  {p.spentThisRound}
                </span>
              </div>
            </button>
          );
        })}
      </aside>

      {/* 4. BOTTOM-LEFT FLOATING COAL & IRON MARKET TUBES + QUICK MAP FILTERS (Screenshot #1) */}
      <aside className={`bb-bottom-left-markets${showPhoneMarkets ? ' is-open' : ''}`} aria-label="Coal and Iron Market tubes">
        <div className="bb-quick-filters">
          <button
            type="button"
            className={`bb-qf-pill${highlightResource === 'network' ? ' is-active' : ''}`}
            onClick={() => setHighlightResource((v) => (v === 'network' ? null : 'network'))}
            title="Highlight your connected network"
          >
            Net
          </button>
          <button
            type="button"
            className={`bb-qf-pill${highlightResource === 'beer' ? ' is-active' : ''}`}
            onClick={() => setHighlightResource((v) => (v === 'beer' ? null : 'beer'))}
            title="Highlight Beer barrels on map"
          >
            Beer
          </button>
          <button
            type="button"
            className="bb-qf-pill"
            onClick={() =>
              isPhone ? mapRef.current?.zoomBy(1.35) : setZoom((z) => Math.min(1.4, +(z + 0.1).toFixed(2)))
            }
            aria-label="Zoom in"
            title="Zoom in (+)"
          >
            <Plus size={10} />
          </button>
          <button
            type="button"
            className="bb-qf-pill"
            onClick={() =>
              isPhone ? mapRef.current?.zoomBy(1 / 1.35) : setZoom((z) => Math.max(0.8, +(z - 0.1).toFixed(2)))
            }
            aria-label="Zoom out"
            title="Zoom out (-)"
          >
            <Minus size={10} />
          </button>
          <button
            type="button"
            className="bb-qf-pill"
            onClick={() => (isPhone ? mapRef.current?.reset() : setZoom(1))}
            aria-label="Reset zoom"
            title="Reset zoom (0)"
          >
            <Maximize2 size={10} />
          </button>
        </div>

        <div className="bb-market-tubes-row">
          {renderMarketTube(
            'COAL',
            state.coalMarket.cubes,
            state.coalMarket.maxCubes,
            state.coalMarket.overflowPrice,
            BRASS_ASSETS.tokens.coal,
            'coal'
          )}
          {renderMarketTube(
            'IRON',
            state.ironMarket.cubes,
            state.ironMarket.maxCubes,
            state.ironMarket.overflowPrice,
            BRASS_ASSETS.tokens.iron,
            'iron'
          )}
        </div>
      </aside>

      {/* 5. RIGHT FLOATING VERTICAL NEXT-TILE INDUSTRY DOCK (Exact Screenshot #1 & #6 Right Sidebar) */}
      {viewedPlayer && (
        <aside className="bb-right-industry-dock" aria-label="Next buildable industry tiles">
          <button
            type="button"
            className="bb-dock-shell"
            onClick={() => {
              setMatTabPlayerId(viewedPlayer.id);
              setShowIndustriesModal(true);
            }}
            title="Open Full Victorian Factory Courtyard Industries Mat (M)"
          >
            {DOCK_INDUSTRY_ORDER.map((ind) => {
              const next = getLowestTileDef(viewedPlayer, ind);
              return (
                <div key={ind} className={`bb-dock-row${!next ? ' is-empty' : ''}`}>
                  <div className="bb-dock-left">
                    <span className="bb-dock-cost">{next ? next.cost : '—'}</span>
                    {next && next.coalCost > 0 && (
                      <img src={BRASS_ASSETS.tokens.coal} alt="" className="bb-dock-res" />
                    )}
                    {next && next.ironCost > 0 && (
                      <img src={BRASS_ASSETS.tokens.iron} alt="" className="bb-dock-res" />
                    )}
                  </div>
                  <div
                    className="bb-dock-tile"
                    style={{
                      background: next ? viewedPlayer.color : '#221e1a',
                    }}
                  >
                    <img src={BRASS_ASSETS.industries[ind]} alt={INDUSTRY_META[ind].label} className="bb-dock-emblem" />
                    <span className="bb-dock-roman">{next ? ROMAN[next.level] : '✓'}</span>
                  </div>
                  <div className="bb-dock-right">
                    <span className="bb-dock-vp">{next ? next.vp : 0}</span>
                    <span className="bb-dock-inc">{next ? next.incomeSteps : 0}</span>
                  </div>
                </div>
              );
            })}
            <div className="bb-dock-links-foot">
              <img
                src={state.era === 'canal' ? BRASS_ASSETS.tokens.canalBarge : BRASS_ASSETS.tokens.locomotive}
                alt=""
                className="bb-dock-link-img"
              />
              <span className="bb-dock-link-count">{viewedPlayer.linksRemaining}</span>
            </div>
          </button>
        </aside>
      )}

      {/* 6. BOTTOM-RIGHT FLOATING ACTION 1/2 WROUGHT-IRON ARCH PANEL (Exact Screenshots #3-#6!) */}
      <section className="bb-bottom-right-actions" aria-label="Turn actions">
        {state.phase === 'game-over' ? (
          <div className="bb-action-arch">
            <div className="bb-arch-title">Game Over</div>
            <button
              type="button"
              className="bb-parchment-cta"
              onClick={() => {
                if (state.lastCutscene) {
                  setActiveCutscene(state.lastCutscene);
                  setCutscenePeek(false);
                }
              }}
            >
              SCORE SUMMARY
            </button>
            <button
              type="button"
              className="bb-iron-pill-btn"
              onClick={() => {
                if (lan.roomId) lan.leaveRoom();
                setState(null);
              }}
            >
              <RotateCcw size={12} /> New Match
            </button>
          </div>
        ) : !canActLocally ? (
          <div className="bb-action-arch is-ai">
            <div className="bb-arch-kicker">{actingPlayer?.ai ? 'AI TURN' : 'WAITING FOR'}</div>
            <div className="bb-arch-title">{actingPlayer?.name}</div>
            <div className="bb-arch-sub">
              Action {state.actionsTakenThisTurn + 1}/{state.actionsAllowedThisTurn}
            </div>
          </div>
        ) : (
          <div className="bb-action-arch">
            <div className="bb-arch-kicker">
              ACTION {state.actionsTakenThisTurn + 1}/{state.actionsAllowedThisTurn}
            </div>

            {actionMode === 'idle' ? (
              <>
                <div className="bb-arch-circle-grid">
                  <button
                    type="button"
                    className="bb-circle-act"
                    disabled={!isTouch && Boolean(!firstBuildableCardId)}
                    aria-disabled={Boolean(!firstBuildableCardId)}
                    title={
                      firstBuildableCardId
                        ? `Build industry (${legalBuildSlots.length > 0 ? `${legalBuildSlots.length} slots for selected card` : 'switches to buildable card'}) (B)`
                        : 'No legal Build targets for any card in hand'
                    }
                    onClick={() =>
                      !firstBuildableCardId
                        ? setActionError('No card in your hand can build anything right now.')
                        : enterActionMode('build')
                    }
                  >
                    <Hammer size={14} />
                    <span>Build</span>
                  </button>
                  <button
                    type="button"
                    className="bb-circle-act"
                    disabled={!isTouch && Boolean(!selectedCard || legalNetworkCount === 0)}
                    aria-disabled={Boolean(!selectedCard || legalNetworkCount === 0)}
                    title="Build Canal or Rail link (N)"
                    onClick={() =>
                      !selectedCard || legalNetworkCount === 0
                        ? setActionError('No link you can build: it must touch your network, and you must afford it.')
                        : enterActionMode('network')
                    }
                  >
                    <TrainFront size={14} />
                    <span>Link</span>
                  </button>
                  <button
                    type="button"
                    className="bb-circle-act"
                    disabled={!isTouch && Boolean(!selectedCard || !canAffordAnyDevelop)}
                    aria-disabled={Boolean(!selectedCard || !canAffordAnyDevelop)}
                    title={
                      canAffordAnyDevelop
                        ? `Develop 1–2 tiles (1 Iron = £${minDevelopCost}) (D)`
                        : `Develop requires £${minDevelopCost} for Iron`
                    }
                    onClick={() =>
                      !selectedCard || !canAffordAnyDevelop
                        ? setActionError(`Develop needs £${minDevelopCost} for Iron and a tile you may remove.`)
                        : enterActionMode('develop')
                    }
                  >
                    <Wrench size={14} />
                    <span>Dev</span>
                  </button>
                  <button
                    type="button"
                    className="bb-circle-act"
                    disabled={!isTouch && Boolean(!selectedCard || sellableOptions.length === 0)}
                    aria-disabled={Boolean(!selectedCard || sellableOptions.length === 0)}
                    title={`Sell connected goods (${sellableOptions.length} ready) (S)`}
                    onClick={() =>
                      !selectedCard || sellableOptions.length === 0
                        ? setActionError('Nothing to sell yet: you need a built mill, pottery or goods tile linked to a buying merchant, plus Beer.')
                        : enterActionMode('sell')
                    }
                  >
                    <TrendingUp size={14} />
                    <span>Sell</span>
                  </button>
                  <button
                    type="button"
                    className="bb-circle-act"
                    disabled={!isTouch && Boolean(!selectedCard || !loanInfo?.ok)}
                    aria-disabled={Boolean(!selectedCard || !loanInfo?.ok)}
                    title={loanInfo?.ok ? `Take +£30 Loan (O)` : loanInfo?.reason}
                    onClick={() =>
                      !selectedCard || !loanInfo?.ok
                        ? setActionError(loanInfo?.reason ?? 'You cannot take a Loan now.')
                        : enterActionMode('loan')
                    }
                  >
                    <HandCoins size={14} />
                    <span>Loan</span>
                  </button>
                  <button
                    type="button"
                    className="bb-circle-act"
                    disabled={!isTouch && Boolean(!scoutInfo?.ok)}
                    aria-disabled={Boolean(!scoutInfo?.ok)}
                    title={scoutInfo?.ok ? 'Scout 3 cards for 2 Wilds (C)' : scoutInfo?.reason}
                    onClick={() =>
                      !scoutInfo?.ok
                        ? setActionError(scoutInfo?.reason ?? 'You cannot Scout now.')
                        : enterActionMode('scout')
                    }
                  >
                    <Compass size={14} />
                    <span>Scout</span>
                  </button>
                  <button
                    type="button"
                    className="bb-circle-act is-subtle"
                    disabled={!isTouch && Boolean(!selectedCard)}
                    aria-disabled={Boolean(!selectedCard)}
                    title="Pass action (X)"
                    onClick={() =>
                      !selectedCard
                        ? setActionError('Choose a card to discard first.')
                        : enterActionMode('pass')
                    }
                  >
                    <SkipForward size={14} />
                    <span>Pass</span>
                  </button>
                </div>
                {selectedCard && (
                  <div className="bb-arch-card-cue">
                    Card: <strong>{selectedCard.name}</strong>
                    {isPhone && selectedCard.locationId && (
                      <button
                        type="button"
                        className="bb-phone-info-btn"
                        aria-label={`About ${selectedCard.name}`}
                        onClick={() =>
                          setHelpState({ open: true, tab: 'inspect', locationId: selectedCard.locationId! })
                        }
                      >
                        <Info size={16} />
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="bb-arch-mode-panel">
                <div className="bb-arch-mode-label">
                  {actionMode === 'build'
                    ? 'SELECT CITY'
                    : actionMode === 'network'
                    ? 'SELECT LINK'
                    : actionMode === 'develop'
                    ? 'SELECT 1–2 TILES'
                    : actionMode === 'sell'
                    ? 'SELECT GOODS'
                    : actionMode === 'loan'
                    ? 'TAKE £30 LOAN'
                    : actionMode === 'scout'
                    ? `SCOUT (${selectedScoutCardIds.length}/3)`
                    : 'PASS ACTION'}
                </div>

                {actionMode === 'network' && (state.era === 'rail' || isTouch) && selectedNetworkEdges.length > 0 && (
                  <button type="button" className="bb-parchment-cta is-confirm" onClick={confirmNetworkRails}>
                    {state.era === 'canal'
                      ? 'BUILD CANAL (£3)'
                      : `BUILD ${selectedNetworkEdges.length} RAIL${selectedNetworkEdges.length === 2 ? 'S' : ''}`}
                  </button>
                )}

                {actionMode === 'develop' && activePlayer && (
                  <div className="bb-arch-dev-box">
                    <div className="bb-dev-chips">
                      {DOCK_INDUSTRY_ORDER.map((ind) => {
                        const cnt = selectedDevelopIndustries.filter((x) => x === ind).length;
                        const chkNext = canDevelopIndustry(activePlayer, ind, cnt);
                        const canAddMore = selectedDevelopIndustries.length < 2 && chkNext.ok;
                        return (
                          <button
                            key={ind}
                            type="button"
                            className={`bb-dev-chip${cnt > 0 ? ' is-picked' : ''}`}
                            disabled={!canAddMore && cnt === 0}
                            title={chkNext.ok ? `Add ${INDUSTRY_META[ind].shortLabel} ${ROMAN[chkNext.tileDef!.level]}` : chkNext.reason}
                            onClick={() => {
                              if (canAddMore) {
                                setSelectedDevelopIndustries((prev) => [...prev, ind]);
                              } else if (cnt > 0) {
                                const idx = selectedDevelopIndustries.lastIndexOf(ind);
                                setSelectedDevelopIndustries((prev) => prev.filter((_, i) => i !== idx));
                              }
                            }}
                          >
                            {INDUSTRY_META[ind].shortLabel} {chkNext.tileDef ? ROMAN[chkNext.tileDef.level] : '—'}
                            {cnt > 0 ? `×${cnt}` : ''}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      className="bb-parchment-cta is-confirm"
                      disabled={
                        selectedDevelopIndustries.length === 0 ||
                        !selectedCard ||
                        activePlayer.money < developIronCost
                      }
                      onClick={() =>
                        commitAction({
                          type: 'develop',
                          playerId: activePlayer.id,
                          cardId: selectedCard!.id,
                          industries: selectedDevelopIndustries,
                        })
                      }
                    >
                      {activePlayer.money < developIronCost
                        ? `NEED £${developIronCost} FOR IRON`
                        : `DEVELOP (£${developIronCost})`}
                    </button>
                  </div>
                )}

                {actionMode === 'sell' && activePlayer && (
                  <button
                    type="button"
                    className="bb-parchment-cta is-confirm"
                    disabled={sellDraft.length === 0 || !selectedCard}
                    onClick={() =>
                      commitAction({
                        type: 'sell',
                        playerId: activePlayer.id,
                        cardId: selectedCard!.id,
                        sales: sellDraft,
                      })
                    }
                  >
                    SELL ({sellDraft.length})
                  </button>
                )}

                {actionMode === 'loan' && activePlayer && selectedCard && loanInfo && (
                  <button
                    type="button"
                    className="bb-parchment-cta is-confirm"
                    onClick={() =>
                      commitAction({ type: 'loan', playerId: activePlayer.id, cardId: selectedCard.id })
                    }
                  >
                    +£30 (INC → {loanInfo.newLevel})
                  </button>
                )}

                {actionMode === 'scout' && activePlayer && (
                  <button
                    type="button"
                    className="bb-parchment-cta is-confirm"
                    disabled={selectedScoutCardIds.length !== 3}
                    onClick={() =>
                      commitAction({
                        type: 'scout',
                        playerId: activePlayer.id,
                        cardIds: selectedScoutCardIds as [string, string, string],
                      })
                    }
                  >
                    CONFIRM SCOUT
                  </button>
                )}

                {actionMode === 'pass' && activePlayer && selectedCard && (
                  <button
                    type="button"
                    className="bb-parchment-cta is-confirm"
                    onClick={() =>
                      commitAction({ type: 'pass', playerId: activePlayer.id, cardId: selectedCard.id })
                    }
                  >
                    CONFIRM PASS
                  </button>
                )}

                <button
                  type="button"
                  className="bb-parchment-cta is-cancel"
                  onClick={() => {
                    setActionMode('idle');
                    setSelectedNetworkEdges([]);
                    setSelectedDevelopIndustries([]);
                    setSelectedScoutCardIds([]);
                    setSelectedSellKeys(new Set());
                    setSellDraft([]);
                  }}
                >
                  CANCEL
                </button>
              </div>
            )}

            {actionError && <div className="bb-arch-error">{actionError}</div>}
          </div>
        )}
      </section>

      {/* 7. BOTTOM-CENTER PEEK-UP ILLUSTRATED CARD HAND OVERLAY (Hover OR Hotkey `H` pops cards up!) */}
      {viewedPlayer && (
        <section
          className={`bb-peek-hand-dock${handExpanded ? ' is-expanded' : ''}`}
          aria-label="Your illustrated card hand"
          onMouseEnter={() => !isTouch && setHandHovered(true)}
          onMouseLeave={() => {
            setHandHovered(false);
            setHoveredCardId(null);
          }}
        >
          <div className="bb-peek-hand-tab">
            <button
              type="button"
              className="bb-hand-pin-btn"
              onClick={() => setHandPinnedOpen((v) => !v)}
              title="Pin / Unpin Hand Open (H)"
            >
              {handPinnedOpen ? <PinOff size={11} /> : <Pin size={11} />}
              <span>
                {viewedPlayer.name === 'You' ? 'Your Hand' : `${viewedPlayer.name}'s Hand`} ({viewedPlayer.hand.length})
              </span>
              <kbd>H</kbd>
            </button>
          </div>

          <div className="bb-illustrated-hand-row">
            {viewedPlayer.hand.map((card, idx) => {
              const isSelected =
                actionMode === 'scout'
                  ? selectedScoutCardIds.includes(card.id)
                  : selectedCardId === card.id;
              const loc = card.locationId ? LOCATION_BY_ID[card.locationId] : null;
              const bannerBg = getCardBannerColor(card);
              const artUrl = getCardArtUrl(card);
              const industryIcon =
                card.kind === 'industry'
                  ? card.industryMatch === 'cotton-manufacturer'
                    ? BRASS_ASSETS.industries.cotton
                    : card.industryMatch
                    ? BRASS_ASSETS.industries[card.industryMatch]
                    : null
                  : null;

              return (
                <div
                  key={card.id}
                  className={`bb-art-card${isSelected ? ' is-selected' : ''}`}
                  onMouseEnter={() => !isTouch && setHoveredCardId(card.id)}
                  onMouseLeave={() => setHoveredCardId((cur) => (cur === card.id ? null : cur))}
                >
                  <button
                    type="button"
                    className="bb-art-card-btn"
                    onClick={() => {
                      if (actionMode === 'scout') {
                        setSelectedScoutCardIds((prev) =>
                          prev.includes(card.id)
                            ? prev.filter((id) => id !== card.id)
                            : prev.length < 3
                            ? [...prev, card.id]
                            : prev
                        );
                      } else {
                        setSelectedCardId(card.id);
                        setTappedCardId(card.id);
                      }
                    }}
                  >
                    <span className="bb-ac-banner" style={{ background: bannerBg }}>
                      <kbd className="bb-ac-key">{idx + 1}</kbd>
                      <span className="bb-ac-title">{shortCardBannerTitle(card)}</span>
                    </span>
                    <span className="bb-ac-art-frame">
                      <img src={artUrl} alt="" draggable={false} />
                      {industryIcon && (
                        <span className="bb-ac-center-medallion">
                          <img src={industryIcon} alt="" className="bb-ac-medallion-img" draggable={false} />
                        </span>
                      )}
                      {loc && (
                        <span className="bb-ac-slot-strip">
                          {loc.slots.map((sl) => (
                            <img
                              key={sl.slotIndex}
                              src={BRASS_ASSETS.industries[sl.allowed[0]]}
                              alt=""
                              className="bb-ac-mini-slot"
                              draggable={false}
                            />
                          ))}
                        </span>
                      )}
                    </span>
                  </button>

                  {/* Sibling corner inspect button (0 nested buttons!) */}
                  {loc && (
                    <button
                      type="button"
                      className="bb-ac-inspect-btn"
                      aria-label={`Inspect ${loc.name}`}
                      title={`Inspect ${loc.name}`}
                      onClick={() =>
                        setHelpState({ open: true, tab: 'inspect', locationId: loc.id })
                      }
                    >
                      <Info size={11} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 8. STEAM-EDITION RADIAL CITY BUILD OVERLAY */}
      {radialBuildCityId && activePlayer && selectedCard && (
        <BrassRadialBuild
          radialBuildCityId={radialBuildCityId}
          activePlayer={activePlayer}
          selectedCard={selectedCard}
          radialCityOptions={radialCityOptions}
          choicePeekBoard={choicePeekBoard}
          setChoicePeekBoard={setChoicePeekBoard}
          setRadialBuildCityId={setRadialBuildCityId}
          setPreferredCoalKey={setPreferredCoalKey}
          setPreferredIronKey={setPreferredIronKey}
          parsedCoalPref={parsedCoalPref}
          parsedIronPref={parsedIronPref}
          onCommitAction={commitAction}
        />
      )}

      {/* 9. FULL ILLUSTRATED COURTYARD `INDUSTRIES` MODAL */}
      {showIndustriesModal && matPlayer && (
        <BrassIndustriesModal
          players={state.players}
          matPlayer={matPlayer}
          setMatTabPlayerId={setMatTabPlayerId}
          onClose={() => setShowIndustriesModal(false)}
        />
      )}

      {/* 10. INCOME TRACK & VP STANDINGS MODAL */}
      {showIncomeModal && (
        <BrassIncomeTrackModal
          state={state}
          eraProjections={eraProjections}
          onClose={() => setShowIncomeModal(false)}
        />
      )}

      {/* 11. SLIDE-OVER GAME LOG CHRONICLE DRAWER */}
      {showLogDrawer && (
        <BrassLogDrawer log={state.log} onClose={() => setShowLogDrawer(false)} />
      )}

      {/* 12. OTHER EXPLICIT CHOICE MODALS (Double Rail Beer, Merchant Sale, Gloucester Develop) */}
      {(doubleRailBeerModal || sellOptionForModal || hasGloucesterModal) &&
        (choicePeekBoard ? (
          <div className="bb-choice-peek-bar" role="status" aria-live="polite">
            <span>Inspecting board during choice…</span>
            <button
              type="button"
              className="bb-btn is-primary is-sm"
              onClick={() => setChoicePeekBoard(false)}
            >
              <Eye size={13} /> Return to Choice <kbd>P</kbd>
            </button>
          </div>
        ) : (
          <div className="bb-modal-backdrop" role="dialog" aria-modal="true" aria-label="Resolve industrial choice">
            <div className="bb-choice-modal">
              {doubleRailBeerModal && activePlayer && selectedCard && (
                <>
                  <div className="bb-help-head">
                    <div>
                      <span className="bb-help-kicker">DOUBLE RAIL BEER</span>
                      <h3>Choose Brewery to Supply 1 Beer Barrel</h3>
                    </div>
                    <div className="bb-choice-head-btns">
                      <button type="button" className="bb-btn is-sm" onClick={() => setChoicePeekBoard(true)}>
                        <Eye size={13} /> Peek Board <kbd>P</kbd>
                      </button>
                      <button
                        type="button"
                        className="bb-icon-close"
                        onClick={() => setDoubleRailBeerModal(null)}
                        aria-label="Cancel double rail beer choice"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="bb-choice-list">
                    {doubleRailBeerModal.sources.map((src) => {
                      const owner = state.players.find((p) => p.id === src.ownerId);
                      return (
                        <button
                          key={`${src.locationId}:${src.slotIndex}`}
                          type="button"
                          className="bb-choice-option"
                          onClick={() =>
                            commitAction({
                              type: 'network',
                              playerId: activePlayer.id,
                              cardId: selectedCard.id,
                              edgeIds: doubleRailBeerModal.edgeIds,
                              beerSource: { locationId: src.locationId, slotIndex: src.slotIndex },
                            })
                          }
                        >
                          <img src={BRASS_ASSETS.tokens.beer} alt="Beer" className="bb-choice-img" />
                          <div className="bb-choice-text">
                            <strong>{LOCATION_BY_ID[src.locationId]?.name} Brewery</strong>
                            <span>
                              Owner: {owner?.name}{' '}
                              {src.ownerId === activePlayer.id ? '(Yours — anywhere)' : '(Connected)'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {sellOptionForModal && activePlayer && (
                <>
                  <div className="bb-help-head">
                    <div>
                      <span className="bb-help-kicker">MERCHANT SALE</span>
                      <h3>
                        Sell L{sellOptionForModal.tile.level}{' '}
                        {INDUSTRY_META[sellOptionForModal.tile.type].label} in{' '}
                        {LOCATION_BY_ID[sellOptionForModal.locationId]?.name}
                      </h3>
                    </div>
                    <div className="bb-choice-head-btns">
                      <button type="button" className="bb-btn is-sm" onClick={() => setChoicePeekBoard(true)}>
                        <Eye size={13} /> Peek Board <kbd>P</kbd>
                      </button>
                      <button
                        type="button"
                        className="bb-icon-close"
                        onClick={() => setSellBeerChoiceModal(null)}
                        aria-label="Cancel sell selection"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                  <p className="bb-muted" style={{ marginBottom: 10 }}>
                    Requires {sellOptionForModal.tile.beerToSell} Beer barrel
                    {sellOptionForModal.tile.beerToSell === 1 ? '' : 's'} · Rewards +
                    {sellOptionForModal.tile.incomeSteps} Income &amp; {sellOptionForModal.tile.vp} VP at era end.
                  </p>
                  <div className="bb-choice-list">
                    {sellOptionForModal.matchingMerchants.map((m) => {
                      // Account for Beer already reserved by earlier tiles queued in sellDraft!
                      const usedMerchantBeer = new Set<string>();
                      const usedBreweryCounts = new Map<string, number>();
                      for (const prevSale of sellDraft) {
                        for (const src of prevSale.beerSources) {
                          if (src.kind === 'merchant') {
                            usedMerchantBeer.add(`${src.merchantId}:${src.merchantSlotIndex}`);
                          } else {
                            const bk = `${src.locationId}:${src.slotIndex}`;
                            usedBreweryCounts.set(bk, (usedBreweryCounts.get(bk) ?? 0) + 1);
                          }
                        }
                      }

                      const mKey = `${m.merchantId}:${m.merchantSlotIndex}`;
                      const adjustedOption = {
                        ...sellOptionForModal,
                        matchingMerchants: sellOptionForModal.matchingMerchants.map((mm) =>
                          `${mm.merchantId}:${mm.merchantSlotIndex}` === mKey && usedMerchantBeer.has(mKey)
                            ? { ...mm, beerAvailable: false }
                            : mm
                        ),
                        breweryBeerSources: sellOptionForModal.breweryBeerSources
                          .map((b) => {
                            const bk = `${b.locationId}:${b.slotIndex}`;
                            const used = usedBreweryCounts.get(bk) ?? 0;
                            return { ...b, resources: Math.max(0, b.resources - used) };
                          })
                          .filter((b) => b.resources > 0),
                      };

                      const planWithMerchantBeer = pickDefaultBeerSourcesForSale(
                        state,
                        activePlayer.id,
                        adjustedOption,
                        m.merchantId,
                        m.merchantSlotIndex
                      );
                      // Also compute a Brewery-only plan when Merchant Beer is available so the player can explicitly choose!
                      const breweryOnlyOption = {
                        ...adjustedOption,
                        matchingMerchants: adjustedOption.matchingMerchants.map((mm) => ({
                          ...mm,
                          beerAvailable: false,
                        })),
                      };
                      const planBreweryOnly =
                        sellOptionForModal.tile.beerToSell > 0 &&
                        planWithMerchantBeer?.some((b) => b.kind === 'merchant')
                          ? pickDefaultBeerSourcesForSale(
                              state,
                              activePlayer.id,
                              breweryOnlyOption,
                              m.merchantId,
                              m.merchantSlotIndex
                            )
                          : null;

                      const queueSale = (beerPlan: BeerSourceChoice[]) => {
                        const key = `${sellOptionForModal.locationId}:${sellOptionForModal.slotIndex}`;
                        setSelectedSellKeys((prev) => new Set(prev).add(key));
                        setSellDraft((prev) => [
                          ...prev,
                          {
                            locationId: sellOptionForModal.locationId,
                            slotIndex: sellOptionForModal.slotIndex,
                            merchantId: m.merchantId,
                            merchantSlotIndex: m.merchantSlotIndex,
                            beerSources: beerPlan,
                          },
                        ]);
                        setSellBeerChoiceModal(null);
                      };

                      const usesMerchantBeer = planWithMerchantBeer?.some((b) => b.kind === 'merchant');

                      return (
                        <React.Fragment key={mKey}>
                          <button
                            type="button"
                            className="bb-choice-option"
                            disabled={!planWithMerchantBeer}
                            onClick={() => planWithMerchantBeer && queueSale(planWithMerchantBeer)}
                          >
                            <img src={BRASS_ASSETS.tokens.beer} alt="" className="bb-choice-img" />
                            <div className="bb-choice-text">
                              <strong>Sell to {m.merchantName}</strong>
                              <span>
                                {sellOptionForModal.tile.beerToSell === 0
                                  ? 'Requires 0 Beer!'
                                  : usesMerchantBeer
                                  ? `Uses Merchant Beer → Triggers ${m.bonusLabel}!`
                                  : planWithMerchantBeer
                                  ? `Uses ${planWithMerchantBeer.length} Brewery Beer cask${planWithMerchantBeer.length === 1 ? '' : 's'}`
                                  : 'Not enough remaining Beer available'}
                              </span>
                            </div>
                          </button>
                          {planBreweryOnly && (
                            <button
                              type="button"
                              className="bb-choice-option"
                              onClick={() => queueSale(planBreweryOnly)}
                            >
                              <img src={BRASS_ASSETS.industries.brewery} alt="" className="bb-choice-img" />
                              <div className="bb-choice-text">
                                <strong>Sell to {m.merchantName} (Brewery Beer Only)</strong>
                                <span>
                                  Uses {planBreweryOnly.length} Brewery cask{planBreweryOnly.length === 1 ? '' : 's'} (saves {m.merchantName} Merchant Beer)
                                </span>
                              </div>
                            </button>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </>
              )}

              {hasGloucesterModal && activePlayer && (
                <>
                  <div className="bb-help-head">
                    <div>
                      <span className="bb-help-kicker">GLOUCESTER MERCHANT BONUS</span>
                      <h3>Choose 1 Industry Tile to Develop for Free</h3>
                    </div>
                    <button type="button" className="bb-btn is-sm" onClick={() => setChoicePeekBoard(true)}>
                      <Eye size={13} /> Peek Board <kbd>P</kbd>
                    </button>
                  </div>
                  <div className="bb-choice-list">
                    {ALL_INDUSTRY_TYPES.map((ind) => {
                      const chk = canDevelopIndustry(activePlayer, ind);
                      return (
                        <button
                          key={ind}
                          type="button"
                          className="bb-choice-option"
                          disabled={!chk.ok}
                          onClick={() =>
                            commitAction({
                              type: 'resolve-gloucester-develop',
                              playerId: activePlayer.id,
                              industryType: ind,
                            })
                          }
                        >
                          <img src={BRASS_ASSETS.industries[ind]} alt="" className="bb-choice-img" />
                          <div className="bb-choice-text">
                            <strong>
                              {INDUSTRY_META[ind].label} {chk.tileDef ? ROMAN[chk.tileDef.level] : ''}
                            </strong>
                            <span>{chk.ok ? 'Remove lowest tile for £0 (no Iron)' : chk.reason}</span>
                          </div>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      className="bb-btn"
                      onClick={() =>
                        commitAction({
                          type: 'resolve-gloucester-develop',
                          playerId: activePlayer.id,
                          industryType: null,
                        })
                      }
                    >
                      Decline Free Develop
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        ))}

      {/* 13. RULES, CATALOG & CITY INSPECTOR (`G` / click city) */}
      {helpState.open && (
        <BrassHelpCard
          state={state}
          initialTab={helpState.tab}
          inspectLocationId={helpState.locationId}
          onClose={() => setHelpState((h) => ({ ...h, open: false }))}
        />
      )}

      {/* 14. KEYBOARD HOTKEYS GUIDE (`?`) */}
      {showHotkeys && (
        <HotkeysGuideModal
          title="Brass: Birmingham Controls"
          subtitle="Hover the bottom edge or press H to pop up your illustrated card hand."
          accentColor="#e0a938"
          shortcuts={HOTKEY_SPECS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {/* 15. VISUAL ERA SCORING & MERCHANT SALE CUTSCENE (`CombatCutsceneModal` with `Peek Board` P) */}
      {activeCutscene && (
        <CombatCutsceneModal
          stay={activeCutscene.kind === 'era-scoring'}
          kicker={
            activeCutscene.kind === 'era-scoring'
              ? activeCutscene.era === 'canal'
                ? 'END OF CANAL ERA'
                : 'FINAL RAIL ERA SCORING'
              : activeCutscene.kind === 'market-boom'
              ? 'IRON EXCHANGE SURGE'
              : 'MERCHANT SHIPMENT'
          }
          title={activeCutscene.title}
          subtitle={activeCutscene.subtitle}
          accentColor={activeCutscene.actorColor ?? '#d49a35'}
          peekBoard={cutscenePeek}
          onTogglePeek={() => setCutscenePeek((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setActiveCutscene(null);
            setCutscenePeek(false);
          }}
          continueLabel={
            activeCutscene.kind === 'era-scoring' && activeCutscene.era === 'canal'
              ? 'Enter Rail Era'
              : 'Continue'
          }
          leftSide={
            activeCutscene.kind !== 'era-scoring' && activeCutscene.industryType
              ? {
                  roleLabel: activeCutscene.actorName ?? 'Industrialist',
                  name: `L${activeCutscene.industryLevel ?? 1} ${INDUSTRY_META[activeCutscene.industryType].label}`,
                  sublabel: activeCutscene.locationName,
                  accentColor: activeCutscene.actorColor ?? '#d49a35',
                  imageUrl: BRASS_ASSETS.industries[activeCutscene.industryType],
                  imageFit: 'contain',
                  stats: [
                    ...(activeCutscene.vpGained
                      ? [{ label: 'Era VP', value: `${activeCutscene.vpGained}★`, tone: 'gold' as const }]
                      : []),
                    ...(activeCutscene.incomeGained
                      ? [{ label: 'Income', value: `+${activeCutscene.incomeGained}`, tone: 'good' as const }]
                      : []),
                  ],
                }
              : undefined
          }
          rightSide={
            activeCutscene.kind !== 'era-scoring'
              ? {
                  roleLabel: activeCutscene.kind === 'market-boom' ? 'Exchange Market' : 'Merchant Town',
                  name: activeCutscene.merchantName ?? 'Iron Exchange',
                  sublabel: activeCutscene.bonusText ?? 'Goods Delivered',
                  accentColor: '#d49a35',
                  imageUrl:
                    activeCutscene.kind === 'market-boom'
                      ? BRASS_ASSETS.tokens.iron
                      : BRASS_ASSETS.tokens.beer,
                  imageFit: 'contain',
                  stats: [
                    ...(activeCutscene.moneyGained
                      ? [{ label: 'Cash Earned', value: `+£${activeCutscene.moneyGained}`, tone: 'gold' as const }]
                      : []),
                  ],
                  stamp: { text: 'SOLD', tone: 'victory' },
                }
              : undefined
          }
          centerBadge={
            activeCutscene.kind !== 'era-scoring'
              ? {
                  primary: activeCutscene.moneyGained
                    ? `+£${activeCutscene.moneyGained}`
                    : `${activeCutscene.vpGained ?? 0}★`,
                  secondary: activeCutscene.bonusText ?? 'FLIPPED',
                  tone: 'gold',
                }
              : undefined
          }
        >
          {activeCutscene.scoringEntries && (
            <div className="bb-cutscene-score-table">
              <table>
                <thead>
                  <tr>
                    <th>Industrialist</th>
                    <th>Links VP</th>
                    <th>Industries VP</th>
                    <th>Era Gain</th>
                    <th>Total VP</th>
                  </tr>
                </thead>
                <tbody>
                  {activeCutscene.scoringEntries.map((row, idx) => (
                    <tr key={row.playerId} className={idx === 0 ? 'is-leader' : ''}>
                      <td>
                        <span className="bb-swatch" style={{ background: row.color }} />
                        <strong>{row.playerName}</strong>
                      </td>
                      <td>+{row.linkVp}</td>
                      <td>+{row.industryVp}</td>
                      <td>
                        <strong>+{row.totalGained}</strong>
                      </td>
                      <td className="bb-total-vp">
                        <strong>{row.vpAfter}★</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CombatCutsceneModal>
      )}

      {/* 16. NON-BLOCKING AI SPOTLIGHT TOAST (suppressed behind open Log Drawer) */}
      {aiToast && !showLogDrawer && (
        <div
          className="bb-ai-toast"
          style={{ borderLeftColor: aiToast.color }}
          role="status"
          aria-live="polite"
        >
          <span className="bb-swatch" style={{ background: aiToast.color }} />
          <span>{aiToast.text}</span>
        </div>
      )}
    </div>
  );
};
