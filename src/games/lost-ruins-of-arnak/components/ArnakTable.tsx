import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Keyboard, Layers, Lightbulb, ScrollText, Swords } from 'lucide-react';
import { readingMs } from '../../../hub/autoCloseCutscenes';
import { CardHandFan } from '../../../hub/CardHandFan';
import { HotkeysGuideModal, type HotkeySpec } from '../../../hub/CombatCutsceneShell';
import { FinalCount } from '../../../hub/finalCount';
import { GameMenu } from '../../../hub/GameMenu';
import { useFirstTimeTips, useMatchMemory } from '../../../hub/partyCoach';
import { AskFirst, AwayNote, Moment, useHandOver, useTableTurn } from '../../../hub/tableCoach';
import { NextGame } from '../../../hub/tableRoom';
import { holdTaps } from '../../../hub/taps';
import { useTvHotkeys, type TvRole } from '../../../hub/tvRoom';
import { useAwaySeats } from '../../../hub/useAwaySeats';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography, type SetupWave } from '../../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../../hub/useTabletopPreferences';
import { useIsPhone, useIsTouch } from '../../../hub/useViewport';
import { ARNAK_DELUXE_ASSETS } from '../arnakCutoutAssets';
import { CARD_BACK_URL, RULEBOOK_URL, cardImageUrl } from '../assets';
import { cardDef } from '../data/cards';
import { computerStep } from '../engine/ai';
import { applyArnakAction, canPlayCard } from '../engine/arnakEngine';
import { choicePlace, whyCardDoesNothing } from '../engine/hints';
import { finalRows } from '../finalRows';
import { ARNAK_GUIDE } from '../guide';
import { nowLine, passText, roundText, waitText } from '../story';
import type { ArnakAction, ArnakCutsceneEvent, ArnakState, ResearchSpaceId } from '../types';
import { ArnakBoard, ArnakMarketRow, ArnakResearchTrack, type BoardHandlers } from './ArnakBoard';
import { AssistantDock, AssistantOffer, CampCard, CampSheet, RivalCard } from './ArnakCamp';
import { NowLine, type NowLineProps } from './ArnakLine';
import { JournalDrawer, PilesDrawer, RulesModal } from './ArnakModals';
import { PaymentSheet } from './ArnakPayment';
import { ArnakPhoneTable } from './ArnakPhone';
import { plural } from './ArnakPieces';
import { ArnakScene, sceneMs } from './ArnakScene';
import { BuySheet, CardSheet, ChoiceSheet, HandSheet, ResearchSheet, Sheet, SiteSheet, TempleSheet } from './ArnakSheets';
import { ArnakTip } from './ArnakTip';
import { ArnakTvTable } from './ArnakTvTable';
import { useBoardMoves } from './useBoardMoves';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '9'], label: 'Read or play a card from your hand' },
  { keys: ['E'], label: 'End your turn, once your action is done' },
  { keys: ['P'], label: 'Look at the board during a choice or a big picture' },
  { keys: ['L'], label: 'Journal: what happened so far' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['C'], label: 'Big pictures (cutscenes) on or off' },
  { keys: ['?'], label: 'This list' },
  { keys: ['Esc'], label: 'Close what is open' },
];

const TV_HOTKEYS: HotkeySpec[] = [
  { keys: ['Q'], label: 'Show the join code' },
  { keys: ['F'], label: 'Full screen' },
  { keys: ['V'], label: 'Big pictures (cutscenes) on or off' },
  { keys: ['P'], label: 'Look at the board during a big picture' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['?'], label: 'This list' },
  { keys: ['Esc'], label: 'Close what is open' },
];

const SETUP_WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'The island is laid out', delayMs: 0 },
  { id: 'tracks', label: 'The temple and the research track', delayMs: 360 },
  { id: 'market', label: 'Cards to buy, and assistants', delayMs: 900 },
  { id: 'player', label: 'Everybody gets a camp and five cards', delayMs: 1520 },
];

