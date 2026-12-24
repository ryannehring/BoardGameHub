import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Crown,
  Eye,
  Flag,
  HelpCircle,
  Keyboard,
  MapPin,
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
import { GameMenu, type GameMenuAction } from '../../hub/GameMenu';
import { generateRoomCode } from '../../hub/lanNetwork';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { SeedInputRow } from '../../hub/SeedControls';
import { resolveGameSeed } from '../../hub/random';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { useLanRoom } from '../../hub/useLanRoom';
import { useSeedForOneGame } from '../../hub/useSeedForOneGame';
import {
  SetupStageToast,
  useSetupChoreography,
  type SetupWave,
} from '../../hub/useSetupChoreography';
import type { GameAppProps } from '../../hub/types';
import {
  COALITIONS,
  COALITION_CREST,
  COALITION_HEX,
  COALITION_NAME,
  DECK_NOTE,
  GIFT_COST,
  PAMIR_ASSETS,
  REGION_NAME,
  REGIONS,
  SUIT_HEX,
  SUIT_NAME,
  ABILITY_NAME,
  abilityText,
  borderEnds,
  prizeOf,
  isCourt,
} from './data';
import {
  actorSeat,
  apply,
  bordersFor,
  busy,
  isFavoredCard,
  isPrinted,
  playBribe,
  purchaseBlocker,
  courtLimit,
  createGame,
  handLimit,
  promptLine,
  purchaseCost,
  rulerOf,
  stars,
  takeAiTurn,
  tribesIn,
} from './engine';
import { PAX_PAMIR_CUTOUT_ASSETS } from './paxPamirCutoutAssets';
import type {
  Action,
  ActKind,
  BattlePick,
  Card,
  Coalition,
  CourtCard,
  CreateOptions,
  DominanceReport,
  Impact,
  PamirState,
  RegionId,
  Side,
  Suit,
} from './types';
import { wakhanStep } from './wakhan';
import { WakhanBribeModal, WakhanModal, WakhanPanel } from './WakhanPanel';
import { ActionComposer, PromptPanel, type MapHook } from './ActionComposer';
import './pamir.css';

import {
  ACT_NAME,
  borderLabel,
  coalitionInk,
  HELP,
  IMPACT_LABEL,
  PAMIR_HOTKEYS,
  PAMIR_SETUP_WAVES,
  pickKey,
  REGION_GEO,
  ribbonOf,
  seatCylinderSrc,
  SUIT_SYMBOL,
  WAKHAN_SEAT,
  type Draft,
  type PamirClashEvent,
} from './viewHelpers';
import {
  CourtCardVisual,
  InspectCardButton,
  MarketBody,
  RegionChips,
  RupeePill,
} from './components/PamirCardVisuals';
import { AfghanistanClothMap } from './components/AfghanistanClothMap';
import { PamirSetup } from './components/PamirSetup';

