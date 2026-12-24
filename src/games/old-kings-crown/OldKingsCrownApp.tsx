import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Crown,
  Eye,
  Keyboard,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
} from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { resolveGameSeed } from '../../hub/random';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import {
  SetupStageToast,
  useSetupChoreography,
} from '../../hub/useSetupChoreography';
import { chooseAiAction } from './ai';
import {
  ALL_KINGDOM_CARDS,
  COUNCIL_INFO,
  FACTION_CARDS,
  FACTION_LIST,
  FACTIONS,
  HQ_CARDS,
  LOCATIONS,
  REGION_IDS,
  REGIONS,
  TACTICS,
} from './data';
import {
  applyOkcAction,
  computeClashStrength,
  createOkcGame,
  getCardCommands,
  getCardLore,
  getCardVotes,
  getCouncilVotes,
  getEffectiveCardDef,
  playerHasKingdom,
} from './engine';
import { OKC_CUTOUT_ASSETS } from './okcCutoutAssets';
import './oldKingsCrown.css';
import type {
  CouncilId,
  FactionId,
  LocationId,
  OkcAction,
  OkcPlayerState,
  OkcState,
  RegionId,
} from './types';
import {
  OKC_HOTKEYS,
  OKC_SETUP_WAVES,
  phaseLabel,
  possessiveName,
  type InspectTarget,
  type OkcClashEvent,
  type PhoneTab,
  type SeatDraft,
  type SetupMode,
} from './viewHelpers';
import {
  FactionCardArt,
  HqCardArt,
  KingdomCardArt,
  TacticTileArt,
} from './components/OkcCardArt';
import { CardInspectModal, CompendiumModal, HandPileModal } from './components/OkcModals';
import { OkcSetup } from './components/OkcSetup';
import { OkcRoadAndCouncils } from './components/OkcRoadAndCouncils';
import { OkcMapPanel } from './components/OkcMapPanel';
import { OkcFactionMat } from './components/OkcFactionMat';
import { OkcHandDock } from './components/OkcHandDock';

export { FactionCardArt, HqCardArt, KingdomCardArt, TacticTileArt };

