import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollText } from 'lucide-react';
import { CoachTip, useFirstTimeTips, useFreshScreen, useMatchMemory } from '../../../hub/partyCoach';
import { AskFirst, TurnLine } from '../../../hub/tableCoach';
import { useGlide } from '../../../hub/useGlide';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { isTypingInInput } from '../../../hub/useTabletopPreferences';
import { useIsPhone } from '../../../hub/useViewport';
import { listNames } from '../../../hub/words';
import {
  canEndPlayerTurn,
  chooseShieldPlayer,
  endPlayerTurn,
  getActivePlayer,
  getLostBonus,
  getPhaseLetter,
  getPlayer,
  getShieldWorkerCost,
  getShipLoad,
  hasKnowledge,
  resolveBuildingTakeTile,
  resolveCityHallPlace,
  resolveCrane,
  resolveGeese,
  resolveShieldTribute,
  resolveShipChooseColor,
  resolveShipChooseDepot,
  resolveStorageReplace,
  resolveStorageTrim,
  resolveWarehouseSell,
  skipCastleFreeAction,
  takeShield,
} from '../cobEngine';
import { ExpansionPrompt, ShieldPlayerDialog, ShieldsPanel, ShieldTakeModal, ShipGoodsDialog } from '../CobExpansions';
import { DieFaceSvg, ResourceInspectorModal, WorkerTokenIcon, type InspectorTarget } from '../CobIcons';
import { EstateBoard } from '../EstateBoard';
import { isSameMoment, placeTile, startSpaces, toolsOf, waysTo, waysToPlace, wayWords, type Way } from '../moves';
import { offersForGoods, offersForTile, offersForWorkers, storageIsFull, type Move, type Offers } from '../offers';
import { canBuyTile, newsFor, newsOf, turnText } from '../turnWords';
import { pointsOf } from '../tvStatus';
import type { CobGameState, CobPendingAction, CobPlayerState, HexTile } from '../types';
import type { CobShow } from '../useCobShow';
import { GAME_ID, PHONE_TABS, phoneViewFor, type DepotNumber, type PhoneTab, type TileSource } from '../viewHelpers';
import { CobDepots, CobMarket } from './CobDepots';
import { CobDock, type DockAction } from './CobDock';
import { CobPlayers, PhaseTrack, YellowTiles } from './CobPlayers';
import { CobLog, ScoreCard, StorageFullDialog } from './CobPopups';

/** Something chosen on this screen. It is over as soon as `step` changes. */
function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

/** True once `key` has stayed the same for so long. */
function useSettled(key: string, ms: number): boolean {
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(key), ms);
    return () => window.clearTimeout(timer);
  }, [key, ms]);
  return settled === key;
}

/** Longer than a placed tile needs to arrive, and than its points need to come up. */
const AFTER_MOVE_MS = 1700;
/** A second tap this soon belongs to the first one. */
const DOUBLE_TAP_MS = 700;
const START_CASTLE: HexTile = { id: 'start', category: 'castle' };
const NOTHING: ReadonlySet<never> = new Set();

/** What it means to do without a bonus. */
const SKIP_WORDS: Partial<Record<CobPendingAction['type'], string>> = {
  castle_free_action: 'The castle gives you its extra action only now.',
  white_die_action: 'The White Castle gives you its extra action only now.',
  ship_choose_depot: 'The ship brings you goods only now.',
  building_take_tile: 'The building gives you a tile only now.',
  building_city_hall_place: 'The City Hall lets you place one more tile only now.',
  building_warehouse_sell: 'The Warehouse sells your goods without a die only now.',
};

/** What is on the enlarged card, and where the piece lies when it can be had. */
interface Card { target: InspectorTarget; from?: TileSource; own?: boolean }

