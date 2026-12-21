import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  Compass,
  Crown,
  Eye,
  Flame,
  Gavel,
  Keyboard,
  MapPin,
  Play,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Users,
  Wifi,
  X,
  ZoomIn,
} from 'lucide-react';
import { CardHandFan } from '../../hub/CardHandFan';
import {
  CombatCutsceneModal,
  HotkeysGuideModal,
  type HotkeySpec,
} from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { generateNumericRoomCode } from '../../hub/lanNetwork';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { SeedInputRow } from '../../hub/SeedControls';
import { resolveGameSeed } from '../../hub/random';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import type { GameAppProps } from '../../hub/types';
import { useLanRoom } from '../../hub/useLanRoom';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import { chooseAiAction } from './ai';
import {
  ALL_KINGDOM_CARDS,
  ASSET_BASE,
  BASE_KINGDOM_CARDS,
  COUNCIL_INFO,
  FACTION_CARDS,
  FACTION_LIST,
  FACTIONS,
  HQ_CARDS,
  LOCATIONS,
  REGION_IDS,
  REGIONS,
  TACTICS,
  WILD_KINGDOM_CARDS,
} from './data';
import {
  applyOkcAction,
  canStealKingdomSlot,
  computeClashStrength,
  createOkcGame,
  getBidStrength,
  getCardCommands,
  getCardLore,
  getCardTraits,
  getCardVotes,
  getCouncilVotes,
  getEffectiveCardDef,
  getOccupyingStrength,
  playerHasKingdom,
} from './engine';
import { OKC_CUTOUT_ASSETS } from './okcCutoutAssets';
import './oldKingsCrown.css';
import type {
  CardInstance,
  CouncilId,
  FactionId,
  LocationId,
  OkcAction,
  OkcPlayerState,
  OkcState,
  RegionId,
} from './types';

type SetupMode = 'ai' | 'local' | 'lan';

interface SeatDraft {
  name: string;
  faction: FactionId;
  isAi: boolean;
  aiDifficulty: 'normal' | 'veteran';
}

/** Phone-only table tabs: each shows one zone of the desktop three-column table. */
type PhoneTab = 'map' | 'road' | 'councils' | 'realm' | 'log';

type InspectTarget =
  | { kind: 'faction'; defId: string }
  | { kind: 'hq'; defId: string }
  | { kind: 'tactic'; defId: string }
  | { kind: 'kingdom'; defId: string };

export const FactionCardArt: React.FC<{
  faction: FactionId;
  sheetIndex: number;
  width?: number;
  fluid?: boolean;
  faceDown?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
}> = ({
  faction,
  sheetIndex,
  width = 104,
  fluid = false,
  faceDown = false,
  onClick,
  title,
}) => {
  const idx = faceDown ? 19 : sheetIndex;
  const col = idx % 5;
  const row = Math.floor(idx / 5);
  const height = Math.round(width * 1.69);
  return (
    <div
      className="okc-faction-sprite"
      onClick={onClick}
      title={title}
      style={{
        ...(fluid ? { width: '100%', aspectRatio: '100 / 169' } : { width, height }),
        backgroundImage: `url('${FACTIONS[faction].cardSheet}')`,
        backgroundPosition: `${(col / 4) * 100}% ${(row / 3) * 100}%`,
        cursor: onClick ? 'pointer' : 'default',
      }}
    />
  );
};

export const HqCardArt: React.FC<{
  sheetIndex: number;
  width?: number;
  onClick?: () => void;
}> = ({ sheetIndex, width = 108, onClick }) => {
  const height = Math.round(width * 1.38);
  return (
    <div
      className="okc-hq-sprite"
      onClick={onClick}
      style={{
        width,
        height,
        backgroundPosition: `${(sheetIndex / 5) * 100}% 0%`,
        cursor: onClick ? 'pointer' : 'default',
      }}
    />
  );
};

export const TacticTileArt: React.FC<{
  sheetIndex: number;
  width?: number;
  exhausted?: boolean;
  onClick?: () => void;
}> = ({ sheetIndex, width = 136, exhausted = false, onClick }) => {
  const col = sheetIndex % 4;
  const row = Math.floor(sheetIndex / 4);
  const height = Math.round(width * 0.68);
  return (
    <div
      className="okc-tactic-sprite"
      onClick={onClick}
      style={{
        width,
        height,
        backgroundPosition: `${(col / 3) * 100}% ${(row / 3) * 100}%`,
        filter: exhausted ? 'grayscale(0.88) brightness(0.62)' : undefined,
        cursor: onClick ? 'pointer' : 'default',
      }}
    />
  );
};

export const KingdomCardArt: React.FC<{
  defId: string;
  width?: number;
  onClick?: () => void;
}> = ({ defId, width = 156, onClick }) => {
  const def = ALL_KINGDOM_CARDS[defId];
  if (!def) return null;
  const height = Math.round(width * 0.655);
  const isWild = def.expansion === 'wild';
  const col = isWild ? def.sheetIndex % 4 : def.sheetIndex % 9;
  const row = isWild
    ? Math.floor(def.sheetIndex / 4)
    : Math.floor(def.sheetIndex / 9);
  const bgSize = isWild ? '400% 400%' : '900% 600%';
  const bgPos = isWild
    ? `${(col / 3) * 100}% ${(row / 3) * 100}%`
    : `${(col / 8) * 100}% ${(row / 5) * 100}%`;
  const imgUrl = isWild
    ? `${ASSET_BASE}/wild_kingdom_cards.webp`
    : `${ASSET_BASE}/kingdom_cards.webp`;

  return (
    <div
      className="okc-kingdom-sprite"
      onClick={onClick}
      style={{
        width,
        height,
        backgroundImage: `url('${imgUrl}')`,
        backgroundSize: bgSize,
        backgroundPosition: bgPos,
        cursor: onClick ? 'pointer' : 'default',
      }}
    />
  );
};

function phaseLabel(state: OkcState): string {
  switch (state.phase) {
    case 'spring_bids':
      return 'Spring 1/4 • Secret Bidding';
    case 'spring_resolve_bids':
      return 'Spring 2/4 • Resolve Bids on the Great Road';
    case 'spring_heralds':
      return 'Spring 3A • Place Heralds';
    case 'spring_region_cards':
      return 'Spring 3B • Deploy Secret Region Cards';
    case 'spring_actions':
      return 'Spring 4/4 • Spring Actions & Supporters';
    case 'summer_clash_order':
      return 'Summer 1/2 • Place Clash Markers I–III';
    case 'summer_clash_day':
      return `Summer 2/2 • Clash ${state.currentClashIndex + 1}/3 Day Step`;
    case 'summer_clash_tiebreak':
      return 'Summer • Clash Tiebreaker';
    case 'summer_claim_reward':
      return 'Summer • Claim Herald & Location Rewards';
    case 'autumn_actions':
      return 'Autumn • Govern, Journey & Site of Power';
    case 'game_over':
      return 'Final Tally • Crown Claimed';
  }
}

function possessiveName(name: string): string {
  if (name === 'You') return 'Your';
  return name.endsWith('s') ? `${name}’` : `${name}’s`;
}

const OKC_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '9'], label: 'Select / deselect card in your Hand' },
  { keys: ['P'], label: 'Peek Board during Kingdom Clash cutscene' },
  { keys: ['G'], label: 'Open Rules & Card Compendium' },
  { keys: ['L'], label: 'Toggle Royal Chronicle drawer' },
  { keys: ['C'], label: 'Toggle Combat Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals or clear selected Hand card' },
];

interface OkcClashEvent {
  id: number;
  regionId: RegionId;
  regionName: string;
  winnerId: string;
  winnerName: string;
  winnerFaction: FactionId;
  winnerStrength: number;
  runnerName: string;
  runnerFaction: FactionId;
  runnerStrength: number;
  summary: string;
}