export function PaxPamirApp({ initialRoomCode, onBackHome }: GameAppProps) {
  const [setupMode, setSetupMode] = useState<'local' | 'lan'>(initialRoomCode ? 'lan' : 'local');
  const [count, setCount] = useState(2);
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    [0, 1, 2, 3, 4].map((index) => ({
      name: '',
      ai: false,
      loyalty: COALITIONS[index % COALITIONS.length]!,
    }))
  );
  const [opponentLoyalty, setOpponentLoyalty] = useState<Coalition>('russian');
  const [seedInput, setSeedInput] = useState('');
  const [lanName, setLanName] = useState('Player 1');
  const [lanCodeInput, setLanCodeInput] = useState(initialRoomCode ?? '');
  const [lanFillAi, setLanFillAi] = useState(false);
  const [withWakhan, setWithWakhan] = useState(false);
  const [showWakhan, setShowWakhan] = useState(false);
  const [bribePeek, setBribePeek] = useState(false);

  const [game, setGame] = useState<PamirState | null>(null);
  const [setupRunSeq, setSetupRunSeq] = useState<number>(0);
  const [seen, setSeen] = useState(0);
  const [note, setNote] = useState('');
  const [help, setHelp] = useState(false);
  const [showRefs, setShowRefs] = useState(false);
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  /** On phones and touch screens a tap selects or enlarges first; a button then commits. */
  const tapFirst = isPhone || isTouch;
  const [zone, setZone] = useState<'market' | 'map' | 'courts'>('market');
  // The Chronicle is a side column on desktop but a full-screen drawer on phones, so it starts closed there.
  const [showLog, setShowLog] = useState(() => !isPhone);
  const [inspectedCard, setInspectedCard] = useState<Card | null>(null);
  const [inspectedRegion, setInspectedRegion] = useState<RegionId | null>(null);

  const [selectedHand, setSelectedHand] = useState<string | null>(null);
  const [selectedCourt, setSelectedCourt] = useState<string | null>(null);
  const [roadChoice, setRoadChoice] = useState('');
  const [spyChoice, setSpyChoice] = useState('');
  const [buildRegion, setBuildRegion] = useState<RegionId | null>(null);
  const [buildArmies, setBuildArmies] = useState(1);
  const [buildBorder, setBuildBorder] = useState('');
  const [battleRegion, setBattleRegion] = useState<RegionId | null>(null);
  const [battleOwner, setBattleOwner] = useState<number | null>(null);
  const [battleIndex, setBattleIndex] = useState<number | null>(null);
  const [picks, setPicks] = useState<BattlePick[]>([]);
  const [moveFrom, setMoveFrom] = useState<RegionId | null>(null);
  const [moveTo, setMoveTo] = useState<RegionId | null>(null);
  const alive = useRef(true);
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } =
    useCutscenesPreference('pax-pamir');
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [clashEvent, setClashEvent] = useState<PamirClashEvent | null>(null);
  const [clashPeek, setClashPeek] = useState(false);
  const [aiToast, setAiToast] = useState<{ id: number; text: string } | null>(null);
  const prevPamirRef = useRef<PamirState | null>(null);
  const clashSeqRef = useRef(0);
  const aiToastSeqRef = useRef(0);
  const ppHotkeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  /** Printed rules: the open action composer may claim map clicks and light up targets. */
  const composerMapRef = useRef<MapHook | null>(null);
  const [composerMarks, setComposerMarks] = useState<{ regions: RegionId[]; borders: string[] }>({ regions: [], borders: [] });
  const bindComposerMap = useCallback((hook: MapHook | null) => {
    composerMapRef.current = hook;
  }, []);
  const highlightForComposer = useCallback((regions: RegionId[], borders: string[]) => {
    setComposerMarks((current) =>
      current.regions.join() === regions.join() && current.borders.join() === borders.join() ? current : { regions, borders }
    );
  }, []);

  const handleStateSync = useCallback((synced: PamirState | null) => {
    setGame(synced);
  }, []);

  const lan = useLanRoom<PamirState>({
    gameType: 'pax-pamir',
    initialRoomCode,
    maxPlayers: 5,
    setLocalState: setGame,
    onStateSync: handleStateSync,
  });
  useSeedForOneGame(game, lan.roomId, setSeedInput);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Staged tabletop setup waves: Cloth Map -> Bazaar Market -> Player Courts -> Action Dock & Chronicle
  const setupAnim = useSetupChoreography({
    matchKey: game ? `${game.seed}-${setupRunSeq}` : null,
    waves: PAMIR_SETUP_WAVES,
    enabled: Boolean(game && !game.over && game.checks === 0 && game.log.length <= 2),
    settleDurationMs: 560,
  });

  // Escape / Space skips setup animation (unless typing in a form field)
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

  const inLanGame = Boolean(lan.roomId && game);
  const myLanSeat = useMemo<number | null>(() => {
    if (!inLanGame || !lan.controlledPlayerId) return null;
    const parsed = Number(lan.controlledPlayerId);
    return Number.isFinite(parsed) ? parsed : null;
  }, [inLanGame, lan.controlledPlayerId]);

  const humanCount = game ? game.players.filter((person) => !person.ai).length : 0;
  const actor = game ? actorSeat(game) : null;
  const actorPlayer = actor != null ? game?.players[actor] : undefined;
  const curtain = Boolean(
    !inLanGame &&
      game &&
      !game.over &&
      !game.wakhan?.ask &&
      humanCount > 1 &&
      actor != null &&
      actorPlayer &&
      !actorPlayer.ai &&
      seen !== actor
  );
  const aiThinking = Boolean(game && !game.over && actorPlayer?.ai);
  const isMyLanTurn = !inLanGame || (myLanSeat != null && myLanSeat === actor);
  const canAct = Boolean(
    game &&
      !game.over &&
      !game.wakhan?.ask &&
      !setupAnim.isAnimating &&
      actorPlayer &&
      !actorPlayer.ai &&
      !curtain &&
      isMyLanTurn
  );

  const viewer = useMemo(() => {
    if (!game) return 0;
    if (inLanGame && myLanSeat != null) return myLanSeat;
    const humans = game.players.filter((person) => !person.ai);
    if (humans.length === 1) return humans[0]!.id;
    if (humans.length === 0) return game.active;
    return seen;
  }, [game, inLanGame, myLanSeat, seen]);

  useEffect(() => {
    setSelectedHand(null);
    setSelectedCourt(null);
    setRoadChoice('');
    setSpyChoice('');
    setPicks([]);
    setBattleRegion(null);
    setBattleOwner(null);
    setBattleIndex(null);
    setMoveFrom(null);
    setMoveTo(null);
    setBuildRegion(null);
    setBuildArmies(1);
    setBuildBorder('');
  }, [game?.active, game?.pending?.pile, game?.actionsTaken, game?.over]);

  // Detect Dominance Checks, Battles & AI Actions for Cutscene Pop-ups + Non-blocking AI Toasts
  useEffect(() => {
    const prev = prevPamirRef.current;
    prevPamirRef.current = game;
    if (!game) {
      setClashEvent(null);
      setClashPeek(false);
      setAiToast(null);
      return;
    }
    if (!prev) return;

    // The log keeps 40 lines, so a new top line also counts as news once it is full.
    const logged = game.log.length > prev.log.length || game.log[0] !== prev.log[0];

    // Non-blocking AI Action Spotlight toast whenever an AI seat logs a new action
    const prevActor = actorSeat(prev);
    if (
      prevActor != null &&
      prev.players[prevActor]?.ai &&
      logged &&
      game.log[0]
    ) {
      aiToastSeqRef.current += 1;
      const nextToastId = aiToastSeqRef.current;
      setAiToast({ id: nextToastId, text: game.log[0] });
    }

    if (!cutscenesEnabled) return;

    if (game.checks > prev.checks) {
      const report = game.lastDominance ?? null;
      const ranked = [...game.players].sort((a, b) => b.vp - a.vp);
      const leader = ranked[0]!;
      const triggerSeat = report?.triggeredBySeat;
      const triggerPlayer = triggerSeat != null ? game.players[triggerSeat] : null;
      const latestLog =
        game.log.find((l) => /dominance/i.test(l) && !l.startsWith('Wakhan —')) ??
        game.log[0] ??
        `Dominance Check #${game.checks} resolved!`;
      const dominant = report?.successful ? report.dominantCoalition : null;
      clashSeqRef.current += 1;
      setClashEvent({
        id: clashSeqRef.current,
        kind: 'dominance',
        title: `Dominance Check #${game.checks}${report?.final || game.checks === 4 ? ' (2× Final!)' : ''}`,
        subtitle: latestLog,
        leftRole: dominant ? 'DOMINANT COALITION' : 'OVERALL LEADER',
        leftName: dominant ? COALITION_NAME[dominant] : leader.name,
        leftSub: dominant
          ? `${COALITION_CREST[dominant]} · Influence Scores`
          : `${COALITION_NAME[leader.loyalty]} Loyalist · Cylinders Score`,
        leftImg: dominant
          ? PAX_PAMIR_CUTOUT_ASSETS.blocks[dominant]
          : PAX_PAMIR_CUTOUT_ASSETS.blocks[leader.loyalty],
        leftBadge: dominant
          ? `${report!.coalitionBlocks[dominant]} Blocks`
          : `${leader.vp} VP`,
        rightRole: triggerPlayer ? 'TRIGGERED BY' : 'MARKET CHECK',
        rightName: triggerPlayer ? triggerPlayer.name : 'Market Discard',
        rightSub: report?.successful
          ? 'Successful Check (4+ Block Lead)'
          : 'Unsuccessful Check (No 4+ Lead)',
        rightImg: PAMIR_ASSETS.dominance,
        rightBadge: report?.final || game.checks === 4 ? '2× DOUBLE VP' : `CHECK ${game.checks}/4`,
        centerPrimary: report?.successful ? 'SUCCESSFUL' : 'UNSUCCESSFUL',
        centerSecondary: report?.final || game.checks === 4 ? '2× FINAL' : `CHECK ${game.checks}/4`,
        dominance: report,
      });
      setClashPeek(false);
      return;
    }

    const printedBattle =
      isPrinted(game) && game.lastBattle && JSON.stringify(game.lastBattle) !== JSON.stringify(prev.lastBattle ?? null)
        ? game.lastBattle
        : null;
    const newLog = printedBattle
      ? `${game.players[printedBattle.seat]?.name ?? 'A player'} battled in ${printedBattle.where}, removing ${printedBattle.removed.join(', ')}.`
      : logged
        ? game.log[0]
        : null;
    const actingP = (printedBattle ? game.players[printedBattle.seat] : game.players[prev.active]) ?? game.players[0]!;
    const herNote = actingP.wakhan ? game.wakhan?.notes.at(-1) : undefined;
    const isBattle = isPrinted(game)
      ? Boolean(printedBattle)
      : actingP.wakhan
        ? Boolean(herNote?.done && herNote.text.startsWith('Battle'))
        : Boolean(newLog && /\bbattl|\bremoved\b/i.test(newLog));
    if (newLog && isBattle) {
      const rivalP =
        (herNote?.target != null ? game.players[herNote.target] : undefined) ??
        game.players.find((p) => p.id !== actingP.id && p.loyalty !== actingP.loyalty) ??
        game.players.find((p) => p.id !== actingP.id) ??
        actingP;
      clashSeqRef.current += 1;
      setClashEvent({
        id: clashSeqRef.current,
        kind: 'battle',
        title: `Battle in the Great Game`,
        subtitle: newLog,
        leftRole: 'ATTACKER',
        leftName: actingP.name,
        leftSub: COALITION_NAME[actingP.loyalty],
        leftImg: PAX_PAMIR_CUTOUT_ASSETS.blocks[actingP.loyalty],
        leftBadge: `${actingP.vp} VP`,
        rightRole: 'OPPOSITION',
        rightName: rivalP.name,
        rightSub: COALITION_NAME[rivalP.loyalty],
        rightImg: PAX_PAMIR_CUTOUT_ASSETS.blocks[rivalP.loyalty],
        rightBadge: `${rivalP.vp} VP`,
        centerPrimary: 'BATTLE',
        centerSecondary: SUIT_NAME[game.favored],
      });
      setClashPeek(false);
    }
  }, [game, cutscenesEnabled]);

  useEffect(() => {
    if (!aiToast) return;
    const timer = window.setTimeout(() => {
      setAiToast((cur) => (cur && cur.id === aiToast.id ? null : cur));
    }, aiToast.text.startsWith('Wakhan —') ? 5000 : 2800);
    return () => window.clearTimeout(timer);
  }, [aiToast]);

  useEffect(() => {
    if (!cutscenesEnabled) {
      setClashEvent(null);
      setClashPeek(false);
    }
  }, [cutscenesEnabled]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => ppHotkeyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // AI turn driver (in LAN, only host drives AI turns to avoid double-execution; pauses during setup waves & clash cutscene)
  const isLanHost = Boolean(lan.lobby && lan.lobby.hostClientId === lan.clientId) || !inLanGame;
  useEffect(() => {
    if (!game || game.over || setupAnim.isAnimating || clashEvent) return;
    if (inLanGame && !isLanHost) return;
    const seat = actorSeat(game);
    if (seat == null || !game.players[seat]?.ai) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const allAi = game.players.every((person) => person.ai);
    // Wakhan's steps come with a reason to read, so she goes slower than the hub's own AI.
    const delay = allAi ? 30 : game.players[seat]?.wakhan ? 1500 : reduced ? 30 : 320;
    const timer = window.setTimeout(() => {
      const runStep = (current: PamirState): PamirState => {
        if (current.over) return current;
        const now = actorSeat(current);
        if (now == null || !current.players[now]?.ai) return current;
        try {
          return current.players[now]?.wakhan ? wakhanStep(current) : takeAiTurn(current);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'The opponent cannot move.';
          window.setTimeout(() => {
            if (alive.current) setNote(message);
          }, 0);
          return current;
        }
      };
      if (inLanGame) {
        lan.mutateShared((cur) => runStep(cur));
      } else {
        setGame((current) => (current ? runStep(current) : current));
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [game, inLanGame, isLanHost, lan, setupAnim.isAnimating, clashEvent]);

  function tell(message: string) {
    window.setTimeout(() => {
      if (alive.current) setNote(message);
    }, 0);
  }

  function act(action: Action) {
    const transform = (current: PamirState): PamirState => {
      try {
        const next = apply(current, action);
        tell('');
        return next;
      } catch (error) {
        tell(error instanceof Error ? error.message : 'That action cannot be taken.');
        return current;
      }
    };
    if (inLanGame) {
      lan.mutateShared(transform);
    } else {
      setGame((current) => (current ? transform(current) : current));
    }
  }

  function updateDraft(index: number, patch: Partial<Draft>) {
    setDrafts((current) => current.map((seat, seatIndex) => (seatIndex === index ? { ...seat, ...patch } : seat)));
  }

  /** Wakhan takes the seat after one or two others. */
  const wakhanPlays = withWakhan && (setupMode === 'lan' ? (lan.lobby?.members.length ?? 1) : count) <= 2;

  function startLocal() {
    const listed = drafts.slice(0, count).map((seat, index) => ({
      name: seat.name.trim() || `Player ${index + 1}`,
      ai: count === 1 ? false : seat.ai,
      loyalty: seat.loyalty,
    }));
    const players = wakhanPlays
      ? [...listed, WAKHAN_SEAT]
      : count === 1
        ? [listed[0]!, { name: 'Table opponent', ai: true, loyalty: opponentLoyalty }]
        : listed;
    setSetupRunSeq((n) => n + 1);
    setGame(createGame({ players, seed: resolveGameSeed(seedInput) }));
    setSeen(0);
    setNote('');
    setHelp(false);
  }

  async function startLanMatch() {
    if (!lan.lobby) return;
    const members = lan.lobby.members;
    const players: CreateOptions['players'] = members.map((m, idx) => ({
      name: m.name || `Player ${idx + 1}`,
      ai: false,
      loyalty: ((m.meta?.loyalty as Coalition) || COALITIONS[idx % COALITIONS.length]!) as Coalition,
    }));
    const addRival = wakhanPlays
      ? lanFillAi && players.length < 2
      : players.length === 1 || (lanFillAi && players.length < 3);
    if (addRival) {
      players.push({
        name: 'Table opponent',
        ai: true,
        loyalty: COALITIONS[players.length % COALITIONS.length]!,
      });
    }
    if (wakhanPlays) players.push(WAKHAN_SEAT);
    const seed = resolveGameSeed(seedInput);
    const initial = createGame({ players, seed });
    const owners: Record<string, string> = {};
    members.forEach((m, idx) => {
      owners[String(idx)] = m.clientId;
    });
    setSetupRunSeq((n) => n + 1);
    await lan.startGame(initial, owners);
  }

  async function handleLeaveOrReset() {
    if (lan.roomId) {
      await lan.leaveRoom();
    }
    setGame(null);
    setNote('');
  }

  const refModal = showRefs ? (
    <div className="pp-modal-backdrop" onClick={() => setShowRefs(false)}>
      <div
        className="pp-modal is-wide"
        role="dialog"
        aria-modal="true"
        aria-label="Pax Pamir 2nd Edition Reference Sheets"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pp-modal-head">
          <div>
            <p className="pp-kicker">Wehrlegig Games · Official Aids</p>
            <h2>Pax Pamir 2nd Edition Reference Sheets</h2>
          </div>
          <button type="button" className="pp-icon-btn" onClick={() => setShowRefs(false)} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="pp-ref-grid">
          <figure className="pp-ref-figure">
            <figcaption>Turn Structure &amp; How to Win</figcaption>
            <img src={PAMIR_ASSETS.refTurn} alt="Turn Structure & How to Win" />
          </figure>
          <figure className="pp-ref-figure">
            <figcaption>Core Actions &amp; Impact Icons</figcaption>
            <img src={PAMIR_ASSETS.refCore} alt="Core Actions & Impact Icons" />
          </figure>
          <figure className="pp-ref-figure">
            <figcaption>Card-Based Actions</figcaption>
            <img src={PAMIR_ASSETS.refActions} alt="Card-Based Actions" />
          </figure>
          <figure className="pp-ref-figure">
            <figcaption>Player Board (Cylinders, Rank &amp; Dominance)</figcaption>
            <img src={PAMIR_ASSETS.playerBoard} alt="Player Board" />
          </figure>
        </div>
      </div>
    </div>
  ) : null;

  // Phones: the enlarged market card carries the Buy button (or says why it cannot be bought).
  const marketOffer = (() => {
    if (!tapFirst || !game || game.over || !inspectedCard) return null;
    for (const row of [0, 1] as const) {
      const col = (game.market[row] ?? []).findIndex((slot) => slot?.card?.id === inspectedCard.id);
      if (col < 0) continue;
      const cost = purchaseCost(game, row, col);
      const purse = actorPlayer?.rupees ?? 0;
      const reason = !canAct
        ? 'You can buy this on your turn.'
        : isPrinted(game)
          ? busy(game)
            ? 'Finish what is being resolved first.'
            : purchaseBlocker(game, row, col)
        : game.pending
          ? 'Finish discarding first.'
          : game.actionsTaken >= 2
            ? 'Both of your actions are spent this turn.'
            : game.tainted.includes(inspectedCard.id)
              ? 'You paid rupees onto this card this turn, so you cannot buy it yet.'
              : purse < cost
                ? `Costs ${cost} ₹ and you have ${purse} ₹.`
                : null;
      return { row, col, cost, purse, reason };
    }
    return null;
  })();

  const inspectModal = inspectedCard ? (
    <div className="pp-modal-backdrop" onClick={() => setInspectedCard(null)}>
      <div
        className="pp-modal is-card"
        role="dialog"
        aria-modal="true"
        aria-label="Inspect Card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pp-modal-head">
          <div>
            <p className="pp-kicker">
              {inspectedCard.kind === 'court'
                ? `${REGION_NAME[inspectedCard.region]} · ${SUIT_NAME[inspectedCard.suit]} · Rank ${inspectedCard.rank}`
                : inspectedCard.kind === 'event'
                  ? 'Historical Event'
                  : 'Dominance Check'}
            </p>
            <h2>
              {inspectedCard.kind === 'court'
                ? inspectedCard.name ?? REGION_NAME[inspectedCard.region]
                : inspectedCard.kind === 'event'
                  ? inspectedCard.name
                  : 'Dominance Check'}
            </h2>
          </div>
          <button type="button" className="pp-icon-btn" onClick={() => setInspectedCard(null)} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="pp-inspect-body">
          <img
            src={
              inspectedCard.kind === 'dominance'
                ? inspectedCard.image ?? PAMIR_ASSETS.dominance
                : inspectedCard.image ?? PAMIR_ASSETS.cardBack
            }
            alt=""
            className="pp-inspect-img"
          />
          {inspectedCard.kind === 'court' ? (
            <div className="pp-inspect-details">
              {inspectedCard.flavor ? <p className="pp-flavor-quote">“{inspectedCard.flavor}”</p> : null}
              <div className="pp-tags">
                {inspectedCard.num && !inspectedCard.patriot ? null : (
                  <span
                    className="pp-tag"
                    style={{
                      background: COALITION_HEX[inspectedCard.loyalty],
                      color: coalitionInk(inspectedCard.loyalty),
                      borderColor: 'transparent',
                    }}
                  >
                    {COALITION_NAME[inspectedCard.loyalty]} {inspectedCard.num ? 'Patriot' : 'Loyalty'}
                  </span>
                )}
                {inspectedCard.actions.map((a) => (
                  <span key={a} className="pp-tag is-act">Action: {ACT_NAME[a]}</span>
                ))}
                {inspectedCard.impacts.map((imp, idx) => (
                  <span key={`${imp}-${idx}`} className="pp-tag">Impact: {IMPACT_LABEL[imp]}</span>
                ))}
                {inspectedCard.patriot ? <span className="pp-tag is-patriot">Patriot (+1 Influence)</span> : null}
                {inspectedCard.prize ? (
                  <span className="pp-tag is-prize">
                    {inspectedCard.num ? `${COALITION_NAME[prizeOf(inspectedCard) ?? inspectedCard.loyalty]} prize` : 'Prize'} (claim on Betray)
                  </span>
                ) : null}
              </div>
              {inspectedCard.ability ? (
                <p data-testid="pp-inspect-ability">
                  <strong>{ABILITY_NAME[inspectedCard.ability]}:</strong> {abilityText(inspectedCard)}
                </p>
              ) : null}
            </div>
          ) : inspectedCard.kind === 'event' ? (
            <div className="pp-inspect-details">
              <p><strong>If Purchased{inspectedCard.buyTitle ? ` · ${inspectedCard.buyTitle}` : ''}:</strong> {inspectedCard.buyLine}</p>
              <p><strong>If Discarded{inspectedCard.discardTitle ? ` · ${inspectedCard.discardTitle}` : ' from Market'}:</strong> {inspectedCard.discardLine}</p>
            </div>
          ) : (
            <div className="pp-inspect-details">
              {isPrinted(game!) ? (
                <p>
                  Resolves when bought, or when it reaches the leftmost column. A coalition is dominant when it has at least 4 more
                  blocks (armies and roads) in play than every other coalition. If so, its loyalists score 5 / 3 / 1 VP by influence
                  and all blocks are removed. If not, every player scores 3 / 1 VP by cylinders in play. The last check of the game
                  scores double, and a lead of 4 VP or more after any check ends the game.
                </p>
              ) : (
                <p>
                  Checks whether one coalition holds at least 4 more blocks (armies + roads) than every other coalition.
                  If dominant, loyal players score 5 / 3 / 1 VP by Influence. Otherwise, all players score 3 / 1 VP by Cylinders in play.
                  The 4th Dominance Check scores double!
                </p>
              )}
            </div>
          )}
        </div>
        {marketOffer ? (
          <div className="pp-buy-bar">
            {marketOffer.reason ? (
              <p className="pp-note" data-testid="pp-buy-reason">{marketOffer.reason}</p>
            ) : (
              <button
                type="button"
                className="pp-btn is-gold is-large"
                data-testid="pp-buy-confirm"
                onClick={() => {
                  act({ type: 'purchase', row: marketOffer.row, col: marketOffer.col });
                  setInspectedCard(null);
                }}
              >
                Buy · {marketOffer.cost === 0 ? 'Free' : `${marketOffer.cost} ₹`} (you have {marketOffer.purse} ₹)
              </button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  ) : null;

  // ===================== SETUP & LAN LOBBY SCREEN =====================
  if (!game) {
    return (
      <PamirSetup
        onBackHome={onBackHome}
        setShowRefs={setShowRefs}
        help={help}
        setHelp={setHelp}
        setupMode={setupMode}
        setSetupMode={setSetupMode}
        count={count}
        setCount={setCount}
        withWakhan={withWakhan}
        setWithWakhan={setWithWakhan}
        drafts={drafts}
        updateDraft={updateDraft}
        opponentLoyalty={opponentLoyalty}
        setOpponentLoyalty={setOpponentLoyalty}
        seedInput={seedInput}
        setSeedInput={setSeedInput}
        startLocal={startLocal}
        lan={lan}
        lanName={lanName}
        setLanName={setLanName}
        lanCodeInput={lanCodeInput}
        setLanCodeInput={setLanCodeInput}
        lanFillAi={lanFillAi}
        setLanFillAi={setLanFillAi}
        startLanMatch={startLanMatch}
        refModal={refModal}
      />
    );
  }

  // ===================== ACTIVE GAMEPLAY SCREEN =====================
  const viewPerson = game.players[viewer];
  const handCard = actorPlayer?.hand.find((card) => card.id === selectedHand) ?? null;
  const courtCard = actorPlayer?.court.find((card) => card.id === selectedCourt) ?? null;
  const printed = isPrinted(game);
  const favoredFree = (card: CourtCard) =>
    printed && actor != null
      ? isFavoredCard(game, actor, card) || game.actionsTaken < 2
      : card.suit === game.favored || game.actionsTaken < 2;
  const coreLeft = game.actionsTaken < 2 && !game.pending && !(printed && busy(game));
  const playerNames = game.players.map((p) => p.name);

  function addPick(pick: BattlePick, available: number, cap: number) {
    setPicks((current) => {
      if (current.length >= cap) return current;
      const used = current.filter((item) => pickKey(item) === pickKey(pick)).length;
      if (used >= available) return current;
      return [...current, pick];
    });
  }

  function confirmPlay(side: Side) {
    if (!handCard) return;
    if (printed) {
      // The printed rules ask for each road and spy as the card's impacts resolve.
      act({ type: 'play', cardId: handCard.id, side });
      return;
    }
    const needsRoad = handCard.impacts.includes('road');
    const spyHits = handCard.impacts.filter((impact) => impact === 'spy').length;
    if (needsRoad && !roadChoice) {
      tell('Choose a border for the road.');
      return;
    }
    act({
      type: 'play',
      cardId: handCard.id,
      side,
      roads: needsRoad ? [roadChoice] : undefined,
      spies: spyHits > 0 ? Array.from({ length: spyHits }, () => spyChoice || handCard.id) : undefined,
    });
  }

  const rulerBribe = handCard
    ? printed
      ? actor != null
        ? (playBribe(game, actor, handCard)?.amount ?? 0)
        : 0
      : (() => {
        const ruler = rulerOf(game, handCard.region);
        if (ruler == null || ruler === actor) return 0;
        return tribesIn(game, handCard.region, ruler);
      })()
    : 0;

  const battleCap = (() => {
    if (!courtCard || !actorPlayer) return 0;
    if (battleRegion) {
      return Math.min(
        courtCard.rank,
        game.armies[battleRegion][actorPlayer.loyalty] + tribesIn(game, battleRegion, actorPlayer.id)
      );
    }
    if (battleOwner != null && battleIndex != null) {
      const site = game.players[battleOwner]?.court[battleIndex];
      const spies = site?.spies.filter((spy) => spy.seat === actor).length ?? 0;
      return Math.min(courtCard.rank, spies);
    }
    return 0;
  })();

  const moveTargets =
    moveFrom && actorPlayer
      ? bordersFor(game, moveFrom).flatMap((border) => {
          if ((game.roads[border]?.[actorPlayer.loyalty] ?? 0) <= 0) return [];
          const [left, right] = borderEnds(border);
          const next = left === moveFrom ? right : left;
          return [next];
        })
      : [];

  // Interactive map highlight sets based on current selected hand/court card
  const highlightRegions = new Set<RegionId>();
  const highlightBorders = new Set<string>();
  if (printed && canAct && courtCard && !handCard) {
    composerMarks.regions.forEach((r) => highlightRegions.add(r));
    composerMarks.borders.forEach((b) => highlightBorders.add(b));
  } else if (canAct && handCard && coreLeft) {
    highlightRegions.add(handCard.region);
    if (handCard.impacts.includes('road') && !printed) {
      bordersFor(game, handCard.region).forEach((b) => highlightBorders.add(b));
    }
  } else if (canAct && courtCard && favoredFree(courtCard) && !actorPlayer?.used.includes(courtCard.id)) {
    if (courtCard.actions.includes('build') && actor != null) {
      REGIONS.filter((r) => rulerOf(game, r) === actor).forEach((r) => highlightRegions.add(r));
      if (buildRegion) bordersFor(game, buildRegion).forEach((b) => highlightBorders.add(b));
    }
    if (courtCard.actions.includes('battle') && actorPlayer) {
      REGIONS.filter(
        (r) => game.armies[r][actorPlayer.loyalty] + tribesIn(game, r, actorPlayer.id) > 0
      ).forEach((r) => highlightRegions.add(r));
    }
    if (courtCard.actions.includes('move') && actorPlayer) {
      if (moveFrom) {
        moveTargets.forEach((r) => highlightRegions.add(r));
      } else {
        REGIONS.filter((r) => game.armies[r][actorPlayer.loyalty] > 0).forEach((r) => highlightRegions.add(r));
      }
    }
  }

  function handleMapRegionClick(region: RegionId) {
    if (!game) return;
    if (printed) {
      if (canAct && courtCard && composerMapRef.current?.region?.(region)) return;
      setInspectedRegion(region);
      return;
    }
    if (canAct && courtCard && actorPlayer && !actorPlayer.used.includes(courtCard.id)) {
      if (courtCard.actions.includes('build') && rulerOf(game, region) === actor) {
        setBuildRegion(region);
        setBuildBorder('');
        return;
      }
      if (
        courtCard.actions.includes('battle') &&
        game.armies[region][actorPlayer.loyalty] + tribesIn(game, region, actorPlayer.id) > 0
      ) {
        setBattleRegion(region);
        setBattleOwner(null);
        setBattleIndex(null);
        setPicks([]);
        return;
      }
      if (courtCard.actions.includes('move')) {
        if (moveFrom && moveTargets.includes(region)) {
          setMoveTo(region);
          return;
        }
        if (game.armies[region][actorPlayer.loyalty] > 0) {
          setMoveFrom(region);
          setMoveTo(null);
          return;
        }
      }
    }
    setInspectedRegion(region);
  }

  function handleMapBorderClick(border: string) {
    if (!game) return;
    if (printed) {
      if (canAct && courtCard) composerMapRef.current?.border?.(border);
      return;
    }
    if (handCard && handCard.impacts.includes('road') && bordersFor(game, handCard.region).includes(border)) {
      setRoadChoice(border);
    } else if (buildRegion && bordersFor(game, buildRegion).includes(border)) {
      setBuildBorder((cur) => (cur === border ? '' : border));
    }
  }

  const menuActions: GameMenuAction[] = [
    ...(game.wakhan
      ? [
          {
            id: 'wakhan',
            label: 'Wakhan’s AI Cards',
            icon: <Bot size={15} />,
            onClick: () => setShowWakhan(true),
          },
        ]
      : []),
    {
      id: 'cutscenes',
      label: 'Combat & Dominance Cutscenes',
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
      id: 'refs',
      label: 'Official Reference Sheets',
      icon: <BookOpen size={15} />,
      onClick: () => setShowRefs(true),
    },
    {
      id: 'log',
      label: showLog ? 'Hide Chronicle Log' : 'Show Chronicle Log',
      icon: <ScrollText size={15} />,
      onClick: () => setShowLog((v) => !v),
    },
    {
      id: 'notes',
      label: help ? 'Hide Quick Rules' : 'Quick Rules Summary',
      icon: <HelpCircle size={15} />,
      onClick: () => setHelp((v) => !v),
    },
  ];

  /** Wakhan waits for this person's answer about her bribe. */
  const bribeHere = Boolean(game.wakhan?.ask && !clashEvent && (!inLanGame || myLanSeat === game.wakhan.ask.seat));

  const remainingCore = Math.max(0, 2 - game.actionsTaken);

  const pendingPile = canAct && actorPlayer ? game.pending?.pile ?? null : null;
  const discardPick =
    tapFirst && actorPlayer && pendingPile
      ? pendingPile === 'hand'
        ? actorPlayer.hand.find((card) => card.id === selectedHand) ?? null
        : actorPlayer.court.find((card) => card.id === selectedCourt) ?? null
      : null;
  /** Touch has no tooltip or greyed state to explain a court card that cannot act: say it in the dock. */
  const courtBlocked =
    tapFirst && canAct && courtCard && actorPlayer && !pendingPile
      ? actorPlayer.used.includes(courtCard.id)
        ? 'has already acted this turn.'
        : !favoredFree(courtCard)
          ? `is not ${SUIT_NAME[game.favored]}, and both actions are spent.`
          : courtCard.actions.length === 0
            ? 'has no card actions.'
            : null
      : null;

  function clearSelection() {
    setSelectedHand(null);
    setSelectedCourt(null);
    setPicks([]);
    setBattleRegion(null);
    setBattleOwner(null);
    setBattleIndex(null);
    setMoveFrom(null);
    setMoveTo(null);
    setBuildRegion(null);
    setBuildBorder('');
  }

  const selectedMapRegion = buildRegion ?? battleRegion ?? moveFrom ?? handCard?.region ?? null;

  return (
    <div
      className={`pp is-playing${courtCard ? ' has-court-card' : ''}${canAct && handCard ? ' has-hand-card' : ''}`}
      data-testid="pp-root"
      data-zone={zone}
      style={{ ['--pp-tabletop-bg' as string]: `url(${PAX_PAMIR_CUTOUT_ASSETS.tabletopBg})` }}
    >
      <SetupStageToast setup={setupAnim} />

      <header className="pp-top is-playing">
        <div className="pp-brand">
          <p className="pp-kicker">Pax Pamir · 2nd Edition</p>
          <div className="pp-status-strip">
            <span
              className="pp-favored-pill"
              data-testid="pp-favored"
              style={{ borderColor: SUIT_HEX[game.favored], background: `${SUIT_HEX[game.favored]}24` }}
            >
              <img
                src={PAX_PAMIR_CUTOUT_ASSETS.tokens.favoredSuitMarker}
                alt=""
                className="pp-favored-marker-img"
              />
              <span>{SUIT_SYMBOL[game.favored]}</span>
              <strong>{SUIT_NAME[game.favored]}</strong> favored
            </span>
            {game.favored === 'military' ? (
              <span className="pp-mil-double" title="Market purchase costs are doubled while Military is favored">
                <img src={PAMIR_ASSETS.militaryDouble} alt="Market Costs Doubled" />
                <span>2× Market</span>
              </span>
            ) : null}
            <span className="pp-checks" aria-label={`${game.checks} of 4 dominance checks`} title={`${game.checks} of 4 Dominance Checks resolved`}>
              {[0, 1, 2, 3].map((index) => (
                <i key={index} className={index < game.checks ? 'is-on' : ''}>
                  {index === 3 ? '2×' : index + 1}
                </i>
              ))}
            </span>
            <span className="pp-deck-pill" title="Cards remaining in the draw deck">
              Deck: <strong>{game.deck.length}</strong>
            </span>
          </div>
        </div>

        <div className="pp-scores">
          {game.players.map((person, seat) => {
            const isActive = seat === actor;
            const claimed = inLanGame && myLanSeat === seat;
            return (
              <div key={person.id} className={isActive ? 'pp-score is-turn' : 'pp-score'}>
                <img src={seatCylinderSrc(seat)} alt="" className="pp-cylinder-sprite is-md" />
                <div className="pp-score-text">
                  <span className="pp-score-name">
                    {person.name}
                    {person.ai ? ' (AI)' : ''}
                    {claimed ? ' · You' : ''}
                  </span>
                  <span className="pp-score-sub">
                    <img
                      src={PAX_PAMIR_CUTOUT_ASSETS.blocks[person.loyalty]}
                      alt=""
                      className="pp-block-sprite is-xs"
                    />
                    {COALITION_NAME[person.loyalty]}
                    {person.wakhan ? ' for now' : ''}
                  </span>
                </div>
                <strong className="pp-vp-badge">{person.vp} VP</strong>
                <RupeePill count={person.rupees} compact />
              </div>
            );
          })}
        </div>

        <div className="pp-top-actions">
          <GameMenu
            theme="burgundy"
            seed={game.seed}
            lan={
              lan.roomId
                ? {
                    roomId: lan.roomId,
                    connected: lan.connected,
                    clientsCount: lan.clientsCount,
                  }
                : null
            }
            infoItems={[
              {
                id: 'turn-info',
                icon: <Sparkles size={14} />,
                label: `${actorPlayer?.name ?? 'Table'} · ${remainingCore} core action${remainingCore === 1 ? '' : 's'} left`,
              },
              {
                id: 'favored-info',
                icon: <Flag size={14} />,
                label: `Favored Suit: ${SUIT_NAME[game.favored]}`,
              },
            ]}
            actions={menuActions}
            onNewGame={handleLeaveOrReset}
            newGameLabel={lan.roomId ? 'Leave Room' : 'New Sitting'}
            onBackHome={onBackHome}
          />
          <button
            type="button"
            className="pp-sr-back"
            data-testid="pp-back"
            onClick={onBackHome}
            tabIndex={-1}
            aria-hidden="true"
          >
            Home
          </button>
        </div>
      </header>

      {inLanGame && myLanSeat == null ? (
        <section className="pp-claim-bar">
          <span>Spectating LAN Room {lan.roomId}. Claim an open seat to play:</span>
          {game.players.map((p, idx) =>
            !p.ai && !lan.seatOwners[String(idx)] ? (
              <button key={p.id} type="button" className="pp-btn is-gold" onClick={() => lan.claimSeat(String(idx))}>
                Sit as {p.name}
              </button>
            ) : null
          )}
        </section>
      ) : null}

      {help && !isPhone ? (
        <ol className="pp-help" data-testid="pp-help">
          {HELP.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      ) : null}

      {help && isPhone ? (
        <div className="pp-modal-backdrop" onClick={() => setHelp(false)}>
          <div
            className="pp-modal is-card"
            role="dialog"
            aria-modal="true"
            aria-label="Quick Rules Summary"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pp-modal-head">
              <h2>Quick Rules</h2>
              <button type="button" className="pp-icon-btn" onClick={() => setHelp(false)} aria-label="Close quick rules">
                <X size={18} />
              </button>
            </div>
            <ol className="pp-help" data-testid="pp-help">
              {HELP.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          </div>
        </div>
      ) : null}

      {game.over ? (
        <section className="pp-result" data-testid="pp-result">
          <Crown size={22} />
          <div>
            <h2>{game.reason}</h2>
            <p>
              Victor: <strong>{game.winners.map((seat) => game.players[seat]?.name).filter(Boolean).join(', ')}</strong>
            </p>
          </div>
          <button type="button" className="pp-btn is-gold" onClick={handleLeaveOrReset}>
            New Sitting
          </button>
        </section>
      ) : null}

      <div className={showLog ? 'pp-board' : 'pp-board is-no-log'} data-testid="pp-table">
        <main>
          {isPhone ? (
            <div className="pp-zone-tabs" role="group" aria-label="Table areas">
              {(
                [
                  ['market', 'Market'],
                  ['map', 'Map'],
                  ['courts', 'Courts'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={zone === id ? 'pp-zone-tab is-active' : 'pp-zone-tab'}
                  aria-pressed={zone === id}
                  onClick={() => setZone(id)}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                className="pp-zone-tab is-log"
                aria-label="Open Court Chronicle"
                onClick={() => setShowLog(true)}
              >
                <ScrollText size={16} /> Log
              </button>
            </div>
          ) : null}

          {/* 1. Interactive 19th-Century Woven Cloth Map */}
          <AfghanistanClothMap
            game={game}
            highlightRegions={highlightRegions}
            selectedRegion={selectedMapRegion}
            onSelectRegion={handleMapRegionClick}
            highlightBorders={highlightBorders}
            selectedBorder={
              // Road choice is pre-filled for every hand card; on phones only mark it when the card builds one.
              tapFirst && handCard && !handCard.impacts.includes('road') ? '' : roadChoice || buildBorder
            }
            onSelectBorder={handleMapBorderClick}
            className={setupAnim.waveClass('board', 'slide')}
          >
            {isPhone ? (
              <RegionChips
                game={game}
                highlightRegions={highlightRegions}
                selectedRegion={selectedMapRegion}
                onSelectRegion={handleMapRegionClick}
              />
            ) : null}
          </AfghanistanClothMap>

          {/* 2. Official Painted Bazaar Market Board */}
          <div className={`pp-section-head is-market ${setupAnim.waveClass('market', 'slide')}`}>
            <span className="pp-section-label">Bazaar Market</span>
            <span className="pp-fine">
              {game.favored === 'military'
                ? 'Military favored — purchase costs doubled!'
                : tapFirst
                  ? 'Tap a card to read or buy it · Swipe for more'
                  : 'Click a card to purchase · Rupees paid subsidize cards to the left'}
            </span>
          </div>
          <div
            className={`pp-market-board ${setupAnim.waveClass('market', 'slide')}`}
            style={{ backgroundImage: `url(${PAMIR_ASSETS.marketBoard})` }}
          >
            <div className="pp-market">
              {Array.from({ length: 6 }, (_, col) => {
                const cost = printed ? (game.favored === 'military' ? col * 2 : col) : purchaseCost(game, 0, col);
                return (
                  <div key={col} className="pp-column">
                    <span className="pp-price">
                      <img src={PAX_PAMIR_CUTOUT_ASSETS.tokens.rupeeCoin} alt="" className="pp-price-coin" />
                      {cost} {cost === 1 ? 'rupee' : 'rupees'}
                    </span>
                    {([0, 1] as const).map((row) => {
                      const slot = game.market[row]?.[col];
                      const card = slot?.card ?? null;
                      const tainted = Boolean(card && game.tainted.includes(card.id));
                      const affordable = (actorPlayer?.rupees ?? 0) >= purchaseCost(game, row, col);
                      const buyBlock = printed ? purchaseBlocker(game, row, col) : null;
                      const buyable = canAct && coreLeft && Boolean(card) && !tainted && affordable && !buyBlock;
                      const disabled = tapFirst ? !card : !buyable;
                      const marketSlotIdx = row * 6 + col;
                      const slotStagger = setupAnim.itemStyle('market', marketSlotIdx, 48);
                      return (
                        <div key={row} className={`pp-slot-wrap ${setupAnim.waveClass('market', 'deal')}`} style={slotStagger}>
                          <button
                            type="button"
                            className={`pp-slot${tainted ? ' is-tainted' : ''}${card?.kind === 'dominance' ? ' is-dom-slot' : ''}${card?.kind === 'event' ? ' is-event-slot' : ''}${tapFirst && buyable ? ' is-buyable' : ''}`}
                            style={
                              isCourt(card) ? { ['--ribbon' as string]: ribbonOf(card) } : undefined
                            }
                            data-testid={`pp-buy-${row}-${col}`}
                            title={canAct && card && buyBlock ? buyBlock : undefined}
                            disabled={disabled}
                            onClick={() => {
                              if (tapFirst) setInspectedCard(card);
                              else act({ type: 'purchase', row, col });
                            }}
                          >
                            <MarketBody
                              card={card}
                              rupees={slot?.rupees ?? 0}
                              favoredSuit={game.favored}
                            />
                            {tainted ? <span className="pp-tainted-ribbon">Paid this turn</span> : null}
                            {printed && card && purchaseCost(game, row, col) !== cost ? (
                              <span className="pp-tainted-ribbon is-free">Free for you</span>
                            ) : null}
                          </button>
                          {card && !tapFirst ? (
                            <InspectCardButton
                              label={
                                card.kind === 'dominance'
                                  ? 'Inspect Dominance Check'
                                  : card.kind === 'event'
                                    ? `Inspect ${card.name}`
                                    : `Inspect ${card.name ?? REGION_NAME[card.region]}`
                              }
                              onClick={() => setInspectedCard(card)}
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Action Dock — Positioned prominently between Market and Courts/Hand */}
          <footer className={`pp-dock ${setupAnim.waveClass('dock', 'slide')}`} data-testid="pp-dock">
            <div className="pp-dock-top">
              <div>
                <p className="pp-dock-prompt" data-testid="pp-prompt">
                  <strong>{actorPlayer ? `${actorPlayer.name}: ` : ''}</strong>
                  {promptLine(game)}
                </p>
                {note ? <p className="pp-note" data-testid="pp-note">{note}</p> : null}
                {aiThinking ? <p className="pp-ai-status" data-testid="pp-ai"><Bot size={14} /> {actorPlayer?.wakhan ? 'Wakhan is taking her turn…' : 'The opponent is deliberating…'}</p> : null}
              </div>
              {canAct && !game.pending && !(printed && busy(game)) ? (
                <button type="button" className="pp-btn is-end" data-testid="pp-end" onClick={() => act({ type: 'end' })}>
                  End Turn
                </button>
              ) : null}
            </div>

            {printed && game.prompt && !game.over && !clashEvent && !game.players[game.prompt.seat]?.ai ? (
              <PromptPanel
                game={game}
                prompt={game.prompt}
                canAnswer={canAct && actor === game.prompt.seat}
                onAnswer={(value) => act({ type: 'answer', value })}
              />
            ) : null}

            {tapFirst && pendingPile ? (
              <div className="pp-dock-controls">
                {discardPick && actorPlayer ? (
                  <>
                    <button
                      type="button"
                      className="pp-btn is-end"
                      data-testid="pp-discard-confirm"
                      onClick={() => {
                        const pile = pendingPile === 'hand' ? actorPlayer.hand : actorPlayer.court;
                        act({
                          type: 'discard',
                          pile: pendingPile,
                          index: pile.findIndex((card) => card.id === discardPick.id),
                        });
                      }}
                    >
                      Discard {discardPick.name ?? REGION_NAME[discardPick.region]}
                    </button>
                    <button type="button" className="pp-btn is-quiet" onClick={clearSelection}>
                      Cancel
                    </button>
                  </>
                ) : isPhone && pendingPile === 'court' && zone !== 'courts' ? (
                  <button type="button" className="pp-btn is-gold" onClick={() => setZone('courts')}>
                    Open Courts to discard
                  </button>
                ) : (
                  <span className="pp-fine">Tap a card in your {pendingPile} to choose it.</span>
                )}
              </div>
            ) : null}

            {courtBlocked && courtCard ? (
              <div className="pp-dock-controls">
                <span className="pp-fine" data-testid="pp-court-blocked">
                  <strong>{courtCard.name ?? REGION_NAME[courtCard.region]}</strong> {courtBlocked}
                </span>
                <button type="button" className="pp-btn is-quiet" onClick={clearSelection}>
                  Cancel
                </button>
              </div>
            ) : null}

            {canAct && handCard && coreLeft ? (
              <div className="pp-dock-controls">
                <span className="pp-dock-label">
                  Playing <strong>{handCard.name ?? REGION_NAME[handCard.region]}</strong> in {REGION_NAME[handCard.region]}
                  {rulerBribe > 0
                    ? printed
                      ? ` · The ruler asks a ${rulerBribe} ₹ bribe (you may pay, ask to waive it, or cancel)`
                      : ` · Bribe ${rulerBribe} ₹ to ruler`
                    : ' · No bribe'}
                </span>
                {printed && (handCard.impacts.includes('road') || handCard.impacts.includes('spy')) ? (
                  <span className="pp-fine">You choose where each road and spy goes as the card’s impacts resolve.</span>
                ) : null}
                {handCard.impacts.includes('road') && !printed ? (
                  <label className="pp-inline-field">
                    Road Border
                    <select className="pp-select" value={roadChoice} onChange={(event) => setRoadChoice(event.target.value)}>
                      {bordersFor(game, handCard.region).map((border) => (
                        <option key={border} value={border}>{borderLabel(border)}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {handCard.impacts.includes('spy') && !printed ? (
                  <label className="pp-inline-field">
                    Place Spy
                    <select className="pp-select" value={spyChoice} onChange={(event) => setSpyChoice(event.target.value)}>
                      <option value={handCard.id}>On this firman</option>
                      {game.players.flatMap((person) =>
                        person.court
                          .filter((card) => card.region === handCard.region)
                          .map((card) => (
                            <option key={card.id} value={card.id}>
                              {person.name} · {card.name ?? SUIT_NAME[card.suit]}
                            </option>
                          ))
                      )}
                    </select>
                  </label>
                ) : null}
                <button
                  type="button"
                  className="pp-btn is-gold"
                  data-testid="pp-play-left"
                  disabled={!printed && actorPlayer != null && actorPlayer.rupees < rulerBribe}
                  onClick={() => confirmPlay('left')}
                >
                  ← Play Left
                </button>
                <button
                  type="button"
                  className="pp-btn is-gold"
                  data-testid="pp-play-right"
                  disabled={!printed && actorPlayer != null && actorPlayer.rupees < rulerBribe}
                  onClick={() => confirmPlay('right')}
                >
                  Play Right →
                </button>
                {tapFirst ? (
                  <button type="button" className="pp-btn is-quiet" onClick={clearSelection}>
                    Cancel
                  </button>
                ) : null}
              </div>
            ) : null}

            {printed && canAct && !game.prompt && !game.pending && !courtBlocked && courtCard ? (
              <ActionComposer
                key={courtCard.id}
                game={game}
                card={courtCard}
                act={act}
                onCancel={clearSelection}
                bindMap={bindComposerMap}
                onHighlight={highlightForComposer}
              />
            ) : null}

            {!printed && canAct && !courtBlocked && !(tapFirst && pendingPile) && courtCard && favoredFree(courtCard) && !actorPlayer?.used.includes(courtCard.id) ? (
              <div className="pp-dock-controls">
                <span className="pp-dock-label">
                  <strong>{courtCard.name ?? REGION_NAME[courtCard.region]}</strong>
                  {courtCard.suit === game.favored ? ' (Free Favored Action!)' : ''}
                </span>
                {courtCard.actions.includes('tax') ? (
                  <>
                    <button type="button" className="pp-btn" onClick={() => act({ type: 'tax', cardId: courtCard.id, from: { kind: 'market' } })}>
                      Tax Market
                    </button>
                    {game.players.map((person, seat) => {
                      if (seat === actor) return null;
                      const touched = person.court.some((card) => rulerOf(game, card.region) === actor);
                      if (!touched) return null;
                      return (
                        <button
                          key={person.id}
                          type="button"
                          className="pp-btn"
                          onClick={() => act({ type: 'tax', cardId: courtCard.id, from: { kind: 'player', seat } })}
                        >
                          Tax {person.name}
                        </button>
                      );
                    })}
                  </>
                ) : null}

                {courtCard.actions.includes('gift') ? (
                  <button
                    type="button"
                    className="pp-btn"
                    title="Paid onto rightmost Market cards (official 2E rules)"
                    disabled={actorPlayer != null && (actorPlayer.gifts >= 3 || actorPlayer.rupees < (GIFT_COST[actorPlayer.gifts] ?? 6))}
                    onClick={() => act({ type: 'gift', cardId: courtCard.id })}
                  >
                    Gift · {GIFT_COST[actorPlayer?.gifts ?? 0] ?? 6} ₹ (to Market)
                  </button>
                ) : null}

                {courtCard.actions.includes('build') && actor != null ? (
                  <>
                    {REGIONS.filter((region) => rulerOf(game, region) === actor).map((region) => (
                      <button
                        key={region}
                        type="button"
                        className={buildRegion === region ? 'pp-btn is-gold' : 'pp-btn'}
                        onClick={() => setBuildRegion(region)}
                      >
                        Build in {REGION_NAME[region]}
                      </button>
                    ))}
                    {buildRegion ? (
                      <>
                        {[1, 2, 3].map((amount) => (
                          <button
                            key={amount}
                            type="button"
                            className={buildArmies === amount ? 'pp-btn is-gold' : 'pp-btn'}
                            onClick={() => setBuildArmies(amount)}
                          >
                            {amount} arm{amount === 1 ? 'y' : 'ies'}
                          </button>
                        ))}
                        <select className="pp-select" value={buildBorder} onChange={(event) => setBuildBorder(event.target.value)}>
                          <option value="">No road</option>
                          {bordersFor(game, buildRegion).map((border) => (
                            <option key={border} value={border}>{borderLabel(border)}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="pp-btn is-gold"
                          title="2 ₹ per piece placed onto rightmost Market cards (official 2E rules)"
                          onClick={() => {
                            const pieces = buildArmies + (buildBorder ? 1 : 0);
                            if (pieces > 3) {
                              tell('Build one, two, or three pieces.');
                              return;
                            }
                            act({
                              type: 'build',
                              cardId: courtCard.id,
                              region: buildRegion,
                              armies: buildArmies,
                              border: buildBorder || undefined,
                            });
                          }}
                        >
                          Place Pieces · {(buildArmies + (buildBorder ? 1 : 0)) * 2} ₹ (to Market)
                        </button>
                      </>
                    ) : (
                      <span className="pp-fine">
                        {REGIONS.some((r) => rulerOf(game, r) === actor)
                          ? 'Choose a ruled region above (2 ₹ per piece, paid to Market).'
                          : 'Rule a region before building there.'}
                      </span>
                    )}
                  </>
                ) : null}

                {courtCard.actions.includes('battle') && actorPlayer ? (() => {
                  const battleRegions = REGIONS.filter(
                    (region) =>
                      game.armies[region][actorPlayer.loyalty] + tribesIn(game, region, actorPlayer.id) > 0
                  );
                  const spySites = game.players.flatMap((person, owner) =>
                    person.court.flatMap((card, index) => {
                      const mine = card.spies.filter((spy) => spy.seat === actor).length;
                      if (!mine) return [];
                      return [{ person, owner, card, index }];
                    })
                  );
                  const regionEnemyArmies = battleRegion
                    ? COALITIONS.filter(
                        (coalition) => coalition !== actorPlayer.loyalty && game.armies[battleRegion][coalition] > 0
                      )
                    : [];
                  const regionEnemyTribes = battleRegion
                    ? game.players
                        .map((person, seat) => ({ person, seat, tribes: game.tribes[battleRegion][seat] ?? 0 }))
                        .filter((entry) => entry.person.loyalty !== actorPlayer.loyalty && entry.tribes > 0)
                    : [];
                  const cardEnemySpies =
                    battleOwner != null && battleIndex != null
                      ? (game.players[battleOwner]?.court[battleIndex]?.spies ?? [])
                          .map((spy, spyIndex) => ({ spy, spyIndex }))
                          .filter((entry) => entry.spy.seat !== actor)
                      : [];

                  return (
                    <>
                      {battleRegions.map((region) => (
                        <button
                          key={region}
                          type="button"
                          className={battleRegion === region ? 'pp-btn is-gold' : 'pp-btn'}
                          onClick={() => {
                            setBattleRegion(region);
                            setBattleOwner(null);
                            setBattleIndex(null);
                            setPicks([]);
                          }}
                        >
                          <Swords size={13} /> Battle in {REGION_NAME[region]}
                        </button>
                      ))}
                      {spySites.map(({ person, owner, card, index }) => {
                        const selected = battleOwner === owner && battleIndex === index;
                        return (
                          <button
                            key={`${owner}-${card.id}`}
                            type="button"
                            className={selected ? 'pp-btn is-gold' : 'pp-btn'}
                            onClick={() => {
                              setBattleOwner(owner);
                              setBattleIndex(index);
                              setBattleRegion(null);
                              setPicks([]);
                            }}
                          >
                            Spy Battle on {person.name}’s {card.name ?? REGION_NAME[card.region]}
                          </button>
                        );
                      })}
                      {battleRegions.length === 0 && spySites.length === 0 ? (
                        <span className="pp-fine">No armies, tribes, or spies on the board to battle with.</span>
                      ) : null}
                      {regionEnemyArmies.map((coalition) => (
                        <button
                          key={coalition}
                          type="button"
                          className="pp-btn"
                          onClick={() =>
                            addPick({ kind: 'army', region: battleRegion!, coalition }, game.armies[battleRegion!][coalition], battleCap)
                          }
                        >
                          Remove {COALITION_NAME[coalition]} Army
                        </button>
                      ))}
                      {regionEnemyTribes.map(({ person, seat, tribes }) => (
                        <button
                          key={person.id}
                          type="button"
                          className="pp-btn"
                          onClick={() => addPick({ kind: 'tribe', seat, region: battleRegion! }, tribes, battleCap)}
                        >
                          Remove {person.name}’s Tribe
                        </button>
                      ))}
                      {battleRegion && regionEnemyArmies.length === 0 && regionEnemyTribes.length === 0 ? (
                        <span className="pp-fine">No opposing armies or tribes in {REGION_NAME[battleRegion]}.</span>
                      ) : null}
                      {cardEnemySpies.map(({ spy, spyIndex }) => (
                        <button
                          key={`${spy.seat}-${spyIndex}`}
                          type="button"
                          className="pp-btn"
                          onClick={() =>
                            addPick({ kind: 'spy', owner: battleOwner!, index: battleIndex!, spy: spyIndex }, 1, battleCap)
                          }
                        >
                          Remove {game.players[spy.seat]?.name}’s Spy
                        </button>
                      ))}
                      {battleOwner != null && battleIndex != null && cardEnemySpies.length === 0 ? (
                        <span className="pp-fine">No opposing spies on this firman.</span>
                      ) : null}
                      {picks.length > 0 ? (
                        <button
                          type="button"
                          className="pp-btn is-gold"
                          onClick={() => {
                            const ordered = [...picks].sort((left, right) =>
                              left.kind === 'spy' && right.kind === 'spy' ? right.spy - left.spy : 0
                            );
                            if (battleRegion) {
                              act({ type: 'battle', cardId: courtCard.id, site: { kind: 'region', region: battleRegion }, picks: ordered });
                            } else if (battleOwner != null && battleIndex != null) {
                              act({
                                type: 'battle',
                                cardId: courtCard.id,
                                site: { kind: 'card', owner: battleOwner, index: battleIndex },
                                picks: ordered,
                              });
                            }
                          }}
                        >
                          Resolve Battle · {picks.length}/{battleCap}
                        </button>
                      ) : null}
                    </>
                  );
                })() : null}

                {courtCard.actions.includes('move') && actorPlayer && actor != null ? (
                  <>
                    {REGIONS.filter((region) => game.armies[region][actorPlayer.loyalty] > 0).map((region) => (
                      <button
                        key={region}
                        type="button"
                        className={moveFrom === region ? 'pp-btn is-gold' : 'pp-btn'}
                        onClick={() => {
                          setMoveFrom(region);
                          setMoveTo(null);
                        }}
                      >
                        March from {REGION_NAME[region]}
                      </button>
                    ))}
                    {moveTargets.map((region) => (
                      <button
                        key={region}
                        type="button"
                        className={moveTo === region ? 'pp-btn is-gold' : 'pp-btn'}
                        onClick={() => setMoveTo(region)}
                      >
                        To {REGION_NAME[region]}
                      </button>
                    ))}
                    {moveFrom && moveTo ? (
                      <button
                        type="button"
                        className="pp-btn is-gold"
                        onClick={() => act({ type: 'move', cardId: courtCard.id, steps: [{ kind: 'army', from: moveFrom, to: moveTo }] })}
                      >
                        March Army
                      </button>
                    ) : null}
                    {game.players.flatMap((person, owner) =>
                      person.court.flatMap((card, index) => {
                        if (!card.spies.some((spy) => spy.seat === actor)) return [];
                        return [
                          <span key={`${owner}-${index}`} className="pp-row">
                            <span className="pp-fine">
                              Spy on {person.name}’s {card.name ?? REGION_NAME[card.region]}
                            </span>
                            <button
                              type="button"
                              className="pp-btn"
                              onClick={() => act({ type: 'move', cardId: courtCard.id, steps: [{ kind: 'spy', owner, index, dir: -1 }] })}
                            >
                              ← Prev
                            </button>
                            <button
                              type="button"
                              className="pp-btn"
                              onClick={() => act({ type: 'move', cardId: courtCard.id, steps: [{ kind: 'spy', owner, index, dir: 1 }] })}
                            >
                              Next →
                            </button>
                          </span>,
                        ];
                      })
                    )}
                  </>
                ) : null}

                {courtCard.actions.includes('betray') && actor != null ? (() => {
                  const betrayTargets = game.players.flatMap((person, owner) =>
                    person.court.flatMap((card, index) => {
                      if (!card.spies.some((spy) => spy.seat === actor)) return [];
                      return [{ person, owner, card, index }];
                    })
                  );
                  if (betrayTargets.length === 0) {
                    return <span className="pp-fine">Place a spy on a firman first to betray it (2 ₹, paid to Market).</span>;
                  }
                  return (
                    <>
                      {betrayTargets.map(({ person, owner, card, index }) => (
                        <span key={card.id} className="pp-row">
                          <button
                            type="button"
                            className="pp-btn"
                            title="2 ₹ paid onto rightmost Market cards (official 2E rules)"
                            disabled={(actorPlayer?.rupees ?? 0) < 2}
                            onClick={() => act({ type: 'betray', cardId: courtCard.id, owner, index, takePrize: false })}
                          >
                            Betray {person.name}’s {card.name ?? REGION_NAME[card.region]} · 2 ₹
                          </button>
                          {card.prize ? (
                            <button
                              type="button"
                              className="pp-btn is-gold"
                              title="2 ₹ paid onto rightmost Market cards (official 2E rules)"
                              disabled={(actorPlayer?.rupees ?? 0) < 2}
                              onClick={() => act({ type: 'betray', cardId: courtCard.id, owner, index, takePrize: true })}
                            >
                              Betray &amp; Claim Prize · 2 ₹
                            </button>
                          ) : null}
                        </span>
                      ))}
                    </>
                  );
                })() : null}
                {tapFirst ? (
                  <button type="button" className="pp-btn is-quiet" onClick={clearSelection}>
                    Cancel
                  </button>
                ) : null}
              </div>
            ) : null}
          </footer>

          {/* 4. Personal Hand — Tactile Fanned Card Tray */}
          {!curtain && viewPerson ? (
            (() => {
              const limit = handLimit(viewPerson);
              const handCount = viewPerson.hand.length;
              const overLimit = handCount > limit;
              const isViewerActor = canAct && viewer === actor;
              const discardingHand = isViewerActor && game.pending?.pile === 'hand';
              const cardBribeOf = (card: CourtCard) => {
                if (printed) return 0; // the printed rules let you ask for the bribe to be waived
                const cardRuler = rulerOf(game, card.region);
                return cardRuler != null && cardRuler !== viewPerson.id
                  ? tribesIn(game, card.region, cardRuler)
                  : 0;
              };
              const isCardPlayable = (card: CourtCard) =>
                discardingHand || (isViewerActor && coreLeft && viewPerson.rupees >= cardBribeOf(card));

              return (
                <section
                  className={`pp-hand-section${discardingHand ? ' is-discard-mode' : ''}${isViewerActor ? ' is-my-turn' : ''}`}
                  style={{ ['--seat-hex' as string]: COALITION_HEX[viewPerson.loyalty] }}
                >
                  <div className="pp-hand-head">
                    <div className="pp-hand-title-group">
                      <img src={seatCylinderSrc(viewPerson.id)} alt="" className="pp-cylinder-sprite is-md" />
                      <span className="pp-section-label">{viewPerson.name}’s Hand</span>
                      <span
                        className={`pp-hand-limit-pill${overLimit ? ' is-over' : ''}`}
                        title={`Hand limit: 2 base + ${stars(viewPerson, 'intelligence')} Intelligence stars`}
                      >
                        {handCount}/{limit}
                        {overLimit ? ` (+${handCount - limit})` : ''}
                      </span>
                      {discardingHand ? (
                        <span className="pp-hand-action-pill is-warn">
                          Discard {handCount - limit} to limit
                        </span>
                      ) : game.over ? (
                        <span className="pp-hand-action-pill is-quiet">Sitting concluded</span>
                      ) : isViewerActor && coreLeft ? (
                        <span className="pp-hand-action-pill is-ready">
                          {remainingCore} core action{remainingCore === 1 ? '' : 's'} left
                        </span>
                      ) : isViewerActor ? (
                        <span className="pp-hand-action-pill is-quiet">Core actions spent</span>
                      ) : (
                        <span className="pp-hand-action-pill is-quiet">
                          Waiting for {actorPlayer?.name ?? 'opponent'}
                        </span>
                      )}
                    </div>
                    <span className="pp-hand-hint">
                      {discardingHand
                        ? `${tapFirst ? 'Tap' : 'Click'} a firman below to discard down to your hand limit`
                        : selectedHand && isViewerActor && coreLeft
                          ? `Use Play Left / Play Right in the Action Dock above · ${tapFirst ? 'Tap' : 'Click'} card again to deselect`
                          : tapFirst
                            ? 'Tap a playable firman to place it left or right into your court'
                            : 'Hover to read · Click a playable firman to place it left or right into your court'}
                    </span>
                  </div>

                  <CardHandFan
                    items={viewPerson.hand}
                    getKey={(card) => card.id}
                    className="pp-hand"
                    testId="pp-hand"
                    ariaLabel={`${viewPerson.name}'s hand`}
                    mobileLayout="scroll"
                    isSelected={(card) => selectedHand === card.id}
                    isPlayable={isCardPlayable}
                    isDim={(card) => !isCardPlayable(card)}
                    getSlotClassName={() => (discardingHand ? 'is-discarding' : undefined)}
                    empty={
                      <div className="pp-hand-empty">
                        <img src={PAMIR_ASSETS.cardBack} alt="" className="pp-hand-empty-art" />
                        <div>
                          <strong>Empty Hand</strong>
                          <p className="pp-fine">
                            Purchase a court card from the Bazaar Market{isPhone ? '' : ' above'} to gather firmans into your hand.
                          </p>
                        </div>
                      </div>
                    }
                    renderItem={(card, index) => {
                      const cardRuler = rulerOf(game, card.region);
                      const cardBribe = cardBribeOf(card);
                      const canAfford = viewPerson.rupees >= cardBribe;
                      const isSelected = selectedHand === card.id;

                      return (
                        <div className="pp-firman-wrap">
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            className={`pp-firman pp-hand-btn${isSelected ? ' is-selected' : ''}`}
                            style={{ ['--ribbon' as string]: ribbonOf(card) }}
                            onClick={() => {
                              if (discardingHand && !tapFirst) {
                                act({ type: 'discard', pile: 'hand', index });
                                return;
                              }
                              if (selectedHand === card.id) {
                                setSelectedHand(null);
                                return;
                              }
                              setSelectedHand(card.id);
                              setSelectedCourt(null);
                              setRoadChoice(bordersFor(game, card.region)[0] ?? '');
                              setSpyChoice(card.id);
                            }}
                          >
                            <CourtCardVisual
                              card={card}
                              favored={card.suit === game.favored}
                              playerNames={playerNames}
                            />
                            {discardingHand ? (
                              <span className="pp-discard-ribbon">{tapFirst ? 'Tap to choose' : 'Click to Discard'}</span>
                            ) : cardBribe > 0 ? (
                              <span
                                className={`pp-hand-bribe-ribbon${canAfford ? '' : ' is-unaffordable'}`}
                                title={`Must pay ${cardBribe} rupee${cardBribe === 1 ? '' : 's'} to ${game.players[cardRuler!]?.name ?? 'ruler'} of ${REGION_NAME[card.region]}`}
                              >
                                {canAfford ? `Bribe ${cardBribe} ₹` : `Need ${cardBribe} ₹ bribe`}
                              </span>
                            ) : null}
                          </button>
                          <InspectCardButton
                            label={`Inspect ${card.name ?? REGION_NAME[card.region]}`}
                            onClick={() => setInspectedCard(card)}
                          />
                        </div>
                      );
                    }}
                  />
                </section>
              );
            })()
          ) : null}

          {/* 5. All Player Courts */}
          <div className={`pp-section-head is-courts ${setupAnim.waveClass('courts', 'slide')}`}>
            <span className="pp-section-label">Courts of the Realm</span>
            <span className="pp-fine">Select any of your court cards to trigger Tax, Gift, Build, Move, Battle, or Betray</span>
          </div>
          <div className={`pp-courts ${setupAnim.waveClass('courts', 'slide')}`}>
            {game.wakhan ? <WakhanPanel state={game} onOpen={() => setShowWakhan(true)} /> : null}
            {game.players.map((person, seat) => {
              const discarding = canAct && game.pending?.pile === 'court' && seat === actor;
              const isActiveSeat = seat === actor;
              return (
                <section
                  key={person.id}
                  className={`pp-court-panel${isActiveSeat ? ' is-active-seat' : ''}${seat === viewer ? ' is-viewer' : ''} ${setupAnim.waveClass('courts', 'drop')}`}
                  style={{
                    ['--seat-hex' as string]: COALITION_HEX[person.loyalty],
                    ...setupAnim.itemStyle('courts', seat, 80),
                  }}
                >
                  <div className="pp-court-header">
                    <div className="pp-court-identity">
                      <img src={seatCylinderSrc(seat)} alt="" className="pp-cylinder-sprite is-md" />
                      <strong>{person.name}</strong>
                      <span className="pp-loyalty-tag" style={{ borderColor: COALITION_HEX[person.loyalty] }}>
                        <img
                          src={PAX_PAMIR_CUTOUT_ASSETS.blocks[person.loyalty]}
                          alt=""
                          className="pp-block-sprite is-xs"
                        />
                        {person.wakhan ? `All loyalties, ${COALITION_NAME[person.loyalty]} for now` : COALITION_NAME[person.loyalty]}
                      </span>
                      <RupeePill count={person.rupees} compact />
                    </div>
                    <div className="pp-court-stats">
                      <span>Court <strong>{person.court.length}/{courtLimit(person)}</strong></span>
                      <span>Hand <strong>{person.hand.length}/{handLimit(person)}</strong></span>
                      <span className="pp-stat-with-sprite">
                        <img src={seatCylinderSrc(seat)} alt="" className="pp-cylinder-sprite" />
                        Cylinders <strong>{person.supply}/10</strong>
                      </span>
                      <span>Gifts <strong>{person.gifts}/3</strong></span>
                      <span className="pp-suit-stars" title="Political / Intelligence / Military stars">
                        <em style={{ color: SUIT_HEX.political }}>♛{stars(person, 'political')}</em>
                        <em style={{ color: SUIT_HEX.intelligence }}>◉{stars(person, 'intelligence')}</em>
                        <em style={{ color: SUIT_HEX.military }}>⚔{stars(person, 'military')}</em>
                      </span>
                      {person.prizes.length ? (
                        <span className="pp-prize-pill">
                          <Shield size={11} /> {person.prizes.length} prize{person.prizes.length === 1 ? '' : 's'}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="pp-court-row">
                    {person.court.length === 0 ? <span className="pp-fine">No firmans in court yet.</span> : null}
                    {person.court.map((card, index) => {
                      const isUsed = person.used.includes(card.id);
                      return (
                        <div key={card.id} className="pp-firman-wrap is-court-wrap">
                          <button
                            type="button"
                            className={selectedCourt === card.id ? 'pp-firman is-selected' : 'pp-firman'}
                            style={{ ['--ribbon' as string]: ribbonOf(card) }}
                            onClick={() => {
                              if (discarding && !tapFirst) {
                                act({ type: 'discard', pile: 'court', index });
                                return;
                              }
                              if (!canAct || seat !== actor) {
                                setInspectedCard(card);
                                return;
                              }
                              setSelectedCourt(card.id);
                              setSelectedHand(null);
                              setPicks([]);
                              setBattleRegion(null);
                              setBattleOwner(null);
                              setBattleIndex(null);
                            }}
                          >
                            <CourtCardVisual
                              card={card}
                              favored={card.suit === game.favored}
                              used={isUsed}
                              playerNames={playerNames}
                            />
                            {discarding ? <span className="pp-discard-ribbon">{tapFirst ? 'Tap to choose' : 'Click to Discard'}</span> : null}
                          </button>
                          <InspectCardButton
                            label={`Inspect ${card.name ?? REGION_NAME[card.region]}`}
                            onClick={() => setInspectedCard(card)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </main>

        {showLog ? (
          <aside
            className={`pp-panel pp-chronicle ${setupAnim.waveClass('dock', 'slide')}`}
            style={setupAnim.itemStyle('dock', 1, 90)}
          >
            <div className="pp-chronicle-head">
              <span className="pp-section-label" style={{ margin: 0 }}>Court Chronicle</span>
              <button type="button" className="pp-icon-btn" onClick={() => setShowLog(false)} title="Hide chronicle" aria-label="Hide chronicle">
                <X size={14} />
              </button>
            </div>
            <ol className="pp-log" data-testid="pp-log">
              {game.log.map((line, index) => (
                <li key={`${index}-${line}`}>{line}</li>
              ))}
            </ol>
          </aside>
        ) : null}
      </div>

      {curtain && actorPlayer ? (
        <div className="pp-curtain">
          <section className="pp-curtain-card pp-panel" data-testid="pp-curtain">
            <img src={PAMIR_ASSETS.cardBack} alt="" className="pp-curtain-art" />
            <p className="pp-kicker">Pass the Seat</p>
            <h2>{actorPlayer.name} to Move</h2>
            <p className="pp-lead">Private hand stays concealed until this seat sits down.</p>
            <button type="button" className="pp-btn is-gold is-large" data-testid="pp-ready" onClick={() => setSeen(actorPlayer.id)}>
              <Eye size={16} /> Sit Down
            </button>
          </section>
        </div>
      ) : null}

      {(() => {
        ppHotkeyRef.current = (e: KeyboardEvent) => {
          if (isTypingInInput(e)) return;
          if (e.ctrlKey || e.metaKey || e.altKey) return;
          if (setupAnim.isAnimating || clashEvent || showHotkeys) return;
          if (e.key === 'Escape') {
            if (showWakhan) setShowWakhan(false);
            else if (inspectedRegion) setInspectedRegion(null);
            else if (inspectedCard) setInspectedCard(null);
            else if (showRefs) setShowRefs(false);
            else if (help) setHelp(false);
            else if (selectedHand) setSelectedHand(null);
            else if (selectedCourt) setSelectedCourt(null);
            return;
          }
          const k = e.key.toLowerCase();
          if (/^[1-9]$/.test(e.key) && printed && game.prompt && canAct && actor === game.prompt.seat && !inspectedCard && !inspectedRegion) {
            const option = game.prompt.options[Number(e.key) - 1];
            if (option && !option.disabled) {
              e.preventDefault();
              act({ type: 'answer', value: option.value });
            }
            return;
          }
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
            setShowRefs((v) => !v);
            return;
          }
          if (k === 'r') {
            e.preventDefault();
            setHelp((v) => !v);
            return;
          }
          if (k === 'w' && game.wakhan && !bribeHere) {
            e.preventDefault();
            setShowWakhan((v) => !v);
            return;
          }
          if (k === 'e' && canAct && !game.pending && !(printed && busy(game)) && !inspectedCard && !showRefs) {
            e.preventDefault();
            act({ type: 'end' });
          }
        };
        return null;
      })()}

      {/* NON-BLOCKING AI ACTION SPOTLIGHT TOAST */}
      {aiToast && !clashEvent && !(isPhone && showLog) ? (
        <div className="pp-ai-toast" role="status" aria-live="polite" data-testid="pp-ai-toast">
          <Bot size={15} />
          <span>{aiToast.text}</span>
        </div>
      ) : null}

      {/* DOMINANCE CHECK / BATTLE CUTSCENE POP-UP */}
      {clashEvent && cutscenesEnabled && (
        <CombatCutsceneModal
          stay={Boolean(game.over)}
          kicker={
            clashEvent.kind === 'dominance'
              ? 'PAX PAMIR · DOMINANCE CHECK'
              : 'PAX PAMIR · GREAT GAME BATTLE'
          }
          title={clashEvent.title}
          subtitle={clashEvent.subtitle}
          accentColor="#d97706"
          peekBoard={clashPeek}
          onTogglePeek={() => setClashPeek((v) => !v)}
          onDisableCutscenes={() => setCutscenesEnabled(false)}
          onClose={() => {
            setClashEvent(null);
            setClashPeek(false);
          }}
          continueLabel={game.over ? 'View Final Verdict' : 'Continue'}
          leftSide={{
            roleLabel: clashEvent.leftRole,
            name: clashEvent.leftName,
            sublabel: clashEvent.leftSub,
            imageUrl: clashEvent.leftImg,
            imageFit: 'contain',
            badgeText: clashEvent.leftBadge,
          }}
          rightSide={{
            roleLabel: clashEvent.rightRole,
            name: clashEvent.rightName,
            sublabel: clashEvent.rightSub,
            imageUrl: clashEvent.rightImg,
            imageFit: 'contain',
            badgeText: clashEvent.rightBadge,
          }}
          centerBadge={{
            primary: clashEvent.centerPrimary,
            secondary: clashEvent.centerSecondary,
            tone: clashEvent.kind === 'dominance' ? 'gold' : 'danger',
          }}
        >
          {clashEvent.kind === 'dominance' && clashEvent.dominance ? (
            <div className="pp-dom-breakdown">
              <div className="pp-dom-blocks">
                {COALITIONS.map((c) => {
                  const blocks = clashEvent.dominance!.coalitionBlocks[c];
                  const isDom = clashEvent.dominance!.dominantCoalition === c;
                  return (
                    <span
                      key={c}
                      className={`pp-dom-coalition-chip${isDom ? ' is-dominant' : ''}`}
                      style={{ borderColor: COALITION_HEX[c] }}
                    >
                      <img src={PAX_PAMIR_CUTOUT_ASSETS.blocks[c]} alt="" className="pp-block-sprite" />
                      <span>{COALITION_NAME[c]}</span>
                      <strong>{blocks}</strong>
                    </span>
                  );
                })}
              </div>
              <div className="pp-dom-awards">
                {clashEvent.dominance.awards.map((award) => {
                  const p = game.players[award.seat];
                  return (
                    <div key={award.seat} className={`pp-dom-award-row${award.vpDelta > 0 ? ' is-scored' : ''}`}>
                      <span className="pp-dom-award-player">
                        <img src={seatCylinderSrc(award.seat)} alt="" className="pp-cylinder-sprite" />
                        <strong>{award.name}</strong>
                        {p ? (
                          <span className="pp-dom-award-coalition">
                            ({p.wakhan ? 'All loyalties' : COALITION_NAME[p.loyalty]} · {clashEvent.dominance!.successful ? `${award.basis} Inf` : `${award.basis} Cyl`})
                          </span>
                        ) : null}
                      </span>
                      <span className="pp-dom-award-vp">
                        <em className={award.vpDelta > 0 ? 'is-gain' : ''}>
                          {award.vpDelta > 0 ? `+${award.vpDelta} VP` : '+0 VP'}
                        </em>
                        <strong>{award.vpAfter} VP</strong>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </CombatCutsceneModal>
      )}

      {showHotkeys && (
        <HotkeysGuideModal
          title="Pax Pamir (2E) — Keyboard Hotkeys"
          subtitle="Manage the Chronicle, Reference Sheets, End Turn, and Dominance/Battle Cutscenes."
          accentColor="#d97706"
          shortcuts={PAMIR_HOTKEYS}
          onClose={() => setShowHotkeys(false)}
        />
      )}

      {inspectedRegion ? (() => {
        const regRuler = rulerOf(game, inspectedRegion);
        const regRulerPerson = regRuler != null ? game.players[regRuler] : undefined;
        const regBorders = bordersFor(game, inspectedRegion);
        return (
          <div className="pp-modal-backdrop" onClick={() => setInspectedRegion(null)}>
            <div
              className="pp-modal is-card"
              role="dialog"
              aria-modal="true"
              aria-label={`Inspect ${REGION_NAME[inspectedRegion]}`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pp-modal-head">
                <div>
                  <p className="pp-kicker">{REGION_GEO[inspectedRegion].subtitle} · Region Inspector</p>
                  <h2>{REGION_NAME[inspectedRegion]}</h2>
                </div>
                <button
                  type="button"
                  className="pp-icon-btn"
                  onClick={() => setInspectedRegion(null)}
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="pp-region-inspect-body">
                <div className="pp-region-inspect-ruler">
                  {regRulerPerson ? (
                    <>
                      <img src={PAX_PAMIR_CUTOUT_ASSETS.tokens.rulerToken} alt="" className="pp-inspect-ruler-disc" />
                      <div>
                        <span className="pp-kicker">Current Ruler</span>
                        <div className="pp-region-inspect-ruler-name">
                          <strong>{regRulerPerson.name}</strong>
                          <span
                            className="pp-tag"
                            style={{
                              background: COALITION_HEX[regRulerPerson.loyalty],
                              color: coalitionInk(regRulerPerson.loyalty),
                            }}
                          >
                            {COALITION_NAME[regRulerPerson.loyalty]}
                          </span>
                        </div>
                        <p className="pp-fine">
                          Playing a card in {REGION_NAME[inspectedRegion]} requires a {tribesIn(game, inspectedRegion, regRulerPerson.id)} ₹ bribe to {regRulerPerson.name}.
                        </p>
                      </div>
                    </>
                  ) : (
                    <div>
                      <span className="pp-kicker">Rule Status</span>
                      <p className="pp-fine" style={{ marginTop: 4 }}>
                        Open region — hold at least 1 tribe and the strictly greatest combined tribes + loyal armies to rule here.
                      </p>
                    </div>
                  )}
                </div>

                <div className="pp-region-inspect-section">
                  <span className="pp-section-label">Coalition Armies</span>
                  <div className="pp-region-inspect-grid">
                    {COALITIONS.map((c) => (
                      <div key={c} className="pp-region-inspect-pill">
                        <img src={PAX_PAMIR_CUTOUT_ASSETS.blocks[c]} alt="" className="pp-block-sprite is-lg" />
                        <span>{COALITION_NAME[c]}</span>
                        <strong>{game.armies[inspectedRegion][c]}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pp-region-inspect-section">
                  <span className="pp-section-label">Tribes in {REGION_NAME[inspectedRegion]}</span>
                  <div className="pp-region-inspect-grid">
                    {game.players.map((p, seat) => {
                      const t = game.tribes[inspectedRegion][seat] ?? 0;
                      return (
                        <div key={p.id} className={`pp-region-inspect-pill${t > 0 ? ' is-present' : ''}`}>
                          <img src={seatCylinderSrc(seat)} alt="" className="pp-cylinder-sprite is-md" />
                          <span>{p.name}</span>
                          <strong>{t}</strong>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pp-region-inspect-section">
                  <span className="pp-section-label">Connected Caravan Borders &amp; Roads</span>
                  <div className="pp-region-inspect-roads">
                    {regBorders.map((b) => {
                      const built = COALITIONS.filter((c) => (game.roads[b]?.[c] ?? 0) > 0);
                      return (
                        <div key={b} className="pp-region-inspect-road-row">
                          <span>{borderLabel(b)}</span>
                          <span className="pp-region-inspect-road-blocks">
                            {built.length > 0 ? (
                              built.map((c) => (
                                <span
                                  key={c}
                                  className="pp-road-block"
                                  style={{ background: COALITION_HEX[c], color: coalitionInk(c) }}
                                >
                                  <img src={PAX_PAMIR_CUTOUT_ASSETS.blocks[c]} alt="" className="pp-block-sprite is-road" />
                                  ×{game.roads[b]![c]}
                                </span>
                              ))
                            ) : (
                              <span className="pp-fine">No roads</span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })() : null}

      {game.wakhan && showWakhan && !bribeHere ? <WakhanModal state={game} onClose={() => setShowWakhan(false)} /> : null}
      {bribeHere ? (
        <WakhanBribeModal
          state={game}
          peek={bribePeek}
          onPeek={setBribePeek}
          onAnswer={(pay) => {
            setBribePeek(false);
            act({ type: 'answer-bribe', pay });
          }}
        />
      ) : null}

      {refModal}
      {inspectModal}
    </div>
  );
}