/** For each step of a computer player: long enough for a piece to travel, and for the eye to go with it. */
const STEP_MS = 1400;
/** Between two turns, to see what came of the last one. */
const TURN_MS = 2500;
/** A new round is told first. On top of the time to read it. */
const NEW_ROUND_MS = 1500;
/** The piece arrives first, and then the big picture tells about it. */
const SCENE_AFTER_MS = 1100;
/** In a room, the others may still be looking at the big picture. */
const afterScene = (e: ArnakCutsceneEvent): number => SCENE_AFTER_MS + Math.max(6500, sceneMs(e)) + 200;
/** The same button twice this fast was a double tap. */
const DOUBLE_TAP_MS = 600;
const TOAST_MS = 3600;

type Open =
  | { k: 'site'; site: number }
  | { k: 'hand'; uid: string }
  | { k: 'buy'; id: string }
  | { k: 'top' }
  | { k: 'research'; dest: ResearchSpaceId }
  | { k: 'temple'; stack: number }
  | { k: 'camp'; idx: number }
  | { k: 'offer' };

interface ArnakTableProps {
  state: ArnakState;
  lan: ReturnType<typeof useLanRoom<ArnakState>>;
  role: TvRole;
  /** To the first page: a new match on this device, or out of the room. */
  onExit: () => void;
  onBackHome: () => void;
}