const OKC_SETUP_WAVES: readonly SetupWave[] = [
  {
    id: 'board',
    label: 'Unfolding the Realm Map (3 Regions & 6 Locations)…',
    delayMs: 0,
  },
  {
    id: 'sites',
    label: 'Stocking Sites of Power, Kingdom Deck & Great Road…',
    delayMs: 440,
  },
  {
    id: 'factions',
    label: 'Raising Faction HQs & Influence Tracks…',
    delayMs: 960,
  },
  {
    id: 'hand',
    label: 'Dealing Opening Faction Hand…',
    delayMs: 1520,
  },
];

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
      <div className="okc-root">
        <div className="okc-topbar">
          <div className="okc-brand">
            <button className="okc-btn" onClick={onBackHome}>
              <ArrowLeft size={15} /> Hub
            </button>
            <Crown size={19} color="#f6cd68" />
            <span className="okc-title">The Old King’s Crown</span>
          </div>
          <button
            className="okc-btn"
            onClick={() => {
              setCatalogTab('rules');
              setShowCatalogModal(true);
            }}
          >
            <BookOpen size={15} /> Rulebook & Card Compendium
          </button>
        </div>

        <div className="okc-setup-wrap">
          <div className="okc-setup-hero">
            <div
              style={{
                fontSize: '0.76rem',
                fontWeight: 800,
                letterSpacing: '0.12em',
                color: '#f7cf70',
                textTransform: 'uppercase',
                marginBottom: 6,
              }}
            >
              Eerie Idol Games • Designed & Illustrated by Pablo Clark
            </div>
            <h1
              style={{
                fontSize: '1.9rem',
                fontWeight: 900,
                margin: '0 0 8px',
                color: '#fff6df',
              }}
            >
              The Old King’s Crown
            </h1>
            <p
              style={{
                maxWidth: 620,
                margin: 0,
                color: '#d9d3c4',
                fontSize: '0.93rem',
                lineHeight: 1.5,
              }}
            >
              An ancient throne lies vacant. Bid along the Great Road, deploy
              Heralds and hidden warbands across the Highlands, Plateau, and
              Lowlands, sway the Three Councils, and awaken your Site of Power
              before Winter claims the realm.
            </p>
          </div>

          <div className="okc-panel">
            <div
              style={{
                display: 'flex',
                gap: 8,
                marginBottom: 16,
                flexWrap: 'wrap',
              }}
            >
              <button
                className={`okc-btn ${setupMode === 'ai' ? 'okc-btn-gold' : ''}`}
                onClick={() => setSetupMode('ai')}
              >
                <Bot size={15} /> Solo vs AI Factions
              </button>
              <button
                className={`okc-btn ${setupMode === 'local' ? 'okc-btn-gold' : ''}`}
                onClick={() => setSetupMode('local')}
              >
                <Users size={15} /> Local Pass & Play (2–4P)
              </button>
              <button
                className={`okc-btn ${setupMode === 'lan' ? 'okc-btn-gold' : ''}`}
                onClick={() => setSetupMode('lan')}
              >
                <Wifi size={15} /> LAN Multiplayer (2–4P)
              </button>
            </div>

            {setupMode === 'lan' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {!lan.roomId ? (
                  <div
                    style={{
                      display: 'flex',
                      gap: 10,
                      flexWrap: 'wrap',
                      alignItems: 'center',
                    }}
                  >
                    <input
                      value={playerNameInput}
                      onChange={(e) => setPlayerNameInput(e.target.value)}
                      placeholder="Your Name"
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid rgba(240,196,90,0.35)',
                        background: '#0c1322',
                        color: '#fff',
                      }}
                    />
                    <button
                      className="okc-btn okc-btn-gold"
                      onClick={() =>
                        lan.createLobby(
                          joinCodeInput || generateNumericRoomCode('CROWN', 100, 900),
                          playerNameInput || 'Host',
                        )
                      }
                    >
                      Host New LAN Room
                    </button>
                    <input
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value)}
                      placeholder="Room Code"
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        width: 130,
                        border: '1px solid rgba(240,196,90,0.35)',
                        background: '#0c1322',
                        color: '#fff',
                      }}
                    />
                    <button
                      className="okc-btn"
                      onClick={() =>
                        lan.joinRoom(joinCodeInput, playerNameInput || 'Guest')
                      }
                    >
                      Join Room
                    </button>
                  </div>
                ) : (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      background: 'rgba(10,16,28,0.8)',
                      border: '1px solid rgba(240,196,90,0.35)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 10,
                      }}
                    >
                      <strong>
                        LAN Room Code:{' '}
                        <span style={{ color: '#fbbf24' }}>{lan.roomId}</span> (
                        {lan.lobby?.members.length ?? 1}/4 Joined)
                      </strong>
                      <button className="okc-btn" onClick={() => lan.leaveRoom()}>
                        Leave Room
                      </button>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        marginBottom: 12,
                      }}
                    >
                      {lan.lobby?.members.map((m, idx) => {
                        const myFac =
                          (m.meta?.faction as FactionId) ??
                          FACTION_LIST[idx % 4];
                        return (
                          <div
                            key={m.clientId}
                            className="okc-lan-row"
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '6px 10px',
                              borderRadius: 8,
                              background: 'rgba(25,35,54,0.8)',
                            }}
                          >
                            <span>
                              {m.name}{' '}
                              {m.clientId === lan.clientId ? '(You)' : ''}
                            </span>
                            {m.clientId === lan.clientId ? (
                              <div style={{ display: 'flex', gap: 6 }}>
                                {FACTION_LIST.map((f) => (
                                  <button
                                    key={f}
                                    className="okc-btn"
                                    style={{
                                      borderColor:
                                        myFac === f
                                          ? '#fbbf24'
                                          : 'rgba(255,255,255,0.15)',
                                      background:
                                        myFac === f
                                          ? FACTIONS[f].color
                                          : 'rgba(15,22,36,0.9)',
                                    }}
                                    onClick={() =>
                                      lan.updateMember({
                                        meta: { ...m.meta, faction: f },
                                      })
                                    }
                                  >
                                    {FACTIONS[f].shortName}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <span style={{ color: FACTIONS[myFac].accent }}>
                                {FACTIONS[myFac].name}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {lan.lobby?.hostClientId === lan.clientId && (
                      <button
                        className="okc-btn okc-btn-gold"
                        onClick={startLanMatchFromLobby}
                      >
                        <Play size={15} /> Launch LAN Succession War
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: 12,
                    marginBottom: 14,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        color: '#d4c39b',
                        marginBottom: 5,
                      }}
                    >
                      FACTIONS IN PLAY
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {([2, 3, 4] as const).map((cnt) => (
                        <button
                          key={cnt}
                          className={`okc-btn ${playerCount === cnt ? 'okc-btn-gold' : ''}`}
                          onClick={() => setPlayerCount(cnt)}
                        >
                          {cnt} Players
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div
                      style={{
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        color: '#d4c39b',
                        marginBottom: 5,
                      }}
                    >
                      GAME LENGTH
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {(
                        [
                          [4, 'Short (4 Yr)'],
                          [5, 'Standard (5 Yr)'],
                          [6, 'Extended (6 Yr)'],
                        ] as const
                      ).map(([yr, label]) => (
                        <button
                          key={yr}
                          className={`okc-btn ${maxRounds === yr ? 'okc-btn-gold' : ''}`}
                          onClick={() => setMaxRounds(yr)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div
                      style={{
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        color: '#d4c39b',
                        marginBottom: 5,
                      }}
                    >
                      WILD KINGDOM EXPANSION
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {([0, 5, 10, 15] as const).map((wk) => (
                        <button
                          key={wk}
                          className={`okc-btn ${wildKingdomCount === wk ? 'okc-btn-gold' : ''}`}
                          onClick={() => setWildKingdomCount(wk)}
                        >
                          {wk === 0 ? 'Base 51' : `+${wk} Wild`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))',
                    gap: 10,
                    marginBottom: 12,
                  }}
                >
                  {seats.slice(0, playerCount).map((seat, idx) => {
                    const fInfo = FACTIONS[seat.faction];
                    return (
                      <div
                        key={idx}
                        style={{
                          borderRadius: 10,
                          padding: 10,
                          background: `linear-gradient(155deg, ${fInfo.color}33, rgba(13,19,32,0.92))`,
                          border: `1px solid ${fInfo.color}`,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 6,
                          }}
                        >
                          <input
                            value={seat.name}
                            onChange={(e) =>
                              setSeats((prev) =>
                                prev.map((s, i) =>
                                  i === idx ? { ...s, name: e.target.value } : s,
                                ),
                              )
                            }
                            style={{
                              background: 'rgba(0,0,0,0.35)',
                              border: '1px solid rgba(255,255,255,0.18)',
                              borderRadius: 6,
                              color: '#fff',
                              padding: '4px 8px',
                              fontWeight: 700,
                              width: '62%',
                            }}
                          />
                          {setupMode === 'ai' && idx > 0 && (
                            <button
                              className="okc-btn"
                              style={{ padding: '3px 7px', fontSize: '0.72rem' }}
                              onClick={() =>
                                setSeats((prev) =>
                                  prev.map((s, i) =>
                                    i === idx
                                      ? {
                                          ...s,
                                          aiDifficulty:
                                            s.aiDifficulty === 'veteran'
                                              ? 'normal'
                                              : 'veteran',
                                        }
                                      : s,
                                  ),
                                )
                              }
                            >
                              {seat.aiDifficulty === 'veteran'
                                ? 'Veteran AI'
                                : 'Normal AI'}
                            </button>
                          )}
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            gap: 4,
                            flexWrap: 'wrap',
                            marginBottom: 6,
                          }}
                        >
                          {FACTION_LIST.map((fid) => (
                            <button
                              key={fid}
                              type="button"
                              className="okc-btn"
                              style={{
                                padding: '3px 8px',
                                fontSize: '0.73rem',
                                background:
                                  seat.faction === fid
                                    ? FACTIONS[fid].color
                                    : 'rgba(12,18,30,0.8)',
                                borderColor:
                                  seat.faction === fid
                                    ? '#fde68a'
                                    : 'rgba(255,255,255,0.14)',
                              }}
                              onClick={() => updateSeatFaction(idx, fid)}
                            >
                              {FACTIONS[fid].shortName}
                            </button>
                          ))}
                        </div>
                        <div
                          style={{
                            fontSize: '0.75rem',
                            color: '#dcd4c2',
                            lineHeight: 1.35,
                          }}
                        >
                          <strong style={{ color: fInfo.accent }}>
                            {fInfo.name}:
                          </strong>{' '}
                          {fInfo.tagline}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <SeedInputRow value={seedInput} onChange={setSeedInput} />

                <div
                  className="okc-setup-cta"
                  style={{
                    marginTop: 16,
                    display: 'flex',
                    justifyContent: 'flex-end',
                  }}
                >
                  <button
                    className="okc-btn okc-btn-gold"
                    style={{ padding: '10px 22px', fontSize: '0.94rem' }}
                    onClick={startLocalOrAiMatch}
                  >
                    <Crown size={17} /> Claim the Old King’s Crown
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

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
        {/* LEFT COLUMN: Great Road, Revealed Bids, Councils & Chronicle */}
        <div className="okc-col-left" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Great Road */}
          <div className={`okc-panel okc-zone-road ${setupAnim.waveClass('sites', 'slide')}`}>
            <div className="okc-panel-header">
              <span className="okc-panel-title">
                <Compass size={14} style={{ verticalAlign: -2, marginRight: 5 }} />
                The Great Road ({gameState.kingdomDeck.length} in Deck)
              </span>
              {gameState.phase === 'spring_resolve_bids' && isMyTurn && (
                <div className="okc-road-targets" style={{ display: 'flex', gap: 4, fontSize: '0.72rem' }}>
                  {isPhone && <span>Attach Region / Location cards to:</span>}
                  <select
                    value={roadTargetRegion}
                    onChange={(e) =>
                      setRoadTargetRegion(e.target.value as RegionId)
                    }
                    style={{
                      background: '#0d1525',
                      color: '#fde68a',
                      border: '1px solid rgba(240,196,90,0.35)',
                      borderRadius: 5,
                      padding: '2px 5px',
                    }}
                    title="Target Region if acquiring a Region Kingdom Card"
                  >
                    {REGIONS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={roadTargetLocation}
                    onChange={(e) =>
                      setRoadTargetLocation(e.target.value as LocationId)
                    }
                    style={{
                      background: '#0d1525',
                      color: '#fde68a',
                      border: '1px solid rgba(240,196,90,0.35)',
                      borderRadius: 5,
                      padding: '2px 5px',
                    }}
                    title="Target Location if acquiring a Location Kingdom Card"
                  >
                    {Object.values(LOCATIONS).map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Revealed Spring Bids strip */}
            {gameState.phase === 'spring_resolve_bids' && (
              <div
                style={{
                  display: 'flex',
                  gap: 6,
                  flexWrap: 'wrap',
                  marginBottom: 10,
                  padding: 8,
                  borderRadius: 8,
                  background: 'rgba(240,196,90,0.09)',
                }}
              >
                {gameState.bidQueue.map((item, idx) => {
                  const bp = gameState.players.find(
                    (x) => x.id === item.playerId,
                  )!;
                  const bDef = bp.bidCard
                    ? getEffectiveCardDef(bp.bidCard)
                    : null;
                  return (
                    <div
                      key={bp.id}
                      style={{
                        padding: '4px 8px',
                        borderRadius: 6,
                        background:
                          idx === 0
                            ? 'rgba(250,204,21,0.22)'
                            : 'rgba(15,23,40,0.8)',
                        border: `1px solid ${FACTIONS[bp.faction].color}`,
                        fontSize: '0.76rem',
                      }}
                    >
                      <strong>{bp.name}:</strong>{' '}
                      {bDef ? `${bDef.title} (Str ${item.effectiveStrength})` : '—'}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="okc-road-grid">
              {(
                [
                  { slot: 'deck_top' as const, id: gameState.kingdomDeck[0] ?? null, label: 'Deck Top' },
                  { slot: 0 as const, id: gameState.greatRoad[0], label: 'Road I' },
                  { slot: 1 as const, id: gameState.greatRoad[1], label: 'Road II' },
                  { slot: 2 as const, id: gameState.greatRoad[2], label: 'Road III' },
                ] as const
              ).map(({ slot, id, label }, roadIdx) => {
                if (!id) {
                  return (
                    <div
                      key={String(slot)}
                      className={`okc-road-card ${setupAnim.waveClass('sites', 'deal')}`}
                      style={setupAnim.itemStyle('sites', roadIdx, 75)}
                    >
                      <span style={{ fontSize: '0.72rem', opacity: 0.55 }}>
                        {label} — Empty
                      </span>
                    </div>
                  );
                }
                const kDef = ALL_KINGDOM_CARDS[id];
                const canTake =
                  gameState.phase === 'spring_resolve_bids' && isMyTurn;
                return (
                  <div
                    key={String(slot)}
                    className={`okc-road-card ${setupAnim.waveClass('sites', 'deal')}`}
                    style={setupAnim.itemStyle('sites', roadIdx, 75)}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.7rem',
                        color: '#d4c39b',
                      }}
                    >
                      <span>{label}</span>
                      <span style={{ textTransform: 'uppercase' }}>
                        {kDef.suit}
                      </span>
                    </div>
                    <KingdomCardArt
                      defId={id}
                      width={150}
                      onClick={() =>
                        setInspectTarget({ kind: 'kingdom', defId: id })
                      }
                    />
                    <div style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                      {kDef.title}
                    </div>
                    <div
                      style={{
                        fontSize: '0.7rem',
                        color: '#cbd5e1',
                        lineHeight: 1.3,
                      }}
                    >
                      {kDef.rulesText}
                    </div>
                    {canTake && (
                      <button
                        className="okc-btn okc-btn-gold"
                        style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                        onClick={() =>
                          dispatchAction({
                            type: 'RESOLVE_BID',
                            playerId: me.id,
                            choice: 'take_road',
                            roadSlot: slot,
                            targetRegion: roadTargetRegion,
                            targetLocation: roadTargetLocation,
                          })
                        }
                      >
                        Acquire {kDef.title}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Stealable Rival Kingdom Slots during Resolve Bids */}
            {gameState.phase === 'spring_resolve_bids' &&
              isMyTurn &&
              me.bidCard && (
                <div style={{ marginTop: 8 }}>
                  {gameState.players
                    .filter((p) => p.id !== me.id)
                    .flatMap((opp) =>
                      opp.occupiedKingdom.map((slot, sIdx) => {
                        const legal = canStealKingdomSlot(
                          gameState,
                          me,
                          me.bidCard!,
                          opp,
                          sIdx,
                        );
                        if (!legal) return null;
                        return (
                          <button
                            key={`${opp.id}_${sIdx}`}
                            className="okc-btn"
                            style={{
                              width: '100%',
                              marginTop: 5,
                              borderColor: '#f87171',
                            }}
                            onClick={() =>
                              dispatchAction({
                                type: 'RESOLVE_BID',
                                playerId: me.id,
                                choice: 'steal',
                                stealTargetPlayerId: opp.id,
                                stealSlotIndex: sIdx,
                              })
                            }
                          >
                            <Swords size={14} /> Steal{' '}
                            {ALL_KINGDOM_CARDS[slot.kingdomDefId].title} from{' '}
                            {opp.name} (Occ Str {getOccupyingStrength(opp, sIdx)})
                          </button>
                        );
                      }),
                    )}
                </div>
              )}
          </div>

          {/* Three Councils */}
          <div
            className={`okc-panel okc-zone-councils ${setupAnim.waveClass('sites', 'slide')}`}
            style={setupAnim.itemStyle('sites', 1, 90)}
          >
            <div className="okc-panel-header">
              <span className="okc-panel-title">
                <Gavel size={14} style={{ verticalAlign: -2, marginRight: 5 }} />
                The Three Councils
              </span>
              {gameState.phase === 'autumn_actions' &&
                isMyTurn &&
                !me.governedThisRound &&
                selectedHandCardUid && (
                  <span style={{ fontSize: '0.72rem', color: '#fde047' }}>
                    {isTouch ? 'Tap' : 'Click'} Govern on a Council!
                  </span>
                )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(['relics', 'secrets', 'oaths'] as CouncilId[]).map((cid) => {
                const info = COUNCIL_INFO[cid];
                const myVotes = getCouncilVotes(gameState, cid, me.id);
                const selectedCard = me.hand.find(
                  (c) => c.uid === selectedHandCardUid,
                );
                const canGovernHere =
                  gameState.phase === 'autumn_actions' &&
                  isMyTurn &&
                  !me.governedThisRound &&
                  selectedCard &&
                  getCardVotes(gameState, me, selectedCard) > 0;

                return (
                  <div
                    key={cid}
                    style={{
                      padding: 8,
                      borderRadius: 8,
                      background: 'rgba(10, 16, 28, 0.78)',
                      border: '1px solid rgba(232,194,108,0.22)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <strong style={{ fontSize: '0.82rem', color: '#f8dc94' }}>
                        {info.name}
                      </strong>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {gameState.players.map((p) => {
                          const v = getCouncilVotes(gameState, cid, p.id);
                          if (v === 0) return null;
                          return (
                            <span
                              key={p.id}
                              style={{
                                padding: '1px 6px',
                                borderRadius: 999,
                                background: FACTIONS[p.faction].color,
                                fontSize: '0.72rem',
                                fontWeight: 700,
                              }}
                            >
                              {FACTIONS[p.faction].shortName}: {v}v
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <div
                      style={{
                        fontSize: '0.72rem',
                        color: '#b8c4d6',
                        marginTop: 3,
                      }}
                    >
                      {info.text}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        gap: 6,
                        marginTop: 6,
                        flexWrap: 'wrap',
                      }}
                    >
                      {canGovernHere && (
                        <button
                          className="okc-btn okc-btn-gold"
                          style={{ padding: '3px 9px', fontSize: '0.74rem' }}
                          onClick={() =>
                            dispatchAction({
                              type: 'AUTUMN_GOVERN',
                              playerId: me.id,
                              cardUid: selectedCard.uid,
                              council: cid,
                            })
                          }
                        >
                          Govern {getEffectiveCardDef(selectedCard).title} Here
                        </button>
                      )}
                      {cid === 'secrets' &&
                        gameState.phase === 'autumn_actions' &&
                        isMyTurn &&
                        !me.usedCouncilSecrets &&
                        myVotes > 0 && (
                          <button
                            className="okc-btn"
                            style={{ padding: '3px 9px', fontSize: '0.74rem' }}
                            onClick={() =>
                              dispatchAction({
                                type: 'USE_COUNCIL_SECRETS',
                                playerId: me.id,
                                locations: Array(myVotes).fill('harvest_field'),
                              })
                            }
                          >
                            Activate Secrets (+{myVotes} Markers)
                          </button>
                        )}
                      {cid === 'oaths' &&
                        gameState.phase === 'autumn_actions' &&
                        isMyTurn &&
                        !me.usedCouncilOaths &&
                        myVotes > 0 && (
                          <button
                            className="okc-btn"
                            style={{ padding: '3px 9px', fontSize: '0.74rem' }}
                            onClick={() =>
                              dispatchAction({
                                type: 'USE_COUNCIL_OATHS',
                                playerId: me.id,
                              })
                            }
                          >
                            Activate Oaths (Recover Supporters)
                          </button>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chronicle Log */}
          <div className="okc-panel okc-zone-log">
            <div className="okc-panel-header">
              <span className="okc-panel-title">
                <ScrollText size={14} style={{ verticalAlign: -2, marginRight: 5 }} />
                Royal Chronicle
              </span>
            </div>
            <div
              style={{
                maxHeight: 165,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                fontSize: '0.75rem',
              }}
            >
              {[...gameState.log]
                .slice(-24)
                .reverse()
                .map((entry, i) => (
                  <div
                    key={`${entry.id}-${i}`}
                    style={{
                      color: entry.faction
                        ? FACTIONS[entry.faction].accent
                        : '#d5deec',
                    }}
                  >
                    <span style={{ opacity: 0.6 }}>
                      [Y{entry.round} {entry.season}]
                    </span>{' '}
                    {entry.text}
                  </div>
                ))}
            </div>
          </div>
        </div>

        {/* CENTER COLUMN: The 3 Regions & 6 Locations Kingdom Map */}
        <div className={`okc-map-board ${setupAnim.waveClass('board', 'slide')}`}>
          {REGIONS.map((reg, regIdx) => {
            const clashIdx = gameState.clashOrder
              ? gameState.clashOrder.indexOf(reg.id)
              : clashOrderDraft.indexOf(reg.id);
            const roman =
              clashIdx === 0
                ? 'I'
                : clashIdx === 1
                  ? 'II'
                  : clashIdx === 2
                    ? 'III'
                    : null;
            const isCurrentClash = curClashRegion === reg.id;
            const draftAssignedUid = regionDraft[reg.id];
            const draftCard = draftAssignedUid
              ? me.hand.find((c) => c.uid === draftAssignedUid)
              : null;

            return (
              <div
                key={reg.id}
                className={`okc-region-box ${isCurrentClash ? 'active-clash' : ''} ${regionTappable && !clashOrderDraft.includes(reg.id) ? 'okc-tappable' : ''} ${setupAnim.waveClass('board', 'drop')}`}
                style={setupAnim.itemStyle('board', regIdx, 95)}
                onClick={() => {
                  if (
                    gameState.phase === 'summer_clash_order' &&
                    isMyTurn &&
                    !clashOrderDraft.includes(reg.id)
                  ) {
                    setClashOrderDraft((prev) => [...prev, reg.id]);
                  } else if (
                    gameState.phase === 'spring_region_cards' &&
                    isMyTurn &&
                    selectedHandCardUid
                  ) {
                    setRegionDraft((prev) => {
                      const next = { ...prev };
                      for (const k of REGION_IDS) {
                        if (next[k] === selectedHandCardUid) delete next[k];
                      }
                      next[reg.id] = selectedHandCardUid;
                      return next;
                    });
                  }
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {roman && (
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 6,
                          background: '#f59e0b',
                          color: '#111',
                          fontWeight: 900,
                          fontSize: '0.78rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <img src={OKC_CUTOUT_ASSETS.tokens.clashMarker} alt="Clash" className="okc-token-icon" />
                        CLASH {roman}
                      </span>
                    )}
                    <strong style={{ fontSize: '0.95rem', color: '#fde69e' }}>
                      {reg.name}
                    </strong>
                    <span className="okc-region-sub" style={{ fontSize: '0.74rem', color: '#b4c0d4' }}>
                      {reg.subtitle}
                    </span>
                    {gameState.martialLawRegions.includes(reg.id) && (
                      <span
                        style={{
                          fontSize: '0.7rem',
                          padding: '2px 6px',
                          borderRadius: 4,
                          background: '#1d4ed8',
                        }}
                      >
                        🛡️ Martial Law
                      </span>
                    )}
                  </div>

                  {/* Supporter Badges & Deploy Button */}
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {gameState.players.map((p) => {
                      const sup = gameState.regionSupporters[reg.id][p.id] ?? 0;
                      if (sup === 0) return null;
                      return (
                        <span
                          key={p.id}
                          style={{
                            padding: '2px 7px',
                            borderRadius: 6,
                            background: FACTIONS[p.faction].color,
                            fontSize: '0.73rem',
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                          title={`${p.name} Supporters in ${reg.name}`}
                        >
                          <img src={OKC_CUTOUT_ASSETS.tokens.supporter} alt="Supporter" className="okc-token-icon" />
                          {sup}
                        </span>
                      );
                    })}
                    {gameState.phase === 'spring_actions' &&
                      isMyTurn &&
                      me.supportersReady > 0 && (
                        <button
                          className="okc-btn"
                          style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            dispatchAction({
                              type: 'PLACE_SUPPORTERS',
                              playerId: me.id,
                              region: reg.id,
                              count: 1,
                            });
                          }}
                        >
                          +1 Supporter ({me.supportersReady} left)
                        </button>
                      )}
                  </div>
                </div>

                {/* Region Kingdom Attachments */}
                {gameState.regionAttachments[reg.id].length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      gap: 6,
                      marginTop: 6,
                      flexWrap: 'wrap',
                    }}
                  >
                    {gameState.regionAttachments[reg.id].map((att, i) => (
                      <span
                        key={i}
                        style={{
                          fontSize: '0.72rem',
                          padding: '2px 8px',
                          borderRadius: 5,
                          background: 'rgba(234,179,8,0.2)',
                          border: '1px solid rgba(234,179,8,0.45)',
                          cursor: 'pointer',
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectTarget({ kind: 'kingdom', defId: att.defId });
                        }}
                      >
                        📜 {ALL_KINGDOM_CARDS[att.defId]?.title}
                      </span>
                    ))}
                  </div>
                )}

                {/* Draft Preview during Spring Region Placement */}
                {draftCard && gameState.phase === 'spring_region_cards' && (
                  <div
                    style={{
                      marginTop: 6,
                      padding: '4px 8px',
                      borderRadius: 6,
                      background: 'rgba(250,204,21,0.18)',
                      border: '1px dashed #facc15',
                      fontSize: '0.76rem',
                    }}
                  >
                    Assigned Secretly:{' '}
                    <strong>{getEffectiveCardDef(draftCard).title}</strong> (Str{' '}
                    {getEffectiveCardDef(draftCard).strength})
                  </div>
                )}

                {/* Deployed Faction Cards in Region */}
                {gameState.regionCards[reg.id].length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      gap: 8,
                      flexWrap: 'wrap',
                      marginTop: 8,
                      padding: 6,
                      borderRadius: 8,
                      background: 'rgba(8, 12, 22, 0.68)',
                    }}
                  >
                    {gameState.regionCards[reg.id].map((rc) => {
                      const owner = gameState.players.find(
                        (p) => p.id === rc.ownerId,
                      )!;
                      const canPeek = rc.revealed || rc.ownerId === me.id;
                      const cDef = getEffectiveCardDef(rc.card);
                      const usedCmds = rc.card.usedCommandsThisRound ?? [];
                      const cmds = rc.revealed
                        ? getCardCommands(gameState, owner, rc.card, reg.id).filter(
                            (c) => !usedCmds.includes(c),
                          )
                        : [];

                      return (
                        <div
                          key={rc.card.uid}
                          className={`okc-region-card ${rc.ownerId === me.id ? 'is-mine' : ''}`}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 4,
                            padding: 4,
                            borderRadius: 8,
                            border: `1px solid ${FACTIONS[owner.faction].color}`,
                            background: 'rgba(17,24,39,0.9)',
                          }}
                        >
                          <div
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              color: FACTIONS[owner.faction].accent,
                            }}
                          >
                            {owner.name}
                            {rc.card.deployInfluence > 0 &&
                              ` • 👑${rc.card.deployInfluence}`}
                          </div>
                          <FactionCardArt
                            faction={rc.card.originalFaction}
                            sheetIndex={cDef.sheetIndex}
                            width={74}
                            faceDown={!canPeek}
                            onClick={(e) => {
                              if (canPeek) {
                                // A finger tap on the card only enlarges it; it must not also pick the Region
                                if (isTouch) e.stopPropagation();
                                setInspectTarget({
                                  kind: 'faction',
                                  defId: rc.card.defId,
                                });
                              }
                            }}
                          />
                          <div style={{ fontSize: '0.7rem', fontWeight: 700 }}>
                            {canPeek
                              ? `${cDef.title} (${cDef.strength})`
                              : 'Face-Down'}
                          </div>

                          {/* Day & Autumn Command Buttons on Own Active Cards */}
                          {rc.ownerId === me.id &&
                            rc.revealed &&
                            isMyTurn &&
                            gameState.phase === 'summer_clash_day' &&
                            isCurrentClash && (
                              <div
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: 3,
                                  width: '100%',
                                }}
                              >
                                {cmds.includes('ambush') && me.hand.length > 0 && (
                                  <button
                                    className="okc-btn okc-btn-gold"
                                    style={{
                                      padding: '2px 5px',
                                      fontSize: '0.68rem',
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      dispatchAction({
                                        type: 'USE_COMMAND',
                                        playerId: me.id,
                                        cardUid: rc.card.uid,
                                        command: 'ambush',
                                        targetCardUid:
                                          selectedHandCardUid ?? me.hand[0].uid,
                                      });
                                    }}
                                  >
                                    Ambush
                                  </button>
                                )}
                                {cmds.includes('retreat') && (
                                  <button
                                    className="okc-btn"
                                    style={{
                                      padding: '2px 5px',
                                      fontSize: '0.68rem',
                                    }}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      dispatchAction({
                                        type: 'USE_COMMAND',
                                        playerId: me.id,
                                        cardUid: rc.card.uid,
                                        command: 'retreat',
                                      });
                                    }}
                                  >
                                    Retreat
                                  </button>
                                )}
                                {cmds.includes('flank') &&
                                  gameState.currentClashIndex < 2 && (
                                    <button
                                      className="okc-btn"
                                      style={{
                                        padding: '2px 5px',
                                        fontSize: '0.68rem',
                                      }}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        const nextReg =
                                          gameState.clashOrder![
                                            gameState.currentClashIndex + 1
                                          ];
                                        dispatchAction({
                                          type: 'USE_COMMAND',
                                          playerId: me.id,
                                          cardUid: rc.card.uid,
                                          command: 'flank',
                                          targetRegion:
                                            gameState.clashOrder!.indexOf(
                                              flankDestRegion,
                                            ) > gameState.currentClashIndex
                                              ? flankDestRegion
                                              : nextReg,
                                          moveSupportersCount: 2,
                                        });
                                      }}
                                    >
                                      Flank →
                                    </button>
                                  )}
                              </div>
                            )}

                          {rc.ownerId === me.id &&
                            isMyTurn &&
                            gameState.phase === 'autumn_actions' && (
                              <div
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: 3,
                                  width: '100%',
                                }}
                              >
                                {cmds.includes('rally_self') && (
                                  <button
                                    className="okc-btn"
                                    style={{
                                      padding: '2px 5px',
                                      fontSize: '0.68rem',
                                    }}
                                    onClick={() =>
                                      dispatchAction({
                                        type: 'USE_COMMAND',
                                        playerId: me.id,
                                        cardUid: rc.card.uid,
                                        command: 'rally_self',
                                      })
                                    }
                                  >
                                    Rally (Self)
                                  </button>
                                )}
                                {cmds.includes('rally_two') && (
                                  <button
                                    className="okc-btn"
                                    style={{
                                      padding: '2px 5px',
                                      fontSize: '0.68rem',
                                    }}
                                    onClick={() => {
                                      const other = REGION_IDS.flatMap(
                                        (r) => gameState.regionCards[r],
                                      ).find(
                                        (x) =>
                                          x.ownerId === me.id &&
                                          x.card.uid !== rc.card.uid,
                                      );
                                      dispatchAction({
                                        type: 'USE_COMMAND',
                                        playerId: me.id,
                                        cardUid: rc.card.uid,
                                        command: 'rally_two',
                                        targetCardUid: other?.card.uid,
                                      });
                                    }}
                                  >
                                    Rally (Two)
                                  </button>
                                )}
                                {cmds.includes('deploy_1') &&
                                  rc.card.deployInfluence === 0 && (
                                    <button
                                      className="okc-btn okc-btn-gold"
                                      style={{
                                        padding: '2px 5px',
                                        fontSize: '0.68rem',
                                      }}
                                      onClick={() =>
                                        dispatchAction({
                                          type: 'USE_COMMAND',
                                          playerId: me.id,
                                          cardUid: rc.card.uid,
                                          command: 'deploy_1',
                                        })
                                      }
                                    >
                                      Deploy (1)
                                    </button>
                                  )}
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Live Clash Strength Tally */}
                {isCurrentClash && (
                  <div
                    style={{
                      display: 'flex',
                      gap: 8,
                      marginTop: 6,
                      fontSize: '0.76rem',
                      flexWrap: 'wrap',
                    }}
                  >
                    <strong style={{ color: '#fde047' }}>Clash Strength:</strong>
                    {gameState.players.map((p) => (
                      <span key={p.id}>
                        {p.name}:{' '}
                        <b>{computeClashStrength(gameState, reg.id, p.id)}</b>
                      </span>
                    ))}
                  </div>
                )}

                {/* The 2 Locations in this Region */}
                <div className="okc-locations-row">
                  {reg.locations.map((locId) => {
                    const loc = LOCATIONS[locId];
                    const heraldsHere = gameState.players.filter(
                      (p) => p.heraldLocation === locId,
                    );
                    const canPlaceHerald =
                      gameState.phase === 'spring_heralds' && isMyTurn;
                    const canClaimReward =
                      gameState.phase === 'summer_claim_reward' &&
                      isMyTurn &&
                      isCurrentClash;

                    return (
                      <div
                        key={locId}
                        className={`okc-location-card ${canPlaceHerald || canClaimReward ? 'selectable' : ''}`}
                        onClick={(e) => {
                          // Locations fill most of a Region on a phone: let the tap through when the Region is the target
                          if (isTouch && regionTappable) return;
                          e.stopPropagation();
                          if (canPlaceHerald) {
                            dispatchAction({
                              type: 'PLACE_HERALD',
                              playerId: me.id,
                              location: locId,
                            });
                          } else if (canClaimReward) {
                            const relicCount = gameState.councils.relics.filter(
                              (en) => en.ownerId === me.id,
                            ).length;
                            const selCard = me.hand.find(
                              (c) => c.uid === selectedHandCardUid,
                            );
                            dispatchAction({
                              type: 'CLAIM_CLASH_REWARD',
                              playerId: me.id,
                              location: locId,
                              spendRelicVotes: relicCount,
                              castleCardUid:
                                locId === 'castle' && selCard ? selCard.uid : undefined,
                              castleCouncil:
                                locId === 'castle' ? governCouncil : undefined,
                              wildernessCardUid:
                                locId === 'wilderness' && selCard
                                  ? selCard.uid
                                  : me.hand.find(
                                      (c) => getCardLore(gameState, me, c) > 0,
                                    )?.uid,
                              claimFavour: true,
                            });
                          }
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <strong style={{ fontSize: '0.82rem', color: '#f8e3ab' }}>
                            <MapPin
                              size={12}
                              style={{ verticalAlign: -2, marginRight: 3 }}
                            />
                            {loc.name}
                          </strong>
                          {locId === 'harvest_field' &&
                            !gameState.favourHolderId && (
                              <span
                                style={{
                                  fontSize: '0.68rem',
                                  color: '#fde047',
                                  fontWeight: 800,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                }}
                              >
                                <img src={OKC_CUTOUT_ASSETS.tokens.kingdomsFavour} alt="Favour" className="okc-token-icon" />
                                Favour Here
                              </span>
                            )}
                        </div>
                        <div
                          style={{
                            fontSize: '0.71rem',
                            color: '#cbd5e1',
                            lineHeight: 1.3,
                          }}
                        >
                          {loc.rewardText}
                        </div>

                        {heraldsHere.length > 0 && (
                          <div
                            style={{
                              display: 'flex',
                              gap: 4,
                              flexWrap: 'wrap',
                              marginTop: 3,
                            }}
                          >
                            {heraldsHere.map((hp) => (
                              <span
                                key={hp.id}
                                style={{
                                  padding: '1px 6px',
                                  borderRadius: 4,
                                  background: FACTIONS[hp.faction].color,
                                  fontSize: '0.69rem',
                                  fontWeight: 800,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                }}
                              >
                                <img src={OKC_CUTOUT_ASSETS.tokens.herald} alt="Herald" className="okc-token-icon" />
                                {hp.name} Herald
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* RIGHT COLUMN: Viewed Player Board, Occupied Kingdom Cards, Tactics & Site of Power */}
        <div className="okc-zone-realm" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="okc-panel">
            <div className={setupAnim.waveClass('factions', 'slide')}>
            <div className="okc-panel-header">
              <span className="okc-panel-title">
                {FACTIONS[viewedPlayer.faction].name} — {viewedPlayer.name}
              </span>
              <div style={{ display: 'flex', gap: 4 }}>
                {gameState.players.map((p) => (
                  <button
                    key={p.id}
                    className="okc-btn"
                    style={{
                      padding: '2px 7px',
                      fontSize: '0.7rem',
                      background:
                        viewedPlayer.id === p.id
                          ? FACTIONS[p.faction].color
                          : 'rgba(15,22,36,0.8)',
                    }}
                    onClick={() => setViewedPlayerId(p.id)}
                  >
                    {FACTIONS[p.faction].shortName}
                  </button>
                ))}
              </div>
            </div>

            <div
              className="okc-realm-banner"
              style={{
                borderRadius: 8,
                height: 76,
                background: `url('${FACTIONS[viewedPlayer.faction].playerBoard}') center/cover no-repeat`,
                border: `1px solid ${FACTIONS[viewedPlayer.faction].color}`,
                marginBottom: 6,
              }}
              aria-label={`${FACTIONS[viewedPlayer.faction].name} faction board`}
            />
            <div className="okc-board-banner-stats">
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <img src={OKC_CUTOUT_ASSETS.tokens.supporter} alt="Supporters" className="okc-token-icon" />
                Ready: <b>{viewedPlayer.supportersReady}</b> • Lost:{' '}
                <b>{viewedPlayer.supportersLost}</b>
              </span>
              <span>
                {isPhone && (
                  <>
                    Hand: <b>{viewedPlayer.hand.length}/{viewedPlayer.handSize}</b> •{' '}
                  </>
                )}
                Deck: <b>{viewedPlayer.deck.length}</b> • Discard:{' '}
                <b>{viewedPlayer.discard.length}</b> • Lost:{' '}
                <b>{viewedPlayer.lost.length}</b>
              </span>
            </div>

            {/* Occupied Kingdom Cards & HQs */}
            <div
              style={{
                fontSize: '0.74rem',
                fontWeight: 800,
                color: '#f5d487',
                marginBottom: 5,
              }}
            >
              OCCUPIED KINGDOM CARDS & HQS
            </div>
            <div
              style={{
                display: 'flex',
                gap: 8,
                flexWrap: 'wrap',
                marginBottom: 10,
              }}
            >
              {viewedPlayer.occupiedKingdom.length === 0 &&
                viewedPlayer.hqs.length === 0 &&
                viewedPlayer.supplyKingdom.length === 0 && (
                  <span style={{ fontSize: '0.75rem', opacity: 0.6 }}>
                    None acquired yet.
                  </span>
                )}
              {viewedPlayer.occupiedKingdom.map((slot, idx) => {
                const kDef = ALL_KINGDOM_CARDS[slot.kingdomDefId];
                const occStr = getOccupyingStrength(viewedPlayer, idx);
                const canActivate =
                  viewedPlayer.id === me.id &&
                  isMyTurn &&
                  !slot.usedThisRound &&
                  ((kDef.season === 'spring' &&
                    gameState.phase === 'spring_actions') ||
                    (kDef.season === 'day' &&
                      gameState.phase === 'summer_clash_day') ||
                    (kDef.season === 'autumn' &&
                      gameState.phase === 'autumn_actions'));
                return (
                  <div
                    key={`${slot.kingdomDefId}_${idx}`}
                    style={{
                      padding: 5,
                      borderRadius: 8,
                      background: 'rgba(10,15,26,0.85)',
                      border: '1px solid rgba(240,196,90,0.3)',
                      width: 142,
                    }}
                  >
                    <KingdomCardArt
                      defId={slot.kingdomDefId}
                      width={130}
                      onClick={() =>
                        setInspectTarget({
                          kind: 'kingdom',
                          defId: slot.kingdomDefId,
                        })
                      }
                    />
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, marginTop: 3 }}>
                      {kDef.title}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: '#fbbf24' }}>
                      Occupied Str: {occStr}
                    </div>
                    {canActivate && (
                      <button
                        className="okc-btn okc-btn-gold"
                        style={{
                          width: '100%',
                          marginTop: 4,
                          padding: '3px 6px',
                          fontSize: '0.7rem',
                        }}
                        onClick={() =>
                          dispatchAction({
                            type: 'USE_KINGDOM_CARD',
                            playerId: me.id,
                            kingdomDefId: slot.kingdomDefId,
                            targetCardUid: selectedHandCardUid ?? undefined,
                          })
                        }
                      >
                        Activate
                      </button>
                    )}
                  </div>
                );
              })}

              {viewedPlayer.hqs.map((hq) => {
                const hDef = HQ_CARDS[hq.defId];
                const canUseHq =
                  viewedPlayer.id === me.id &&
                  isMyTurn &&
                  !hq.usedThisRound &&
                  ((hDef.season === 'spring' &&
                    gameState.phase === 'spring_actions') ||
                    (hDef.season === 'day' &&
                      gameState.phase === 'summer_clash_day') ||
                    (hDef.season === 'autumn' &&
                      gameState.phase === 'autumn_actions'));
                return (
                  <div
                    key={hq.defId}
                    style={{
                      padding: 5,
                      borderRadius: 8,
                      background: 'rgba(10,15,26,0.85)',
                      border: '1px solid rgba(240,196,90,0.45)',
                      width: 108,
                    }}
                  >
                    <HqCardArt
                      sheetIndex={hDef.sheetIndex}
                      width={96}
                      onClick={() =>
                        setInspectTarget({ kind: 'hq', defId: hq.defId })
                      }
                    />
                    <div style={{ fontSize: '0.7rem', fontWeight: 700, marginTop: 3 }}>
                      HQ: {hDef.title}
                    </div>
                    {canUseHq && (
                      <button
                        className="okc-btn okc-btn-gold"
                        style={{
                          width: '100%',
                          marginTop: 4,
                          padding: '3px 6px',
                          fontSize: '0.68rem',
                        }}
                        onClick={() =>
                          dispatchAction({
                            type: 'USE_HQ',
                            playerId: me.id,
                            hqDefId: hq.defId,
                            option: 'both',
                          })
                        }
                      >
                        Use HQ
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 4 Tactic Tiles */}
            <div
              style={{
                fontSize: '0.74rem',
                fontWeight: 800,
                color: '#f5d487',
                marginBottom: 5,
              }}
            >
              TACTIC TILES
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 6,
                marginBottom: 12,
              }}
            >
              {viewedPlayer.tactics.map((tac) => {
                const tDef = TACTICS[tac.defId];
                const canUseTac =
                  viewedPlayer.id === me.id &&
                  isMyTurn &&
                  !tac.exhausted &&
                  !tac.burned &&
                  tac.defId !== 'tac_royal_seal' &&
                  ((tDef.season === 'spring' &&
                    gameState.phase === 'spring_actions') ||
                    (tDef.season === 'day' &&
                      gameState.phase === 'summer_clash_day') ||
                    (tDef.season === 'autumn' &&
                      gameState.phase === 'autumn_actions'));
                return (
                  <div
                    key={tac.defId}
                    style={{
                      padding: 4,
                      borderRadius: 8,
                      background: 'rgba(10,15,25,0.75)',
                      border: '1px solid rgba(255,255,255,0.12)',
                    }}
                  >
                    <TacticTileArt
                      sheetIndex={tDef.sheetIndex}
                      width={132}
                      exhausted={tac.exhausted || tac.burned}
                      onClick={() =>
                        setInspectTarget({ kind: 'tactic', defId: tac.defId })
                      }
                    />
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginTop: 3,
                        fontSize: '0.7rem',
                      }}
                    >
                      <span>
                        {tDef.title}
                        {tac.markers > 0 ? ` (${tac.markers})` : ''}
                      </span>
                      {canUseTac && (
                        <button
                          className="okc-btn"
                          style={{ padding: '2px 6px', fontSize: '0.68rem' }}
                          onClick={() =>
                            dispatchAction({
                              type: 'USE_TACTIC',
                              playerId: me.id,
                              tacticDefId: tac.defId,
                            })
                          }
                        >
                          Use
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            </div>

            {/* Site of Power Shop */}
            <div className={setupAnim.waveClass('sites', 'slide')}>
            <div
              style={{
                fontSize: '0.74rem',
                fontWeight: 800,
                color: '#f5d487',
                marginBottom: 5,
              }}
            >
              SITE OF POWER (SPEND 🔑 LORE)
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {viewedPlayer.siteOfPowerCards.map((cid, sopIdx) => {
                const cDef = FACTION_CARDS[cid];
                const canBuy =
                  isMyTurn &&
                  (viewedPlayer.id === me.id ||
                    playerHasKingdom(me, 'wkg_binding_stone')) &&
                  me.lore >= (cDef.loreCost ?? 99);
                return (
                  <div
                    key={cid}
                    className={setupAnim.waveClass('sites', 'deal')}
                    style={{
                      padding: 4,
                      borderRadius: 8,
                      background: 'rgba(10,15,25,0.85)',
                      border: '1px solid rgba(240,196,90,0.28)',
                      width: 92,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 3,
                      ...setupAnim.itemStyle('sites', sopIdx, 70),
                    }}
                  >
                    <FactionCardArt
                      faction={cDef.faction}
                      sheetIndex={cDef.sheetIndex}
                      width={80}
                      onClick={() =>
                        setInspectTarget({ kind: 'faction', defId: cid })
                      }
                    />
                    <div
                      style={{
                        fontSize: '0.67rem',
                        fontWeight: 700,
                        textAlign: 'center',
                      }}
                    >
                      {cDef.title}
                    </div>
                    <button
                      className={`okc-btn ${canBuy ? 'okc-btn-gold' : ''}`}
                      disabled={!canBuy}
                      style={{
                        padding: '2px 6px',
                        fontSize: '0.68rem',
                        width: '100%',
                      }}
                      onClick={() =>
                        dispatchAction({
                          type: 'BUY_SITE_OF_POWER',
                          playerId: me.id,
                          targetId: cid,
                        })
                      }
                    >
                      🔑 {cDef.loreCost} Lore
                    </button>
                  </div>
                );
              })}

              {viewedPlayer.siteOfPowerHqs.map((hid, hqIdx) => {
                const hDef = HQ_CARDS[hid];
                const canBuy =
                  viewedPlayer.id === me.id &&
                  isMyTurn &&
                  me.lore >= hDef.loreCost;
                return (
                  <div
                    key={hid}
                    className={setupAnim.waveClass('sites', 'deal')}
                    style={{
                      padding: 4,
                      borderRadius: 8,
                      background: 'rgba(10,15,25,0.85)',
                      border: '1px solid rgba(240,196,90,0.38)',
                      width: 92,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 3,
                      ...setupAnim.itemStyle(
                        'sites',
                        viewedPlayer.siteOfPowerCards.length + hqIdx,
                        70,
                      ),
                    }}
                  >
                    <HqCardArt
                      sheetIndex={hDef.sheetIndex}
                      width={80}
                      onClick={() =>
                        setInspectTarget({ kind: 'hq', defId: hid })
                      }
                    />
                    <div
                      style={{
                        fontSize: '0.67rem',
                        fontWeight: 700,
                        textAlign: 'center',
                      }}
                    >
                      HQ: {hDef.title}
                    </div>
                    <button
                      className={`okc-btn ${canBuy ? 'okc-btn-gold' : ''}`}
                      disabled={!canBuy}
                      style={{
                        padding: '2px 6px',
                        fontSize: '0.68rem',
                        width: '100%',
                      }}
                      onClick={() =>
                        dispatchAction({
                          type: 'BUY_SITE_OF_POWER',
                          playerId: me.id,
                          targetId: hid,
                        })
                      }
                    >
                      🔑 {hDef.loreCost} Lore
                    </button>
                  </div>
                );
              })}
            </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Tactile Fanned Hand Dock for Active Local Player */}
      {!needsPassPlayCurtain &&
        (() => {
          const hasUnusedOccupiedSeason = (season: 'spring' | 'day' | 'autumn') =>
            me.occupiedKingdom.some(
              (slot) =>
                !slot.usedThisRound &&
                ALL_KINGDOM_CARDS[slot.kingdomDefId]?.season === season,
            );
          const hasDayAmbush =
            gameState.phase === 'summer_clash_day' &&
            Boolean(curClashRegion) &&
            gameState.regionCards[curClashRegion!].some(
              (rc) =>
                rc.ownerId === me.id &&
                rc.revealed &&
                !(rc.card.usedCommandsThisRound ?? []).includes('ambush') &&
                getCardCommands(gameState, me, rc.card).includes('ambush'),
            );

          const isCardPlayable = (votes: number, lore: number): boolean => {
            if (!isMyTurn) return false;
            switch (gameState.phase) {
              case 'spring_bids':
              case 'spring_region_cards':
              case 'summer_clash_tiebreak':
                return true;
              case 'spring_actions':
                return hasUnusedOccupiedSeason('spring');
              case 'summer_clash_day':
                return hasDayAmbush || hasUnusedOccupiedSeason('day');
              case 'summer_claim_reward':
                return (
                  curClashRegion === 'highlands' && (votes > 0 || lore > 0)
                );
              case 'autumn_actions':
                return (
                  (!me.governedThisRound && votes > 0) ||
                  (!me.journeyedThisRound && lore > 0) ||
                  hasUnusedOccupiedSeason('autumn')
                );
              default:
                return false;
            }
          };

          const idleHint = isTouch ? 'Tap 🔍 on a card to enlarge it' : 'Hover any card to inspect';
          const handHint = (() => {
            if (!isMyTurn) return isTouch ? 'Waiting for turn' : 'Waiting for turn — hover any card to read';
            switch (gameState.phase) {
              case 'spring_bids':
                return 'Select 1 card to Lock Secret Bid';
              case 'spring_region_cards':
                return isTouch ? 'Select a card, then tap a Region' : 'Select a card, then click a Region to deploy';
              case 'summer_clash_tiebreak':
                return 'Select 1 card to commit to Tiebreaker';
              case 'summer_clash_day':
                return hasDayAmbush
                  ? isTouch ? 'Select a card for Ambush' : 'Select a card for Ambush, or hover to inspect'
                  : idleHint;
              case 'summer_claim_reward':
                return curClashRegion === 'highlands'
                  ? 'Optional: select a card for Castle or Wilderness'
                  : idleHint;
              case 'autumn_actions':
                return !me.governedThisRound || !me.journeyedThisRound
                  ? 'Select a card to Govern (🗳️) or Journey (🔑)'
                  : idleHint;
              default:
                return idleHint;
            }
          })();

          const previewCard =
            (isTouch ? undefined : me.hand.find((c) => c.uid === hoveredHandCardUid)) ??
            me.hand.find((c) => c.uid === selectedHandCardUid) ??
            null;
          const previewDef = previewCard
            ? getEffectiveCardDef(previewCard)
            : null;
          const previewCommands = previewCard
            ? getCardCommands(gameState, me, previewCard)
            : [];
          const previewTraits = previewCard
            ? getCardTraits(gameState, me, previewCard)
            : [];

          const topDiscard =
            me.discard.length > 0 ? me.discard[me.discard.length - 1] : null;
          const topDiscardDef = topDiscard
            ? getEffectiveCardDef(topDiscard)
            : null;
          const topLost =
            me.lost.length > 0 ? me.lost[me.lost.length - 1] : null;
          const topLostDef = topLost ? getEffectiveCardDef(topLost) : null;

          return (
            <div className={`okc-hand-dock-panel ${previewCard ? 'has-preview' : ''}`}>
              <div className="okc-hand-header">
                <div className="okc-hand-title-group">
                  <span
                    className="okc-hand-faction-crest"
                    style={{ background: FACTIONS[me.faction].color }}
                  />
                  <span className="okc-panel-title">
                    {possessiveName(me.name)} Hand — {FACTIONS[me.faction].name}
                  </span>
                  <span className="okc-hand-count-pill">
                    {me.hand.length}/{me.handSize} Cards
                  </span>
                  <span
                    className={`okc-hand-hint-pill ${isMyTurn ? 'active' : ''}`}
                  >
                    {handHint}
                  </span>
                </div>

                <div className="okc-hand-tools" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  {gameState.phase === 'summer_clash_day' && isMyTurn && (!isPhone || canFlankNow) && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: '0.74rem',
                      }}
                    >
                      <span>Flank Target:</span>
                      <select
                        value={flankDestRegion}
                        onChange={(e) =>
                          setFlankDestRegion(e.target.value as RegionId)
                        }
                        style={{
                          background: '#0d1525',
                          color: '#fde68a',
                          border: '1px solid rgba(240,196,90,0.35)',
                          borderRadius: 5,
                          padding: '2px 6px',
                        }}
                      >
                        {REGIONS.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {gameState.phase === 'autumn_actions' &&
                    isMyTurn &&
                    !me.journeyedThisRound &&
                    selectedHandCardUid &&
                    (() => {
                      const sel = me.hand.find(
                        (c) => c.uid === selectedHandCardUid,
                      );
                      if (!sel || getCardLore(gameState, me, sel) <= 0)
                        return null;
                      return (
                        <button
                          className="okc-btn okc-btn-gold"
                          onClick={() =>
                            dispatchAction({
                              type: 'AUTUMN_JOURNEY',
                              playerId: me.id,
                              cardUid: sel.uid,
                            })
                          }
                        >
                          <Flame size={14} /> Journey with{' '}
                          {getEffectiveCardDef(sel).title} (+
                          {getCardLore(gameState, me, sel)} Lore)
                        </button>
                      );
                    })()}
                </div>
              </div>

              {/* Illuminated Parchment Live Card Readout */}
              <div className={`okc-hand-preview-strip ${previewCard ? '' : 'is-empty'}`}>
                {previewCard && previewDef ? (
                  <>
                    <span>
                      <strong style={{ color: '#fae09c' }}>
                        {previewDef.title}
                      </strong>{' '}
                      <span style={{ opacity: 0.72, textTransform: 'capitalize' }}>
                        ({previewDef.archetype.replace('_', ' ')})
                      </span>
                      {' • '}
                      ⚔️{getBidStrength(gameState, me, previewCard)} · 🗳️
                      {getCardVotes(gameState, me, previewCard)} · 🔑
                      {getCardLore(gameState, me, previewCard)}
                      {previewTraits.length > 0 && (
                        <span style={{ color: '#f6d27a' }}>
                          {' · '}
                          {previewTraits
                            .map((t) => t[0].toUpperCase() + t.slice(1))
                            .join(', ')}
                        </span>
                      )}
                      {previewCommands.length > 0 && (
                        <span style={{ color: '#93c5fd' }}>
                          {' · '}
                          {previewCommands
                            .map((c) => c.replace('_', ' '))
                            .join(', ')}
                        </span>
                      )}
                      {previewDef.rulesText && (
                        <span style={{ color: '#e9e1ce' }}>
                          {' — '}
                          {previewDef.rulesText}
                        </span>
                      )}
                    </span>
                  </>
                ) : (
                  <span className="okc-hand-preview-empty">
                    Hover or select a Faction Card in your hand to inspect its
                    abilities, traits, and commands. Click Deck, Discard, or Lost
                    stacks to browse piles.
                  </span>
                )}
              </div>

              {/* Flanking Deck + Fanned Hand + Discard/Lost Stacks */}
              <div className="okc-hand-dock">
                {/* Left Flank: Draw Deck Stack */}
                <div className={`okc-pile-group ${setupAnim.waveClass('factions', 'slide')}`}>
                  <button
                    type="button"
                    className={`okc-pile-stack ${
                      me.deck.length === 0 ? 'pile-empty' : ''
                    } ${me.deck.length >= 2 ? 'has-cards' : ''} ${
                      me.deck.length >= 5 ? 'deep-stack' : ''
                    }`}
                    onClick={() => setPileModalTab('deck')}
                    title={`${possessiveName(me.name)} Draw Deck (${me.deck.length} cards) — click for deck & attrition info`}
                  >
                    {me.deck.length > 0 ? (
                      <div className="okc-pile-art-clip">
                        <FactionCardArt
                          faction={me.faction}
                          sheetIndex={19}
                          faceDown
                          fluid
                        />
                      </div>
                    ) : (
                      <span>Empty Deck</span>
                    )}
                    <span className="okc-pile-label">
                      Deck {me.deck.length}
                    </span>
                  </button>
                </div>

                {/* Center: Symmetrical Fanned Hand (shared hub CardHandFan) */}
                <CardHandFan
                  className="okc-hand-fan"
                  items={me.hand}
                  getKey={(card) => card.uid}
                  maxStepDeg={3.6}
                  maxHalfSpreadDeg={11}
                  arcDepth={2.4}
                  maxDropPx={20}
                  ariaLabel={`${possessiveName(me.name)} hand`}
                  isSelected={(card) => selectedHandCardUid === card.uid}
                  isPlayable={(card) =>
                    isCardPlayable(
                      getCardVotes(gameState, me, card),
                      getCardLore(gameState, me, card),
                    )
                  }
                  isDim={(card) =>
                    !isCardPlayable(
                      getCardVotes(gameState, me, card),
                      getCardLore(gameState, me, card),
                    )
                  }
                  getSlotClassName={() => setupAnim.waveClass('hand', 'deal')}
                  getSlotStyle={(_, idx) => setupAnim.itemStyle('hand', idx, 70)}
                  getCardClassName={(card) => {
                    const assignedRegion = REGION_IDS.find(
                      (r) => regionDraft[r] === card.uid,
                    );
                    return `okc-fan-card${assignedRegion ? ' assigned' : ''}`;
                  }}
                  empty={
                    <div className="okc-hand-empty">
                      No cards remaining in hand.
                    </div>
                  }
                  renderItem={(card: CardInstance) => {
                    const cDef = getEffectiveCardDef(card);
                    const isSelected = selectedHandCardUid === card.uid;
                    const assignedRegion = REGION_IDS.find(
                      (r) => regionDraft[r] === card.uid,
                    );
                    const strength = getBidStrength(gameState, me, card);
                    const votes = getCardVotes(gameState, me, card);
                    const lore = getCardLore(gameState, me, card);
                    const traits = getCardTraits(gameState, me, card);

                    return (
                      <div
                        className="okc-fan-card-body"
                        onMouseEnter={() => setHoveredHandCardUid(card.uid)}
                        onMouseLeave={() =>
                          setHoveredHandCardUid((cur) =>
                            cur === card.uid ? null : cur,
                          )
                        }
                      >
                        {assignedRegion ? (
                          <span className="okc-fan-badge region">
                            →{' '}
                            {REGIONS.find((r) => r.id === assignedRegion)
                              ?.name.replace(/^The /, '')}
                          </span>
                        ) : isSelected ? (
                          <span className="okc-fan-badge selected-pip">
                            Selected
                          </span>
                        ) : null}

                        <button
                          type="button"
                          className="okc-fan-select-btn"
                          aria-pressed={isSelected}
                          onFocus={() => setHoveredHandCardUid(card.uid)}
                          onBlur={() =>
                            setHoveredHandCardUid((cur) =>
                              cur === card.uid ? null : cur,
                            )
                          }
                          onClick={() =>
                            setSelectedHandCardUid(isSelected ? null : card.uid)
                          }
                        >
                          <div className="okc-fan-card-frame">
                            <div className="okc-fan-card-art">
                              <FactionCardArt
                                faction={card.originalFaction}
                                sheetIndex={cDef.sheetIndex}
                                fluid
                              />
                            </div>
                            <div className="okc-fan-card-footer">
                              <div
                                className="okc-fan-card-title"
                                title={cDef.title}
                              >
                                {cDef.title}
                              </div>
                              <div className="okc-fan-card-stats">
                                {isPhone
                                  ? `⚔️${strength} 🗳️${votes} 🔑${lore}`
                                  : <>⚔️{strength} · 🗳️{votes} · 🔑{lore}</>}
                                {!isPhone && traits.includes('pathfinder') ? ' · 🧭' : ''}
                                {!isPhone && traits.includes('invulnerable') ? ' · 🛡️' : ''}
                                {!isPhone && traits.includes('resilient') ? ' · ♻️' : ''}
                              </div>
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          className="okc-fan-zoom-btn"
                          title={`Inspect ${cDef.title}`}
                          aria-label={`Inspect ${cDef.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectTarget({
                              kind: 'faction',
                              defId: card.defId,
                            });
                          }}
                        >
                          <ZoomIn size={12} />
                        </button>
                      </div>
                    );
                  }}
                />

                {/* Right Flank: Discard & Lost Piles */}
                <div className="okc-pile-group">
                  <button
                    type="button"
                    className={`okc-pile-stack ${
                      me.discard.length === 0 ? 'pile-empty' : ''
                    } ${me.discard.length >= 2 ? 'has-cards' : ''} ${
                      me.discard.length >= 5 ? 'deep-stack' : ''
                    }`}
                    onClick={() => setPileModalTab('discard')}
                    title={`${possessiveName(me.name)} Discard Pile (${me.discard.length} cards) — click to inspect`}
                  >
                    {topDiscard && topDiscardDef ? (
                      <div className="okc-pile-art-clip">
                        <FactionCardArt
                          faction={topDiscard.originalFaction}
                          sheetIndex={topDiscardDef.sheetIndex}
                          fluid
                        />
                      </div>
                    ) : (
                      <span>Discard</span>
                    )}
                    <span className="okc-pile-label">
                      Discard {me.discard.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`okc-pile-stack pile-lost ${
                      me.lost.length === 0 ? 'pile-empty' : ''
                    } ${me.lost.length >= 2 ? 'has-cards' : ''} ${
                      me.lost.length >= 5 ? 'deep-stack' : ''
                    }`}
                    onClick={() => setPileModalTab('lost')}
                    title={`${possessiveName(me.name)} Lost Pile (${me.lost.length} cards) — click to inspect`}
                  >
                    {topLost && topLostDef ? (
                      <div className="okc-pile-art-clip">
                        <FactionCardArt
                          faction={topLost.originalFaction}
                          sheetIndex={topLostDef.sheetIndex}
                          fluid
                        />
                      </div>
                    ) : (
                      <span>Lost</span>
                    )}
                    <span className="okc-pile-label">
                      Lost {me.lost.length}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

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

const CardInspectModal: React.FC<{
  target: InspectTarget;
  onClose: () => void;
}> = ({ target, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div
      className="okc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Card Inspector"
      onClick={onClose}
    >
      <div
        className="okc-modal-box okc-inspect-box"
        style={{ maxWidth: 520, textAlign: 'center' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <strong style={{ color: '#f8dc94' }}>Card Inspector</strong>
          <button className="okc-btn" onClick={onClose} aria-label="Close Card Inspector">
            <X size={15} /> Close
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
          {target.kind === 'faction' && FACTION_CARDS[target.defId] && (
            <FactionCardArt
              faction={FACTION_CARDS[target.defId].faction}
              sheetIndex={FACTION_CARDS[target.defId].sheetIndex}
              width={290}
            />
          )}
          {target.kind === 'hq' && HQ_CARDS[target.defId] && (
            <HqCardArt sheetIndex={HQ_CARDS[target.defId].sheetIndex} width={290} />
          )}
          {target.kind === 'tactic' && TACTICS[target.defId] && (
            <TacticTileArt
              sheetIndex={TACTICS[target.defId].sheetIndex}
              width={360}
            />
          )}
          {target.kind === 'kingdom' && ALL_KINGDOM_CARDS[target.defId] && (
            <KingdomCardArt defId={target.defId} width={380} />
          )}
        </div>

        <div style={{ fontSize: '0.88rem', color: '#e2e8f0', lineHeight: 1.45 }}>
          {target.kind === 'faction' && FACTION_CARDS[target.defId]?.rulesText}
          {target.kind === 'hq' && HQ_CARDS[target.defId]?.rulesText}
          {target.kind === 'tactic' && TACTICS[target.defId]?.rulesText}
          {target.kind === 'kingdom' && ALL_KINGDOM_CARDS[target.defId]?.rulesText}
        </div>
      </div>
    </div>,
    document.body,
  );
};

const CompendiumModal: React.FC<{
  tab: 'rules' | 'factions' | 'kingdom' | 'wild';
  setTab: (t: 'rules' | 'factions' | 'kingdom' | 'wild') => void;
  onClose: () => void;
  onInspect: (t: InspectTarget) => void;
}> = ({ tab, setTab, onClose, onInspect }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div
      className="okc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Rules and Card Compendium"
      onClick={onClose}
    >
      <div className="okc-modal-box" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(
              [
                ['rules', 'Season Rules'],
                ['factions', '4 Factions & Sites of Power'],
                ['kingdom', '51 Base Kingdom Cards'],
                ['wild', '15 Wild Kingdom Cards'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                className={`okc-btn ${tab === id ? 'okc-btn-gold' : ''}`}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <button className="okc-btn" onClick={onClose}>
            <X size={15} /> Close
          </button>
        </div>

        {tab === 'rules' && (
          <div style={{ fontSize: '0.86rem', lineHeight: 1.55, color: '#e5e7eb' }}>
            <h3 style={{ color: '#f8dc94', marginTop: 0 }}>
              How a Year Plays in The Old King’s Crown
            </h3>
            <p>
              <strong>Goal:</strong> Accrue the most <strong>Influence (👑)</strong>{' '}
              across 4, 5, or 6 Years. Ties break in favour of the{' '}
              <strong>Kingdom’s Favour (⚜️)</strong> holder, then highest on the
              Order Track.
            </p>
            <ul>
              <li>
                <strong>Start of the Year (Years 2+):</strong> Draw up to your Hand
                Size (reshuffling Discard triggers <em>Attrition</em>, reducing Hand
                Size by 1 down to 3). Adjust Order Track descending by Influence
                (reversing tied order).
              </li>
              <li>
                <strong>Spring:</strong> (1) Secretly Bid 1 Hand card to acquire a
                Kingdom Card from the Great Road, Steal an opponent’s Occupied
                Kingdom Card with higher Strength, or return Bid to Hand. (2) Place
                Heralds in turn order. (3) Secretly place 1 Faction Card next to
                Highlands, Plateau, and Lowlands. (4) Deploy Supporters (+1 Clash
                Strength each) and trigger Spring Actions.
              </li>
              <li>
                <strong>Summer:</strong> The player <em>last</em> on the Order Track
                places Clash Markers I, II, III. Each Region reveals cards, runs Day
                Actions (<strong>Ambush</strong>, <strong>Retreat</strong>,{' '}
                <strong>Flank</strong>), triggers Night Effects &{' '}
                <strong>Deadly</strong> (blocked by <strong>Invulnerable</strong>;{' '}
                <strong>Resilient</strong> goes to Discard instead of Lost), and
                awards the winner a Location’s Herald Reward + Location Reward.
              </li>
              <li>
                <strong>Autumn:</strong> In turn order, <strong>Govern</strong> once
                (add Votes to Relics, Secrets, or Oaths), <strong>Journey</strong>{' '}
                once (send card to Lost — or Discard if <strong>Pathfinder</strong>{' '}
                — for Lore 🔑), buy Site of Power upgrades, and use{' '}
                <strong>Rally</strong> / <strong>Deploy</strong>.
              </li>
              <li>
                <strong>Winter:</strong> Heralds return, Map Supporters move to
                Lost, Deployed cards shed 1 Influence to stay Active, and all other
                Active cards Discard.
              </li>
            </ul>
          </div>
        )}

        {tab === 'factions' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {FACTION_LIST.map((fid) => (
              <div key={fid}>
                <h4 style={{ margin: '0 0 6px', color: FACTIONS[fid].accent }}>
                  {FACTIONS[fid].name} — Favour: {FACTIONS[fid].favourTitle}
                </h4>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {Object.values(FACTION_CARDS)
                    .filter((c) => c.faction === fid && !!c.loreCost)
                    .map((c) => (
                      <FactionCardArt
                        key={c.id}
                        faction={fid}
                        sheetIndex={c.sheetIndex}
                        width={110}
                        onClick={() =>
                          onInspect({ kind: 'faction', defId: c.id })
                        }
                      />
                    ))}
                  {Object.values(HQ_CARDS)
                    .filter((h) => h.faction === fid)
                    .map((h) => (
                      <HqCardArt
                        key={h.id}
                        sheetIndex={h.sheetIndex}
                        width={110}
                        onClick={() => onInspect({ kind: 'hq', defId: h.id })}
                      />
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'kingdom' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {BASE_KINGDOM_CARDS.map((k) => (
              <KingdomCardArt
                key={k.id}
                defId={k.id}
                width={168}
                onClick={() => onInspect({ kind: 'kingdom', defId: k.id })}
              />
            ))}
          </div>
        )}

        {tab === 'wild' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {WILD_KINGDOM_CARDS.map((k) => (
              <KingdomCardArt
                key={k.id}
                defId={k.id}
                width={185}
                onClick={() => onInspect({ kind: 'kingdom', defId: k.id })}
              />
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};

const HandPileModal: React.FC<{
  player: OkcPlayerState;
  tab: 'deck' | 'discard' | 'lost';
  setTab: (t: 'deck' | 'discard' | 'lost') => void;
  onClose: () => void;
  onInspect: (t: InspectTarget) => void;
}> = ({ player, tab, setTab, onClose, onInspect }) => {
  const cardsToShow = tab === 'discard' ? player.discard : player.lost;
  return createPortal(
    <div
      className="okc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Hand Piles Inspector"
      onClick={onClose}
    >
      <div
        className="okc-modal-box"
        style={{ maxWidth: 720 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              className={`okc-btn ${tab === 'deck' ? 'okc-btn-gold' : ''}`}
              onClick={() => setTab('deck')}
            >
              Draw Deck ({player.deck.length})
            </button>
            <button
              className={`okc-btn ${tab === 'discard' ? 'okc-btn-gold' : ''}`}
              onClick={() => setTab('discard')}
            >
              Discard ({player.discard.length})
            </button>
            <button
              className={`okc-btn ${tab === 'lost' ? 'okc-btn-gold' : ''}`}
              onClick={() => setTab('lost')}
            >
              Lost ({player.lost.length})
            </button>
          </div>
          <button className="okc-btn" onClick={onClose}>
            <X size={15} /> Close
          </button>
        </div>

        {tab === 'deck' ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 18,
              flexWrap: 'wrap',
              padding: '8px 4px',
            }}
          >
            <FactionCardArt
              faction={player.faction}
              sheetIndex={19}
              faceDown
              width={96}
            />
            <div style={{ flex: 1, minWidth: 220, fontSize: '0.86rem', lineHeight: 1.55 }}>
              <div style={{ fontWeight: 800, color: '#f8dc94', marginBottom: 4 }}>
                {possessiveName(player.name)} Draw Deck — {player.deck.length}{' '}
                {player.deck.length === 1 ? 'Card' : 'Cards'} Remaining
              </div>
              <p style={{ margin: '0 0 8px', color: '#d8d0be' }}>
                Deck order is secret. At the Start of each Year you draw up to
                your Hand Size (<strong>{player.handSize}</strong>).
              </p>
              <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.8rem' }}>
                <strong>Attrition:</strong> Whenever your Draw Deck empties and
                you reshuffle your Discard pile, your maximum Hand Size decreases
                by 1 (down to a minimum of 3).
              </p>
            </div>
          </div>
        ) : cardsToShow.length === 0 ? (
          <div
            style={{
              padding: '24px 12px',
              textAlign: 'center',
              color: 'rgba(226, 214, 188, 0.68)',
              fontSize: '0.86rem',
            }}
          >
            No cards in {tab === 'discard' ? 'Discard' : 'Lost'} pile.
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {cardsToShow.map((card) => {
              const def = getEffectiveCardDef(card);
              return (
                <div
                  key={card.uid}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    width: 108,
                  }}
                >
                  <FactionCardArt
                    faction={card.originalFaction}
                    sheetIndex={def.sheetIndex}
                    width={102}
                    onClick={() =>
                      onInspect({ kind: 'faction', defId: card.defId })
                    }
                    title={`Click to inspect ${def.title}`}
                  />
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: '#f5e4bc',
                      textAlign: 'center',
                    }}
                  >
                    {def.title}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
};