export const OldKingsCrownApp: React.FC<GameAppProps> = ({
  onBackHome,
  initialRoomCode = null,
}) => {
  // ---- ALL HOOKS STRICTLY ABOVE ANY EARLY RETURN ----
  const [setupMode, setSetupMode] = useState<SetupMode>(
    initialRoomCode ? 'lan' : 'ai',
  );
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(3);
  const [maxRounds, setMaxRounds] = useState<4 | 5 | 6>(5);
  const [wildKingdomCount, setWildKingdomCount] = useState<0 | 5 | 10 | 15>(0);
  const [seedInput, setSeedInput] = useState<string>('');
  const [joinCodeInput, setJoinCodeInput] = useState<string>(
    initialRoomCode ?? '',
  );
  const [playerNameInput, setPlayerNameInput] = useState<string>('Sovereign');
  const [seats, setSeats] = useState<SeatDraft[]>([
    { name: 'You', faction: 'nobility', isAi: false, aiDifficulty: 'normal' },
    {
      name: 'Uprising AI',
      faction: 'uprising',
      isAi: true,
      aiDifficulty: 'veteran',
    },
    { name: 'Clans AI', faction: 'clans', isAi: true, aiDifficulty: 'normal' },
    {
      name: 'Gathering AI',
      faction: 'gathering',
      isAi: true,
      aiDifficulty: 'veteran',
    },
  ]);

  const [gameState, setGameState] = useState<OkcState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [viewedPlayerId, setViewedPlayerId] = useState<string>('p1');
  const [inspectTarget, setInspectTarget] = useState<InspectTarget | null>(null);
  const [showCatalogModal, setShowCatalogModal] = useState<boolean>(false);
  const [catalogTab, setCatalogTab] = useState<
    'rules' | 'factions' | 'kingdom' | 'wild'
  >('rules');
  const [privacyShieldDismissedFor, setPrivacyShieldDismissedFor] = useState<
    string | null
  >(null);

  // Phone layout: one table zone at a time above the docked hand
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('map');
  const tableRef = useRef<HTMLDivElement | null>(null);

  // Interactive step draft states
  const [selectedHandCardUid, setSelectedHandCardUid] = useState<string | null>(
    null,
  );
  const [hoveredHandCardUid, setHoveredHandCardUid] = useState<string | null>(
    null,
  );
  const [pileModalTab, setPileModalTab] = useState<
    'deck' | 'discard' | 'lost' | null
  >(null);
  const [regionDraft, setRegionDraft] = useState<
    Partial<Record<RegionId, string>>
  >({});
  const [clashOrderDraft, setClashOrderDraft] = useState<RegionId[]>([]);
  const [roadTargetRegion, setRoadTargetRegion] =
    useState<RegionId>('highlands');
  const [roadTargetLocation, setRoadTargetLocation] =
    useState<LocationId>('battlefield');
  const [governCouncil, setGovernCouncil] = useState<CouncilId>('oaths');
  const [flankDestRegion, setFlankDestRegion] = useState<RegionId>('plateau');
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('old-kings-crown');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [showChronicleDrawer, setShowChronicleDrawer] = useState(false);
  const [clashEvent, setClashEvent] = useState<OkcClashEvent | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  const clashSeqRef = useRef(0);
  const prevOkcRef = useRef<OkcState | null>(null);
  const okcHotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});

  const lan = useLanRoom<OkcState>({
    gameType: 'old-kings-crown',
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setGameState,
    onStateSync: (synced) => {
      if (synced) setGameState(synced);
    },
  });
  useSeedForOneGame(gameState, lan.roomId, setSeedInput);

  const dispatchAction = useCallback(
    (action: OkcAction) => {
      if (lan.roomId && lan.phase === 'playing') {
        lan.mutateShared((prev) => applyOkcAction(prev, action));
      } else {
        setGameState((prev) => (prev ? applyOkcAction(prev, action) : null));
      }
    },
    [lan],
  );

  // Determine which human player is currently acting locally
  const currentHumanPerspective = useMemo<OkcPlayerState | null>(() => {
    if (!gameState) return null;
    if (lan.roomId && lan.controlledPlayerId) {
      return (
        gameState.players.find((p) => p.id === lan.controlledPlayerId) ??
        gameState.players[0]
      );
    }
    const humans = gameState.players.filter((p) => !p.isAi);
    if (humans.length === 0) return gameState.players[0];
    if (humans.length === 1) return humans[0];

    // Multi-human Local Pass-and-Play!
    if (gameState.phase === 'spring_bids') {
      return (
        humans.find((h) => !h.bidCard && !h.bidResolved) ?? humans[0]
      );
    }
    if (gameState.phase === 'spring_region_cards') {
      return (
        humans.find(
          (h) =>
            !h.passedStep &&
            !REGION_IDS.some((r) =>
              gameState.regionCards[r].some(
                (rc) => rc.ownerId === h.id && !rc.revealed,
              ),
            ),
        ) ?? humans[0]
      );
    }
    const activeP = gameState.players.find(
      (p) => p.id === gameState.activePlayerId,
    );
    if (activeP && !activeP.isAi) return activeP;
    return humans[0];
  }, [gameState, lan.roomId, lan.controlledPlayerId]);

  // Keep viewedPlayerId synced to currentHumanPerspective when a new match starts
  useEffect(() => {
    if (currentHumanPerspective) {
      setViewedPlayerId(currentHumanPerspective.id);
    }
  }, [currentHumanPerspective?.id]);

  // Reset per-step UI selections on phase/player change
  useEffect(() => {
    setSelectedHandCardUid(null);
    setHoveredHandCardUid(null);
    setRegionDraft({});
    setClashOrderDraft([]);
  }, [gameState?.phase, gameState?.activePlayerId, currentHumanPerspective?.id]);

  // Phone: each tab opens at its top, and the Map follows the Region being resolved
  const phoneClashIndex =
    gameState?.phase === 'summer_clash_day' ? gameState.currentClashIndex : -1;
  useEffect(() => {
    const table = tableRef.current;
    if (!isPhone || !table) return;
    const clash =
      phoneTab === 'map'
        ? table.querySelector<HTMLElement>('.okc-region-box.active-clash')
        : null;
    table.scrollTop = clash
      ? table.scrollTop +
        clash.getBoundingClientRect().top -
        table.getBoundingClientRect().top -
        6
      : 0;
  }, [isPhone, phoneTab, phoneClashIndex]);

  // Staged tabletop setup waves: Realm Map -> Sites & Great Road -> Faction HQs -> Opening Hand
  const setupAnim = useSetupChoreography({
    matchKey: gameState ? `${gameState.seed}-${setupRunSeq}` : null,
    waves: OKC_SETUP_WAVES,
    enabled: Boolean(
      gameState && gameState.round === 1 && gameState.phase !== 'game_over',
    ),
    settleDurationMs: 560,
  });

  // Escape / Space skips staged setup choreography (unless typing in a form field)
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

  // Detect Summer Clash resolution for Kingdom Clash Cutscene Pop-up
  useEffect(() => {
    const prev = prevOkcRef.current;
    prevOkcRef.current = gameState;
    if (!gameState) {
      setClashEvent(null);
      setClashPeek(false);
      return;
    }
    if (!cutscenesEnabled || !prev) return;
    const enteredReward =
      prev.phase !== 'summer_claim_reward' && gameState.phase === 'summer_claim_reward';
    const regionId =
      enteredReward && gameState.clashOrder
        ? gameState.clashOrder[gameState.currentClashIndex] ?? null
        : null;
    if (enteredReward && regionId) {
      const regName = REGIONS.find((r) => r.id === regionId)?.name ?? regionId;
      const recordedStrengths =
        gameState.lastClashSummary?.region === regionId
          ? gameState.lastClashSummary.strengthByPlayer
          : null;
      const ranked = [...gameState.players]
        .map((p) => ({
          player: p,
          str:
            recordedStrengths?.[p.id] ??
            computeClashStrength(gameState, regionId, p.id),
        }))
        .sort((a, b) => b.str - a.str);
      const winnerId =
        gameState.lastClashSummary?.region === regionId
          ? gameState.lastClashSummary.winnerId
          : gameState.activePlayerId;
      const winnerEntry =
        ranked.find((r) => r.player.id === winnerId) ?? ranked[0];
      const runnerEntry =
        ranked.find((r) => r.player.id !== winnerEntry.player.id) ?? winnerEntry;
      if (winnerEntry) {
        const wName = winnerEntry.player.name;
        const winVerb = wName === 'You' ? 'win' : 'wins';
        clashSeqRef.current += 1;
        setClashEvent({
          id: clashSeqRef.current,
          regionId,
          regionName: regName,
          winnerId: winnerEntry.player.id,
          winnerName: wName,
          winnerFaction: winnerEntry.player.faction,
          winnerStrength: winnerEntry.str,
          runnerName: runnerEntry.player.name,
          runnerFaction: runnerEntry.player.faction,
          runnerStrength: runnerEntry.str,
          summary: `${wName} (${FACTIONS[winnerEntry.player.faction].name}) ${winVerb} the Summer Clash in ${regName} (${winnerEntry.str} vs ${runnerEntry.str} Strength)!`,
        });
        setClashPeek(false);
      }
    }
  }, [gameState, cutscenesEnabled]);

  useEffect(() => {
    if (!cutscenesEnabled) {
      setClashEvent(null);
      setClashPeek(false);
    }
  }, [cutscenesEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => okcHotkeyRef.current(e);
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  // Automated AI Turn Loop (runs on host in LAN, or locally offline; pauses during setup waves & clash cutscene)
  useEffect(() => {
    if (!gameState || gameState.phase === 'game_over' || setupAnim.isAnimating || clashEvent) {
      return;
    }
    if (
      lan.roomId &&
      lan.lobby &&
      lan.lobby.hostClientId !== lan.clientId
    ) {
      return;
    }
    const aiAct = chooseAiAction(gameState);
    if (!aiAct) return;
    const timer = window.setTimeout(() => {
      dispatchAction(aiAct);
    }, 360);
    return () => window.clearTimeout(timer);
  }, [
    gameState,
    dispatchAction,
    lan.roomId,
    lan.lobby,
    lan.clientId,
    setupAnim.isAnimating,
    clashEvent,
  ]);

  const startLocalOrAiMatch = useCallback(() => {
    const activeSeats = seats.slice(0, playerCount).map((s, idx) => ({
      id: `p${idx + 1}`,
      name:
        setupMode === 'local'
          ? s.name.replace(/ AI$/, '') || `Player ${idx + 1}`
          : s.name,
      faction: s.faction,
      isAi: setupMode === 'local' ? false : idx === 0 ? false : s.isAi,
      aiDifficulty: s.aiDifficulty,
    }));
    const next = createOkcGame({
      players: activeSeats,
      maxRounds,
      wildKingdomCount,
      seed: resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    setPrivacyShieldDismissedFor(null);
    setGameState(next);
  }, [seats, playerCount, setupMode, maxRounds, wildKingdomCount, seedInput]);

  const startLanMatchFromLobby = useCallback(() => {
    if (!lan.lobby) return;
    const members = lan.lobby.members.slice(0, 4);
    const usedFactions = new Set<FactionId>();
    const seatConfigs = members.map((m, i) => {
      const wanted = (m.meta?.faction as FactionId) ?? FACTION_LIST[i % 4];
      const fac = usedFactions.has(wanted)
        ? FACTION_LIST.find((f) => !usedFactions.has(f))!
        : wanted;
      usedFactions.add(fac);
      return {
        id: `p${i + 1}`,
        name: m.name || `Player ${i + 1}`,
        faction: fac,
        isAi: false,
      };
    });
    // Pad to at least 2 players with AI if solo host starts
    while (seatConfigs.length < 2) {
      const fac = FACTION_LIST.find((f) => !usedFactions.has(f))!;
      usedFactions.add(fac);
      seatConfigs.push({
        id: `p${seatConfigs.length + 1}`,
        name: `${FACTIONS[fac].shortName} AI`,
        faction: fac,
        isAi: true,
      });
    }
    const seatOwnersMap: Record<string, string> = {};
    members.forEach((m, i) => {
      seatOwnersMap[`p${i + 1}`] = m.clientId;
    });

    const created = createOkcGame({
      players: seatConfigs,
      maxRounds,
      wildKingdomCount,
      seed: resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    lan.startGame(created, seatOwnersMap);
  }, [lan, maxRounds, wildKingdomCount, seedInput]);

  const updateSeatFaction = (idx: number, nextFac: FactionId) => {
    setSeats((prev) => {
      const clone = prev.map((x) => ({ ...x }));
      const conflictIdx = clone.findIndex(
        (s, i) => i !== idx && s.faction === nextFac,
      );
      if (conflictIdx >= 0) {
        clone[conflictIdx].faction = clone[idx].faction;
      }
      clone[idx].faction = nextFac;
      if (clone[idx].isAi) {
        clone[idx].name = `${FACTIONS[nextFac].shortName} AI`;
      }
      return clone;
    });
  };

  // ---- CONDITIONAL SETUP / LOBBY SCREEN ----
  if (!gameState) {
    return (
      <OkcSetup
        onBackHome={onBackHome}
        setupMode={setupMode}
        setSetupMode={setSetupMode}
        playerCount={playerCount}
        setPlayerCount={setPlayerCount}
        maxRounds={maxRounds}
        setMaxRounds={setMaxRounds}
        wildKingdomCount={wildKingdomCount}
        setWildKingdomCount={setWildKingdomCount}
        seedInput={seedInput}
        setSeedInput={setSeedInput}
        joinCodeInput={joinCodeInput}
        setJoinCodeInput={setJoinCodeInput}
        playerNameInput={playerNameInput}
        setPlayerNameInput={setPlayerNameInput}
        seats={seats}
        setSeats={setSeats}
        updateSeatFaction={updateSeatFaction}
        lan={lan}
        startLanMatchFromLobby={startLanMatchFromLobby}
        startLocalOrAiMatch={startLocalOrAiMatch}
        showCatalogModal={showCatalogModal}
        setShowCatalogModal={setShowCatalogModal}
        catalogTab={catalogTab}
        setCatalogTab={setCatalogTab}
        inspectTarget={inspectTarget}
        setInspectTarget={setInspectTarget}
      />
    );
  }

  // ---- LIVE GAME TABLE ----
  const me = currentHumanPerspective ?? gameState.players[0];
  const viewedPlayer =
    gameState.players.find((p) => p.id === viewedPlayerId) ?? me;
  const humanCount = gameState.players.filter((p) => !p.isAi).length;
  const needsPassPlayCurtain =
    !lan.roomId &&
    humanCount > 1 &&
    (gameState.phase === 'spring_bids' ||
      gameState.phase === 'spring_region_cards') &&
    privacyShieldDismissedFor !== `${gameState.phase}_${me.id}_${gameState.round}`;

  const curClashRegion: RegionId | null =
    gameState.clashOrder &&
    (gameState.phase === 'summer_clash_day' ||
      gameState.phase === 'summer_clash_tiebreak' ||
      gameState.phase === 'summer_claim_reward')
      ? gameState.clashOrder[gameState.currentClashIndex] ?? null
      : null;

  const isMyTurn =
    !setupAnim.isAnimating &&
    ((gameState.phase === 'spring_bids' && !me.bidCard && !me.bidResolved) ||
      (gameState.phase === 'spring_region_cards' &&
        !me.passedStep &&
        !REGION_IDS.some((r) =>
          gameState.regionCards[r].some(
            (rc) => rc.ownerId === me.id && !rc.revealed,
          ),
        )) ||
      (gameState.phase !== 'spring_bids' &&
        gameState.phase !== 'spring_region_cards' &&
        gameState.activePlayerId === me.id));

  const handleQuickAssignRegions = () => {
    const sorted = [...me.hand].sort(
      (a, b) => getEffectiveCardDef(b).strength - getEffectiveCardDef(a).strength,
    );
    const next: Partial<Record<RegionId, string>> = {};
    REGION_IDS.forEach((rid, i) => {
      if (sorted[i]) next[rid] = sorted[i].uid;
    });
    setRegionDraft(next);
  };

  // ---- PHONE-ONLY TEXT: short prompt + dots on the tabs that hold a legal action ----
  const selectedCard = me.hand.find((c) => c.uid === selectedHandCardUid);
  const clashRegionName =
    REGIONS.find((r) => r.id === curClashRegion)?.name ?? 'the Region';
  const myDayCommands =
    gameState.phase === 'summer_clash_day' && curClashRegion
      ? gameState.regionCards[curClashRegion]
          .filter((rc) => rc.ownerId === me.id && rc.revealed)
          .flatMap((rc) =>
            getCardCommands(gameState, me, rc.card, curClashRegion).filter(
              (c) => !(rc.card.usedCommandsThisRound ?? []).includes(c),
            ),
          )
      : [];
  const canAmbushNow = myDayCommands.includes('ambush') && me.hand.length > 0;
  const canFlankNow =
    myDayCommands.includes('flank') && gameState.currentClashIndex < 2;
  const phonePrompt = (() => {
    if (gameState.phase === 'game_over') {
      const winner = gameState.players.find((p) => p.id === gameState.winnerId);
      return winner?.name === 'You'
        ? 'You claim the Old King’s Crown!'
        : `${winner?.name ?? 'Champion'} claims the Old King’s Crown!`;
    }
    if (!isMyTurn) {
      return gameState.log[gameState.log.length - 1]?.text ?? 'Waiting…';
    }
    switch (gameState.phase) {
      case 'spring_bids':
        return selectedCard
          ? `Bid ${getEffectiveCardDef(selectedCard).title}? Tap Lock Secret Bid.`
          : 'Tap 1 Hand card to bid for the Great Road (Road tab).';
      case 'spring_resolve_bids':
        return 'Road tab: acquire or steal a Kingdom Card, or return your Bid to Hand.';
      case 'spring_heralds':
        return 'Map tab: tap a Location to place your Herald.';
      case 'spring_region_cards':
        return selectedCard
          ? `Map tab: tap a Region for ${getEffectiveCardDef(selectedCard).title}.`
          : 'Tap a Hand card, then a Region on the Map. Fill all 3 Regions.';
      case 'spring_actions':
        return 'Add Supporters on the Map (+1 Strength each) or use Spring cards (Realm tab).';
      case 'summer_clash_order':
        return 'Map tab: tap the 3 Regions in Clash order, I → II → III.';
      case 'summer_clash_day':
        if (canAmbushNow) {
          return `${clashRegionName}: select the Hand card to play, then tap Ambush on your Map card. Or Pass.`;
        }
        if (canFlankNow) {
          return `${clashRegionName}: set the Flank target below, then tap Flank on your Map card. Or Pass.`;
        }
        return myDayCommands.includes('retreat')
          ? `${clashRegionName}: tap Retreat on your Map card, or Pass.`
          : `${clashRegionName}: no Day Command on your cards here. Tap Pass Day Step.`;
      case 'summer_clash_tiebreak':
        return 'Tiebreaker! Tap 1 Hand card to commit, or Pass.';
      case 'summer_claim_reward':
        return curClashRegion === 'highlands'
          ? `You won ${clashRegionName}! Select a Hand card to Govern or Journey (optional), then tap a Location.`
          : `You won ${clashRegionName}! Tap one of its Locations to claim its reward.`;
      case 'autumn_actions':
        return selectedCard && !me.governedThisRound
          ? `Govern with ${getEffectiveCardDef(selectedCard).title} on the Councils tab${me.journeyedThisRound ? '.' : ', or Journey for Lore.'}`
          : me.governedThisRound && me.journeyedThisRound
            ? 'Govern and Journey done. Spend Lore on the Realm tab, or End Autumn Turn.'
            : me.governedThisRound
              ? 'Tap a card to Journey for Lore. Spend Lore on the Realm tab.'
              : me.journeyedThisRound
                ? 'Tap a card to Govern a Council. Spend Lore on the Realm tab.'
                : 'Tap a card to Govern or Journey. Spend Lore on the Realm tab.';
    }
  })();

  const phoneSeason =
    gameState.phase === 'spring_actions'
      ? 'spring'
      : gameState.phase === 'summer_clash_day'
        ? 'day'
        : gameState.phase === 'autumn_actions'
          ? 'autumn'
          : null;
  const realmHasAction =
    phoneSeason !== null &&
    (me.tactics.some(
      (t) =>
        !t.exhausted &&
        !t.burned &&
        t.defId !== 'tac_royal_seal' &&
        TACTICS[t.defId].season === phoneSeason,
    ) ||
      me.occupiedKingdom.some(
        (k) =>
          !k.usedThisRound &&
          ALL_KINGDOM_CARDS[k.kingdomDefId]?.season === phoneSeason,
      ) ||
      me.hqs.some(
        (h) => !h.usedThisRound && HQ_CARDS[h.defId].season === phoneSeason,
      ) ||
      (phoneSeason === 'autumn' &&
        (me.siteOfPowerCards.some(
          (id) => me.lore >= (FACTION_CARDS[id].loreCost ?? 99),
        ) ||
          me.siteOfPowerHqs.some((id) => me.lore >= HQ_CARDS[id].loreCost))));
  const phoneTabs: { id: PhoneTab; label: string; hot: boolean }[] = [
    {
      id: 'map',
      label: 'Map',
      hot:
        isMyTurn &&
        [
          'spring_heralds',
          'spring_region_cards',
          'spring_actions',
          'summer_clash_order',
          'summer_clash_day',
          'summer_claim_reward',
        ].includes(gameState.phase),
    },
    {
      id: 'road',
      label: 'Road',
      hot: isMyTurn && gameState.phase === 'spring_resolve_bids',
    },
    {
      id: 'councils',
      label: 'Councils',
      hot:
        isMyTurn &&
        gameState.phase === 'autumn_actions' &&
        ((!me.governedThisRound &&
          me.hand.some((c) => getCardVotes(gameState, me, c) > 0)) ||
          (!me.usedCouncilSecrets &&
            getCouncilVotes(gameState, 'secrets', me.id) > 0) ||
          (!me.usedCouncilOaths &&
            getCouncilVotes(gameState, 'oaths', me.id) > 0)),
    },
    { id: 'realm', label: 'Realm', hot: isMyTurn && realmHasAction },
    { id: 'log', label: 'Log', hot: false },
  ];
  const regionTappable =
    isMyTurn &&
    ((gameState.phase === 'spring_region_cards' && Boolean(selectedCard)) ||
      gameState.phase === 'summer_clash_order');

  return (
    <div className="okc-root okc-match" data-ptab={phoneTab}>
      <SetupStageToast setup={setupAnim} />

      {/* Top Bar */}
      <div className="okc-topbar">
        <div className="okc-brand">
          <Crown size={18} color="#f6cd68" />
          <span className="okc-title">Old King’s Crown</span>
          <span className="okc-phase-pill">
            Year {gameState.round}/{gameState.maxRounds} •{' '}
            {phaseLabel(gameState)}
          </span>
        </div>

        {/* Order Track & Scoreboard */}
        <div className={`okc-scoreboard ${setupAnim.waveClass('factions', 'slide')}`}>
          {gameState.orderTrack.map((pid, orderIdx) => {
            const p = gameState.players.find((x) => x.id === pid)!;
            const fInfo = FACTIONS[p.faction];
            const isActive = gameState.activePlayerId === p.id;
            return (
              <div
                key={p.id}
                className={`okc-score-chip ${isActive ? 'active' : ''} ${setupAnim.waveClass('factions', 'drop')}`}
                style={{
                  borderColor: fInfo.color,
                  ...setupAnim.itemStyle('factions', orderIdx, 70),
                }}
                onClick={() => {
                  setViewedPlayerId(p.id);
                  if (isPhone) setPhoneTab('realm');
                }}
                title={`Click to inspect ${possessiveName(p.name)} Player Board & Site of Power`}
              >
                <span
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: '50%',
                    background: fInfo.color,
                    color: '#fff',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {orderIdx + 1}
                </span>
                <strong className="okc-chip-name" style={{ color: fInfo.accent }}>{p.name}</strong>
                <span title="Influence (Victory Points)" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <img src={OKC_CUTOUT_ASSETS.tokens.influence} alt="Influence" className="okc-token-icon" />
                  <b>{p.influence}</b>
                </span>
                <span title="Lore (Site of Power Currency)" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <img src={OKC_CUTOUT_ASSETS.tokens.lore} alt="Lore" className="okc-token-icon" />
                  <b>{p.lore}</b>
                </span>
                <span className="okc-chip-hand" title="Hand / Max Hand Size" style={{ opacity: 0.8 }}>
                  🃏 {p.hand.length}/{p.handSize}
                </span>
                {gameState.favourHolderId === p.id && (
                  <span
                    title={`Holds Kingdom’s Favour (${gameState.favourUses} uses left)`}
                    style={{ color: '#fde047', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 3 }}
                  >
                    <img src={OKC_CUTOUT_ASSETS.tokens.kingdomsFavour} alt="Kingdom's Favour" className="okc-token-icon" />
                    {gameState.favourUses}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="okc-topbar-actions">
          <button
            className="okc-btn okc-rules-btn"
            style={{ padding: '4px 9px', fontSize: '0.74rem', whiteSpace: 'nowrap' }}
            onClick={() => {
              setCatalogTab('rules');
              setShowCatalogModal(true);
            }}
          >
            <BookOpen size={13} /> Rules
          </button>
          <GameMenu
            theme="temple"
            seed={gameState.seed}
            lan={
              lan.roomId
                ? {
                    roomId: lan.roomId,
                    connected: lan.connected,
                    clientsCount: lan.clientsCount,
                  }
                : null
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
              {
                id: 'chronicle',
                label: 'Royal Chronicle',
                icon: <ScrollText size={15} />,
                badge: isTouch ? undefined : 'L',
                onClick: () => setShowChronicleDrawer((v) => !v),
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
                id: 'catalog',
                label: 'Rules & Card Compendium',
                icon: <BookOpen size={15} />,
                badge: isTouch ? undefined : 'G',
                onClick: () => {
                  setCatalogTab('rules');
                  setShowCatalogModal(true);
                },
              },
            ]}
            onNewGame={() => {
              if (lan.roomId) lan.leaveRoom();
              setGameState(null);
            }}
            onBackHome={onBackHome}
          />
        </div>
      </div>

      {/* Pass-and-Play Secret Curtain */}
      {needsPassPlayCurtain && (
        <div className="okc-modal-backdrop">
          <div className="okc-modal-box" style={{ maxWidth: 460, textAlign: 'center' }}>
            <Eye size={34} color="#fbbf24" style={{ marginBottom: 8 }} />
            <h2 style={{ margin: '0 0 8px' }}>Pass Device to {me.name}</h2>
            <p style={{ color: '#cbd5e1', fontSize: '0.9rem', marginBottom: 16 }}>
              {FACTIONS[me.faction].name} — secret{' '}
              {gameState.phase === 'spring_bids'
                ? 'Spring Bid selection'
                : 'Spring Region Card deployment'}
              .
            </p>
            <button
              className="okc-btn okc-btn-gold"
              onClick={() =>
                setPrivacyShieldDismissedFor(
                  `${gameState.phase}_${me.id}_${gameState.round}`,
                )
              }
            >
              Reveal {possessiveName(me.name)} Hand
            </button>
          </div>
        </div>
      )}

      {/* Contextual Step Action Banner */}
      <div className="okc-action-bar">
        <div className={`okc-prompt ${isMyTurn || gameState.phase === 'game_over' ? 'is-mine' : ''}`}>
          <div className="okc-prompt-kicker" style={{ fontSize: '0.75rem', color: '#f6cd68', fontWeight: 800 }}>
            {isPhone && `Year ${gameState.round}/${gameState.maxRounds} · ${isMyTurn ? phaseLabel(gameState).replace(' • ', ' · ') : ''}`}
            {isPhone && isMyTurn ? null : gameState.phase === 'game_over'
              ? 'SUCCESSION COMPLETE'
              : isMyTurn
                ? `YOUR ACTION — ${me.name} (${FACTIONS[me.faction].name})`
                : `WAITING ON ${gameState.players.find((p) => p.id === gameState.activePlayerId)?.name ?? 'OPPONENTS'}`}
          </div>
          {isPhone && <div className="okc-prompt-text">{phonePrompt}</div>}
          {!isPhone && (
          <div style={{ fontSize: '0.88rem', color: '#f3ede0', marginTop: 2 }}>
            {gameState.phase === 'spring_bids' &&
              'Select 1 Faction Card from your Hand below and click Lock Secret Bid.'}
            {gameState.phase === 'spring_resolve_bids' &&
              'Acquire a Kingdom Card on the Great Road, Steal an opponent’s Occupied card (if higher Strength), or Return your Bid to Hand.'}
            {gameState.phase === 'spring_heralds' &&
              'Click any of the 6 Locations on the Kingdom Board to place your Herald.'}
            {gameState.phase === 'spring_region_cards' &&
              'Assign 1 Hand card to Highlands, Plateau, and Lowlands (click a Hand card, then click a Region — or use Auto-Assign).'}
            {gameState.phase === 'spring_actions' &&
              'Deploy Supporters (+1 Str each) onto Regions, trigger Spring Tactics / Kingdom’s Favour / Kingdom Cards, then click End Spring Turn.'}
            {gameState.phase === 'summer_clash_order' &&
              'Click the 3 Regions in the sequence I → II → III you want Summer Clashes resolved.'}
            {gameState.phase === 'summer_clash_day' &&
              `Clash in ${curClashRegion ? REGIONS.find((r) => r.id === curClashRegion)?.name : ''}: trigger Day Commands (Ambush, Retreat, Flank) or Tactics, or Pass to Night & Tally.`}
            {gameState.phase === 'summer_clash_tiebreak' &&
              'Tiebreaker! Select 1 Hand card to commit to the Clash or Pass.'}
            {gameState.phase === 'summer_claim_reward' &&
              (() => {
                const regName = curClashRegion
                  ? REGIONS.find((r) => r.id === curClashRegion)?.name ?? ''
                  : '';
                if (isMyTurn) {
                  return `You won the Clash! Click either Location in ${regName} to claim Herald & Location Rewards.`;
                }
                const victorName =
                  gameState.players.find((p) => p.id === gameState.activePlayerId)
                    ?.name ?? 'Victor';
                return `${victorName} won the Clash in ${regName} and is claiming a Location reward…`;
              })()}
            {gameState.phase === 'autumn_actions' &&
              'Perform in any order: Govern (1 card → Council), Journey (1 card → Lore), Buy Site of Power cards, Rally/Deploy, then End Autumn Turn.'}
            {gameState.phase === 'game_over' &&
              (() => {
                const winnerName =
                  gameState.players.find((p) => p.id === gameState.winnerId)
                    ?.name ?? 'Champion';
                return `${winnerName === 'You' ? 'You claim' : `${winnerName} claims`} the Old King’s Crown!`;
              })()}
          </div>
          )}
        </div>

        <div className="okc-actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {gameState.phase === 'spring_bids' && isMyTurn && (
            <button
              className="okc-btn okc-btn-gold"
              disabled={!selectedHandCardUid}
              onClick={() => {
                if (selectedHandCardUid) {
                  dispatchAction({
                    type: 'SUBMIT_BID',
                    playerId: me.id,
                    cardUid: selectedHandCardUid,
                  });
                }
              }}
            >
              <CheckCircle2 size={15} /> Lock Secret Bid
            </button>
          )}

          {gameState.phase === 'spring_resolve_bids' && (
            <>
              {me.tactics.some(
                (t) =>
                  t.defId === 'tac_royal_seal' && !t.exhausted && !t.burned,
              ) &&
                !gameState.royalSealTriggeredBy && (
                  <button
                    className="okc-btn"
                    onClick={() =>
                      dispatchAction({
                        type: 'ACTIVATE_ROYAL_SEAL',
                        playerId: me.id,
                      })
                    }
                  >
                    <Sparkles size={14} /> Use Royal Seal (Set Rivals to 0!)
                  </button>
                )}
              {isMyTurn && (
                <button
                  className="okc-btn"
                  onClick={() =>
                    dispatchAction({
                      type: 'RESOLVE_BID',
                      playerId: me.id,
                      choice: 'return_hand',
                    })
                  }
                >
                  Return Bid Card to Hand
                </button>
              )}
            </>
          )}

          {gameState.phase === 'spring_region_cards' && isMyTurn && (
            <>
              <button className="okc-btn" onClick={handleQuickAssignRegions}>
                Auto-Select Top 3
              </button>
              <button
                className="okc-btn okc-btn-gold"
                disabled={
                  Object.values(regionDraft).filter(Boolean).length <
                  Math.min(3, me.hand.length)
                }
                onClick={() =>
                  dispatchAction({
                    type: 'SUBMIT_REGION_CARDS',
                    playerId: me.id,
                    assignments: {
                      highlands: regionDraft.highlands ?? '',
                      plateau: regionDraft.plateau ?? '',
                      lowlands: regionDraft.lowlands ?? '',
                    },
                  })
                }
              >
                <CheckCircle2 size={15} /> Confirm 3 Region Cards
              </button>
            </>
          )}

          {gameState.phase === 'summer_clash_order' && isMyTurn && (
            <>
              <button
                className="okc-btn"
                onClick={() => setClashOrderDraft([])}
                disabled={clashOrderDraft.length === 0}
              >
                Clear ({clashOrderDraft.length}/3)
              </button>
              <button
                className="okc-btn okc-btn-gold"
                disabled={clashOrderDraft.length !== 3}
                onClick={() =>
                  dispatchAction({
                    type: 'SET_CLASH_ORDER',
                    playerId: me.id,
                    order: clashOrderDraft as [RegionId, RegionId, RegionId],
                  })
                }
              >
                Confirm Clash Order I–III
              </button>
            </>
          )}

          {gameState.phase === 'summer_clash_tiebreak' && isMyTurn && (
            <>
              <button
                className="okc-btn okc-btn-gold"
                disabled={!selectedHandCardUid}
                onClick={() =>
                  dispatchAction({
                    type: 'SUBMIT_TIEBREAK',
                    playerId: me.id,
                    cardUid: selectedHandCardUid,
                  })
                }
              >
                Play Selected Card
              </button>
              <button
                className="okc-btn"
                onClick={() =>
                  dispatchAction({
                    type: 'SUBMIT_TIEBREAK',
                    playerId: me.id,
                    cardUid: null,
                  })
                }
              >
                Pass Tiebreaker
              </button>
            </>
          )}

          {(gameState.phase === 'spring_actions' ||
            gameState.phase === 'summer_clash_day' ||
            gameState.phase === 'autumn_actions') &&
            isMyTurn && (
              <>
                {/* Kingdom's Favour quick button when legal */}
                {(() => {
                  const holdsFav = gameState.favourHolderId === me.id;
                  const hasSplendid = playerHasKingdom(me, 'kg_splendid_guard');
                  const maxUses = holdsFav
                    ? hasSplendid
                      ? 2
                      : 1
                    : hasSplendid
                      ? 1
                      : 0;
                  const favSeason = FACTIONS[me.faction].favourSeason;
                  const seasonMatch =
                    (favSeason === 'spring' &&
                      gameState.phase === 'spring_actions') ||
                    (favSeason === 'day' &&
                      gameState.phase === 'summer_clash_day') ||
                    (favSeason === 'autumn' &&
                      gameState.phase === 'autumn_actions');
                  if (!seasonMatch || me.usedFavourThisRound >= maxUses) {
                    return null;
                  }
                  return (
                    <>
                    {isTouch && (
                      <span className="okc-favour-note">
                        {FACTIONS[me.faction].favourText}
                      </span>
                    )}
                    <button
                      className="okc-btn"
                      onClick={() =>
                        dispatchAction({
                          type: 'USE_FAVOUR',
                          playerId: me.id,
                          option: 'influence',
                        })
                      }
                      title={FACTIONS[me.faction].favourText}
                    >
                      ⚜️ Use {FACTIONS[me.faction].favourTitle}
                    </button>
                    </>
                  );
                })()}

                <button
                  className="okc-btn okc-btn-gold"
                  onClick={() =>
                    dispatchAction({ type: 'PASS_STEP', playerId: me.id })
                  }
                >
                  {gameState.phase === 'spring_actions'
                    ? 'End Spring Turn →'
                    : gameState.phase === 'summer_clash_day'
                      ? 'Pass Day Step →'
                      : 'End Autumn Turn →'}
                </button>
              </>
            )}

          {gameState.phase === 'game_over' && (
            <button
              className="okc-btn okc-btn-gold"
              onClick={() => setGameState(null)}
            >
              Play New Succession War
            </button>
          )}
        </div>
      </div>

      {/* Main 3-Column Table */}
      {isPhone && (
        <div className="okc-ptabs" role="tablist" aria-label="Table zones">
          {phoneTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={phoneTab === t.id}
              className={`okc-ptab ${t.hot ? 'hot' : ''}`}
              onClick={() => setPhoneTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      <div className="okc-main-grid" ref={tableRef}>
        <OkcRoadAndCouncils
          gameState={gameState}
          me={me}
          isMyTurn={isMyTurn}
          isPhone={isPhone}
          isTouch={isTouch}
          setupAnim={setupAnim}
          roadTargetRegion={roadTargetRegion}
          setRoadTargetRegion={setRoadTargetRegion}
          roadTargetLocation={roadTargetLocation}
          setRoadTargetLocation={setRoadTargetLocation}
          selectedHandCardUid={selectedHandCardUid}
          setInspectTarget={setInspectTarget}
          dispatchAction={dispatchAction}
        />

        <OkcMapPanel
          gameState={gameState}
          me={me}
          isMyTurn={isMyTurn}
          isTouch={isTouch}
          setupAnim={setupAnim}
          curClashRegion={curClashRegion}
          regionTappable={regionTappable}
          clashOrderDraft={clashOrderDraft}
          setClashOrderDraft={setClashOrderDraft}
          regionDraft={regionDraft}
          setRegionDraft={setRegionDraft}
          selectedHandCardUid={selectedHandCardUid}
          flankDestRegion={flankDestRegion}
          governCouncil={governCouncil}
          setInspectTarget={setInspectTarget}
          dispatchAction={dispatchAction}
        />

        <OkcFactionMat
          gameState={gameState}
          me={me}
          viewedPlayer={viewedPlayer}
          setViewedPlayerId={setViewedPlayerId}
          isMyTurn={isMyTurn}
          isPhone={isPhone}
          setupAnim={setupAnim}
          selectedHandCardUid={selectedHandCardUid}
          setInspectTarget={setInspectTarget}
          dispatchAction={dispatchAction}
        />
      </div>

      {/* Bottom Tactile Fanned Hand Dock for Active Local Player */}
      {!needsPassPlayCurtain && (
        <OkcHandDock
          gameState={gameState}
          me={me}
          isMyTurn={isMyTurn}
          isPhone={isPhone}
          isTouch={isTouch}
          setupAnim={setupAnim}
          curClashRegion={curClashRegion}
          canFlankNow={canFlankNow}
          regionDraft={regionDraft}
          selectedHandCardUid={selectedHandCardUid}
          setSelectedHandCardUid={setSelectedHandCardUid}
          hoveredHandCardUid={hoveredHandCardUid}
          setHoveredHandCardUid={setHoveredHandCardUid}
          flankDestRegion={flankDestRegion}
          setFlankDestRegion={setFlankDestRegion}
          setPileModalTab={setPileModalTab}
          setInspectTarget={setInspectTarget}
          dispatchAction={dispatchAction}
        />
      )}

      {pileModalTab && (
        <HandPileModal
          player={me}
          tab={pileModalTab}
          setTab={setPileModalTab}
          onClose={() => setPileModalTab(null)}
          onInspect={setInspectTarget}
        />
      )}

      {(() => {
        okcHotkeyRef.current = (e: KeyboardEvent) => {
          if (isTypingInInput(e)) return;
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (setupAnim.isAnimating || clashEvent || showHotkeys) return;
          if (e.key === 'Escape') {
            if (inspectTarget) setInspectTarget(null);
            else if (showCatalogModal) setShowCatalogModal(false);
            else if (pileModalTab) setPileModalTab(null);
            else if (showChronicleDrawer) setShowChronicleDrawer(false);
            else if (selectedHandCardUid) setSelectedHandCardUid(null);
            return;
          }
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
          if (k === 'g') {
            e.preventDefault();
            setShowCatalogModal((v) => !v);
            return;
          }
          if (k === 'l') {
            e.preventDefault();
            setShowChronicleDrawer((v) => !v);
            return;
          }
          if (!showCatalogModal && !inspectTarget && !pileModalTab && /^[1-9]$/.test(k)) {
            const card = me.hand[Number(k) - 1];
            if (card) {
              e.preventDefault();
              setSelectedHandCardUid((cur) => (cur === card.uid ? null : card.uid));
            }
          }
        };
        return null;
      })()}

      {/* ROYAL CHRONICLE SLIDE-OUT DRAWER (L) */}
      {showChronicleDrawer && (
        <aside className="okc-log-drawer" aria-label="Royal Chronicle">
          <div className="okc-panel-header" style={{ marginBottom: 4 }}>
            <span className="okc-panel-title">
              <ScrollText size={14} style={{ verticalAlign: -2, marginRight: 5 }} />
              Royal Chronicle ({gameState.log.length})
            </span>
            <button
              type="button"
              className="okc-btn"
              style={{ padding: '3px 8px', fontSize: '0.72rem' }}
              onClick={() => setShowChronicleDrawer(false)}
              aria-label="Close Royal Chronicle"
            >
              <X size={13} /> Close
            </button>
          </div>
          <div className="okc-log-drawer-body">
            {[...gameState.log].reverse().map((entry, i) => (
              <div
                key={`${entry.id}-${i}`}
                style={{
                  color: entry.faction
                    ? FACTIONS[entry.faction].accent
                    : '#d5deec',
                  paddingBottom: 4,
                  borderBottom: '1px solid rgba(255,255,255,0.06)',
                }}
              >
                <span style={{ opacity: 0.6 }}>
                  [Y{entry.round} {entry.season}]
                </span>{' '}
                {entry.text}
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* KINGDOM CLASH CUTSCENE POP-UP */}
      {clashEvent && cutscenesEnabled && gameState.phase !== 'game_over' && (
        <CombatCutsceneModal
          kicker={`SUMMER CLASH · ${clashEvent.regionName.toUpperCase()}`}
          title={`${clashEvent.winnerName === 'You' ? 'You Claim' : `${clashEvent.winnerName} Claims`} ${clashEvent.regionName}!`}
          subtitle={clashEvent.summary}
          accentColor="#f59e0b"
          peekBoard={clashPeek}
          onTogglePeek={() => setClashPeek((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setClashEvent(null);
            setClashPeek(false);
          }}
          leftSide={{
            roleLabel: 'CLASH VICTOR',
            name: clashEvent.winnerName,
            sublabel: FACTIONS[clashEvent.winnerFaction].name,
            accentColor: FACTIONS[clashEvent.winnerFaction].color,
            imageUrl: OKC_CUTOUT_ASSETS.tokens.herald,
            imageFit: 'contain',
            badgeText: `${clashEvent.winnerStrength} STR`,
            stamp: { text: 'VICTORIOUS', tone: 'victory' },
          }}
          rightSide={{
            roleLabel: 'RIVAL CLAIMANT',
            name: clashEvent.runnerName,
            sublabel: FACTIONS[clashEvent.runnerFaction].name,
            accentColor: FACTIONS[clashEvent.runnerFaction].color,
            imageUrl: OKC_CUTOUT_ASSETS.tokens.influence,
            imageFit: 'contain',
            badgeText: `${clashEvent.runnerStrength} STR`,
            stamp: { text: 'DEFEATED', tone: 'destroyed' },
          }}
          centerBadge={{
            primary: `${clashEvent.winnerStrength} vs ${clashEvent.runnerStrength}`,
            secondary: clashEvent.regionName,
            tone: 'gold',
          }}
        />
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="The Old King's Crown — Keyboard Hotkeys"
          subtitle="Select Hand cards, open the Compendium, and control Kingdom Clash Cutscenes."
          accentColor="#f59e0b"
          shortcuts={OKC_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {showCatalogModal && (
        <CompendiumModal
          tab={catalogTab}
          setTab={setCatalogTab}
          onClose={() => setShowCatalogModal(false)}
          onInspect={setInspectTarget}
        />
      )}
      {inspectTarget && (
        <CardInspectModal
          target={inspectTarget}
          onClose={() => setInspectTarget(null)}
        />
      )}
    </div>
  );
};