export const ArnakTable: React.FC<ArnakTableProps> = ({ state, lan, role: { isTv, isHandheld, inviteUrl }, onExit, onBackHome }) => {
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('lost-ruins-of-arnak');
  const tips = useFirstTimeTips('lost-ruins-of-arnak');
  const { players, seed, turn, pending, gameOver, rivalTurn } = state;
  const active = players[turn.player];

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const people = players.filter((p) => !p.isAi || p.standIn);
  const shared = !online && people.length > 1;
  const mover = gameOver || rivalTurn || active.isAi ? null : active;
  const { holder, cover } = useHandOver(mover, shared, 'temple', seed);
  const myId = online ? lan.controlledPlayerId : shared ? holder : people[0]?.id;
  const at = isTv ? -1 : players.findIndex((p) => p.id === myId);
  /** The seat of this device, or null on the TV and for somebody who only watches. */
  const seat = at < 0 ? null : at;
  const me = seat === null ? null : players[seat];
  /** "You" is only clear on a device of one's own. */
  const you = shared ? null : seat;

  /** Whose move the others here wait for. The note about somebody who is away comes by itself: a tap meant for the tab in its place must not hit it. */
  const waitingFor = mover && mover.id !== myId ? mover.id : null;
  const isAway = useAwaySeats(lan.here, lan.seatOwners).has(waitingFor ?? '');
  useLayoutEffect(() => { if (isAway) holdTaps(); }, [isAway]);

  // Pictures that got lost while the connection was gone are asked for again.
  useEffect(() => {
    if (!lan.connected) return;
    document.querySelectorAll<HTMLImageElement>('.arnak-shell img').forEach((img) => {
      if (img.complete && !img.naturalWidth) img.src = `${img.src}`;
    });
  }, [lan.connected]);

  /** Nobody has moved yet: the table is laid out in front of everybody. */
  const fresh = state.round === 1 && state.turnNo === 1 && !turn.mainDone && !pending && !gameOver;
  // On a shared device it starts when the first player has it in their hands.
  const setup = useSetupChoreography({ matchKey: cover ? null : String(seed), waves: SETUP_WAVES, enabled: fresh && !isHandheld, settleDurationMs: 560 });
  const canAct = mover !== null && seat === turn.player && !setup.isAnimating;
  useTableTurn({ mine: canAct, online, name: ARNAK_GUIDE.name });

  // ---- What is open on this screen ----
  const [open, setOpen] = useState<Open | null>(null);
  const [cardId, setCardId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<'journal' | 'piles' | null>(null);
  const [askPass, setAskPass] = useState<{ uid?: string } | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [showHotkeys, setShowHotkeys] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [hovered, setHovered] = useState<{ img: string; caption?: string } | null>(null);
  const [toast, setToast] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);
  /** After a move the mouse lies where the button was. What is under it now waits until it is moved again. */
  const [resting, setResting] = useState(true);
  const onHover = useCallback((img: string | null, caption?: string) => { if (!isTouch) setHovered(img ? { img, caption } : null); }, [isTouch]);
  useEffect(() => { setHovered(null); setAskPass(null); }, [pending, turn.player]);

  // ---- Moves ----
  const { mutateShared } = lan;
  const lastTap = useRef({ what: '', at: 0 });
  const act = (action: ArnakAction) => {
    if (!canAct || seat === null) return;
    const what = JSON.stringify(action);
    const now = performance.now();
    if (what === lastTap.current.what && now - lastTap.current.at < DOUBLE_TAP_MS) return;
    lastTap.current = { what, at: now };
    const { error } = applyArnakAction(state, seat, action);
    if (error) return setToast({ text: error });
    setOpen(null);
    setResting(true);
    mutateShared(
      // The turn may be over by the time this arrives: then it must not move for somebody else.
      (s) => (s.turnNo === state.turnNo && s.turn.player === seat && !s.players[seat].isAi ? applyArnakAction(s, seat, action).state : s),
      (then, s) => s.turnNo === then.turnNo && s.turn.player === then.turn.player && s.pending?.type === then.pending?.type,
    );
  };
  const moves = useBoardMoves(state, canAct, act);

  // ---- The big pictures. A page that has just been opened starts with the next one. ----
  const event = state.lastCutscene ?? null;
  const [seenEvent, setSeenEvent] = useMatchMemory('bgh.arnak.scene', seed, event?.seq ?? 0);
  const [dueEvent, setDueEvent] = useState(0);
  const [peeking, setPeeking] = useState(false);
  const isNews = event !== null && event.seq > seenEvent && !gameOver;
  useEffect(() => {
    if (!isNews) return;
    if (!cutscenesEnabled) return setSeenEvent(event!.seq);
    const timer = window.setTimeout(() => setDueEvent(event!.seq), SCENE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [isNews, event?.seq, cutscenesEnabled]);
  const scene = isNews && cutscenesEnabled && event!.seq === dueEvent ? event : null;
  const hold = setup.isAnimating || (scene !== null && !peeking);

  // ---- The windows ----
  const close = () => setOpen(null);
  const sheetProps = {
    state, canAct, onAct: act, onClose: close,
    /** Whoever only watches sees what it would cost the player whose turn it is. */
    seat: seat ?? turn.player,
    waiting: seat === null ? 'You are only watching.' : shared && !canAct ? 'Pass the device on first.' : waitText(state, seat),
  };
  const camp = { canAct, run: act };
  const windowOf = (o: Open): React.ReactNode => {
    switch (o.k) {
      case 'site':
        return <SiteSheet {...sheetProps} you={you} index={o.site} actions={moves.siteActions(o.site)} />;
      case 'hand':
        return me?.hand.some((c) => c.uid === o.uid) && <HandSheet {...sheetProps} uid={o.uid} onPass={(uid) => setAskPass({ uid })} />;
      case 'buy': {
        // Somebody else may have bought it in the meantime.
        const slot = state.board.cardRow.indexOf(o.id);
        return slot >= 0 && <BuySheet {...sheetProps} slot={slot} />;
      }
      case 'top':
        return pending?.type === 'buy' && pending.topCard && <BuySheet {...sheetProps} slot="top" />;
      case 'research':
        return <ResearchSheet {...sheetProps} dest={o.dest} />;
      case 'temple':
        return <TempleSheet {...sheetProps} stack={o.stack} />;
      case 'camp':
        return <CampSheet state={state} idx={o.idx} mine={you !== null && o.idx === you} act={o.idx === seat ? camp : undefined} onInspectCard={setCardId} onClose={close} />;
      case 'offer':
        return <Sheet title="Assistants to win" onClose={close}><AssistantOffer state={state} /></Sheet>;
    }
  };
  const openWindow = (open && windowOf(open)) || null;
  const card = cardId && <CardSheet id={cardId} owner={me ?? active} onClose={() => setCardId(null)} />;
  const covered = Boolean(openWindow || card || moves.payment || askPass || showRules || showHotkeys);
  const showChoice = canAct && pending !== null && choicePlace(pending) === null && !covered && !drawer && !isNews;

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const newRound = roundText(state, you);
  const scenes = event?.seq ?? 0;
  /** Everybody still looks at a big picture, or reads what is new in this round. */
  const told = useRef({ scenes, round: state.round, until: 0 });
  useEffect(() => {
    const was = told.current;
    const ms = state.round !== was.round ? NEW_ROUND_MS + readingMs(newRound.text) : online && event && scenes !== was.scenes ? afterScene(event) : 0;
    told.current = { scenes, round: state.round, until: ms ? performance.now() + ms : was.until };
  }, [scenes, state.round]);
  const computerMoves = !gameOver && (rivalTurn || active.isAi) && lan.runsComputers && !setup.isAnimating
    // With nobody else at the table, it waits until a window is read.
    && (online || !(covered || isNews));
  const lastMoved = useRef(state.turnNo);
  useEffect(() => {
    if (!computerMoves) return;
    const { turnNo } = state;
    const ms = Math.max(told.current.until - performance.now(), rivalTurn || turnNo !== lastMoved.current ? TURN_MS : STEP_MS);
    const timer = window.setTimeout(() => {
      lastMoved.current = turnNo;
      mutateShared(computerStep, undefined, true);
    }, ms);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, mutateShared]);

  // ---- What a tap on the table opens ----
  const handlers: BoardHandlers = {
    onSite: (site) => {
      const actions = moves.siteActions(site);
      // The payment window asks already, so there is no need for another one before it.
      if (actions.length === 1 && actions[0].pays) actions[0].run();
      else setOpen({ k: 'site', site });
    },
    onResearch: (dest) => setOpen({ k: 'research', dest }),
    onTemple: (stack) => setOpen({ k: 'temple', stack }),
    onCard: (slot) => { const id = state.board.cardRow[slot]; if (id) setOpen({ k: 'buy', id }); },
    onPiles: () => setDrawer((d) => (d === 'piles' ? null : 'piles')),
    onHover,
  };
  const openHand = (uid: string) => setOpen({ k: 'hand', uid });
  const openCamp = (idx: number) => setOpen({ k: 'camp', idx });
  const toggleJournal = () => setDrawer((d) => (d === 'journal' ? null : 'journal'));

  // ---- Keyboard ----
  useTvHotkeys(isTv, () => setShowJoin(true), {
    v: toggleCutscenes,
    g: () => setShowRules(true),
    '?': () => setShowHotkeys(true),
    '/': () => setShowHotkeys(true),
  });
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (setup.isAnimating && (e.key === 'Escape' || e.key === ' ')) {
        e.preventDefault();
        return setup.skip();
      }
      // The windows of the hub have keys of their own.
      if (isTv || gameOver || (scene && !peeking) || showHotkeys || document.querySelector('dialog[open]')) return;
      const key = e.key.toLowerCase();
      if (key === 'escape') {
        if (cardId) setCardId(null);
        else if (moves.payment) moves.cancelPayment();
        else if (openWindow) close();
        else if (drawer) setDrawer(null);
        else moves.stepBack();
      } else if (key === '?' || key === '/') setShowHotkeys(true);
      else if (key === 'g') setShowRules(true);
      else if (key === 'l') toggleJournal();
      else if (key === 'c') toggleCutscenes();
      else if (covered) return;
      else if (key === 'e' && canAct && turn.mainDone && !pending) act({ t: 'endTurn' });
      else if (/^[1-9]$/.test(key) && me?.hand[Number(key) - 1]) openHand(me.hand[Number(key) - 1].uid);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---- The parts of the table ----
  const latestSite = Number(/^(?:discover|dig|overcome):(\d+)$/.exec(state.lastEvent ?? '')?.[1] ?? -1);
  const boardProps = { state, targets: moves.targets, handlers, hold };
  const turnKey = state.turnNo ?? `${state.round}:${state.rivalTurn ? 'r' : state.turn.player}`;
  const [turnStart, setTurnStart] = useState({ turn: turnKey, row: state.board.cardRow });
  if (turnStart.turn !== turnKey) setTurnStart({ turn: turnKey, row: state.board.cardRow });
  const rowBefore = turnStart.row;
  const line: NowLineProps = {
    state,
    me: seat,
    canAct,
    second: moves.second,
    instead: seat === null
      ? `You are watching. ${nowLine(state, null, false)}`
      : shared && mover && !canAct && !setup.isAnimating ? `${mover.name} is next. Pass the device on.` : null,
    onBack: moves.stepBack,
    onSkip: () => act({ t: 'answer', value: { kind: 'skip' } }),
  };
  const awayNote = (
    <AwayNote
      lan={lan} seats={players} waitingFor={waitingFor}
      onStandIn={(id, on) => mutateShared((s) => applyArnakAction(s, 0, { t: 'standIn', player: s.players.findIndex((p) => p.id === id), on }).state, () => true, true)}
    />
  );
  const tip = !isTv && (
    <ArnakTip state={state} me={seat} free={canAct && !pending && !covered && !drawer && !isNews && !cover} tips={tips} camp={!isPhone ? 'tent' : isHandheld ? 'hand' : 'tab'} />
  );
  const menu = (
    <GameMenu
      theme="temple" seed={seed} guide={ARNAK_GUIDE} onRules={() => setShowRules(true)} playing={!gameOver}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, clientsCount: lan.clientsCount, unsent: lan.unsent, url: inviteUrl } : null}
      actions={[
        { id: 'cutscenes', label: 'Big pictures (cutscenes)', icon: <Swords size={15} />, badge: cutscenesEnabled ? 'ON' : 'OFF', keepOpen: true, onClick: toggleCutscenes },
        ...(isTv ? [] : [{ id: 'tips', label: 'First-time tips', icon: <Lightbulb size={15} />, badge: tips.enabled ? 'ON' : 'OFF', keepOpen: true, onClick: () => tips.setEnabled(!tips.enabled) }]),
        ...(isPhone && !isTv ? [{ id: 'journal', label: 'What happened so far', icon: <ScrollText size={15} />, onClick: () => setDrawer('journal') }] : []),
        ...(isTouch ? [] : [{ id: 'hotkeys', label: 'Keys', icon: <Keyboard size={15} />, badge: '?', onClick: () => setShowHotkeys(true) }]),
        { id: 'rulebook', label: 'The printed rules (PDF)', icon: <BookOpen size={15} />, href: RULEBOOK_URL },
      ]}
      onNewGame={onExit} onBackHome={onBackHome}
    />
  );
  const onPass = () => setAskPass({});
  const passing = askPass && seat !== null ? passText(state, seat) : null;
  const final = gameOver ? finalRows(state, you) : null;

  return (
    <div
      className={`arnak-shell ${isTv ? 'arnak-tv' : isPhone ? `arnak-phone${isHandheld ? ' is-handheld' : ''}` : `arnak-game${resting ? ' is-resting' : ''}`}`}
      onMouseMove={resting ? () => setResting(false) : undefined}
    >
      <SetupStageToast setup={setup} />
      <div className={`arnak-world-bg ${setup.waveClass('board', 'slide')}`}>
        <img src={ARNAK_DELUXE_ASSETS.tabletopBg} alt="" aria-hidden="true" />
      </div>
      {(isTv || isPhone) && awayNote}

      {isTv && lan.roomId && (
        <ArnakTvTable
          gameType="lost-ruins-of-arnak" roomId={lan.roomId} connected={lan.connected} menu={menu} showJoin={showJoin} onShowJoin={setShowJoin}
          state={state} rowBefore={rowBefore} latestSite={latestSite} hold={hold} waveClass={setup.waveClass}
        />
      )}

      {!isTv && isPhone && (
        <ArnakPhoneTable
          {...boardProps}
          handheld={isHandheld} me={seat} you={you} canAct={canAct} rowBefore={rowBefore} latestSite={latestSite} line={line} tip={tip} menu={menu} act={act}
          onPass={onPass} onCard={openHand} onTopCard={() => setOpen({ k: 'top' })} onCamp={openCamp} onInspectCard={setCardId} waveClass={setup.waveClass}
        />
      )}

      {!isTv && !isPhone && (
        <>
          <header className="arnak-topbar">
            <div className="arnak-topbar-left">
              <button type="button" className="arnak-btn ghost" aria-label="Journal" aria-expanded={drawer === 'journal'} onClick={toggleJournal}>
                <ScrollText size={18} /> <span>Journal</span>
              </button>
              <button type="button" className="arnak-btn ghost" aria-label="Cards and decks" aria-expanded={drawer === 'piles'} onClick={handlers.onPiles}>
                <Layers size={18} /> <span>Decks</span>
              </button>
            </div>
            <NowLine
              {...line}
              extra={pending?.type === 'buy' && pending.topCard && (
                <button type="button" className="arnak-btn emerald" onClick={() => setOpen({ k: 'top' })}>
                  Top of the deck: {cardDef(pending.topCard).name}
                </button>
              )}
            />
            {menu}
          </header>

          <div className="arnak-table">
            <aside className={`arnak-left-hud ${setup.waveClass('player', 'slide')}`}>
              <div className="arnak-opponents-stack">
                {players.map((p, i) => i !== seat && <CampCard key={p.id} state={state} idx={i} name={p.name} onOpen={() => openCamp(i)} onHover={onHover} />)}
                <RivalCard state={state} onOpen={() => openCamp(-1)} />
              </div>
              {awayNote}
              {tip}
              {me && <CampCard state={state} idx={seat!} name={shared ? me.name : 'You'} own canAct={canAct} onOpen={() => openCamp(seat!)} onHover={onHover} />}
            </aside>

            <main className="arnak-center-col">
              <ArnakMarketRow
                {...boardProps}
                rowBefore={rowBefore} you={you}
                setupClassName={setup.waveClass('market', 'slide')}
                cardSetupClassName={setup.waveClass('market', 'deal')}
                getCardSetupStyle={(slot) => setup.itemStyle('market', slot, 65)}
              />
              <ArnakBoard {...boardProps} latestSite={latestSite} setupClassName={setup.waveClass('board', 'slide')} />
              {me && (
                <div className="arnak-hand-dock">
                  <button type="button" className={`arnak-pile-stack ${setup.waveClass('player', 'slide')}`} aria-label={`${plural(me.deck.length, 'card')} in your deck`} onClick={handlers.onPiles}>
                    {me.deck.length > 0 && <img src={CARD_BACK_URL} alt="" draggable={false} />}
                    <span className="arnak-pile-label">Deck {me.deck.length}</span>
                  </button>
                  <CardHandFan
                    className="arnak-hand-fan" ariaLabel="Your hand" items={me.hand} getKey={(c) => c.uid}
                    maxStepDeg={3.6} arcDepth={2.2} overlapPx={me.hand.length > 6 ? -14 : -10}
                    isSelected={(c) => open?.k === 'hand' && open.uid === c.uid}
                    getSlotClassName={() => setup.waveClass('player', 'deal')} getSlotStyle={(_, i) => setup.itemStyle('player', i, 70)}
                    getCardClassName={(c) => `arnak-fan-card ${canAct && !pending && !canPlayCard(state, seat!, c.uid) && !whyCardDoesNothing(state, seat!, c.uid) ? 'playable' : ''}`}
                    empty={<p className="arnak-hand-hidden">No cards left in your hand. You draw new ones when the next round starts.</p>}
                    renderItem={(c) => (
                      <button
                        type="button" className="arnak-fan-card-btn" aria-label={cardDef(c.id).name}
                        onMouseEnter={() => onHover(cardImageUrl(c.id, me.color), `${cardDef(c.id).name}: ${cardDef(c.id).text}`)} onMouseLeave={() => onHover(null)}
                        onClick={() => openHand(c.uid)}
                      >
                        <img src={cardImageUrl(c.id, me.color)} alt="" draggable={false} />
                      </button>
                    )}
                  />
                  <button type="button" className={`arnak-pile-stack ${setup.waveClass('player', 'slide')}`} aria-label={`${plural(me.play.length, 'card')} played this round`} onClick={handlers.onPiles}>
                    {me.play.length > 0 && <img src={cardImageUrl(me.play[me.play.length - 1].id, me.color)} alt="" draggable={false} />}
                    <span className="arnak-pile-label">Played {me.play.length}</span>
                  </button>
                </div>
              )}
            </main>

            <aside className="arnak-right-col">
              <ArnakResearchTrack {...boardProps} setupClassName={setup.waveClass('tracks', 'drop')} />
              <AssistantDock state={state} onOpen={() => setOpen({ k: 'offer' })} setupClassName={setup.waveClass('market', 'slide')} setupStyle={setup.itemStyle('market', 6, 65)} />
              {me && !gameOver && (
                <div className={`arnak-controls-bar ${setup.waveClass('player', 'slide')}`}>
                  {canAct && !pending && turn.mainDone ? (
                    <button type="button" className="arnak-btn emerald" onClick={() => act({ t: 'endTurn' })}>End Turn</button>
                  ) : canAct && !pending ? (
                    <button type="button" className="arnak-btn ghost" onClick={onPass}>Pass for this round</button>
                  ) : (
                    <button type="button" className="arnak-btn ghost" disabled>
                      {canAct ? 'Make your choice first' : me.passed ? 'Passed for this round' : 'Not your turn'}
                    </button>
                  )}
                </div>
              )}
            </aside>
          </div>

          {hovered && !resting && !covered && !scene && (
            <div className="arnak-hover-preview">
              <img src={hovered.img} alt="" />
              {hovered.caption && <p>{hovered.caption}</p>}
            </div>
          )}
        </>
      )}

      {/* ---- What lies over the table ---- */}
      {drawer === 'journal' && <JournalDrawer state={state} me={you} onClose={() => setDrawer(null)} />}
      {drawer === 'piles' && <PilesDrawer state={state} player={me ?? active} mine={you !== null} onInspectCard={setCardId} onClose={() => setDrawer(null)} />}
      {openWindow}
      {showChoice && (
        <ChoiceSheet
          key={`${pending.type}-${state.log[state.log.length - 1]?.n}-${state.queue.length}`}
          state={state} onAnswer={(value) => act({ t: 'answer', value })} onPayTravel={moves.payTravel}
        />
      )}
      {moves.payment && canAct && (
        // Travel that is won in between changes what is the cheapest way to pay.
        <PaymentSheet key={turn.pool.length} state={state} req={moves.payment.req} onConfirm={moves.payment.confirm} onCancel={moves.cancelPayment} onAction={act} />
      )}
      {card}
      {toast && <div className="arnak-toast" role="status">{toast.text}</div>}
      <Moment id={state.round} {...newRound} theme="temple" hold={hold || gameOver} />
      {cover}

      {passing && (
        <AskFirst
          title={passing.title} yes="Pass" theme="temple" onNo={() => setAskPass(null)}
          onYes={() => {
            const uid = askPass!.uid;
            setAskPass(null);
            act(uid ? { t: 'playCard', uid, alt: true } : { t: 'pass' });
          }}
        >
          {passing.lines.map((text) => <p key={text}>{text}</p>)}
        </AskFirst>
      )}
      {scene && (
        <ArnakScene
          key={scene.seq} state={state} event={scene} me={you} peek={peeking} onPeek={setPeeking} onDisable={() => setCutscenesEnabled(false)}
          onClose={() => { setPeeking(false); setSeenEvent(scene.seq); }}
        />
      )}
      {final && (
        <FinalCount
          {...final} match={seed} meId={you === null ? null : players[you].id} theme="temple" tv={isTv}
          next={<NextGame lan={lan} seats={people} onLocal={onExit} theme="temple" tv={isTv} />}
        />
      )}
      {showHotkeys && (
        <HotkeysGuideModal
          title="Keys" subtitle={isTv ? 'The phones make the moves.' : 'Everything also works with the mouse.'} accentColor="#f59e0b"
          shortcuts={isTv ? TV_HOTKEYS : HOTKEYS} onClose={() => setShowHotkeys(false)}
        />
      )}
      {showRules && <RulesModal side={state.boardSide ?? 'bird'} onClose={() => setShowRules(false)} />}
    </div>
  );
};
