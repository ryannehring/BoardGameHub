import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  Crown,
  Flame,
  GraduationCap,
  HeartPulse,
  HelpCircle,
  Keyboard,
  Landmark,
  Layers,
  Link2,
  Map as MapIcon,
  Minus,
  Play,
  Plus,
  Radio,
  Scale,
  ShoppingBag,
  Sparkles,
  Swords,
  Trophy,
  Users,
  Vote,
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
import { runHegemonyAiStep } from './ai';
import { HEGEMONY_CUTOUT_ASSETS } from './cutoutAssets';
import { HegemonyPhone, PhonePicture } from './HegemonyPhone';
import {
  CAPITALIST_WEALTH_THRESHOLDS,
  computeTaxMultiplier,
  getForeignImportPrice,
  getMinWageLevel,
  getPublicSectorLimit,
  getPublicServicePrice,
  GOOD_META,
  HEGEMONY_ASSETS,
  INDUSTRY_META,
  POLICY_DEFS,
  POLICY_ORDER,
  ROLE_META,
} from './data';
import {
  canFormUnion,
  continueFromProduction,
  continueFromScoring,
  createHegemonyGame,
  forceResolveElection,
  getActiveRole,
  getAdjacentSections,
  getElectionTally,
  getOpenSlotForWorker,
  getPopulation,
  getStateTreasury,
  getStorageCap,
  getTotalWorkersForClass,
  isCompanyOperational,
  performBasicAction,
  performFreeAction,
  playActionCardEffect,
  submitElectionVote,
} from './engine';
import {
  buyOffers,
  movableWorkers,
  openCompaniesFor,
  phoneActions,
  validPicks,
  withPicks,
  type ActionKey,
  type BuySource,
  type Pick,
} from './phoneActions';
import type {
  CompanyInstance,
  HegemonyCard,
  HegemonyState,
  Industry,
  MarketGoodType,
  PolicyId,
  PolicySection,
  RoleId,
  WageLevel,
  WorkerSkill,
  WorkerToken,
} from './types';
import './hegemonyTheme.css';

function getWorkerCutoutSprite(owner: 'working' | 'middle', skill: WorkerSkill): string {
  if (owner === 'working') {
    return skill === 'unskilled'
      ? HEGEMONY_CUTOUT_ASSETS.workers.workingUnskilled
      : HEGEMONY_CUTOUT_ASSETS.workers.workingSkilled;
  }
  return skill === 'unskilled'
    ? HEGEMONY_CUTOUT_ASSETS.workers.middleUnskilled
    : HEGEMONY_CUTOUT_ASSETS.workers.middleSkilled;
}

const GAME_ID = 'hegemony';

const ROLES_FOR_COUNT: Record<2 | 3 | 4, RoleId[]> = {
  2: ['working', 'capitalist'],
  3: ['working', 'middle', 'capitalist'],
  4: ['working', 'middle', 'capitalist', 'state'],
};

const ALL_INDUSTRIES: Industry[] = ['agriculture', 'luxury', 'healthcare', 'education', 'media'];
const MARKET_GOODS: MarketGoodType[] = ['food', 'luxury', 'health', 'education'];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Small uppercase label over a group of desktop console buttons. */
const CONSOLE_LABEL: React.CSSProperties = { fontSize: 10, fontWeight: 800, color: '#cbd5e1', marginBottom: 4 };

const HEGEMONY_SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'Preparing Nation Board & Politics Table…', delayMs: 0 },
  { id: 'policies', label: 'Setting Starting Policies & Class Boards…', delayMs: 360 },
  { id: 'economy', label: 'Opening Companies, Public Services & Markets…', delayMs: 920 },
  { id: 'hand', label: 'Dealing Action Cards & Opening Hand…', delayMs: 1520 },
];

function getCardEffectBadges(card: HegemonyCard): string[] {
  const badges: string[] = [];
  for (const eff of card.effects) {
    switch (eff.kind) {
      case 'gain_money':
        badges.push(`+${eff.amount ?? 0}₻`);
        break;
      case 'tax_subsidy':
        badges.push(`+${eff.amount ?? 0}₻ Cap`);
        break;
      case 'gain_influence':
        badges.push(`+${eff.amount ?? 1}🟣`);
        break;
      case 'gain_vp':
        badges.push(`+${eff.amount ?? 1} VP`);
        break;
      case 'gain_good': {
        const g = eff.good ?? 'food';
        badges.push(`+${eff.amount ?? 1} ${GOOD_META[g].short}`);
        break;
      }
      case 'gain_prosperity':
        badges.push(`+${eff.amount ?? 1} Prosp`);
        break;
      case 'gain_legitimacy':
        badges.push(
          eff.targetRole && eff.targetRole !== 'state'
            ? `+${eff.amount ?? 1} ${ROLE_META[eff.targetRole].shortName}`
            : `+${eff.amount ?? 1} All Legit`
        );
        break;
      case 'add_voting_cubes':
        badges.push(`+${eff.amount ?? 3} Cubes`);
        break;
      case 'spawn_worker':
        badges.push(`+${eff.amount ?? 1} Worker`);
        break;
      case 'install_machinery':
        badges.push('Machinery');
        break;
      case 'build_coop_farm':
        badges.push('Co-op Farm');
        break;
      case 'strike_wave':
        badges.push('Strike');
        break;
      case 'public_investment':
        badges.push(`+${eff.amount ?? 3} Public`);
        break;
      default:
        break;
    }
  }
  return badges;
}

const HEGEMONY_HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '7'], label: 'Select Action Card in your Hand' },
  { keys: ['P'], label: 'Peek Board during cutscene or Sell confirmation' },
  { keys: ['H'], label: 'Hide / Show Action Card Hand dock' },
  { keys: ['L'], label: 'Toggle Chronicle Log drawer' },
  { keys: ['G'], label: 'Open Rules & Official Player Aids' },
  { keys: ['C'], label: 'Toggle Action Cutscenes ON / OFF' },
  { keys: ['?'], label: 'Open or close Keyboard Hotkeys' },
  { keys: ['Esc'], label: 'Close modals or zoomed reference sheets' },
];

interface HegClashEvent {
  id: number;
  title: string;
  subtitle: string;
  role: RoleId;
  badge: string;
  round: number;
}