interface CobSeatProps {
  state: CobGameState;
  lan: ReturnType<typeof useLanRoom<CobGameState>>;
  /** Whoever holds this device, or null for somebody who only watches. */
  me: CobPlayerState | null;
  /** Several people hold it in turn. */
  shared: boolean;
  /** Whoever has to act now. */
  acting: CobPlayerState;
  show: CobShow;
  counted: boolean;
  nameOf: (p: CobPlayerState) => string;
  menu: React.ReactNode;
  /** A window of the table is open and has the keys. */
  covered: boolean;
  onOpen: (window: 'rules' | 'log' | 'keys') => void;
  onToggleCutscenes: () => void;
}

/** The table as a player sees it, on a laptop, a tablet or a phone. */
export const CobSeat: React.FC<CobSeatProps> = ({
  state, lan, me, shared, acting, show, counted, nameOf, menu, covered, onOpen, onToggleCutscenes,
}) => {
  const isPhone = useIsPhone();
  const tips = useFirstTimeTips(GAME_ID);
  const seed = state.seed ?? 0;
  const { setup, roundAnim, rollKey, diceKey, rolling } = show;
  const { pending } = state;
  const myMove = me !== null && acting.id === me.id && !me.isAi && !state.gameOver;
  const chooser = myMove ? me : null;
  /** The one who holds the device, as they are called on it. */
  const meId = me?.id ?? null;
  const youId = shared ? null : meId;

  // ---- What is chosen on this screen ----
  const step = JSON.stringify([rollKey, state.currentTurnIndex, pending, myMove && [me.dice.map((d) => d.used), me.storage.map((t) => t?.id), me.boughtBlackMarketThisTurn]]);
  const [picked, setPicked] = useChoice<number | null>(step, null);
  const [spot, setSpot] = useChoice<string | null>(step, null);
  const [full, setFull] = useChoice<{ tile: HexTile; take: Move } | null>(step, null);
  const [load, setLoad] = useChoice<DepotNumber | null>(step, null);
  const [skipping, setSkipping] = useChoice(step, false);
  const [shield, setShield] = useChoice<{ depot: DepotNumber; id: string } | null>(step, null);
  const [sharing, setSharing] = useChoice(step, false);
  const [card, setCard] = useState<Card | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [tab, setTab] = useMatchMemory<PhoneTab>('bgh.cob.tab', seed, (myMove && pending && phoneViewFor(pending)) || 'market');
  const viewed = state.players.find((p) => p.id === viewing) ?? me ?? acting;
  const owner = me ?? acting;

  const starts = myMove && pending?.type === 'choose_start_castle';
  const pickedTile = starts ? START_CASTLE : myMove && picked !== null ? me.storage[picked] : null;
  const canPlace = myMove && (toolsOf(state).length > 0 || pending?.type === 'building_city_hall_place');
  const spaces = useMemo<Record<string, Way[]>>(
    () => (!myMove || !pickedTile ? {} : starts ? startSpaces(me) : canPlace ? waysToPlace(state, me, pickedTile) : {}),
    [state, meId, pickedTile, starts, canPlace, myMove]
  );
  const costs = useMemo(() => Object.fromEntries(Object.entries(spaces).map(([id, ways]) => [id, ways[0].workers])), [spaces]);
  const ways = spot ? spaces[spot] ?? [] : [];
  const lost = spot && picked !== null && me ? getLostBonus(state, me.id, picked, spot) : null;
  const fitting = useMemo(
    () => new Set(canPlace && me ? me.storage.flatMap((t, i) => (t && Object.keys(waysToPlace(state, me, t)).length ? [i] : [])) : []),
    [state, meId, canPlace]
  );
  const selling = useMemo(
    () => new Set(!myMove ? [] : me.goodsStorage.map((g) => g.colorIndex).filter((c) => pending?.type === 'building_warehouse_sell' || waysTo(state, me, c, 'sell')[0]?.workers === 0)),
    [state, meId, myMove]
  );
  const newestTileId = useMemo(() => state.log.find((e) => e.did === 'place')?.tile?.id ?? null, [state.log]);

  // ---- Moves ----
  const act = (move: Move) => {
    if (!me) return;
    // Whoever plays on while a scene waits behind the table has seen enough of it.
    if (show.peek) show.closeStory();
    lan.mutateShared((now) => {
      // The turn may be over by the time this arrives, or the computer has taken over the seat.
      const mover = now.pending ? getPlayer(now, now.pending.playerId) : getActivePlayer(now);
      return mover.id === me.id && !mover.isAi && !now.gameOver ? move(now) : now;
    }, isSameMoment);
  };
  const place = (way: Way) => {
    if (me && spot) act((now) => placeTile(now, me.id, way, picked ?? 0, spot));
  };
  /** Takes a tile. A full storage asks first which one makes room for it. */
  const take = (tile: HexTile, move: Move) => {
    setCard(null);
    if (me && storageIsFull(me)) setFull({ tile, take: move });
    else act(move);
  };
  const ship = pending?.type === 'ship_choose_depot' ? pending : null;
  const loadShip = (depot: DepotNumber) => {
    if (!me) return;
    const { newKinds, room } = getShipLoad(me, state.depots[depot].goods);
    if (room > 0 && newKinds.length > room) setLoad(depot);
    else act((now) => resolveShipChooseDepot(now, me.id, depot));
  };
  const skip: Move = (now) => {
    const id = meId!;
    switch (now.pending?.type) {
      case 'ship_choose_depot': return resolveShipChooseDepot(now, id, 'done');
      case 'building_take_tile': return resolveBuildingTakeTile(now, id, 'skip');
      case 'building_city_hall_place': return resolveCityHallPlace(now, id, 'skip');
      case 'building_warehouse_sell': return resolveWarehouseSell(now, id, 'skip');
      default: return skipCastleFreeAction(now, id);
    }
  };

  const openCard = (target: InspectorTarget, from?: TileSource, own?: boolean) => setCard({ target, from, own });
  /** Since when the picked tile and the marked space are on the screen. */
  const shownAt = useRef(0);
  useEffect(() => { shownAt.current = performance.now(); }, [picked, spot]);
  const isSecondTap = (at: number) => at - shownAt.current < DOUBLE_TAP_MS;
  const onStored = (index: number, at: number) => {
    const tile = owner.storage[index];
    if (!tile) return;
    if (!canPlace) return openCard({ kind: 'tile', tile }, undefined, true);
    if (picked === index) {
      if (!isSecondTap(at)) setPicked(null);
      return;
    }
    setSpot(null);
    setPicked(index);
    setViewing(null);
    // The tile goes on the estate, so the player's own tap opens it.
    if (isPhone) setTab('estate');
  };
  const onHex = (hexId: string, at: number) => {
    if (spot !== hexId) setSpot(hexId);
    else if (!isSecondTap(at)) place(ways[0]);
  };
  const view = (id: string) => {
    setViewing(id === meId ? null : id);
    if (isPhone) setTab('estate');
  };

  // ---- The card of a piece, with everything that can be done with it ----
  const cardOffers = ((): Offers => {
    const none: Offers = { offers: [], note: null };
    if (!card || state.gameOver) return none;
    const { target, from, own } = card;
    const onOffer = target.kind === 'tile' && from !== undefined
      && (from === 'black' ? state.blackDepot : from === 'inn' ? state.innStack ?? [] : state.depots[from].tiles).some((t) => t.id === target.tile.id);
    if (!onOffer && !own) return none;
    if (!me) return none;
    if (!myMove) return { offers: [], note: target.kind === 'worker' || target.kind === 'die' ? null : `Wait for your turn. ${nameOf(acting)} is playing.` };
    switch (target.kind) {
      case 'tile':
        if (onOffer) return offersForTile(state, me, target.tile, from!);
        return { offers: [], note: pending ? 'Use your bonus first.' : 'Both of your dice are used. You can place it in your next turn.' };
      case 'goods': return offersForGoods(state, me, target.colorIndex);
      case 'worker': return offersForWorkers(state, me);
      case 'die': return offersForWorkers(state, me, me.dice.find((d) => d.value === target.value && !d.used) ?? { id: '', value: target.value, used: true });
      default: return none;
    }
  })();
  const pieceOffers = cardOffers.offers.map(({ label, move }) => ({
    label,
    onConfirm: () => {
      if (card?.target.kind === 'tile') return take(card.target.tile, move);
      setCard(null);
      act(move);
    },
  }));

  // ---- What to do next ----
  const actions = ((): DockAction[] => {
    if (!myMove) return [];
    if (spot && ways.length) {
      const words = (way: Way) => (starts ? 'Put your castle here' : way.tool.value === null ? 'Place it here' : `Place it ${wayWords(way)}`);
      return [
        ...ways.slice(0, 3).map((way) => ({ id: way.tool.id, label: words(way), go: true, onClick: () => place(way) })),
        { id: 'cancel', label: 'Cancel', onClick: () => setSpot(null) },
      ];
    }
    if (picked !== null && pickedTile) {
      return [
        { id: 'about', label: 'What is it?', onClick: () => openCard({ kind: 'tile', tile: pickedTile }) },
        { id: 'back', label: 'Cancel', onClick: () => setPicked(null) },
      ];
    }
    const workers = { id: 'workers', label: <><WorkerTokenIcon size={20} title="Workers" /> +{hasKnowledge(me, 14) ? 4 : 2} workers</>, onClick: () => openCard({ kind: 'worker' }, undefined, true) };
    const depots = (label: string) => (isPhone && tab !== 'market' ? [{ id: 'depots', label, go: true, onClick: () => setTab('market') }] : []);
    const giveUp = { id: 'skip', label: 'No, thanks', onClick: () => setSkipping(true) };
    switch (pending?.type) {
      case undefined: break;
      case 'castle_free_action':
      case 'white_die_action':
        return [workers, ...depots('Take a tile'), giveUp];
      case 'ship_choose_depot':
        return [...depots('To the depots'), ship?.firstDepotChosen === undefined ? giveUp : { id: 'done', label: 'Done', go: true, onClick: () => act(skip) }];
      case 'building_take_tile':
        return [...depots('To the depots'), giveUp];
      case 'building_city_hall_place':
      case 'building_warehouse_sell':
        return [giveUp];
      default:
        return [];
    }
    if (canEndPlayerTurn(state, me.id)) {
      return [
        ...(canBuyTile(state, me) ? depots('Black Market').map((a) => ({ ...a, go: false })) : []),
        { id: 'end', label: 'End turn', go: true, onClick: () => act((now) => endPlayerTurn(now, me.id)) },
      ];
    }
    return [workers, ...depots('Take a tile')];
  })();
  const beat = JSON.stringify([owner.id, step, picked, spot, tab === 'market']);

  // ---- Windows that open by themselves wait until the last tile has arrived and its points were told ----
  const pendingKey = JSON.stringify(pending);
  const settled = useSettled(pendingKey, AFTER_MOVE_MS) && !show.busy;
  const prompt = myMove && settled ? pending : null;
  const neededTab = isPhone && prompt ? phoneViewFor(prompt) : null;
  const [turns, setTurns] = useState(0);
  const shownFor = useRef('');
  useEffect(() => {
    if (!neededTab || shownFor.current === pendingKey) return;
    shownFor.current = pendingKey;
    if (neededTab === tab) return;
    setTurns((n) => n + 1);
    setViewing(null);
    setTab(neededTab);
  }, [neededTab, pendingKey]);
  const freshView = useFreshScreen(String(turns), DOUBLE_TAP_MS);
  // After the count, a phone shows everybody's estate.
  const over = state.gameOver && counted;
  const wasOver = useRef(over);
  useEffect(() => {
    if (over && !wasOver.current) setTab('table');
    wasOver.current = over;
  }, [over]);

  const shell = useRef<HTMLDivElement>(null);
  // The goods of a new round land in one of the six depots, so all six are in view by then.
  useEffect(() => {
    if (roundAnim && isPhone && tab === 'market') shell.current?.querySelector('.cob-view')?.scrollTo({ top: 0 });
  }, [roundAnim?.key]);

  // ---- Pieces travel ----
  const [layoutKey, setLayoutKey] = useState(0);
  useEffect(() => {
    let prevW = window.innerWidth;
    let prevLand = window.innerWidth > window.innerHeight;
    const onResize = () => {
      const w = window.innerWidth;
      const land = w > window.innerHeight;
      if (Math.abs(w - prevW) > 40 || land !== prevLand) {
        prevW = w;
        prevLand = land;
        setLayoutKey((k) => k + 1);
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);
  useGlide(shell, `${seed}-${viewed.id}-${isPhone ? tab : ''}-${layoutKey}`, { hold: setup.isAnimating || Boolean(show.story?.scene && !show.peek) });

  // ---- Keys ----
  const asking = card || full || load || shield || sharing || skipping;
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Scenes, and the dialogs of the hub, have keys of their own.
      if (show.story?.scene || covered || document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        if (card) setCard(null);
        else if (asking) return;
        else if (spot) setSpot(null);
        else if (picked !== null) setPicked(null);
        else if (viewing) setViewing(null);
        else return;
        e.preventDefault();
        return;
      }
      if (asking || document.querySelector('[aria-modal="true"]')) return;
      const key = e.key.toLowerCase();
      if (key === '?') onOpen('keys');
      else if (key === 'g') onOpen('rules');
      else if (key === 'l') onOpen('log');
      else if (key === 'c') onToggleCutscenes();
      else if (!myMove) return;
      else if (/^[1-9]$/.test(key)) onStored(Number(key) - 1, e.timeStamp);
      else if (key === 'w' && actions.some((a) => a.id === 'workers')) openCard({ kind: 'worker' }, undefined, true);
      else if (key === 'e') actions.find((a) => a.id === 'end')?.onClick();
      else if (key === 'enter' && spot && ways.length && !isSecondTap(e.timeStamp)) {
        // On a button, the key belongs to that button.
        if (e.target instanceof Element && e.target.closest('button, a, summary')) return;
        place(ways[0]);
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---- One tip for each step, so that they never come one after the other ----
  const tipShown = useRef({ step: '', id: '' });
  const calm = useSettled(step, AFTER_MOVE_MS) && !show.story && !show.busy;
  const tip = ((): { id: string; title: string; text: string } | null => {
    if (!chooser || picked !== null || pending || !calm) return null;
    const free = chooser.dice.filter((d) => !d.used);
    const all = [
      free.length > 0 && !chooser.storage.some(Boolean) && { id: 'dice', title: 'Start with a tile', text: `Your ${free[0].value} takes a tile from depot ${free[0].value}. Tap a tile to read about it.` },
      fitting.size > 0 && { id: 'place', title: 'Place your tile', text: 'Tap it in your storage. The spaces for it glow, each with its price.' },
      free.length > 0 && chooser.goodsStorage.length > 0 && { id: 'goods', title: 'You have goods', text: `A die with their number sells them: ${state.players.length} points for each piece, and 1 silver. Tap them to see it.` },
      canBuyTile(state, chooser) && { id: 'silver', title: `You have ${chooser.silverlings} silver`, text: 'Once per turn, 2 silver buy a tile from the Black Market, without a die.' },
    ];
    const next = all.find((t): t is { id: string; title: string; text: string } => Boolean(t) && tips.isNew((t as { id: string }).id));
    return !next || (tipShown.current.step === step && tipShown.current.id !== next.id) ? null : next;
  })();
  useEffect(() => { if (tip) tipShown.current = { step, id: tip.id }; }, [tip?.id, step]);
  const freshTip = useFreshScreen(tip?.id ?? '', DOUBLE_TAP_MS);
  const coach = tip && (
    <div className="cob-tip tc-theme" data-theme="burgundy" {...freshTip}>
      <CoachTip key={tip.id} tips={tips} id={tip.id} title={tip.title}>{tip.text}</CoachTip>
    </div>
  );

  // ---- The parts of the table ----
  const log = newsOf(state, counted, rolling);
  // After the count, the line itself names the winner.
  const news = over ? state.log.slice(1) : log;
  // Whoever still looks at the board does not see that the others wait.
  const again = over ? lan.lobby?.again ?? [] : [];
  const waiting = again.includes(lan.clientId) ? [] : state.players.filter((p) => again.includes(lan.seatOwners[p.id])).map((p) => p.name);
  const call = waiting.length > 0 && `${listNames(waiting)} ${waiting.length === 1 ? 'wants' : 'want'} to play again. Tap “Final result”.`;
  const words = state.gameOver && !counted ? 'The match is over. The points are counted now.' : turnText(state, meId, {
    tile: pickedTile ?? undefined, spaces: Object.keys(spaces).length, marked: spot && ways.length ? { workers: ways[0].workers, lost } : undefined,
    phone: isPhone, atDepots: isPhone && tab === 'market' && !rolling,
  }, shared);
  const text = me || state.gameOver ? words : `You are watching. ${words}`;
  const line = (
    <TurnLine theme="burgundy" className={`cob-line${text.length > 36 ? ' is-long' : ''}${text.length > 63 ? ' is-full' : ''}`} mine={myMove} last={lan.error ?? (call || (pickedTile ? null : newsFor({ ...state, log: news }, meId, shared)))}>
      {text}
    </TurnLine>
  );
  const phase = <span className="cob-chip">Phase {getPhaseLetter(state)}<i> · </i><span>{isPhone ? `Round ${state.roundInPhase}/5` : `Round ${state.roundInPhase} of 5`}</span></span>;
  const whiteDie = (
    <button type="button" className="cob-chip" aria-label={`The white die shows ${state.whiteDie}: what is it for?`} onClick={() => openCard({ kind: 'white_die', value: state.whiteDie })}>
      <DieFaceSvg value={setup.isAnimating ? 1 : state.whiteDie} color="#fbf3dc" size={24} rollKey={diceKey} durationMs={820} />
      {!isPhone && <span>New goods in depot {rolling ? '…' : state.whiteDie}</span>}
    </button>
  );
  const depots = (
    <CobDepots
      state={state} chooser={chooser} setup={setup} roundAnim={roundAnim} onTile={(from, tile) => openCard({ kind: 'tile', tile }, from)}
      onGoods={(colorIndex) => openCard({ kind: 'goods', colorIndex })} onLoad={loadShip} onShield={(depot, id) => setShield({ depot, id })}
    />
  );
  const market = <CobMarket state={state} chooser={chooser} setup={setup} onTile={(from, tile) => openCard({ kind: 'tile', tile }, from)} onAbout={() => openCard({ kind: 'black_market' })} />;
  const estate = (
    <div className={`cob-center ${setup.waveClass('board', 'slide')}`}>
      <EstateBoard
        player={state.gameOver ? { ...viewed, vp: pointsOf(state, viewed, counted) } : viewed} allPlayers={state.players} isActiveTurn={viewed.id === acting.id && !state.gameOver}
        title={viewed.id === youId ? 'Your estate' : `${viewed.name}’s estate`}
        validHexCosts={viewed === me ? costs : {}} onHexClick={onHex} pickedHexId={viewed === me ? spot : null} pickedTile={pickedTile} newestTileId={newestTileId}
        onInspectTile={(tile) => openCard({ kind: 'tile', tile })} onInspectResource={(kind) => openCard({ kind })}
        onInspectHex={(category, dieValue) => openCard({ kind: 'hex', category, dieValue })}
      />
    </div>
  );
  const away = me && viewed !== me && (
    <button type="button" className="cob-away" onClick={() => setViewing(null)}><span>This is {viewed.name}’s estate</span><b>Back to {shared ? `${me.name}’s` : 'yours'}</b></button>
  );
  const dock = (
    <CobDock
      state={state} player={owner} whose={owner.id === youId ? 'Your' : `${owner.name}’s`} fitting={rolling ? NOTHING : fitting} selling={rolling ? NOTHING : selling} picked={picked} marked={spot !== null && ways.length > 0}
      actions={actions} hint={isPhone && tab === 'market' && actions.length === 1 && actions[0].id === 'workers' ? 'Tap a tile, or' : ''} idle={state.gameOver || myMove ? '' : acting.standIn ? `The computer plays for ${nameOf(acting) === 'You' ? 'you' : acting.name}` : `${nameOf(acting)} ${nameOf(acting) === 'You' ? 'are' : 'is'} playing`} beat={beat} diceKey={diceKey} setup={setup}
      onDie={(die) => openCard({ kind: 'die', value: die.value, color: owner.color }, undefined, me !== null)} onStored={onStored}
      onGoods={(colorIndex) => openCard({ kind: 'goods', colorIndex, count: owner.goodsStorage.find((g) => g.colorIndex === colorIndex)?.count }, undefined, me !== null)}
      onSupply={(kind) => openCard({ kind }, undefined, me !== null)}
    />
  );
  const players = (
    <CobPlayers
      state={state} nameOf={nameOf} actingId={state.gameOver ? null : acting.id} viewedId={isPhone ? null : viewed.id} dockId={isPhone && over ? null : owner.id} newestTileId={newestTileId}
      counted={counted} diceKey={diceKey} setup={setup} onView={view}
    />
  );
  const phases = <PhaseTrack state={state} setup={setup} onGoods={(colorIndex) => openCard({ kind: 'goods', colorIndex })} />;
  const yellow = <YellowTiles player={viewed} mine={viewed.id === youId} name={viewed.name} onTile={(tile) => openCard({ kind: 'tile', tile })} />;
  const shields = state.expansions?.shields && (
    <ShieldsPanel
      state={state} player={viewed} title={viewed.id === youId ? 'Your shields' : `${viewed.name}’s shields`}
      canChoosePlayer={myMove && !pending && viewed === me} onChoosePlayer={() => setSharing(true)}
    />
  );
  const story = <ScoreCard show={show} name={show.story ? nameOf(getPlayer(state, show.story.by)) : ''} />;

  return (
    <div className="cob-shell cob-match" ref={shell} data-tab={isPhone ? tab : undefined} data-over={over || undefined} data-rolling={rolling || undefined}>
      <header className="cob-top">
        {!isPhone && <strong className="font-display">The Castles of Burgundy</strong>}
        {phase}
        {whiteDie}
        <span className="cob-top-gap" />
        {menu}
        {isPhone && (
          <nav role="tablist" aria-label="What this screen shows">
            {PHONE_TABS.map((t) => (
              <button
                key={t.id} type="button" role="tab" aria-selected={tab === t.id} data-call={(neededTab === t.id && tab !== t.id) || undefined}
                data-cob-flight-fallback={t.id === 'market' ? '' : undefined} onClick={() => { setViewing(null); setTab(t.id); }}
              >
                {t.id === 'estate' && youId ? 'Your estate' : t.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {isPhone ? (
        <>
          {line}
          <main className="cob-stage">
            <div className="cob-view" {...freshView}>
              {tab === 'market' && <>{depots}{market}</>}
              {tab === 'estate' && <>{away}{estate}</>}
              {tab === 'table' && (
                <>
                  {players}
                  {yellow}
                  {shields}
                  {phases}
                  <button type="button" className="cob-btn-parchment" onClick={() => onOpen('log')}><ScrollText size={18} aria-hidden="true" /> What happened so far</button>
                </>
              )}
              {coach}
            </div>
            {story}
          </main>
          {dock}
        </>
      ) : (
        <>
          {depots}
          {line}
          <div className="cob-workspace">
            <div className="cob-left">{players}{market}{phases}</div>
            <main className="cob-stage">{away}{estate}{story}</main>
            <div className="cob-right">
              {dock}
              {coach}
              {yellow}
              {shields}
              <section className="cob-parchment-panel cob-history">
                <h3>What happened</h3>
                <CobLog state={state} log={log.slice(0, 40)} me={youId} />
              </section>
            </div>
          </div>
        </>
      )}

      {card && (
        <ResourceInspectorModal
          target={card.target} playerCount={state.players.length} me={me} onClose={() => setCard(null)} offers={pieceOffers} note={cardOffers.note}
        />
      )}
      {full && me && (
        <StorageFullDialog
          tile={full.tile} storage={me.storage} onCancel={() => setFull(null)}
          onGiveUp={(index) => act((now) => resolveStorageReplace(full.take(now), me.id, index))}
        />
      )}
      {prompt?.type === 'storage_replace' && me && (
        <StorageFullDialog
          tile={prompt.incomingTile} storage={me.storage} onGiveUp={(index) => act((now) => resolveStorageReplace(now, me.id, index))}
          onGiveUpNew={() => act((now) => resolveStorageReplace(now, me.id, 'discard_new'))}
        />
      )}
      {load && me && (
        <ShipGoodsDialog player={me} depot={load} goods={state.depots[load].goods} onClose={() => setLoad(null)} onTake={(keep) => act((now) => resolveShipChooseDepot(now, me.id, load, keep))} />
      )}
      {shield && (() => {
        const tile = state.depots[shield.depot].shields?.find((s) => s.id === shield.id);
        if (!tile) return null;
        const player = me ?? acting;
        return (
          <ShieldTakeModal
            shield={tile} depot={shield.depot} player={player} workerCost={myMove ? getShieldWorkerCost(state, player.id, shield.depot) : null}
            blockedReason={myMove ? 'You need both dice for a shield, at the start of your turn.' : `Wait for your turn. ${nameOf(acting)} is playing.`}
            onTake={(hexId) => {
              act((now) => takeShield(now, player.id, shield.depot, shield.id, hexId));
              if (isPhone) setTab('estate');
            }}
            onClose={() => setShield(null)}
          />
        );
      })()}
      {sharing && me && (
        <ShieldPlayerDialog state={state} playerId={me.id} onPick={(id) => act((now) => chooseShieldPlayer(now, me.id, id))} onLater={() => setSharing(false)} />
      )}
      {prompt && me && (
        <ExpansionPrompt
          state={state} pending={prompt} isMine={!shared && prompt.playerId === me.id}
          onCrane={(b) => act((now) => resolveCrane(now, me.id, b))} onGeese={(a) => act((now) => resolveGeese(now, me.id, a))}
          onShipColor={(c) => act((now) => resolveShipChooseColor(now, me.id, c))} onShieldPlayer={(id) => act((now) => chooseShieldPlayer(now, me.id, id))}
          onTribute={(keep, workers) => act((now) => resolveShieldTribute(now, me.id, keep, workers))} onTrim={(i) => act((now) => resolveStorageTrim(now, me.id, i))}
        />
      )}
      {skipping && pending && (
        <AskFirst title="Give up this bonus?" yes="Give it up" theme="burgundy" onNo={() => setSkipping(false)} onYes={() => act(skip)}>{SKIP_WORDS[pending.type]}</AskFirst>
      )}
    </div>
  );
};