export const HegemonyApp: React.FC<GameAppProps> = ({ initialRoomCode, onBackHome }) => {
  const [gameState, setGameState] = useState<HegemonyState | null>(null);
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [setupMode, setSetupMode] = useState<'solo' | 'local' | 'lan'>(initialRoomCode ? 'lan' : 'solo');
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(4);
  const [soloRole, setSoloRole] = useState<RoleId>('working');
  const [soloName, setSoloName] = useState('Player 1');
  const [localNames, setLocalNames] = useState<Record<RoleId, string>>({
    working: 'Working Class',
    middle: 'Middle Class',
    capitalist: 'Capitalist Class',
    state: 'The State',
  });
  const [seedInput, setSeedInput] = useState('');

  // LAN setup state
  const [lanPlayerName, setLanPlayerName] = useState('Citizen');
  const [joinCodeInput, setJoinCodeInput] = useState(initialRoomCode ?? '');
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [linkCopyState, setLinkCopyState] = useState<'copied' | 'failed' | null>(null);

  // Active turn UI state
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [immediateVoteToggle, setImmediateVoteToggle] = useState(false);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [buyGood, setBuyGood] = useState<MarketGoodType>('health');
  // Desktop buy box: no seller or quantity is chosen until the player picks one.
  const [buySource, setBuySource] = useState<BuySource | null>(null);
  const [buyQty, setBuyQty] = useState<number | null>(null);
  // Desktop Assign Workers: up to 3 queued moves, sent together as one basic action.
  const [assignPicks, setAssignPicks] = useState<Pick[]>([]);
  const [assignNote, setAssignNote] = useState<string | null>(null);
  // Desktop Sell a Company: the company waiting for the player's confirmation.
  const [sellUid, setSellUid] = useState<string | null>(null);
  const [sellPeek, setSellPeek] = useState(false);
  const [eduTargetSkill, setEduTargetSkill] = useState<Industry>('agriculture');

  // Election bid state
  const [voteStance, setVoteStance] = useState<'favor' | 'against'>('favor');
  const [voteInfBid, setVoteInfBid] = useState(0);

  // Modals
  const [showGuide, setShowGuide] = useState(false);
  const [guideTab, setGuideTab] = useState<'rules' | RoleId>('rules');
  const [zoomAsset, setZoomAsset] = useState<{ title: string; url: string } | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [handTucked, setHandTucked] = useState(false);
  const [pileModal, setPileModal] = useState<'deck' | 'discard' | null>(null);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('hegemony');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [clashEvent, setClashEvent] = useState<HegClashEvent | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  const lastCutsceneSeqRef = useRef<number | null>(null);
  const hegHotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});

  const lan = useLanRoom<HegemonyState>({
    gameType: GAME_ID,
    initialRoomCode,
    maxPlayers: 4,
    setLocalState: setGameState,
    onStateSync: (nextState) => {
      if (nextState) setGameState(nextState);
    },
  });

  useEffect(() => {
    if (gameState || lan.phase === 'lobby') return;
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
  }, [gameState, lan.phase]);

  // Keep soloRole valid if playerCount changes
  useEffect(() => {
    if (!ROLES_FOR_COUNT[playerCount].includes(soloRole)) {
      setSoloRole('working');
    }
  }, [playerCount, soloRole]);

  // Auto-select first card in active hand whenever active player/turn changes
  useEffect(() => {
    if (!gameState || gameState.phase !== 'action') return;
    const role = getActiveRole(gameState);
    const hand = gameState.players[role].hand;
    if (!hand.some((c) => c.id === selectedCardId)) {
      setSelectedCardId(hand[0]?.id ?? null);
    }
    setSelectedWorkerId(null);
  }, [gameState, selectedCardId]);

  // Every new turn starts the desktop choices afresh: queued workers, chosen seller, pending sale.
  const turnKey = gameState
    ? `${gameState.seed}:${gameState.round}:${gameState.actionTurn}:${gameState.activeRoleIndex}:${gameState.phase}`
    : '';
  useEffect(() => {
    setAssignPicks([]);
    setAssignNote(null);
    setBuySource(null);
    setBuyQty(null);
    setSellUid(null);
  }, [turnKey]);

  // Sync election stance default when a new election opens
  useEffect(() => {
    if (!gameState?.activeElection) return;
    const el = gameState.activeElection;
    const myRole =
      (lan.roomId ? (lan.controlledPlayerId as RoleId | null) : null) ??
      gameState.turnOrder.find((r) => !gameState.players[r].isAi && !el.confirmedRoles.includes(r)) ??
      gameState.turnOrder[0];
    setVoteStance(el.stances[myRole] ?? 'favor');
    setVoteInfBid(0);
  }, [gameState?.activeElection?.policyId, gameState?.activeElection?.targetSection, lan.roomId, lan.controlledPlayerId]);

  // Staged tabletop setup animation: board -> policies -> economy -> hand
  const setupAnim = useSetupChoreography({
    matchKey: gameState ? `${gameState.seed}-${setupRunSeq}` : null,
    waves: HEGEMONY_SETUP_WAVES,
    enabled: Boolean(gameState && gameState.round === 1 && gameState.phase !== 'game_over'),
    settleDurationMs: 560,
  });

  // Escape / Space skips setup animation when no form input is focused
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

  // Surface structured Election / Strike / Demonstration / Union cutscenes (never parsed from logs)
  useEffect(() => {
    if (!gameState) {
      lastCutsceneSeqRef.current = null;
      setClashEvent(null);
      setClashPeek(false);
      return;
    }
    const ev = gameState.lastCutscene ?? null;
    const prevSeq = lastCutsceneSeqRef.current;
    const curSeq = ev?.seq ?? 0;
    lastCutsceneSeqRef.current = curSeq;
    if (prevSeq === null || !ev || curSeq <= prevSeq || !cutscenesEnabled) return;

    const isElection = ev.kind === 'election';
    setClashEvent({
      id: ev.seq,
      title: isElection ? 'Parliamentary Vote Resolved!' : 'Civic Action & Labor Clash!',
      subtitle: ev.summary,
      role: ev.role,
      badge: isElection ? 'ELECTION RESULT' : 'CIVIC ACTION',
      round: ev.round,
    });
    setClashPeek(false);
  }, [gameState, cutscenesEnabled]);

  useEffect(() => {
    if (!cutscenesEnabled) {
      setClashEvent(null);
      setClashPeek(false);
    }
  }, [cutscenesEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => hegHotkeyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Smooth AI stepping in local/solo mode (paused while setup waves or civic cutscene animate)
  useEffect(() => {
    if (!gameState || gameState.phase === 'game_over' || lan.roomId || setupAnim.isAnimating || clashEvent) return;
    if (gameState.activeElection) return;
    if (gameState.phase !== 'action') return;
    const role = getActiveRole(gameState);
    if (!gameState.players[role].isAi) return;

    const timer = setTimeout(() => {
      setGameState((prev) => (prev ? runHegemonyAiStep(prev) : prev));
    }, 520);
    return () => clearTimeout(timer);
  }, [gameState, lan.roomId, setupAnim.isAnimating, clashEvent]);

  const { mutateShared } = lan;

  const handleCopyInvite = async () => {
    const ok = await copyTextToClipboard(buildRoomInviteUrl());
    setLinkCopyState(ok ? 'copied' : 'failed');
    setTimeout(() => setLinkCopyState(null), 2200);
  };

  const handleStartSolo = () => {
    const roles = ROLES_FOR_COUNT[playerCount];
    const seats: Partial<Record<RoleId, { name: string; isAi: boolean }>> = {};
    for (const r of roles) {
      seats[r] = {
        name: r === soloRole ? soloName.trim() || ROLE_META[r].name : `${ROLE_META[r].shortName} AI`,
        isAi: r !== soloRole,
      };
    }
    const fresh = createHegemonyGame({
      playerCount,
      seats,
      seed: resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    setGameState(fresh);
    setUrlParams(GAME_ID, null);
  };

  const handleStartLocal = () => {
    const roles = ROLES_FOR_COUNT[playerCount];
    const seats: Partial<Record<RoleId, { name: string; isAi: boolean }>> = {};
    for (const r of roles) {
      seats[r] = {
        name: localNames[r].trim() || ROLE_META[r].name,
        isAi: false,
      };
    }
    const fresh = createHegemonyGame({
      playerCount,
      seats,
      seed: resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    setGameState(fresh);
    setUrlParams(GAME_ID, null);
  };

  const handleStartLan = async () => {
    if (!lan.lobby || lan.lobby.members.length < 2) {
      lan.setError('Need 2 to 4 players in the lobby to launch.');
      return;
    }
    const count = Math.min(4, Math.max(2, lan.lobby.members.length)) as 2 | 3 | 4;
    const roles = ROLES_FOR_COUNT[count];
    const seats: Partial<Record<RoleId, { name: string; isAi: boolean }>> = {};
    const owners: Record<string, string> = {};
    roles.forEach((r, idx) => {
      const m = lan.lobby!.members[idx];
      seats[r] = { name: m?.name || ROLE_META[r].name, isAi: !m };
      if (m) owners[r] = m.clientId;
    });
    const fresh = createHegemonyGame({
      playerCount: count,
      seats,
      seed: resolveGameSeed(seedInput),
    });
    setSetupRunSeq((n) => n + 1);
    await lan.startGame(fresh, owners);
  };

  const handleResetToSetup = async () => {
    if (lan.roomId) await lan.leaveRoom();
    setGameState(null);
    setSelectedCardId(null);
    setSelectedWorkerId(null);
    setPileModal(null);
  };

  // ============================================================================
  // LAN LOBBY SCREEN
  // ============================================================================
  if (lan.roomId && lan.phase === 'lobby' && lan.lobby) {
    const isHost = lan.lobby.hostClientId === lan.clientId;
    const canStart = lan.lobby.members.length >= 2 && lan.lobby.members.length <= 4;
    const lobbyCount = Math.min(4, Math.max(2, lan.lobby.members.length)) as 2 | 3 | 4;
    const assignedRoles = ROLES_FOR_COUNT[lobbyCount];

    return (
      <div className="heg-shell heg-setup" style={{ padding: '24px 16px' }}>
        <div style={{ maxWidth: 820, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="heg-setup-hero" style={{ backgroundImage: `url(${HEGEMONY_ASSETS.cover})` }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#fde68a', letterSpacing: '0.12em' }}>
              LAN MULTIPLAYER LOBBY · ROOM {lan.roomId}
            </div>
            <h1 className="font-display" style={{ margin: '4px 0 4px', fontSize: 28 }}>
              Hegemony: Lead Your Class to Victory
            </h1>
            <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1' }}>
              2–4 Players. Roles assign automatically by seat order (Working → Middle → Capitalist → State).
            </p>
          </div>

          <div className="heg-panel" style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#86efac', fontWeight: 800 }}>
              <Wifi size={15} /> {lan.lobby.members.length}/4 Players ({lan.clientsCount} online)
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="heg-btn heg-btn-gold" onClick={handleCopyInvite}>
                {linkCopyState === 'copied' ? <Check size={14} /> : <Link2 size={14} />}
                {linkCopyState === 'copied' ? 'Invite Copied!' : linkCopyState === 'failed' ? 'Copy failed' : 'Copy Invite Link'}
              </button>
              <button type="button" className="heg-btn" onClick={handleResetToSetup}>
                Leave Lobby
              </button>
            </div>
          </div>

          <div className="heg-panel" style={{ padding: 16 }}>
            <div className="heg-section-title" style={{ marginBottom: 10 }}>
              SEATED CITIZENS
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              {lan.lobby.members.map((m, i) => {
                const role = assignedRoles[i] ?? 'state';
                const rm = ROLE_META[role];
                return (
                  <div
                    key={m.clientId}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      background: rm.bg,
                      border: `1.5px solid ${rm.color}`,
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 800, color: rm.accent }}>{rm.name}</div>
                    <div style={{ fontSize: 14, fontWeight: 800, marginTop: 2 }}>{m.name}</div>
                  </div>
                );
              })}
            </div>
            {lan.error && <p style={{ color: '#fca5a5', marginTop: 10, fontSize: 12.5 }}>{lan.error}</p>}
            <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
              {isHost ? (
                <button type="button" className="heg-btn heg-btn-gold" disabled={!canStart} onClick={handleStartLan}>
                  <Play size={14} /> Launch {lobbyCount}-Player Match
                </button>
              ) : (
                <span style={{ fontSize: 12.5, color: '#94a3b8' }}>Waiting for host to launch...</span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SETUP SCREEN
  // ============================================================================
  if (!gameState) {
    const activeRoles = ROLES_FOR_COUNT[playerCount];
    return (
      <div className="heg-shell heg-setup" style={{ padding: '22px 16px 36px' }}>
        <div style={{ maxWidth: 960, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="heg-btn" onClick={onBackHome}>
              <ArrowLeft size={14} /> Back to Board Game Hub
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="heg-btn"
                onClick={() => {
                  setGuideTab('rules');
                  setShowGuide(true);
                }}
              >
                <BookOpen size={14} /> Official Player Aids
              </button>
              <button
                type="button"
                className="heg-btn"
                onClick={() => setZoomAsset({ title: 'Official Hegemony Main Board', url: HEGEMONY_ASSETS.board })}
              >
                <MapIcon size={14} /> Preview Board
              </button>
            </div>
          </div>

          <div className="heg-setup-hero" style={{ backgroundImage: `url(${HEGEMONY_ASSETS.cover})` }}>
            <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: '0.14em', color: '#fde68a', textTransform: 'uppercase' }}>
              Asymmetric Politico-Economic Simulation • 2–4 Players • 5 Rounds
            </div>
            <h1 className="font-display" style={{ margin: '6px 0 8px', fontSize: 34, color: '#fff' }}>
              Hegemony: Lead Your Class to Victory
            </h1>
            <p style={{ margin: 0, maxWidth: 650, fontSize: 13.5, color: '#dbe7f4', lineHeight: 1.5 }}>
              Command the Working Class, Middle Class, Capitalist Class, or the State across 7 interlocking national
              policies, photographic private &amp; public companies, parliamentary voting bag elections, taxation,
              strikes, exports, and IMF debt crises.
            </p>
          </div>

          {/* Mode Selector Tabs */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            {[
              { id: 'solo' as const, icon: <Bot size={16} />, title: 'Play vs AI', sub: 'Pick any Class vs smart asymmetric AI' },
              { id: 'local' as const, icon: <Users size={16} />, title: 'Pass & Play', sub: '2–4 Humans on one tabletop screen' },
              { id: 'lan' as const, icon: <Wifi size={16} />, title: 'LAN Multiplayer', sub: 'Host or join a live room across devices' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className="heg-panel"
                onClick={() => setSetupMode(tab.id)}
                style={{
                  padding: '12px 14px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderColor: setupMode === tab.id ? '#fde047' : 'rgba(148,179,209,0.22)',
                  background: setupMode === tab.id ? 'rgba(42, 60, 88, 0.92)' : undefined,
                  color: '#eef4fa',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: 14, color: setupMode === tab.id ? '#fde68a' : '#eef4fa' }}>
                  {tab.icon} {tab.title}
                </div>
                <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 3 }}>{tab.sub}</div>
              </button>
            ))}
          </div>

          {setupMode !== 'lan' ? (
            <div className="heg-panel" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Player count */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div className="heg-section-title">TABLE SIZE &amp; ACTIVE CLASSES</div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                    2P: Working vs Capitalist · 3P: +Middle Class · 4P: Full Experience (+The State)
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {([2, 3, 4] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      className={`heg-btn${playerCount === cnt ? ' heg-btn-gold' : ''}`}
                      onClick={() => setPlayerCount(cnt)}
                    >
                      {cnt} Players
                    </button>
                  ))}
                </div>
              </div>

              {/* 4 Asymmetric Class Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                {activeRoles.map((role) => {
                  const rm = ROLE_META[role];
                  const isPicked = setupMode === 'solo' && soloRole === role;
                  return (
                    <div
                      key={role}
                      className="heg-setup-role"
                      onClick={() => setupMode === 'solo' && setSoloRole(role)}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        background: rm.bg,
                        border: `2px solid ${isPicked ? '#fde047' : rm.color}`,
                        cursor: setupMode === 'solo' ? 'pointer' : 'default',
                        boxShadow: isPicked ? '0 0 18px rgba(250, 204, 21, 0.35)' : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                        <strong style={{ color: rm.accent, fontSize: 14 }}>{rm.name}</strong>
                        {setupMode === 'solo' && (
                          <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 6px', borderRadius: 99, background: isPicked ? '#fde047' : 'rgba(0,0,0,0.4)', color: isPicked ? '#1c1205' : '#cbd5e1' }}>
                            {isPicked ? 'YOU' : 'AI'}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#f8fafc', marginBottom: 4 }}>{rm.tagline}</div>
                      <div style={{ fontSize: 11, color: '#cbd5e1', lineHeight: 1.35 }}>{rm.goal}</div>
                      {setupMode === 'local' && (
                        <input
                          value={localNames[role]}
                          onChange={(e) => setLocalNames((prev) => ({ ...prev, [role]: e.target.value }))}
                          style={{
                            marginTop: 8,
                            width: '100%',
                            padding: '5px 8px',
                            borderRadius: 6,
                            border: '1px solid rgba(255,255,255,0.22)',
                            background: 'rgba(8,14,24,0.75)',
                            color: '#fff',
                            fontSize: 12,
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {setupMode === 'solo' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <label style={{ fontSize: 12, fontWeight: 800, color: '#cbd5e1' }}>YOUR NAME:</label>
                  <input
                    value={soloName}
                    onChange={(e) => setSoloName(e.target.value)}
                    style={{
                      padding: '6px 10px',
                      borderRadius: 7,
                      border: '1px solid rgba(148,179,209,0.35)',
                      background: 'rgba(8,14,24,0.8)',
                      color: '#fff',
                      fontSize: 13,
                      width: 220,
                    }}
                  />
                </div>
              )}

              <SeedInputRow value={seedInput} onChange={setSeedInput} />

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="heg-btn heg-btn-gold"
                  style={{ padding: '10px 22px', fontSize: 14 }}
                  onClick={setupMode === 'solo' ? handleStartSolo : handleStartLocal}
                >
                  <Play size={16} /> Start {playerCount}-Player Hegemony
                </button>
              </div>
            </div>
          ) : (
            <div className="heg-panel" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="heg-section-title">HOST OR JOIN A LAN ROOM</div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  value={lanPlayerName}
                  onChange={(e) => setLanPlayerName(e.target.value)}
                  placeholder="Your display name"
                  style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid rgba(148,179,209,0.35)', background: 'rgba(8,14,24,0.8)', color: '#fff', fontSize: 13 }}
                />
                <button
                  type="button"
                  className="heg-btn heg-btn-gold"
                  onClick={() => {
                    const code = sanitizeRoomCode(joinCodeInput || generateNumericRoomCode('HEG', 100, 900));
                    void lan.createLobby(code, lanPlayerName.trim() || 'Host');
                  }}
                >
                  <Radio size={14} /> Host New Room
                </button>
                <input
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(sanitizeRoomCode(e.target.value))}
                  placeholder="ROOM CODE"
                  style={{ padding: '7px 10px', borderRadius: 7, border: '1px solid rgba(148,179,209,0.35)', background: 'rgba(8,14,24,0.8)', color: '#fff', fontSize: 13, width: 130, textTransform: 'uppercase' }}
                />
                <button
                  type="button"
                  className="heg-btn"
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
                      className="heg-btn"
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

        {/* Modals available from Setup too */}
        {showGuide && renderGuideModal()}
        {zoomAsset && renderZoomModal()}
      </div>
    );
  }

  // ============================================================================
  // HELPER MODALS (Player Aids / Board Zoom)
  // ============================================================================

  function renderGuideModal() {
    const node = (
      <div className="heg-modal-backdrop" role="dialog" aria-modal="true" aria-label="Hegemony Rules and Official Player Aids" onClick={() => setShowGuide(false)}>
        <div className="heg-modal-card" style={{ width: 'min(820px, 100%)' }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <strong className="font-display" style={{ fontSize: 19, color: '#fde68a' }}>
              Hegemony — Official Rules &amp; Class Player Aids
            </strong>
            <button type="button" className="heg-btn" aria-label="Close Rules and Official Player Aids" onClick={() => setShowGuide(false)}>
              <X size={15} />
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
            <button type="button" className={`heg-btn${guideTab === 'rules' ? ' heg-btn-gold' : ''}`} onClick={() => setGuideTab('rules')}>
              Quick Summary
            </button>
            {(['working', 'middle', 'capitalist', 'state'] as RoleId[]).map((r) => (
              <button
                key={r}
                type="button"
                className={`heg-btn${guideTab === r ? ' heg-btn-gold' : ''}`}
                onClick={() => setGuideTab(r)}
              >
                {ROLE_META[r].name} Aid
              </button>
            ))}
          </div>
          {isPhone && guideTab !== 'rules' && (
            <div className="heg-ph-two" style={{ marginBottom: 10 }}>
              <button
                type="button"
                className="heg-btn"
                onClick={() => setZoomAsset({ title: `${ROLE_META[guideTab].name} player aid`, url: HEGEMONY_ASSETS.aids[guideTab] })}
              >
                <ZoomIn size={16} /> Enlarge aid
              </button>
              <button
                type="button"
                className="heg-btn"
                onClick={() => setZoomAsset({ title: `${ROLE_META[guideTab].name} player board`, url: HEGEMONY_ASSETS.mats[guideTab] })}
              >
                <ZoomIn size={16} /> Enlarge board
              </button>
            </div>
          )}
          {guideTab === 'rules' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, lineHeight: 1.55, color: '#dbe7f4' }}>
              <p style={{ margin: 0 }}>
                <strong>5 Rounds · 5 Action Turns per Player:</strong> Each turn, pick 1 Action Card from your hand and
                either <strong>Play its Card Effect</strong> or <strong>Discard it for a Basic Action</strong>. You may
                also perform <strong>1 Free Action</strong> per turn without discarding a card.
              </p>
              <p style={{ margin: 0 }}>
                <strong>Production Phase:</strong> Operational companies pay wages &amp; produce goods. Working &amp;
                Middle Class cover Food equal to Population, then all classes pay Taxes (Employment Tax = Operational
                Companies × Tax Multiplier; Income Tax by Policy 2 &amp; 3; Corporate Tax by Capitalist Revenue).
              </p>
              <p style={{ margin: 0 }}>
                <strong>Elections Phase:</strong> Any Proposed Bills are voted on using the shared{' '}
                <strong>Voting Bag</strong> (5 colored cubes drawn + secret/optional Influence bids). Passing a Bill
                grants <strong>+3 VP</strong> to the proposer and <strong>+1 VP</strong> to contributing supporters.
              </p>
              <p style={{ margin: 0 }}>
                <strong>Asymmetric Scoring:</strong> Working Class scores Prosperity &amp; Trade Unions (+2 VP each) +
                Socialist (A) policies. Middle Class scores Prosperity &amp; operational firms + Section B policies.
                Capitalist scores Capital Wealth Track (+3 VP per new milestone) + Neoliberal (C) policies. The State
                scores the sum of its 2 lowest Legitimacy tracks + Political Agenda matches.
              </p>
            </div>
          ) : (
            <div className="heg-aid-pair" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <img
                src={HEGEMONY_ASSETS.aids[guideTab]}
                alt={`${ROLE_META[guideTab].name} Player Aid`}
                style={{ width: '100%', borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)' }}
              />
              <img
                src={HEGEMONY_ASSETS.mats[guideTab]}
                alt={`${ROLE_META[guideTab].name} Player Board`}
                style={{ width: '100%', borderRadius: 8, border: '1px solid rgba(255,255,255,0.2)' }}
              />
            </div>
          )}
        </div>
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
  }

  function renderZoomModal() {
    if (!zoomAsset) return null;
    if (isPhone) {
      const picture = <PhonePicture title={zoomAsset.title} url={zoomAsset.url} onClose={() => setZoomAsset(null)} />;
      return typeof document !== 'undefined' ? createPortal(picture, document.body) : picture;
    }
    const node = (
      <div className="heg-modal-backdrop" role="dialog" aria-modal="true" aria-label={zoomAsset.title} onClick={() => setZoomAsset(null)}>
        <div className="heg-modal-card" style={{ width: 'min(920px, 96vw)' }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <strong style={{ color: '#fde68a' }}>{zoomAsset.title}</strong>
            <button type="button" className="heg-btn" aria-label={`Close ${zoomAsset.title}`} onClick={() => setZoomAsset(null)}>
              <X size={15} />
            </button>
          </div>
          <img
            src={zoomAsset.url}
            alt={zoomAsset.title}
            style={{
              display: 'block',
              maxWidth: '100%',
              maxHeight: '76dvh',
              width: 'auto',
              height: 'auto',
              margin: '0 auto',
              objectFit: 'contain',
              borderRadius: 8,
            }}
          />
        </div>
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
  }

  // ============================================================================
  // ACTIVE GAME DERIVED VALUES
  // ============================================================================
  const activeRole = getActiveRole(gameState);
  const activePlayer = gameState.players[activeRole];
  const myLanRole = lan.roomId ? (lan.controlledPlayerId as RoleId | null) : null;
  const canControlActive =
    !setupAnim.isAnimating &&
    gameState.phase === 'action' &&
    !gameState.activeElection &&
    !activePlayer.isAi &&
    (!lan.roomId || myLanRole === activeRole);

  const humanRoles = gameState.turnOrder.filter((r) => !gameState.players[r].isAi);
  const viewedRole: RoleId = myLanRole ?? (humanRoles.length === 1 ? humanRoles[0] : activeRole);
  const viewedPlayer = gameState.players[viewedRole];
  const viewedRoleMeta = ROLE_META[viewedRole];

  const selectedCard = activePlayer.hand.find((c) => c.id === selectedCardId) ?? activePlayer.hand[0] ?? null;
  const taxMultiplier = computeTaxMultiplier(gameState.policies);
  const minWage = getMinWageLevel(gameState.policies);
  const pubLimit = getPublicSectorLimit(gameState.policies);

  const capCompanies = gameState.companies.filter((c) => c.owner === 'capitalist');
  const midCompanies = gameState.companies.filter((c) => c.owner === 'middle');
  const pubCompanies = gameState.companies.filter((c) => c.owner === 'state');
  const coopFarms = gameState.companies.filter((c) => c.owner === 'working');

  const canInteractWorkerAssign =
    canControlActive &&
    Boolean(selectedCard) &&
    (activeRole === 'working' || activeRole === 'middle');

  // Every choice the active class has, with the printed reason when one is closed (the same model the
  // phone uses; phoneActions.test.ts checks those reasons against the engine).
  const deskDefs = canControlActive ? phoneActions(gameState, activeRole) : [];
  const defOf = (key: ActionKey) => deskDefs.find((d) => d.key === key);

  // Assign Workers: the queue is re-checked against the live table on every render, and each pick
  // only sees the jobs the earlier picks leave open.
  const queuedPicks = canInteractWorkerAssign ? validPicks(gameState, activeRole, assignPicks) : [];
  const assignSim = withPicks(gameState, queuedPicks);
  const assignMovers = canInteractWorkerAssign ? movableWorkers(assignSim, activeRole) : [];
  const queueFull = queuedPicks.length >= 3;
  const selectedMover = queueFull ? null : assignMovers.find((m) => m.worker.id === selectedWorkerId) ?? null;
  const assignTargets = new Set(selectedMover ? openCompaniesFor(assignSim, selectedMover).map((c) => c.uid) : []);
  const assignLock = canInteractWorkerAssign ? defOf('assign_workers')?.options[0]?.lock ?? null : null;
  /** Where each of the active class's free workers stands in the queue (null for anyone else's worker). */
  const workerAssignStatus = (workerId: string) => {
    if (!canInteractWorkerAssign) return null;
    const queued = queuedPicks.find((p) => p.workerId === workerId);
    if (queued) {
      return { pickable: false, queuedTo: gameState.companies.find((c) => c.uid === queued.companyUid) ?? null, reason: null };
    }
    const mover = assignMovers.find((m) => m.worker.id === workerId);
    if (!mover) return null;
    if (queueFull) return { pickable: false, queuedTo: null, reason: 'Your queue is full (3 of 3)' };
    if (!openCompaniesFor(assignSim, mover).length) return { pickable: false, queuedTo: null, reason: 'No open job for this skill' };
    return { pickable: true, queuedTo: null, reason: null };
  };
  const workerOrigin = (workerId: string) => movableWorkers(gameState, activeRole).find((m) => m.worker.id === workerId) ?? null;
  const queuePick = (companyUid: string) => {
    if (!selectedMover) return;
    setAssignPicks([...queuedPicks, { workerId: selectedMover.worker.id, companyUid }]);
    setSelectedWorkerId(null);
    setAssignNote(null);
  };
  const removePick = (index: number) => {
    const rest = queuedPicks.filter((_, i) => i !== index);
    const kept = validPicks(gameState, activeRole, rest);
    const dropped = rest.length - kept.length;
    setAssignPicks(kept);
    setSelectedWorkerId(null);
    setAssignNote(
      dropped > 0
        ? `Also removed ${plural(dropped, 'later move')} that needed the job this one opened.`
        : null
    );
  };
  const confirmAssign = () => {
    if (!selectedCard || !queuedPicks.length) return;
    const action = {
      kind: 'assign_workers' as const,
      assignments: queuedPicks.map((p) => ({ workerId: p.workerId, companyUid: p.companyUid })),
    };
    if (performBasicAction(gameState, activeRole, selectedCard.id, action) === gameState) {
      setAssignNote('The table changed and these moves no longer fit. Pick again.');
      setAssignPicks([]);
      return;
    }
    mutateShared((s) => performBasicAction(s, activeRole, selectedCard.id, action));
    setAssignPicks([]);
    setSelectedWorkerId(null);
    setAssignNote(null);
  };
  /** The console's Assign Workers button brings the queue (next to the unemployed pool) into view. */
  const jumpToAssignTray = () => {
    const tray = document.getElementById('heg-assign-tray');
    if (!tray) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    tray.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    tray.focus({ preventScroll: true });
  };
  const sellTarget =
    canControlActive && selectedCard && sellUid && defOf('sell_company')?.options.some((o) => o.id === sellUid)
      ? gameState.companies.find((c) => c.uid === sellUid) ?? null
      : null;

  const renderCompanyCard = (co: CompanyInstance, idx: number) => {
    const op = isCompanyOperational(co);
    const indMeta = INDUSTRY_META[co.industry];
    const goodMeta = GOOD_META[co.produces];
    const wageVal = co.wages[co.wageLevel - 1];
    const canDropWorker = canInteractWorkerAssign && Boolean(selectedMover) && assignTargets.has(co.uid);
    const queuedHere = queuedPicks.filter((p) => p.companyUid === co.uid);
    const simCo = assignSim.companies.find((c) => c.uid === co.uid);
    const dropAsBonus = Boolean(canDropWorker && selectedMover && simCo && getOpenSlotForWorker(simCo, selectedMover.worker).asBonus);

    const canStrike =
      canControlActive &&
      Boolean(selectedCard) &&
      activeRole === 'working' &&
      co.active &&
      !co.strike &&
      !co.automated &&
      co.wageLevel <= 2 &&
      co.workers.some((w) => w.owner === 'working' && !w.committed);

    const canExtraShift =
      canControlActive &&
      Boolean(selectedCard) &&
      activeRole === 'middle' &&
      co.owner === 'middle' &&
      op &&
      co.workers.some((w) => !w.committed);

    const canAdjustWage =
      canControlActive &&
      !activePlayer.usedFreeActionThisTurn &&
      co.owner === activeRole &&
      co.active &&
      !co.automated;

    // Pay a bonus is open on every Capitalist company with workers, not only striking ones; like the
    // wage buttons it is hidden once the free action is used, and shown disabled when you cannot pay.
    const bonusOption =
      canControlActive && !activePlayer.usedFreeActionThisTurn
        ? defOf('give_bonus')?.options.find((o) => o.id === co.uid)
        : undefined;

    /** Click handling and labels for one of your workers sitting in this company. */
    const meepleAssign = (w: WorkerToken) => {
      const st = w.owner === activeRole ? workerAssignStatus(w.id) : null;
      const pickable = Boolean(st?.pickable);
      return {
        pickable,
        queued: Boolean(st?.queuedTo),
        note: st?.queuedTo ? ` (queued to move to ${st.queuedTo.name})` : st?.reason ? ` (${st.reason})` : '',
        onClick: () => {
          if (pickable) setSelectedWorkerId((cur) => (cur === w.id ? null : w.id));
        },
      };
    };
    const bonusMv = co.bonusWorker ? meepleAssign(co.bonusWorker) : null;

    return (
      <div
        key={co.uid}
        className={`heg-company-card${op ? ' is-operational' : ''}${co.strike ? ' is-struck' : ''}${
          !co.active ? ' is-inactive' : ''
        } ${setupAnim.waveClass('economy', 'drop')}`}
        style={{
          ...setupAnim.itemStyle('economy', idx, 65),
          borderColor: canDropWorker ? '#fde047' : undefined,
          boxShadow: canDropWorker ? '0 0 14px rgba(250, 204, 21, 0.5)' : undefined,
        }}
      >
        <div
          className="heg-company-banner"
          style={
            {
              backgroundImage: `url(${co.image})`,
              '--ind-color': indMeta.color,
            } as React.CSSProperties
          }
        >
          <span className="heg-company-cost">{co.cost > 0 ? `${co.cost}₻` : 'CO-OP'}</span>
          <span className="heg-company-name" title={co.name}>
            {co.name}
          </span>
          {co.strike && (
            <img
              src={HEGEMONY_ASSETS.tokens.strike}
              alt="Strike"
              title="On Strike — Halted until L3 wage or Bonus!"
              style={{ position: 'absolute', top: 3, left: 4, width: 26, height: 26, zIndex: 3 }}
            />
          )}
          {co.machinery && (
            <img
              src={HEGEMONY_ASSETS.tokens.machinery}
              alt="Machinery"
              title={`Machinery installed (+${co.machineryBonus} output)`}
              style={{ position: 'absolute', top: 3, left: co.strike ? 30 : 4, width: 24, height: 24, zIndex: 3 }}
            />
          )}
        </div>

        <div style={{ padding: '6px 7px', display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10.5 }}>
            <span style={{ color: goodMeta.color, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <img
                src={HEGEMONY_CUTOUT_ASSETS.resources[co.produces]}
                alt={goodMeta.short}
                className="heg-token-icon"
              />
              +{co.baseOutput + (co.machinery ? co.machineryBonus : 0)} {goodMeta.short}
              {co.bonusWorker && co.middleBonusOutput ? ` (+${co.middleBonusOutput})` : ''}
            </span>
            {co.automated ? (
              <span style={{ fontSize: 9.5, fontWeight: 800, color: '#38bdf8' }}>AUTO ⚙</span>
            ) : co.owner !== 'working' ? (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '1px 5px',
                  borderRadius: 4,
                  background: co.wageLevel === 3 ? 'rgba(239,68,68,0.28)' : co.wageLevel === 2 ? 'rgba(234,179,8,0.22)' : 'rgba(59,130,246,0.22)',
                  color: '#fde68a',
                }}
              >
                L{co.wageLevel} · {wageVal}₻
              </span>
            ) : null}
          </div>

          {/* Worker Slots */}
          {!co.automated && co.active && (
            <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', alignItems: 'center' }}>
              {co.slots.map((req, idx) => {
                const w = co.workers[idx];
                if (w) {
                  const mv = meepleAssign(w);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      disabled={!mv.pickable}
                      aria-pressed={mv.pickable ? selectedWorkerId === w.id : undefined}
                      className={`heg-meeple${w.committed ? ' is-committed' : ''}${mv.queued ? ' is-queued' : ''}`}
                      style={
                        {
                          '--m-owner': ROLE_META[w.owner].color,
                          '--m-skill': INDUSTRY_META[w.skill].color,
                          cursor: mv.pickable ? 'pointer' : 'default',
                          outline: selectedWorkerId === w.id && mv.pickable ? '2px solid #fde047' : undefined,
                        } as React.CSSProperties
                      }
                      onClick={mv.onClick}
                      title={`${ROLE_META[w.owner].shortName} ${INDUSTRY_META[w.skill].name} Worker${
                        w.committed ? ' (Committed)' : ''
                      }${mv.note}`}
                    >
                      <img
                        src={getWorkerCutoutSprite(w.owner, w.skill)}
                        alt={`${w.owner} ${w.skill} worker`}
                        className="heg-worker-sprite"
                      />
                      {INDUSTRY_META[w.skill].short}
                    </button>
                  );
                }
                return (
                  <span
                    key={`empty_${idx}`}
                    style={{
                      fontSize: 9.5,
                      padding: '1px 5px',
                      borderRadius: 99,
                      border: `1px dashed ${INDUSTRY_META[req].color}`,
                      color: '#94a3b8',
                    }}
                  >
                    {INDUSTRY_META[req].short}
                  </span>
                );
              })}
              {co.middleBonusWcSkill && (
                co.bonusWorker ? (
                  <button
                    type="button"
                    disabled={!bonusMv?.pickable}
                    aria-pressed={bonusMv?.pickable ? selectedWorkerId === co.bonusWorker.id : undefined}
                    className={`heg-meeple${bonusMv?.queued ? ' is-queued' : ''}`}
                    style={
                      {
                        '--m-owner': ROLE_META.working.color,
                        '--m-skill': INDUSTRY_META[co.bonusWorker.skill].color,
                        cursor: bonusMv?.pickable ? 'pointer' : undefined,
                        outline: selectedWorkerId === co.bonusWorker.id && bonusMv?.pickable ? '2px solid #fde047' : undefined,
                      } as React.CSSProperties
                    }
                    onClick={bonusMv?.onClick}
                    title={`Bonus Working Class Worker${bonusMv?.note ?? ''}`}
                  >
                    <img
                      src={getWorkerCutoutSprite('working', co.bonusWorker.skill)}
                      alt="Bonus Working Class worker"
                      className="heg-worker-sprite"
                    />
                    +WC
                  </button>
                ) : (
                  <span style={{ fontSize: 9, color: '#fca5a5', border: '1px dashed #ef4444', borderRadius: 99, padding: '1px 4px' }}>
                    +WC
                  </span>
                )
              )}
            </div>
          )}

          {!co.active && (
            <div style={{ fontSize: 10, color: '#94a3b8', fontStyle: 'italic' }}>
              Closed under Fiscal 1{gameState.policies.fiscal}
            </div>
          )}

          {/* Contextual 1-Click Company Actions */}
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {canDropWorker && selectedMover && (
              <button
                type="button"
                className="heg-btn heg-btn-gold"
                style={{ padding: '2px 6px', fontSize: 10, width: '100%' }}
                title={`Add this ${INDUSTRY_META[selectedMover.worker.skill].name} worker to your queue for ${co.name}${
                  dropAsBonus ? ' (bonus Working Class slot)' : ''
                }. Assign the queue from Unemployed Workers.`}
                onClick={() => queuePick(co.uid)}
              >
                Queue Worker Here ({queuedPicks.length + 1}/3)
              </button>
            )}
            {queuedHere.map((p) => {
              const origin = workerOrigin(p.workerId);
              return (
                <span
                  key={p.workerId}
                  className="heg-queued-pill"
                  title={`Queued: ${origin ? INDUSTRY_META[origin.worker.skill].name : ''} worker ${
                    origin?.from ? `from ${origin.from.name}` : 'from the unemployed pool'
                  }`}
                >
                  Queued: {origin ? INDUSTRY_META[origin.worker.skill].name : ''} worker
                </span>
              );
            })}
            {canStrike && selectedCard && (
              <button
                type="button"
                className="heg-btn"
                style={{ padding: '2px 6px', fontSize: 10, borderColor: '#ef4444', color: '#fca5a5' }}
                onClick={() =>
                  mutateShared((s) =>
                    performBasicAction(s, 'working', selectedCard.id, { kind: 'strike', companyUid: co.uid })
                  )
                }
              >
                <Flame size={10} /> Strike
              </button>
            )}
            {canExtraShift && selectedCard && (
              <button
                type="button"
                className="heg-btn"
                style={{ padding: '2px 6px', fontSize: 10, borderColor: '#eab308', color: '#fde047' }}
                onClick={() =>
                  mutateShared((s) =>
                    performBasicAction(s, 'middle', selectedCard.id, { kind: 'extra_shift', companyUid: co.uid })
                  )
                }
              >
                Extra Shift
              </button>
            )}
            {canAdjustWage && (
              <div style={{ display: 'inline-flex', gap: 2 }}>
                {([1, 2, 3] as WageLevel[]).map((wl) => (
                  <button
                    key={wl}
                    type="button"
                    className="heg-btn"
                    disabled={wl < minWage || wl === co.wageLevel}
                    style={{ padding: '1px 5px', fontSize: 9.5 }}
                    title={`Free Action: Set wage to L${wl} (${co.wages[wl - 1]}₻)`}
                    onClick={() =>
                      mutateShared((s) =>
                        performFreeAction(s, activeRole, { kind: 'adjust_wage', companyUid: co.uid, wageLevel: wl })
                      )
                    }
                  >
                    L{wl}
                  </button>
                ))}
              </div>
            )}
            {bonusOption && (
              <button
                type="button"
                className={`heg-btn${co.strike ? ' heg-btn-gold' : ''}`}
                style={{ padding: '2px 6px', fontSize: 10 }}
                disabled={Boolean(bonusOption.lock)}
                title={bonusOption.lock ?? `Free Action: pay a 5₻ bonus. ${bonusOption.detail}`}
                onClick={() =>
                  mutateShared((s) =>
                    performFreeAction(s, 'capitalist', { kind: 'give_bonus', companyUid: co.uid })
                  )
                }
              >
                {co.strike ? '5₻ Bonus (End Strike)' : '5₻ Bonus (Commit)'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // ACTIVE TABLETOP SCREEN
  // ============================================================================
  const activeRoleMeta = ROLE_META[activeRole];

  hegHotkeyRef.current = (e: KeyboardEvent) => {
    if (isTypingInInput(e)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (setupAnim.isAnimating || clashEvent || showHotkeys) return;
    if (sellTarget) {
      // The sale confirmation is on top of everything: P peeks at the board,
      // Esc returns from peek (or backs out), other keys wait.
      if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setSellPeek((v) => !v);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (sellPeek) setSellPeek(false);
        else setSellUid(null);
      }
      return;
    }
    if (e.key === 'Escape') {
      if (zoomAsset) setZoomAsset(null);
      else if (showGuide) setShowGuide(false);
      else if (pileModal) setPileModal(null);
      else if (showLog) setShowLog(false);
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
    if (k === 'h') {
      e.preventDefault();
      setHandTucked((v) => !v);
      return;
    }
    if (k === 'l') {
      e.preventDefault();
      setShowLog((v) => !v);
      return;
    }
    if (k === 'g') {
      e.preventDefault();
      setShowGuide((v) => !v);
      return;
    }
    if (showGuide || zoomAsset || pileModal) return;
    if (/^[1-7]$/.test(k) && gameState.phase === 'action') {
      const r = getActiveRole(gameState);
      const card = gameState.players[r].hand[Number(k) - 1];
      if (card) {
        e.preventDefault();
        setSelectedCardId(card.id);
      }
    }
  };

  const gameMenu = (
    <GameMenu
      theme="galactic"
      lan={
        lan.roomId
          ? {
              roomId: lan.roomId,
              connected: lan.connected,
              clientsCount: lan.clientsCount,
            }
          : null
      }
      seed={gameState.seed}
      infoItems={[
        {
          id: 'mode',
          icon: <Users size={14} />,
          label: `${gameState.playerCount}-Player Match · Round ${gameState.round}/5`,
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
          id: 'aids',
          label: 'Rules & Official Player Aids',
          icon: <HelpCircle size={15} />,
          onClick: () => setShowGuide(true),
        },
        {
          id: 'board',
          label: 'Inspect Official Main Board',
          icon: <MapIcon size={15} />,
          onClick: () => setZoomAsset({ title: 'Official Hegemony Main Board', url: HEGEMONY_ASSETS.board }),
        },
        {
          id: 'log',
          label: showLog ? 'Hide Chronicle Log' : 'Show Chronicle Log',
          icon: <BookOpen size={15} />,
          onClick: () => setShowLog((v) => !v),
        },
      ]}
      onNewGame={handleResetToSetup}
      newGameLabel={lan.roomId ? 'Leave room' : 'New game'}
      onBackHome={onBackHome}
    />
  );

  const sharedModals = (
    <>
      {clashEvent && cutscenesEnabled && gameState.phase !== 'game_over' && (
        <CombatCutsceneModal
          kicker={`HEGEMONY · ${clashEvent.badge}`}
          title={clashEvent.title}
          subtitle={clashEvent.subtitle}
          accentColor={ROLE_META[clashEvent.role].color}
          peekBoard={clashPeek}
          onTogglePeek={() => setClashPeek((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setClashEvent(null);
            setClashPeek(false);
          }}
          leftSide={{
            roleLabel: 'ACTIVE CLASS',
            name: gameState.players[clashEvent.role].name,
            sublabel: ROLE_META[clashEvent.role].name,
            accentColor: ROLE_META[clashEvent.role].color,
            imageUrl: HEGEMONY_CUTOUT_ASSETS.workers.votingCubes,
            imageFit: 'contain',
            badgeText: `${gameState.players[clashEvent.role].vp} VP`,
          }}
          rightSide={{
            roleLabel: 'STATE PARLIAMENT',
            name: clashEvent.badge,
            accentColor: '#f59e0b',
            imageUrl: HEGEMONY_CUTOUT_ASSETS.resources.influence,
            imageFit: 'contain',
            stamp: { text: `ROUND ${clashEvent.round}/5`, tone: 'gold' },
          }}
          centerBadge={{
            primary: clashEvent.badge,
            secondary: `Round ${clashEvent.round}`,
            tone: 'gold',
          }}
        />
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Hegemony — Keyboard Hotkeys"
          subtitle="Select Action Cards, open Player Aids & Chronicle, and toggle Civic Cutscenes."
          accentColor="#f59e0b"
          shortcuts={HEGEMONY_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {showGuide && renderGuideModal()}
      {zoomAsset && renderZoomModal()}
    </>
  );

  if (isPhone) {
    return (
      <>
        <SetupStageToast setup={setupAnim} />
        <HegemonyPhone
          state={gameState}
          viewedRole={viewedRole}
          canAct={canControlActive}
          isSettingUp={setupAnim.isAnimating}
          onlineRole={myLanRole}
          isOnline={Boolean(lan.roomId)}
          selectedCardId={selectedCardId}
          onSelectCard={setSelectedCardId}
          mutate={mutateShared}
          menu={gameMenu}
          showLog={showLog}
          setShowLog={setShowLog}
          onOpenAid={(role) => {
            setGuideTab(role);
            setShowGuide(true);
          }}
          onZoom={(title, url) => setZoomAsset({ title, url })}
          onPlayAgain={handleResetToSetup}
          onBackHome={onBackHome}
        />
        {sharedModals}
      </>
    );
  }

  return (
    <div className="heg-shell">
      <SetupStageToast setup={setupAnim} />
      {/* TOP BAR WITH SHARED SPIRIT-ISLAND-STYLE MENU */}
      <header className="heg-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
          <span className="font-display" style={{ fontSize: 18, fontWeight: 900, color: '#fde68a', letterSpacing: '0.06em' }}>
            HEGEMONY
          </span>
          <span
            style={{
              padding: '3px 9px',
              borderRadius: 99,
              background: 'rgba(232, 193, 112, 0.16)',
              border: '1px solid rgba(232, 193, 112, 0.45)',
              color: '#fde68a',
              fontSize: 11.5,
              fontWeight: 800,
            }}
          >
            Round {gameState.round}/5 ·{' '}
            {gameState.phase === 'action'
              ? `Action Turn ${gameState.actionTurn}/5`
              : gameState.phase.toUpperCase()}
          </span>
          <span
            style={{
              padding: '3px 9px',
              borderRadius: 99,
              background: activeRoleMeta.bg,
              border: `1.5px solid ${activeRoleMeta.color}`,
              color: activeRoleMeta.accent,
              fontSize: 11.5,
              fontWeight: 800,
            }}
          >
            {activePlayer.name}
            {activePlayer.isAi ? ' (AI thinking…)' : "'s Turn"}
          </span>
          <span
            style={{
              padding: '3px 8px',
              borderRadius: 7,
              background: 'rgba(162, 28, 175, 0.25)',
              border: '1px solid rgba(217, 70, 239, 0.45)',
              color: '#f5d0fe',
              fontSize: 11.5,
              fontWeight: 800,
            }}
            title="Employment Tax paid per operational company during Production"
          >
            Tax Mult ×{taxMultiplier}
          </span>
          <span
            style={{
              padding: '3px 8px',
              borderRadius: 7,
              background: 'rgba(51, 65, 85, 0.55)',
              border: '1px solid rgba(148, 163, 184, 0.35)',
              color: '#e2e8f0',
              fontSize: 11.5,
              fontWeight: 800,
            }}
          >
            <Landmark size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
            Treasury: {getStateTreasury(gameState)}₻
          </span>
        </div>

        {gameMenu}
      </header>

      {/* PHASE SUMMARY BANNER (Production / Scoring) */}
      {(gameState.phase === 'production' || gameState.phase === 'scoring') && (
        <div
          style={{
            margin: '10px 12px 0',
            padding: '12px 16px',
            borderRadius: 10,
            background: 'linear-gradient(90deg, rgba(24, 42, 68, 0.96), rgba(38, 28, 62, 0.96))',
            border: '2px solid #fde047',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ flex: 1, minWidth: 260 }}>
            <div style={{ fontWeight: 900, fontSize: 13.5, color: '#fde68a', marginBottom: 4 }}>
              {gameState.phase === 'production'
                ? `Round ${gameState.round} Production, Food & Taxation Ledger`
                : `Round ${gameState.round} Scoring Summary`}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 12 }}>
              {gameState.lastPhaseSummary.slice(1).map((line, i) => (
                <div
                  key={i}
                  style={{
                    color: line.role === 'system' ? '#fde68a' : ROLE_META[line.role].accent,
                  }}
                >
                  <strong>{line.role === 'system' ? '•' : `${ROLE_META[line.role].shortName}:`}</strong> {line.text}
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="heg-btn heg-btn-gold"
            style={{ padding: '10px 18px', fontSize: 13 }}
            onClick={() =>
              mutateShared((s) =>
                s.phase === 'production' ? continueFromProduction(s) : continueFromScoring(s)
              )
            }
          >
            {gameState.phase === 'production'
              ? gameState.proposedBills.length > 0
                ? `Proceed to Elections (${gameState.proposedBills.length} Bill${gameState.proposedBills.length > 1 ? 's' : ''}) →`
                : 'Proceed to Scoring →'
              : gameState.round >= 5
              ? 'Calculate Final Winner →'
              : `Begin Round ${gameState.round + 1}/5 →`}
          </button>
        </div>
      )}

      {/* MAIN 3-COLUMN WORKSPACE */}
      <div className="heg-workspace">
        {/* LEFT COLUMN: INTERACTIVE POLITICS TABLE + VOTING BAG + PUBLIC SERVICES */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="heg-panel" style={{ padding: 10 }}>
            <div className="heg-section-title" style={{ marginBottom: 6 }}>
              <span>
                <Scale size={13} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                POLITICS TABLE (7 POLICIES)
              </span>
              {canControlActive && selectedCard && activePlayer.billMarkers > 0 && (
                <label style={{ fontSize: 10, color: '#c084fc', display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', textTransform: 'none', letterSpacing: 0 }}>
                  <input
                    type="checkbox"
                    checked={immediateVoteToggle}
                    disabled={activePlayer.goods.influence < 1}
                    onChange={(e) => setImmediateVoteToggle(e.target.checked)}
                  />
                  Immediate Vote (1🟣)
                </label>
              )}
            </div>
            <div style={{ fontSize: 10.5, color: '#94a3b8', marginBottom: 7 }}>
              {canControlActive && selectedCard
                ? `Click any highlighted adjacent section to discard "${selectedCard.title}" & Propose a Bill.`
                : 'Section A = Socialist/Nationalist · B = Balanced · C = Neoliberal/Globalist'}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {POLICY_ORDER.map((pid, polIdx) => {
                const def = POLICY_DEFS[pid];
                const cur = gameState.policies[pid];
                const adj = getAdjacentSections(cur);
                const bill = gameState.proposedBills.find((b) => b.policyId === pid);
                return (
                  <div
                    key={pid}
                    className={`heg-policy-row ${setupAnim.waveClass('policies', 'slide')}`}
                    style={
                      {
                        '--pol-color': def.color,
                        ...setupAnim.itemStyle('policies', polIdx, 55),
                      } as React.CSSProperties
                    }
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 800 }}>
                      <span>
                        {def.number}. {def.name}
                      </span>
                      <span style={{ fontSize: 9.5, color: '#94a3b8' }}>
                        {def.axisLeft} ↔ {def.axisRight}
                      </span>
                    </div>
                    <div className="heg-policy-cells">
                      {(['A', 'B', 'C'] as PolicySection[]).map((sec) => {
                        const isActive = cur === sec;
                        const canPropose =
                          canControlActive &&
                          Boolean(selectedCard) &&
                          activePlayer.billMarkers > 0 &&
                          !bill &&
                          adj.includes(sec);
                        const hasBillHere = bill?.target === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            disabled={!canPropose}
                            className={`heg-policy-cell${isActive ? ' is-active' : ''}${
                              canPropose ? ' is-proposable' : ''
                            }`}
                            title={def.sections[sec].summary}
                            onClick={() => {
                              if (!canPropose || !selectedCard) return;
                              mutateShared((s) =>
                                performBasicAction(s, activeRole, selectedCard.id, {
                                  kind: 'propose_bill',
                                  policyId: pid,
                                  target: sec,
                                  immediateVote: immediateVoteToggle && activePlayer.goods.influence >= 1,
                                })
                              );
                              setImmediateVoteToggle(false);
                            }}
                          >
                            <div style={{ fontWeight: 900, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span>
                                {def.number}
                                {sec}
                              </span>
                              {isActive && <CheckCircle2 size={11} color="#fde047" />}
                              {hasBillHere && (
                                <span
                                  style={{
                                    fontSize: 9,
                                    padding: '0 4px',
                                    borderRadius: 4,
                                    background: ROLE_META[bill.proposer].color,
                                    color: '#fff',
                                  }}
                                >
                                  BILL
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 9, color: isActive ? '#fef3c7' : '#94a3b8', marginTop: 1 }}>
                              {def.sections[sec].summary.split('•')[0]}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* VOTING BAG & PUBLIC SERVICES */}
          <div
            className={`heg-panel ${setupAnim.waveClass('economy', 'slide')}`}
            style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8, ...setupAnim.itemStyle('economy', 0, 80) }}
          >
            <div className="heg-section-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <img
                  src={HEGEMONY_CUTOUT_ASSETS.workers.votingCubes}
                  alt="Voting Cubes"
                  className="heg-token-icon"
                />
                VOTING BAG
              </span>
              <span style={{ fontSize: 10, color: '#94a3b8' }}>
                {gameState.votingBag.working + gameState.votingBag.middle + gameState.votingBag.capitalist} cubes
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['working', 'middle', 'capitalist'] as const).map((r) => (
                <div
                  key={r}
                  style={{
                    flex: 1,
                    padding: '5px 6px',
                    borderRadius: 6,
                    background: ROLE_META[r].bg,
                    border: `1px solid ${ROLE_META[r].color}`,
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: 10, color: ROLE_META[r].accent, fontWeight: 800 }}>
                    {ROLE_META[r].shortName}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 900 }}>{gameState.votingBag[r]}</div>
                </div>
              ))}
            </div>

            <div className="heg-section-title" style={{ marginTop: 4 }}>
              PUBLIC SERVICES
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, fontSize: 11.5 }}>
              <div style={{ padding: 6, borderRadius: 6, background: 'rgba(244,63,94,0.16)', border: '1px solid rgba(244,63,94,0.4)', textAlign: 'center' }}>
                <div style={{ color: '#fda4af', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <img src={HEGEMONY_CUTOUT_ASSETS.resources.health} alt="Health" className="heg-token-icon" />
                  Health
                </div>
                <div style={{ fontSize: 15, fontWeight: 900 }}>{gameState.publicServices.health}</div>
                <div style={{ fontSize: 10, color: '#cbd5e1' }}>{getPublicServicePrice(gameState.policies, 'health')}₻</div>
              </div>
              <div style={{ padding: 6, borderRadius: 6, background: 'rgba(245,158,11,0.16)', border: '1px solid rgba(245,158,11,0.4)', textAlign: 'center' }}>
                <div style={{ color: '#fde68a', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <img src={HEGEMONY_CUTOUT_ASSETS.resources.education} alt="Education" className="heg-token-icon" />
                  Edu
                </div>
                <div style={{ fontSize: 15, fontWeight: 900 }}>{gameState.publicServices.education}</div>
                <div style={{ fontSize: 10, color: '#cbd5e1' }}>{getPublicServicePrice(gameState.policies, 'education')}₻</div>
              </div>
              <div style={{ padding: 6, borderRadius: 6, background: 'rgba(168,85,247,0.16)', border: '1px solid rgba(168,85,247,0.4)', textAlign: 'center' }}>
                <div style={{ color: '#e9d5ff', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <img src={HEGEMONY_CUTOUT_ASSETS.resources.influence} alt="Influence" className="heg-token-icon" />
                  Media
                </div>
                <div style={{ fontSize: 15, fontWeight: 900 }}>{gameState.publicServices.influence}</div>
                <div style={{ fontSize: 10, color: '#cbd5e1' }}>10₻</div>
              </div>
            </div>

            {/* 4P State Events & Agenda */}
            {gameState.playerCount === 4 && (
              <>
                <div className="heg-section-title" style={{ marginTop: 4 }}>
                  ACTIVE STATE EVENTS ({gameState.stateEvents.length})
                </div>
                {gameState.stateEvents.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      padding: 7,
                      borderRadius: 7,
                      background: 'rgba(15,23,42,0.75)',
                      border: '1px solid rgba(148,163,184,0.28)',
                      fontSize: 11,
                    }}
                  >
                    <div style={{ fontWeight: 800, color: '#fde68a' }}>{ev.title}</div>
                    <div style={{ color: '#cbd5e1', fontSize: 10.5, margin: '2px 0 4px' }}>{ev.description}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 10, color: '#94a3b8' }}>
                        Cost: {ev.actionCostMoney}₻{ev.actionCostGood ? ` + ${ev.actionCostGood.qty} ${ev.actionCostGood.good}` : ''} · +{ev.rewardVp} VP
                      </span>
                      {canControlActive && activeRole === 'state' && selectedCard && (() => {
                        const evLock = defOf('state_event')?.options.find((o) => o.id === ev.id)?.lock ?? null;
                        return (
                        <button
                          type="button"
                          className="heg-btn heg-btn-gold"
                          style={{ padding: '2px 7px', fontSize: 10 }}
                          disabled={Boolean(evLock)}
                          title={evLock ?? `Resolve ${ev.title}`}
                          onClick={() =>
                            mutateShared((s) =>
                              performBasicAction(s, 'state', selectedCard.id, { kind: 'state_event', eventId: ev.id })
                            )
                          }
                        >
                          Resolve
                        </button>
                        );
                      })()}
                    </div>
                  </div>
                ))}
                {gameState.stateAgenda && (
                  <div style={{ padding: 7, borderRadius: 7, background: 'rgba(71,85,105,0.25)', border: '1px solid rgba(203,213,225,0.35)', fontSize: 11 }}>
                    <strong style={{ color: '#e2e8f0' }}>Political Agenda: {gameState.stateAgenda.title}</strong>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 4 }}>
                      {(Object.entries(gameState.stateAgenda.targets) as Array<[PolicyId, PolicySection]>).map(([pid, sec]) => {
                        const matched = gameState.policies[pid] === sec;
                        return (
                          <span
                            key={pid}
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: matched ? 'rgba(34,197,94,0.3)' : 'rgba(15,23,42,0.8)',
                              border: `1px solid ${matched ? '#4ade80' : '#64748b'}`,
                            }}
                          >
                            {POLICY_DEFS[pid].number}{sec} {matched ? '✓' : ''}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* CENTER HERO STAGE: ECONOMY SECTORS + UNEMPLOYED + FOREIGN MARKET */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* FOREIGN MARKET STRIP */}
          <div
            className={`heg-panel ${setupAnim.waveClass('economy', 'slide')}`}
            style={{
              padding: '9px 11px',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 12,
              alignItems: 'center',
              justifyContent: 'space-between',
              ...setupAnim.itemStyle('economy', 1, 80),
            }}
          >
            <div>
              <div className="heg-section-title" style={{ marginBottom: 4 }}>FOREIGN EXPORT OFFERS</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {MARKET_GOODS.map((g) => {
                  const off = gameState.exportCard.offers[g];
                  const canExp =
                    canControlActive &&
                    Boolean(selectedCard) &&
                    activeRole !== 'working' &&
                    (activeRole === 'state'
                      ? (g === 'health' || g === 'education') && gameState.publicServices[g] >= off.qty
                      : activePlayer.goods[g] >= off.qty);
                  return (
                    <button
                      key={g}
                      type="button"
                      disabled={!canExp}
                      className={`heg-btn${canExp ? ' heg-btn-gold' : ''}`}
                      style={{ padding: '3px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      onClick={() => {
                        if (!canExp || !selectedCard) return;
                        mutateShared((s) =>
                          performBasicAction(s, activeRole, selectedCard.id, { kind: 'export_goods', good: g })
                        );
                      }}
                    >
                      <img src={HEGEMONY_CUTOUT_ASSETS.resources[g]} alt={GOOD_META[g].short} className="heg-token-icon" />
                      {off.qty} {GOOD_META[g].short} → {off.payout}₻
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="heg-section-title" style={{ marginBottom: 4 }}>
                BUSINESS DEALS ({gameState.businessDeals.length}) · IMPORT: Food {getForeignImportPrice(gameState.policies, 'food').total}₻ / Lux {getForeignImportPrice(gameState.policies, 'luxury').total}₻
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {gameState.businessDeals.length === 0 ? (
                  <span style={{ fontSize: 11, color: '#94a3b8' }}>Closed under Protectionism (6A)</span>
                ) : (
                  gameState.businessDeals.map((deal) => {
                    const tariff = gameState.policies.foreignTrade === 'C' ? 0 : deal.tariff;
                    const canBuyDeal =
                      canControlActive &&
                      Boolean(selectedCard) &&
                      activeRole === 'capitalist' &&
                      activePlayer.money + activePlayer.revenue >= deal.cost + tariff;
                    const goodsTxt = Object.entries(deal.goods)
                      .map(([k, v]) => `${v} ${GOOD_META[k as MarketGoodType].short}`)
                      .join(' + ');
                    return (
                      <button
                        key={deal.id}
                        type="button"
                        disabled={!canBuyDeal}
                        className={`heg-btn${canBuyDeal ? ' heg-btn-gold' : ''}`}
                        style={{ padding: '3px 8px', fontSize: 10.5 }}
                        onClick={() => {
                          if (!canBuyDeal || !selectedCard) return;
                          mutateShared((s) =>
                            performBasicAction(s, 'capitalist', selectedCard.id, { kind: 'business_deal', dealId: deal.id })
                          );
                        }}
                      >
                        {deal.name}: {goodsTxt} ({deal.cost + tariff}₻)
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* PRIVATE SECTOR: CAPITALIST COMPANIES */}
          <div className="heg-panel" style={{ padding: 10 }}>
            <div className="heg-section-title" style={{ marginBottom: 8 }}>
              <span style={{ color: '#93c5fd' }}>
                <Building2 size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                CAPITALIST PRIVATE SECTOR ({capCompanies.filter(isCompanyOperational).length}/{capCompanies.length} Operational)
              </span>
              <span style={{ fontSize: 10.5, color: '#94a3b8' }}>Min Wage: L{minWage}</span>
            </div>
            <div className="heg-company-grid">{capCompanies.map(renderCompanyCard)}</div>
          </div>

          {/* PRIVATE SECTOR: MIDDLE CLASS & WORKING CO-OP */}
          {(midCompanies.length > 0 || coopFarms.length > 0) && (
            <div className="heg-panel" style={{ padding: 10 }}>
              <div className="heg-section-title" style={{ marginBottom: 8 }}>
                <span style={{ color: '#fde047' }}>
                  MIDDLE CLASS FIRMS &amp; WORKER CO-OPS ({midCompanies.length + coopFarms.length})
                </span>
              </div>
              <div className="heg-company-grid">
                {midCompanies.map(renderCompanyCard)}
                {coopFarms.map(renderCompanyCard)}
              </div>
            </div>
          )}

          {/* PUBLIC SECTOR */}
          <div className="heg-panel" style={{ padding: 10 }}>
            <div className="heg-section-title" style={{ marginBottom: 8 }}>
              <span style={{ color: '#e2e8f0', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <img
                  src={HEGEMONY_CUTOUT_ASSETS.workers.stateServant}
                  alt="Public Sector"
                  className="heg-token-icon"
                />
                PUBLIC SECTOR ({pubCompanies.filter((c) => c.active).length}/{pubLimit} Open under Fiscal 1{gameState.policies.fiscal})
              </span>
            </div>
            <div className="heg-company-grid">
              {pubCompanies.slice(0, Math.max(pubLimit, 3)).map(renderCompanyCard)}
            </div>
          </div>

          {/* UNEMPLOYED WORKERS POOL */}
          <div className={`heg-panel ${setupAnim.waveClass('economy', 'slide')}`} style={{ padding: 10, ...setupAnim.itemStyle('economy', 2, 80) }}>
            <div className="heg-section-title" style={{ marginBottom: 6 }}>
              <span>
                <Users size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                UNEMPLOYED WORKERS ({gameState.unemployedWorkers.length})
              </span>
              {gameState.demonstrationActive && (
                <span style={{ color: '#fca5a5', fontSize: 11 }}>✊ DEMONSTRATION ACTIVE</span>
              )}
              {canInteractWorkerAssign && (
                <span style={{ fontSize: 10.5, color: '#fde68a', textTransform: 'none', letterSpacing: 0 }}>
                  {queueFull
                    ? 'Your queue is full: assign it below.'
                    : selectedMover
                    ? 'Now click Queue Worker Here on a highlighted company.'
                    : 'Click one of your workers, then a highlighted company.'}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {gameState.unemployedWorkers.length === 0 ? (
                <span style={{ fontSize: 11.5, color: '#94a3b8' }}>Full employment — no unemployed workers!</span>
              ) : (
                gameState.unemployedWorkers.map((w) => {
                  const st = w.owner === activeRole ? workerAssignStatus(w.id) : null;
                  const canPick = Boolean(st?.pickable);
                  const isSel = canPick && selectedWorkerId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      disabled={!canPick}
                      className={`heg-meeple${st?.queuedTo ? ' is-queued' : ''}`}
                      aria-pressed={canPick ? isSel : undefined}
                      title={st?.queuedTo ? `Queued for ${st.queuedTo.name}` : st?.reason ?? undefined}
                      onClick={() => canPick && setSelectedWorkerId(isSel ? null : w.id)}
                      style={
                        {
                          '--m-owner': ROLE_META[w.owner].color,
                          '--m-skill': INDUSTRY_META[w.skill].color,
                          cursor: canPick ? 'pointer' : 'default',
                          outline: isSel ? '2px solid #fde047' : undefined,
                          transform: isSel ? 'scale(1.08)' : undefined,
                        } as React.CSSProperties
                      }
                    >
                      <img
                        src={getWorkerCutoutSprite(w.owner, w.skill)}
                        alt={`${w.owner} ${w.skill} worker`}
                        className="heg-worker-sprite"
                      />
                      {ROLE_META[w.owner].shortName[0]} · {INDUSTRY_META[w.skill].name}
                      {st?.queuedTo && <span className="heg-meeple-tag">→ {st.queuedTo.name}</span>}
                      {st?.reason === 'No open job for this skill' && <span className="heg-meeple-tag is-muted">· no open job</span>}
                    </button>
                  );
                })
              )}
            </div>

            {/* ASSIGN WORKERS QUEUE: up to 3 moves, one card */}
            {canInteractWorkerAssign && selectedCard && (
              <div id="heg-assign-tray" className="heg-assign-tray" role="group" aria-label="Assign workers queue" tabIndex={-1}>
                <div className="heg-assign-tray-head">
                  <span>Assign Workers (up to 3)</span>
                  <span>{queuedPicks.length}/3 queued</span>
                </div>
                {queuedPicks.length === 0 ? (
                  <div className="heg-assign-empty">{assignLock ?? 'No workers queued yet.'}</div>
                ) : (
                  <ol className="heg-assign-list">
                    {queuedPicks.map((p, i) => {
                      const origin = workerOrigin(p.workerId);
                      const target = gameState.companies.find((c) => c.uid === p.companyUid);
                      const skill = origin ? INDUSTRY_META[origin.worker.skill].name : 'Worker';
                      return (
                        <li key={p.workerId}>
                          <span>
                            {i + 1}. {skill} worker {origin?.from ? `from ${origin.from.name}` : '(unemployed)'} →{' '}
                            <strong>{target?.name}</strong>
                          </span>
                          <button
                            type="button"
                            className="heg-btn"
                            style={{ padding: '1px 7px', fontSize: 10 }}
                            aria-label={`Remove the ${skill} worker going to ${target?.name ?? 'a company'} from your queue`}
                            onClick={() => removePick(i)}
                          >
                            Remove
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
                {assignNote && <div className="heg-assign-note">{assignNote}</div>}
                <div className="heg-assign-foot">
                  <span>
                    Discards <strong>{selectedCard.title}</strong>
                  </span>
                  <div>
                    <button
                      type="button"
                      className="heg-btn"
                      style={{ padding: '3px 9px', fontSize: 10.5 }}
                      disabled={!queuedPicks.length && !selectedWorkerId}
                      onClick={() => {
                        setAssignPicks([]);
                        setSelectedWorkerId(null);
                        setAssignNote(null);
                      }}
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      className="heg-btn heg-btn-gold"
                      style={{ padding: '3px 10px', fontSize: 10.5 }}
                      disabled={!queuedPicks.length}
                      onClick={confirmAssign}
                    >
                      {queuedPicks.length ? `Assign ${plural(queuedPicks.length, 'worker')}` : 'Assign workers'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: FACTION STANDINGS + ACTIVE COMMAND CONSOLE */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* 4-CLASS STANDINGS */}
          <div className="heg-panel" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div className="heg-section-title">CLASS STANDINGS</div>
            {gameState.turnOrder.map((r, roleIdx) => {
              const p = gameState.players[r];
              const rm = ROLE_META[r];
              const isAct = r === activeRole && gameState.phase === 'action';
              return (
                <div
                  key={r}
                  className={setupAnim.waveClass('policies', 'drop')}
                  style={{
                    padding: '7px 9px',
                    borderRadius: 8,
                    background: rm.bg,
                    border: `1.5px solid ${isAct ? '#fde047' : rm.color}`,
                    ...setupAnim.itemStyle('policies', roleIdx, 85),
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ color: rm.accent, fontSize: 13 }}>
                      {p.name} {p.isAi ? '(AI)' : ''}
                    </strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <span style={{ fontSize: 13.5, fontWeight: 900, color: '#fde047' }}>★ {p.vp}</span>
                      <button
                        type="button"
                        className="heg-btn"
                        style={{ padding: '2px 5px', fontSize: 10 }}
                        title={`Inspect ${rm.name} Player Board`}
                        aria-label={`Inspect ${rm.name} Player Board`}
                        onClick={() => setZoomAsset({ title: `${rm.name} Official Player Board`, url: HEGEMONY_ASSETS.mats[r] })}
                      >
                        <ZoomIn size={11} />
                      </button>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 11, color: '#e2e8f0', marginTop: 3 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <img src={HEGEMONY_CUTOUT_ASSETS.resources.money} alt="Money" className="heg-token-icon" />
                      {r === 'capitalist' ? `Rev ${p.revenue}₻ / Cap ${p.money}₻` : `${p.money}₻`}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <img src={HEGEMONY_CUTOUT_ASSETS.resources.influence} alt="Influence" className="heg-token-icon" />
                      {p.goods.influence}
                    </span>
                    {(r === 'working' || r === 'middle') && (
                      <span>
                        Pop {getPopulation(gameState, r)} ({getTotalWorkersForClass(gameState, r)}w) · Prosp {p.prosperity}
                      </span>
                    )}
                    {r === 'working' && p.unions.length > 0 && <span>✊ {p.unions.length} Unions</span>}
                    {r === 'capitalist' && <span>Wealth Lv {p.wealthTrackPos}</span>}
                    {r === 'state' && (
                      <span>
                        Legit 🔴{p.legitimacy.working} 🟡{p.legitimacy.middle} 🔵{p.legitimacy.capitalist}
                      </span>
                    )}
                    {p.loans > 0 && <span style={{ color: '#fca5a5', fontWeight: 800 }}>⚠ {p.loans} Loan</span>}
                  </div>
                  {r !== 'state' && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: 10.5, color: '#cbd5e1', marginTop: 4 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <img src={HEGEMONY_CUTOUT_ASSETS.resources.food} alt="Food" className="heg-token-icon" />
                        {p.goods.food}{r !== 'working' ? ` (${p.prices.food}₻)` : ''}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <img src={HEGEMONY_CUTOUT_ASSETS.resources.luxury} alt="Luxury" className="heg-token-icon" />
                        {p.goods.luxury}{r !== 'working' ? ` (${p.prices.luxury}₻)` : ''}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <img src={HEGEMONY_CUTOUT_ASSETS.resources.health} alt="Health" className="heg-token-icon" />
                        {p.goods.health}{r !== 'working' ? ` (${p.prices.health}₻)` : ''}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <img src={HEGEMONY_CUTOUT_ASSETS.resources.education} alt="Education" className="heg-token-icon" />
                        {p.goods.education}{r !== 'working' ? ` (${p.prices.education}₻)` : ''}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* ACTIVE PLAYER COMMAND CONSOLE */}
          {gameState.phase === 'action' && (
            <div
              className={`heg-panel ${setupAnim.waveClass('hand', 'slide')}`}
              style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 9 }}
            >
              <div className="heg-section-title">
                <span style={{ color: activeRoleMeta.accent }}>
                  {activePlayer.name.toUpperCase()} — ACTIONS
                </span>
                <span style={{ fontSize: 10, color: '#94a3b8' }}>
                  Bills: {activePlayer.billMarkers}/3
                </span>
              </div>

              {!canControlActive ? (
                <div style={{ fontSize: 12, color: '#94a3b8', padding: '6px 2px' }}>
                  {activePlayer.isAi
                    ? `${activePlayer.name} is evaluating economic & political moves...`
                    : `Waiting for ${activePlayer.name} to take their turn...`}
                </div>
              ) : (
                <>
                  {/* Selected Action Card Summary (selected from bottom fanned hand) */}
                  {selectedCard && (
                    <div className="heg-selected-summary">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: 12.5, color: '#fef08a' }}>{selectedCard.title}</strong>
                        <span style={{ fontSize: 9.5, color: activeRoleMeta.accent, fontWeight: 800, textTransform: 'uppercase' }}>
                          {selectedCard.subtitle}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: '#dbe7f4', marginTop: 3, lineHeight: 1.35 }}>
                        {selectedCard.effectText}
                      </div>
                      <div style={{ fontSize: 9.5, color: '#94a3b8', marginTop: 4 }}>
                        Selected from hand fan below · Play effect or discard for a Basic Action
                      </div>
                    </div>
                  )}

                  {/* Primary Action: Play Selected Card Effect */}
                  {selectedCard && (
                    <button
                      type="button"
                      className="heg-btn heg-btn-gold"
                      style={{ width: '100%', padding: '8px 10px', fontSize: 12.5 }}
                      onClick={() =>
                        mutateShared((s) => playActionCardEffect(s, activeRole, selectedCard.id))
                      }
                    >
                      <Sparkles size={14} /> Play Card Effect: {selectedCard.title}
                    </button>
                  )}

                  {/* Basic Actions (discard selected card) */}
                  {selectedCard && (
                    <div style={{ borderTop: '1px solid rgba(148,179,209,0.2)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div className="heg-section-title" style={{ fontSize: 10 }}>
                        OR DISCARD CARD FOR A BASIC ACTION
                      </div>

                      {/* Common Political Pressure (WC / MC / CC) */}
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        {activeRole !== 'state' && (
                          <button
                            type="button"
                            className="heg-btn"
                            disabled={activePlayer.votingCubesReserve <= 0}
                            onClick={() =>
                              mutateShared((s) =>
                                performBasicAction(s, activeRole, selectedCard.id, { kind: 'political_pressure' })
                              )
                            }
                          >
                            <Vote size={12} /> Political Pressure (+3 Cubes)
                          </button>
                        )}
                        {(activeRole === 'working' || activeRole === 'middle') && (
                          <button
                            type="button"
                            className="heg-btn"
                            title={assignLock ?? 'Queue up to 3 worker moves on the board, then assign them all with this card'}
                            onClick={jumpToAssignTray}
                          >
                            <Users size={12} /> Assign Workers
                            {queuedPicks.length ? ` (${queuedPicks.length}/3 queued)` : ' (up to 3)'} ↓
                          </button>
                        )}
                        {activeRole === 'working' && (() => {
                          const demoLock = defOf('demonstration')?.options[0]?.lock ?? null;
                          return (
                          <button
                            type="button"
                            className="heg-btn"
                            disabled={Boolean(demoLock)}
                            onClick={() =>
                              mutateShared((s) =>
                                performBasicAction(s, 'working', selectedCard.id, { kind: 'demonstration' })
                              )
                            }
                            title={demoLock ?? 'Requires 2+ more unemployed WC workers than open slots'}
                          >
                            ✊ Demonstration
                          </button>
                          );
                        })()}
                        {activeRole === 'capitalist' && (
                          <button
                            type="button"
                            className="heg-btn"
                            disabled={activePlayer.money + activePlayer.revenue < 30}
                            onClick={() =>
                              mutateShared((s) =>
                                performBasicAction(s, 'capitalist', selectedCard.id, { kind: 'lobby' })
                              )
                            }
                          >
                            Lobby (-30₻ → +3🟣)
                          </button>
                        )}
                        {activeRole === 'state' && (
                          <>
                            <button
                              type="button"
                              className="heg-btn"
                              disabled={gameState.publicServices.influence <= 0}
                              onClick={() =>
                                mutateShared((s) =>
                                  performBasicAction(s, 'state', selectedCard.id, { kind: 'campaign' })
                                )
                              }
                            >
                              Campaign (+3🟣)
                            </button>
                            <button
                              type="button"
                              className="heg-btn"
                              onClick={() =>
                                mutateShared((s) =>
                                  performBasicAction(s, 'state', selectedCard.id, { kind: 'extra_tax' })
                                )
                              }
                            >
                              Extra Tax (+10₻/ea)
                            </button>
                            {(['working', 'middle', 'capitalist'] as const).map((tr) => (
                              <button
                                key={tr}
                                type="button"
                                className="heg-btn"
                                disabled={activePlayer.goods.influence < 2}
                                onClick={() =>
                                  mutateShared((s) =>
                                    performBasicAction(s, 'state', selectedCard.id, { kind: 'meet_mps', targetRole: tr })
                                  )
                                }
                              >
                                MPs: {ROLE_META[tr].shortName} (+1 Legit)
                              </button>
                            ))}
                          </>
                        )}
                      </div>

                      {/* Working Class: Form Trade Unions */}
                      {activeRole === 'working' && ALL_INDUSTRIES.some((ind) => canFormUnion(gameState, ind)) && (
                        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          {ALL_INDUSTRIES.filter((ind) => canFormUnion(gameState, ind)).map((ind) => (
                            <button
                              key={ind}
                              type="button"
                              className="heg-btn heg-btn-gold"
                              onClick={() =>
                                mutateShared((s) =>
                                  performBasicAction(s, 'working', selectedCard.id, { kind: 'form_union', industry: ind })
                                )
                              }
                            >
                              Form {INDUSTRY_META[ind].name} Union (+2 VP)
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Working & Middle Class: Buy Goods & Services */}
                      {(activeRole === 'working' || activeRole === 'middle') && (() => {
                        // Pick a good, then a seller, then how many (1 up to the most you may buy there).
                        const pop = getPopulation(gameState, activeRole);
                        const offers = buyOffers(gameState, activeRole, buyGood);
                        const offer = offers.find((o) => o.source === buySource && !o.lock && o.max >= 1) ?? null;
                        const qty = offer ? Math.max(1, Math.min(buyQty ?? offer.max, offer.max)) : 0;
                        const goodName = GOOD_META[buyGood].name;
                        const capBy = !offer
                          ? ''
                          : offer.max >= pop
                          ? 'your population'
                          : offer.stock !== null && offer.stock <= offer.max
                          ? 'all in stock'
                          : 'all you can afford';
                        return (
                          <div style={{ padding: 7, borderRadius: 7, background: 'rgba(8,14,24,0.65)', border: '1px solid rgba(148,179,209,0.2)' }}>
                            <div style={{ fontSize: 10, fontWeight: 800, color: '#cbd5e1', marginBottom: 5 }}>
                              <ShoppingBag size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                              BUY GOODS (up to Pop {pop})
                            </div>
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 5 }}>
                              {MARKET_GOODS.map((g) => (
                                <button
                                  key={g}
                                  type="button"
                                  className={`heg-btn${buyGood === g ? ' heg-btn-gold' : ''}`}
                                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                                  aria-pressed={buyGood === g}
                                  onClick={() => {
                                    setBuyGood(g);
                                    setBuySource(null);
                                    setBuyQty(null);
                                  }}
                                >
                                  {GOOD_META[g].short}
                                </button>
                              ))}
                            </div>
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                              {offers.map((o) => {
                                const on = offer?.source === o.source;
                                return (
                                  <button
                                    key={o.source}
                                    type="button"
                                    disabled={Boolean(o.lock)}
                                    aria-pressed={on}
                                    className={`heg-btn${on ? ' heg-btn-gold' : ''}`}
                                    style={{ padding: '3px 7px', fontSize: 10.5 }}
                                    title={
                                      o.lock ??
                                      `${o.name}: ${o.price}₻ each, ${
                                        o.stock === null ? 'never runs out' : `${o.stock} in stock`
                                      }. You can buy up to ${o.max}.`
                                    }
                                    onClick={() => {
                                      setBuySource(o.source);
                                      setBuyQty(null);
                                    }}
                                  >
                                    {o.name} · {o.price}₻
                                    {o.lock ? ` · ${o.lock}` : o.stock === null ? '' : ` · ${o.stock} left`}
                                  </button>
                                );
                              })}
                            </div>
                            {offer ? (
                              <div className="heg-buy-qty">
                                <div className="heg-buy-stepper" role="group" aria-label={`${goodName} to buy`}>
                                  <button
                                    type="button"
                                    className="heg-btn"
                                    aria-label={`Buy one less ${goodName}`}
                                    disabled={qty <= 1}
                                    onClick={() => setBuyQty(qty - 1)}
                                  >
                                    <Minus size={11} />
                                  </button>
                                  <strong aria-live="polite">{qty}</strong>
                                  <button
                                    type="button"
                                    className="heg-btn"
                                    aria-label={`Buy one more ${goodName}`}
                                    disabled={qty >= offer.max}
                                    onClick={() => setBuyQty(qty + 1)}
                                  >
                                    <Plus size={11} />
                                  </button>
                                  <span>
                                    max {offer.max} ({capBy})
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  className="heg-btn heg-btn-gold"
                                  style={{ padding: '4px 10px', fontSize: 11 }}
                                  onClick={() => {
                                    mutateShared((s) =>
                                      performBasicAction(s, activeRole, selectedCard.id, {
                                        kind: 'buy_goods',
                                        good: buyGood,
                                        source: offer.source,
                                        qty,
                                      })
                                    );
                                    setBuySource(null);
                                    setBuyQty(null);
                                  }}
                                >
                                  Buy {qty} {goodName} for {qty * offer.price}₻
                                </button>
                              </div>
                            ) : (
                              <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 5 }}>
                                {offers.some((o) => !o.lock) ? 'Choose a seller, then how many to buy.' : `Nobody can sell you ${goodName} now.`}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Capitalist & Middle Class: Build Company from Market */}
                      {(activeRole === 'capitalist' || activeRole === 'middle') && (
                        <div style={{ padding: 7, borderRadius: 7, background: 'rgba(8,14,24,0.65)', border: '1px solid rgba(148,179,209,0.2)' }}>
                          <div style={{ fontSize: 10, fontWeight: 800, color: '#fde68a', marginBottom: 5 }}>
                            BUILD COMPANY FROM MARKET
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {(activeRole === 'capitalist' ? gameState.capitalistMarket : gameState.middleMarket).map((m) => {
                              const budget = activeRole === 'capitalist' ? activePlayer.money + activePlayer.revenue : activePlayer.money;
                              const buildOpt = defOf('build_company')?.options.find((o) => o.id === m.id);
                              const buildLock = buildOpt ? buildOpt.lock : budget < m.cost ? `Costs ${m.cost}₻` : null;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  disabled={Boolean(buildLock)}
                                  title={buildLock ?? buildOpt?.detail}
                                  className="heg-btn"
                                  style={{ justifyContent: 'space-between', padding: '4px 8px', fontSize: 11 }}
                                  onClick={() =>
                                    mutateShared((s) =>
                                      performBasicAction(s, activeRole, selectedCard.id, { kind: 'build_company', defId: m.id })
                                    )
                                  }
                                >
                                  <span>
                                    {m.name} (+{m.baseOutput} {GOOD_META[m.produces].short}{m.automated ? ' ⚙' : ''})
                                  </span>
                                  <strong style={{ color: '#fde68a' }}>{m.cost}₻</strong>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Capitalist & Middle Class: Sell one of your companies (asks to confirm) */}
                      {(activeRole === 'capitalist' || activeRole === 'middle') && (() => {
                        const sellDef = defOf('sell_company');
                        if (!sellDef) return null;
                        return (
                          <div style={{ padding: 7, borderRadius: 7, background: 'rgba(8,14,24,0.65)', border: '1px solid rgba(148,179,209,0.2)' }}>
                            <div style={{ fontSize: 10, fontWeight: 800, color: '#fde68a', marginBottom: 2 }}>SELL A COMPANY</div>
                            <div style={{ fontSize: 10, color: '#94a3b8', marginBottom: 5 }}>
                              Get its price back; its workers lose their jobs. You confirm first.
                            </div>
                            {sellDef.options.length === 0 ? (
                              <div style={{ fontSize: 10.5, color: '#94a3b8' }}>{sellDef.empty}</div>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                {sellDef.options.map((o) => {
                                  const co = gameState.companies.find((c) => c.uid === o.id);
                                  if (!co) return null;
                                  const jobs = co.workers.length + (co.bonusWorker ? 1 : 0);
                                  return (
                                    <button
                                      key={o.id}
                                      type="button"
                                      disabled={Boolean(o.lock)}
                                      className="heg-btn"
                                      style={{ justifyContent: 'space-between', padding: '4px 8px', fontSize: 11 }}
                                      title={o.lock ?? `Basic Action: sell ${co.name} for ${co.cost}₻`}
                                      onClick={() => setSellUid(co.uid)}
                                    >
                                      <span>
                                        {co.name} ({co.automated ? 'automated' : plural(jobs, 'worker')})
                                      </span>
                                      <strong style={{ color: '#fde68a' }}>+{co.cost}₻…</strong>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {/* FREE ACTION BAR (1 per turn, no card discarded!) */}
                  <div style={{ borderTop: '1px solid rgba(148,179,209,0.2)', paddingTop: 8 }}>
                    <div className="heg-section-title" style={{ fontSize: 10, marginBottom: 5 }}>
                      <span>FREE ACTION (1/TURN · NO CARD)</span>
                      <span style={{ color: activePlayer.usedFreeActionThisTurn ? '#94a3b8' : '#4ade80' }}>
                        {activePlayer.usedFreeActionThisTurn ? 'Used ✓' : 'Ready'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {(activeRole === 'working' || activeRole === 'middle') && (() => {
                        const pop = getPopulation(gameState, activeRole);
                        const hasUnsk = gameState.unemployedWorkers.some((w) => w.owner === activeRole && w.skill === 'unskilled');
                        return (
                          <>
                            <button
                              type="button"
                              className="heg-btn"
                              disabled={activePlayer.usedFreeActionThisTurn || activePlayer.goods.health < pop}
                              onClick={() => mutateShared((s) => performFreeAction(s, activeRole, { kind: 'use_healthcare' }))}
                            >
                              <HeartPulse size={12} /> Healthcare ({pop}❤️ → +1w &amp; +Prosp)
                            </button>
                            <button
                              type="button"
                              className="heg-btn"
                              disabled={activePlayer.usedFreeActionThisTurn || activePlayer.goods.luxury < pop}
                              onClick={() => mutateShared((s) => performFreeAction(s, activeRole, { kind: 'use_luxury' }))}
                            >
                              Luxury ({pop}📱 → +Prosp)
                            </button>
                            <div style={{ display: 'inline-flex', gap: 3, alignItems: 'center' }}>
                              <select
                                value={eduTargetSkill}
                                onChange={(e) => setEduTargetSkill(e.target.value as Industry)}
                                style={{ padding: '4px 5px', borderRadius: 5, background: '#0f172a', color: '#fff', border: '1px solid #475569', fontSize: 10.5 }}
                              >
                                {ALL_INDUSTRIES.map((ind) => (
                                  <option key={ind} value={ind}>{INDUSTRY_META[ind].name}</option>
                                ))}
                              </select>
                              <button
                                type="button"
                                className="heg-btn"
                                disabled={activePlayer.usedFreeActionThisTurn || activePlayer.goods.education < pop || !hasUnsk}
                                onClick={() => {
                                  const w = gameState.unemployedWorkers.find((x) => x.owner === activeRole && x.skill === 'unskilled');
                                  if (!w) return;
                                  mutateShared((s) =>
                                    performFreeAction(s, activeRole, {
                                      kind: 'use_education',
                                      workerId: w.id,
                                      targetSkill: eduTargetSkill,
                                    })
                                  );
                                }}
                              >
                                <GraduationCap size={12} /> Edu ({pop}🎓)
                              </button>
                            </div>
                          </>
                        );
                      })()}

                      {(activeRole === 'capitalist' || activeRole === 'middle') && (() => {
                        // Set a price: any printed tier in one free action; the current one is not offered.
                        const priceDef = defOf('adjust_price');
                        if (!priceDef) return null;
                        return (
                          <div style={{ width: '100%' }}>
                            <div style={CONSOLE_LABEL}>SET A PRICE (what other classes pay you)</div>
                            <div className="heg-price-grid">
                              {MARKET_GOODS.map((g) => {
                                const tiers = priceDef.options.filter((o) => o.id.startsWith(`${g}:`));
                                const cur = activePlayer.prices[g];
                                return (
                                  <div
                                    key={g}
                                    className="heg-price-row"
                                    role="group"
                                    aria-label={`${GOOD_META[g].name} price, now ${cur}₻`}
                                  >
                                    <span className="heg-price-good">
                                      <img src={HEGEMONY_CUTOUT_ASSETS.resources[g]} alt="" className="heg-token-icon" />
                                      {GOOD_META[g].short}
                                    </span>
                                    {tiers.map((o) => {
                                      const price = o.payload.kind === 'adjust_price' ? o.payload.price : 0;
                                      const isCurrent = price === cur;
                                      return (
                                        <button
                                          key={o.id}
                                          type="button"
                                          className={`heg-btn${isCurrent ? ' heg-btn-gold is-current' : ''}`}
                                          disabled={Boolean(o.lock)}
                                          aria-pressed={isCurrent}
                                          style={{ padding: '2px 6px', fontSize: 10.5 }}
                                          title={o.lock ?? `Free Action: sell ${GOOD_META[g].name} at ${price}₻ (now ${cur}₻)`}
                                          onClick={() =>
                                            mutateShared((s) =>
                                              performFreeAction(s, activeRole, { kind: 'adjust_price', good: g, price })
                                            )
                                          }
                                        >
                                          {price}₻
                                        </button>
                                      );
                                    })}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {activeRole === 'capitalist' && (() => {
                        // Buy storage: 20₻ for 8 more space for one good.
                        const storageDef = defOf('buy_storage');
                        if (!storageDef) return null;
                        const cashLock = storageDef.options.find(
                          (o) => o.lock && !activePlayer.usedFreeActionThisTurn
                        )?.lock;
                        return (
                          <div style={{ width: '100%' }}>
                            <div style={CONSOLE_LABEL}>BUY STORAGE (20₻ for 8 more space)</div>
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                              {storageDef.options.map((o) => {
                                const g = o.payload.kind === 'buy_storage' ? o.payload.good : 'food';
                                const cap = getStorageCap(activePlayer, g);
                                return (
                                  <button
                                    key={o.id}
                                    type="button"
                                    className="heg-btn"
                                    disabled={Boolean(o.lock)}
                                    style={{ padding: '3px 7px', fontSize: 10.5 }}
                                    title={o.lock ?? `Free Action: pay 20₻. ${o.detail}`}
                                    onClick={() =>
                                      mutateShared((s) => performFreeAction(s, 'capitalist', { kind: 'buy_storage', good: g }))
                                    }
                                  >
                                    <img src={HEGEMONY_CUTOUT_ASSETS.resources[g]} alt="" className="heg-token-icon" />
                                    {GOOD_META[g].short} {cap}→{cap + 8}
                                  </button>
                                );
                              })}
                            </div>
                            {cashLock && <div style={{ fontSize: 10, color: '#fca5a5', marginTop: 3 }}>{cashLock}</div>}
                          </div>
                        );
                      })()}

                      {activePlayer.loans > 0 && (
                        <button
                          type="button"
                          className="heg-btn heg-btn-gold"
                          disabled={
                            activePlayer.usedFreeActionThisTurn ||
                            (activeRole === 'capitalist'
                              ? activePlayer.money + activePlayer.revenue < 50
                              : activePlayer.money < 50)
                          }
                          onClick={() => mutateShared((s) => performFreeAction(s, activeRole, { kind: 'pay_off_loan' }))}
                        >
                          Pay Off Loan (-50₻)
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

        </div>
      </div>

      {/* FLOATING RIGHT-SIDE CHRONICLE LOG DRAWER (Visible immediately on L or Menu toggle) */}
      {showLog && (
        <aside className="heg-log-drawer" role="region" aria-label="Chronicle Log">
          <div className="heg-section-title" style={{ marginBottom: 8 }}>
            <span>CHRONICLE LOG ({gameState.log.length})</span>
            <button
              type="button"
              className="heg-btn"
              style={{ padding: '2px 6px' }}
              aria-label="Close Chronicle Log"
              onClick={() => setShowLog(false)}
            >
              <X size={13} />
            </button>
          </div>
          <div className="heg-log-drawer-body">
            {gameState.log.map((entry, idx) => (
              <div key={idx} className="heg-log-entry">
                {entry}
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* BOTTOM TACTILE FANNED ACTION CARD HAND DOCK */}
      {gameState.phase !== 'game_over' && (() => {
        const hand = viewedPlayer.hand;
        const topDiscard = viewedPlayer.discard[viewedPlayer.discard.length - 1] ?? null;
        const statusText = canControlActive
          ? 'Your Turn · Select a card to Play or Discard'
          : gameState.phase !== 'action'
          ? `${gameState.phase.toUpperCase()} Phase · Hover cards to inspect`
          : activePlayer.isAi
          ? `${activePlayer.name} thinking…`
          : `Waiting for ${activePlayer.name}…`;

        return (
          <section className={`heg-hand-dock-wrap${handTucked ? ' is-tucked' : ''}`} data-role={viewedRole} aria-label="Action Card Hand">
            <div className="heg-hand-dock-tray">
              <div className="heg-hand-dock-header">
                <div className="heg-hand-dock-ident">
                  <span className="heg-hand-role-dot" />
                  <strong style={{ fontSize: 11.5, letterSpacing: '0.07em', textTransform: 'uppercase', color: viewedRoleMeta.accent }}>
                    {viewedPlayer.name} — Hand ({hand.length})
                  </strong>
                  <span className={`heg-hand-dock-status${canControlActive ? ' is-turn' : ''}`}>
                    {statusText}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: '#94a3b8' }}>
                    Bills: <strong style={{ color: '#e2e8f0' }}>{viewedPlayer.billMarkers}/3</strong>
                  </span>
                  {canControlActive && selectedCard && (
                    <button
                      type="button"
                      className="heg-btn heg-btn-gold"
                      style={{ padding: '4px 10px', fontSize: 11 }}
                      onClick={() =>
                        mutateShared((s) => playActionCardEffect(s, activeRole, selectedCard.id))
                      }
                    >
                      <Sparkles size={12} /> Play: {selectedCard.title}
                    </button>
                  )}
                  <button
                    type="button"
                    className="heg-btn"
                    style={{ padding: '3px 8px', fontSize: 10.5 }}
                    onClick={() => setHandTucked((v) => !v)}
                    title="Toggle Action Card Hand dock (H)"
                  >
                    {handTucked ? 'Show Hand ▲ (H)' : 'Hide Hand ▼ (H)'}
                  </button>
                </div>
              </div>

              {!handTucked && (
                <div className="heg-hand-dock">
                {/* Left Flanking Pile: Class Draw Deck */}
                <button
                  type="button"
                  className={`heg-pile-stack${viewedPlayer.deck.length > 0 ? ' has-depth' : ''} ${setupAnim.waveClass('hand', 'slide')}`}
                  style={setupAnim.itemStyle('hand', 0, 70)}
                  onClick={() => setPileModal('deck')}
                  title={`${viewedPlayer.name}'s Draw Deck (${viewedPlayer.deck.length} cards)`}
                >
                  <div className="heg-pile-crest">
                    <Layers size={18} color={viewedRoleMeta.accent} />
                    <span style={{ fontSize: 9, fontWeight: 900, letterSpacing: '0.08em', textTransform: 'uppercase', color: viewedRoleMeta.accent }}>
                      {viewedRoleMeta.shortName}
                    </span>
                    <span style={{ fontSize: 8.5, color: '#94a3b8', fontWeight: 700 }}>
                      {viewedPlayer.deck.length > 0 ? 'Action Deck' : 'Reshuffles'}
                    </span>
                  </div>
                  <span className="heg-pile-label">Deck {viewedPlayer.deck.length}</span>
                </button>

                {/* Center: Tactile Symmetrical Fanned Hand */}
                <CardHandFan
                  className="heg-hand-fan"
                  items={hand}
                  getKey={(card) => card.id}
                  isSelected={(card) => canControlActive && selectedCard?.id === card.id}
                  isPlayable={() => canControlActive}
                  isDim={() => !canControlActive}
                  getSlotClassName={() => setupAnim.waveClass('hand', 'deal')}
                  getSlotStyle={(_, idx) => setupAnim.itemStyle('hand', idx, 65)}
                  empty={<div className="heg-hand-empty">No action cards remaining in hand this round.</div>}
                  renderItem={(card, idx) => {
                    const isPlayable = canControlActive;
                    const isSel = canControlActive && selectedCard?.id === card.id;
                    const badges = getCardEffectBadges(card);
                    return (
                      <button
                        type="button"
                        data-role={card.role}
                        className={`heg-fan-card ${isPlayable ? 'is-playable' : 'is-dim'}${isSel ? ' is-selected' : ''}`}
                        aria-pressed={isSel}
                        onClick={() => {
                          if (isPlayable) setSelectedCardId(card.id);
                        }}
                        title={`${card.title} — ${card.effectText}`}
                      >
                        <div className="heg-fan-card-band">
                          <span>{ROLE_META[card.role].shortName}</span>
                          {isSel ? (
                            <span className="heg-fan-card-selected-pill">ACTIVE</span>
                          ) : (
                            <span style={{ opacity: 0.72 }}>#{idx + 1}</span>
                          )}
                        </div>
                        <div className="heg-fan-card-content">
                          <div className="heg-fan-card-title">{card.title}</div>
                          <div className="heg-fan-card-sub">{card.subtitle}</div>
                          <div className="heg-fan-card-body">{card.effectText}</div>
                          {badges.length > 0 && (
                            <div className="heg-fan-card-chips">
                              {badges.map((b, bi) => (
                                <span key={bi} className="heg-fan-card-chip">
                                  {b}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  }}
                />

                {/* Right Flanking Pile: Discard Pile */}
                <button
                  type="button"
                  className={`heg-pile-stack${viewedPlayer.discard.length > 1 ? ' has-depth' : ''} ${setupAnim.waveClass('hand', 'slide')}`}
                  style={setupAnim.itemStyle('hand', 1, 70)}
                  onClick={() => setPileModal('discard')}
                  title={`${viewedPlayer.name}'s Discard Pile (${viewedPlayer.discard.length} cards) — click to inspect`}
                >
                  <div className="heg-pile-crest">
                    {topDiscard ? (
                      <>
                        <span style={{ fontSize: 8, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.07em', color: viewedRoleMeta.accent }}>
                          Last Played
                        </span>
                        <span className="heg-pile-top-title">{topDiscard.title}</span>
                      </>
                    ) : (
                      <span style={{ fontSize: 9.5, color: '#64748b', fontWeight: 700 }}>Empty</span>
                    )}
                  </div>
                  <span className="heg-pile-label">Discard {viewedPlayer.discard.length}</span>
                </button>
              </div>
              )}
            </div>
          </section>
        );
      })()}

      {/* SELL A COMPANY: confirm before the sale (a basic action that puts workers out of work) */}
      {sellTarget && selectedCard && (() => {
        const co = sellTarget;
        const card = selectedCard;
        const jobs = co.workers.length + (co.bonusWorker ? 1 : 0);
        const jobsText = co.automated
          ? 'It runs without workers, so nobody loses a job.'
          : jobs === 0
          ? 'Nobody works there yet, so nobody loses a job.'
          : jobs === 1
          ? '1 worker loses their job and becomes unemployed.'
          : `${jobs} workers lose their jobs and become unemployed.`;
        const close = () => {
          setSellPeek(false);
          setSellUid(null);
        };
        const node = sellPeek ? (
          <div className="heg-peek-bar">
            <span>Sell {co.name}?</span>
            <button type="button" className="heg-btn heg-btn-gold" autoFocus onClick={() => setSellPeek(false)}>
              Return to Choice (P)
            </button>
          </div>
        ) : (
          <div className="heg-modal-backdrop" role="dialog" aria-modal="true" aria-label={`Sell ${co.name}?`} onClick={close}>
            <div className="heg-modal-card heg-sell-card" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 900, letterSpacing: '0.1em', color: '#e8c170' }}>
                    SELL A COMPANY · BASIC ACTION
                  </div>
                  <strong className="font-display" style={{ fontSize: 19, color: '#fde68a' }}>
                    Sell {co.name}?
                  </strong>
                </div>
                <button type="button" className="heg-btn" aria-label="Close sell confirmation" onClick={close}>
                  <X size={15} />
                </button>
              </div>
              <div className="heg-sell-body">
                <img src={co.image} alt="" />
                <ul>
                  <li>
                    You get <strong>{co.cost}₻</strong>
                    {activeRole === 'capitalist' ? ' in Capital' : ''}.
                  </li>
                  <li>{jobsText}</li>
                  <li>
                    You discard <strong>{card.title}</strong> from your hand.
                  </li>
                </ul>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 14 }}>
                <button type="button" className="heg-btn" onClick={() => setSellPeek(true)}>
                  Peek Board (P)
                </button>
                <span style={{ display: 'inline-flex', gap: 8 }}>
                <button type="button" className="heg-btn" autoFocus onClick={close}>
                  Keep {co.name}
                </button>
                <button
                  type="button"
                  className="heg-btn heg-btn-gold"
                  onClick={() => {
                    mutateShared((s) =>
                      performBasicAction(s, activeRole, card.id, { kind: 'sell_company', companyUid: co.uid })
                    );
                    close();
                  }}
                >
                  Sell for {co.cost}₻
                </button>
                </span>
              </div>
            </div>
          </div>
        );
        return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
      })()}

      {/* DECK / DISCARD INSPECTOR MODAL */}
      {pileModal && (
        <div className="heg-modal-backdrop" role="dialog" aria-modal="true" aria-label={pileModal === 'deck' ? 'Draw deck viewer' : 'Discard pile viewer'} onClick={() => setPileModal(null)}>
          <div className="heg-modal-card" style={{ width: 'min(620px, 100%)' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong className="font-display" style={{ fontSize: 18, color: viewedRoleMeta.accent }}>
                {viewedPlayer.name} — {pileModal === 'deck' ? `Draw Deck (${viewedPlayer.deck.length})` : `Discard Pile (${viewedPlayer.discard.length})`}
              </strong>
              <button type="button" className="heg-btn" aria-label={pileModal === 'deck' ? 'Close draw deck viewer' : 'Close discard pile viewer'} onClick={() => setPileModal(null)}>
                <X size={15} />
              </button>
            </div>
            {pileModal === 'deck' ? (
              <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.55 }}>
                <p style={{ margin: '0 0 8px' }}>
                  <strong>{viewedPlayer.deck.length}</strong> face-down Action Cards remain in {viewedPlayer.name}&apos;s
                  class deck. At the start of each new round, you draw up to <strong>7 cards</strong>.
                </p>
                <p style={{ margin: 0, color: '#94a3b8', fontSize: 12 }}>
                  When the draw deck runs empty, your Discard Pile ({viewedPlayer.discard.length} cards) is automatically
                  shuffled into a fresh draw deck.
                </p>
              </div>
            ) : viewedPlayer.discard.length === 0 ? (
              <div style={{ fontSize: 13, color: '#94a3b8' }}>No cards have been played or discarded yet.</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
                {[...viewedPlayer.discard].reverse().map((c, idx) => (
                  <div
                    key={`${c.id}_${idx}`}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'rgba(12, 20, 34, 0.9)',
                      border: `1px solid ${viewedRoleMeta.color}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <strong style={{ fontSize: 12, color: '#f8fafc' }}>{c.title}</strong>
                      <span style={{ fontSize: 9.5, color: viewedRoleMeta.accent, fontWeight: 700 }}>{c.subtitle}</span>
                    </div>
                    <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 3, lineHeight: 1.35 }}>
                      {c.effectText}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* INTERACTIVE PARLIAMENTARY ELECTION MODAL */}
      {gameState.activeElection && (() => {
        const el = gameState.activeElection;
        const pDef = POLICY_DEFS[el.policyId];
        const tally = getElectionTally(gameState, el);
        const pendingHumanRole =
          (myLanRole && !el.confirmedRoles.includes(myLanRole) ? myLanRole : null) ??
          (!lan.roomId
            ? gameState.turnOrder.find((r) => !gameState.players[r].isAi && !el.confirmedRoles.includes(r)) ?? null
            : null);

        return (
          <div className="heg-modal-backdrop">
            <div className="heg-modal-card" style={{ width: 'min(580px, 100%)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fde68a', marginBottom: 6 }}>
                <Vote size={20} />
                <strong className="font-display" style={{ fontSize: 20 }}>
                  {el.immediate ? 'IMMEDIATE PARLIAMENTARY VOTE' : 'ELECTIONS PHASE VOTE'}
                </strong>
              </div>
              <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 4 }}>
                {pDef.number}. {pDef.name}:{' '}
                <span style={{ color: '#94a3b8' }}>{el.fromSection}</span> →{' '}
                <span style={{ color: '#fde047' }}>{el.targetSection}</span> ({pDef.sections[el.targetSection].title})
              </div>
              <div style={{ fontSize: 12, color: '#cbd5e1', marginBottom: 14 }}>
                Proposed by <strong style={{ color: ROLE_META[el.proposer].accent }}>{gameState.players[el.proposer].name}</strong> ·{' '}
                {pDef.sections[el.targetSection].summary}
              </div>

              {/* 5 Drawn Cubes from Voting Bag */}
              <div style={{ padding: 12, borderRadius: 9, background: 'rgba(8,14,24,0.75)', border: '1px solid rgba(148,179,209,0.22)', marginBottom: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: '#94a3b8', marginBottom: 8 }}>
                  5 CUBES DRAWN FROM VOTING BAG
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
                  {el.drawnCubes.map((cube, i) => (
                    <span
                      key={i}
                      className="heg-vote-cube"
                      style={{
                        background: ROLE_META[cube].color,
                        opacity: cube === 'middle' && gameState.playerCount === 2 ? 0.35 : 1,
                      }}
                      title={`${ROLE_META[cube].name} (${
                        cube === 'middle' && gameState.playerCount === 2
                          ? 'Neutral in 2P'
                          : el.stances[cube].toUpperCase()
                      })`}
                    >
                      {ROLE_META[cube].shortName[0]}
                    </span>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 900 }}>
                  <span style={{ color: '#4ade80' }}>IN FAVOR: {tally.favor}</span>
                  <span style={{ color: '#f87171' }}>AGAINST: {tally.against}</span>
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6 }}>
                  Tiebreaker: On a tie, the proposer spends 1{' '}
                  <img src={HEGEMONY_CUTOUT_ASSETS.resources.influence} alt="Influence" className="heg-token-icon" />{' '}
                  Influence to pass; otherwise the Bill is rejected.
                </div>
              </div>

              {pendingHumanRole ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: ROLE_META[pendingHumanRole].accent }}>
                    {gameState.players[pendingHumanRole].name} — Cast Stance &amp; Influence Bid (You have {gameState.players[pendingHumanRole].goods.influence}🟣)
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className={`heg-btn${voteStance === 'favor' ? ' heg-btn-gold' : ''}`}
                      onClick={() => setVoteStance('favor')}
                    >
                      👍 In Favor
                    </button>
                    <button
                      type="button"
                      className={`heg-btn${voteStance === 'against' ? ' heg-btn-gold' : ''}`}
                      disabled={pendingHumanRole === el.proposer}
                      onClick={() => setVoteStance('against')}
                    >
                      👎 Against
                    </button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 12 }}>Spend Influence (+1 vote each):</span>
                    <input
                      type="number"
                      min={0}
                      max={gameState.players[pendingHumanRole].goods.influence}
                      value={voteInfBid}
                      onChange={(e) =>
                        setVoteInfBid(
                          Math.max(
                            0,
                            Math.min(gameState.players[pendingHumanRole].goods.influence, Number(e.target.value) || 0)
                          )
                        )
                      }
                      style={{ width: 64, padding: '5px 8px', borderRadius: 6, background: '#0f172a', color: '#fff', border: '1px solid #64748b' }}
                    />
                  </div>
                  <button
                    type="button"
                    className="heg-btn heg-btn-gold"
                    style={{ padding: '9px 14px', fontSize: 13 }}
                    onClick={() =>
                      mutateShared((s) => submitElectionVote(s, pendingHumanRole, voteStance, voteInfBid))
                    }
                  >
                    Confirm Vote ({voteStance === 'favor' ? 'In Favor' : 'Against'} +{voteInfBid}🟣)
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12.5, color: '#94a3b8' }}>Waiting for other voters to confirm...</span>
                  <button type="button" className="heg-btn heg-btn-gold" onClick={() => mutateShared(forceResolveElection)}>
                    Resolve Vote Now
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* GAME OVER VICTORY MODAL */}
      {gameState.phase === 'game_over' && gameState.finalBreakdown && gameState.winnerRole && (
        <div className="heg-modal-backdrop">
          <div className="heg-modal-card">
            <div style={{ textAlign: 'center', marginBottom: 14 }}>
              <Trophy size={38} color="#fde047" />
              <h2 className="font-display" style={{ margin: '6px 0 4px', fontSize: 28, color: '#fde68a' }}>
                {gameState.players[gameState.winnerRole].name} Achieves Hegemony!
              </h2>
              <p style={{ margin: 0, fontSize: 13, color: '#cbd5e1' }}>
                Final Victory Points after 5 Rounds, Policy Alignment, Assets &amp; Loan Settlements
              </p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              {[...gameState.turnOrder]
                .sort((a, b) => gameState.players[b].vp - gameState.players[a].vp)
                .map((r, rank) => {
                  const bd = gameState.finalBreakdown![r];
                  return (
                    <div
                      key={r}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        background: ROLE_META[r].bg,
                        border: `1.5px solid ${rank === 0 ? '#fde047' : ROLE_META[r].color}`,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <div>
                        <strong style={{ color: ROLE_META[r].accent, fontSize: 15 }}>
                          #{rank + 1} {gameState.players[r].name}
                        </strong>
                        <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                          Base {bd.baseVp} + Policies {bd.policyVp} + Assets {bd.assetVp}
                          {bd.loanPenalty > 0 ? ` − Loans ${bd.loanPenalty}` : ''}
                        </div>
                      </div>
                      <strong style={{ fontSize: 20, color: '#fde047' }}>★ {bd.total} VP</strong>
                    </div>
                  );
                })}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
              <button type="button" className="heg-btn heg-btn-gold" onClick={handleResetToSetup}>
                Play Again
              </button>
              <button type="button" className="heg-btn" onClick={onBackHome}>
                Back to Board Game Hub
              </button>
            </div>
          </div>
        </div>
      )}

      {sharedModals}
    </div>
  );
};

export default HegemonyApp;
