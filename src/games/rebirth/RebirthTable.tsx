import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Keyboard, Map as MapIcon, Maximize2, Minus, Plus, ScrollText, Sparkles, Trophy, UserPlus, WandSparkles } from 'lucide-react';
import { GameMenu } from '../../hub/GameMenu';
import { useMatchMemory } from '../../hub/partyCoach';
import { AskFirst, AwayNote, ConnectionNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../hub/tableCoach';
import { NextGame } from '../../hub/tableRoom';
import { holdTaps } from '../../hub/taps';
import { useTvHotkeys, type TvRole } from '../../hub/tvRoom';
import { listNames } from '../../hub/words';
import { SetupStageToast, useSetupChoreography, type SetupWave } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsTouch, useMediaQuery } from '../../hub/useViewport';
import { takeAiTurn } from './ai';
import { CLAN_META, loadPieces, tileArt } from './assets';
import { applyAction, computeFinalScores, isMove, legalHexesForTile } from './engine';
import { REBIRTH_GUIDE } from './guide';
import { mapById } from './maps';
import { RebirthDock } from './RebirthDock';
import { RebirthFinal } from './RebirthFinal';
import { RebirthHotkeys, RebirthRules, RebirthScene, sceneSpots, SpaceCard } from './RebirthOverlays';
import { LogPanel, MissionsPanel, PointsPanel } from './RebirthPanels';
import type { Lan } from './RebirthSetup';
import { RebirthTvTable } from './RebirthTv';
import { REBIRTH_DELUXE_ASSETS } from './rebirthCutoutAssets';
import { isLastRound, newsFor, nowLine, previewPlacement, wonLine, wrongSpace } from './story';
import type { HexDef, MapId, RebirthAction, RebirthState, TileKind } from './types';
import { useMapStage } from './useMapStage';
import { computerWaitMs, useScenes } from './useScenes';

type Page = 'map' | 'missions' | 'points' | 'log';

const PAGES = [
  ['map', 'Map', MapIcon],
  ['missions', 'Missions', Sparkles],
  ['points', 'Points', Trophy],
  ['log', 'So far', ScrollText],
] as const;

const setupWaves = (mapId: MapId): SetupWave[] => [
  { id: 'board', label: 'The map is laid out', delayMs: 0 },
  { id: 'landmarks', label: mapId === 'scotland' ? 'Castles and cathedrals wait for you' : 'Every round tower gets a sign', delayMs: 420 },
  { id: 'hand', label: 'Everybody draws a tile', delayMs: 1500 },
];

/** Side panels, map and dock beside each other. Everything smaller shows one page at a time. */
const DESK = '(min-width: 1000px) and (min-height: 501px)';
/** A second click on the same space places the tile, but not the second half of a double click. */
const CLICK_AGAIN_MS = 600;
/** The last tile lands like any other, and is seen, before the count covers the map. */
const LAST_TILE_MS = 1400;

/** Something chosen on this screen. It is over as soon as `step` changes. */
function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

const lastMoveOf = (game: RebirthState) => game.log.find(isMove);

interface RebirthTableProps {
  game: RebirthState;
  lan: Lan;
  role: TvRole;
  /** Without a room: the same people once more. */
  onAgain: () => void;
  onNewGame: () => void;
  /** Somebody who watches wants to play after all. */
  onTakeSeat?: () => void;
  onBackHome: () => void;
}

/** A running match, on whatever device it is shown. */
export const RebirthTable: React.FC<RebirthTableProps> = ({ game, lan, role, onAgain, onNewGame, onTakeSeat, onBackHome }) => {
  const desk = useMediaQuery(DESK);
  const touch = useIsTouch();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('rebirth');
  const { isTv, sharedBoard } = role;
  /** A phone beside a big screen that is on: what happens is told there. */
  const beside = sharedBoard && !isTv && !lan.hostGone;
  const map = mapById(game.mapId);
  const guide = REBIRTH_GUIDE[game.mapId];
  const matchId = `${lan.roomId ?? 'here'} ${game.seed}`;
  const online = Boolean(lan.roomId);
  const playing = game.phase !== 'game-over';
  const active = game.players[game.activePlayer]!;
  const newest = lastMoveOf(game);

  const [peeking, setPeeking] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [showJoin, setShowJoin] = useState(false);

  /** Nobody has moved yet: the table is laid out in front of everybody. */
  const fresh = !newest && playing;
  const setup = useSetupChoreography({ matchKey: matchId, waves: setupWaves(game.mapId), enabled: fresh, settleDurationMs: 700 });
  /** The map goes to the newest tile, which is not there yet. */
  const [onTheWay, setOnTheWay] = useState(false);
  const scenes = useScenes(game, matchId, { show: cutscenesEnabled || beside, tv: isTv, silent: beside, onTheWay, seat: lan.controlledPlayerId === null ? null : Number(lan.controlledPlayerId) });
  const covering = Boolean(scenes.move && !peeking);
  useEffect(() => loadPieces(game.players.map((p) => p.clan)), [matchId]);

  // ---- Who is at this device ----
  const people = game.players.filter((p) => !p.ai || p.standIn);
  const shared = !online && people.length > 1;
  const { holder, cover } = useHandOver(
    shared && playing && !active.ai && !scenes.busy && !setup.isAnimating ? { id: String(active.id), name: active.name } : null, shared, 'forest', matchId,
  );
  const seat = isTv ? null
    : online ? (lan.controlledPlayerId === null ? null : Number(lan.controlledPlayerId))
    : shared ? (holder === null ? null : Number(holder))
    : people[0]?.id ?? null;
  /** "You" is only clear on a device of one's own. */
  const you = shared ? null : seat;
  const me = seat === null ? null : game.players[seat]!;
  const canAct = playing && me !== null && active === me && !me.ai && !setup.isAnimating;
  const doubling = canAct && game.phase === 'pick-double-mission';
  useTableTurn({ mine: canAct, online, name: 'Rebirth' });

  // ---- What is chosen on this screen ----
  const step = `${matchId} ${newest?.n ?? 0} ${game.phase} ${game.activePlayer} ${seat}`;
  const [hand, setHand] = useChoice(step, 0);
  const [pick, setPick] = useChoice<string | null>(`${step} ${hand}`, null);
  const [note, setNote] = useChoice<string | null>(`${step} ${hand}`, null);
  const [double, setDouble] = useChoice<string | null>(step, null);
  const [askSkip, setAskSkip] = useChoice(step, false);
  const [shown, setShown] = useChoice<readonly string[]>(step, []);
  const [inspect, setInspect] = useChoice<string | null>(matchId, null);
  const pickedAt = useRef(0);

  const second = game.phase === 'place-bonus-tile' && active === me ? game.bonusTileInHand : null;
  const tiles: readonly TileKind[] = !me ? [] : second ? [second] : me.hand;
  const kind = tiles[hand] ?? tiles[0] ?? null;
  const legal = useMemo(
    () => new Set(kind && playing && !doubling && !me?.ai ? legalHexesForTile(game, kind) : []),
    [game, kind, playing, doubling, me?.ai],
  );
  const preview = useMemo(() => (pick && canAct ? previewPlacement(game, pick, hand) : null), [game, pick, canAct, hand]);

  // ---- Moves ----
  const { mutateShared, runsComputers } = lan;
  const act = (action: RebirthAction) => mutateShared(
    // The turn may be over by the time this arrives: then it must not move for somebody else.
    (now) => (now.phase !== 'game-over' && now.activePlayer === seat && !now.players[seat]!.ai ? applyAction(now, action) : now),
    (then, now) => lastMoveOf(then)?.n === lastMoveOf(now)?.n && now.phase === then.phase && now.activePlayer === then.activePlayer && !now.players[now.activePlayer]!.ai,
  );
  const place = () => {
    if (!pick || !canAct) return;
    act({ type: 'place-tile', hexId: pick, handIndex: hand });
    // From the list of missions as well: this player wants to see the tile land.
    setPage('map');
  };
  const choose = (hexId: string) => {
    pickedAt.current = performance.now();
    setInspect(null);
    setNote(null);
    setPick(hexId);
  };
  const onSpace = (hex: HexDef) => {
    if (shown.length > 0) setShown([]);
    if (canAct && legal.has(hex.id)) {
      if (pick !== hex.id) choose(hex.id);
      else if (!touch && performance.now() - pickedAt.current > CLICK_AGAIN_MS) place();
      return;
    }
    const empty = !game.board[hex.id] && !hex.name;
    if (canAct && !doubling && kind && empty) {
      setInspect(null);
      setPick(null);
      setNote(wrongSpace(hex, kind));
    } else setInspect(inspect === hex.id ? null : hex.id);
  };

  // ---- Pages. The one where something has to be done opens by itself, once for every step. ----
  const [page, setPage] = useState<Page>(beside ? 'missions' : 'map');
  const [side, setSide] = useState<'missions' | 'log'>('missions');
  const call: Page | null = !canAct ? null : doubling ? 'missions' : 'map';
  const opened = useRef('');
  useEffect(() => {
    if (!call || covering || opened.current === step) return;
    opened.current = step;
    if (call === 'missions') setSide('missions');
    if (page === call) return;
    setPage(call);
    holdTaps();
  }, [call, covering, step, page]);
  const looking = peeking && scenes.move !== null;
  const shownPage: Page = desk || looking ? 'map' : page;
  const showOnMap = (hexIds: readonly string[]) => {
    setInspect(null);
    setShown(hexIds);
    setPage('map');
  };

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const covered = covering || Boolean(cover) || rulesOpen || hotkeysOpen || askSkip;
  const computerMoves = playing && active.ai && runsComputers && !setup.isAnimating && (online || (!scenes.busy && !covered && !onTheWay));
  const waitMs = computerWaitMs(game, online ? { tv: sharedBoard } : null, cutscenesEnabled);
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (now.phase !== 'game-over' && now.players[now.activePlayer]!.ai ? takeAiTurn(now) : now), undefined, true);
    }, waitMs);
    return () => window.clearTimeout(timer);
  }, [game, computerMoves, waitMs, mutateShared]);

  // ---- The big moments ----
  const [begun, setBegun] = useMatchMemory('rebirth.begun', matchId, !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  const [countNow, setCountNow] = useState(!playing);
  useEffect(() => {
    if (playing || countNow || onTheWay) return;
    const timer = window.setTimeout(() => setCountNow(true), LAST_TILE_MS);
    return () => window.clearTimeout(timer);
  }, [playing, countNow, onTheWay]);
  /** The winner has been named, so the rest of the table may say it as well. */
  const [counted, setCounted] = useMatchMemory('rebirth.counted', matchId, false);
  const showingFinal = !playing && countNow && !scenes.busy;
  const finalWrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showingFinal || counted) return;
    const el = finalWrapRef.current;
    if (!el) return;
    const check = () => {
      if (el.querySelector('.fc-root[data-over], .fc-back')) setCounted(true);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-over'] });
    return () => observer.disconnect();
  }, [showingFinal, counted, setCounted]);
  const lastRound = isLastRound(game);

  // ---- The map ----
  const newestTile = newest ? { n: newest.n, hexId: newest.hexId, mine: newest.seat === seat } : null;
  const spots = looking ? sceneSpots(game, scenes.move!) : shown;
  const mapProps = {
    game, matchId, inspected: inspect, spots, setup, onSpace, names: true, hand: seat, pick,
    legal, soon: !canAct, ghost: me && kind ? { clan: me.clan, kind } : null,
    hold: covering || Boolean(cover) || shownPage !== 'map',
  };
  const stage = useMapStage({ ...mapProps, turn: canAct && !doubling ? `${step} ${hand}` : null, newest: newestTile, visible: shownPage === 'map', onTheWay: setOnTheWay });

  // ---- Keyboard ----
  useTvHotkeys(isTv, () => setShowJoin(true), { c: toggleCutscenes, g: () => setRulesOpen(true), '?': () => setHotkeysOpen(true) });
  const spaces = map.hexes.filter((h) => legal.has(h.id));
  const goTo = (hex: HexDef | undefined) => {
    if (!hex) return;
    choose(hex.id);
    stage.show([hex.id]);
    // The keys go on from there: Enter must not press what was tapped before.
    document.querySelector<HTMLElement>(`.rb-map [data-hex="${hex.id}"]`)?.focus({ preventScroll: true });
  };
  const towards = (dx: number, dy: number) => {
    const from = spaces.find((h) => h.id === pick);
    if (!from) return goTo(spaces[0]);
    const way = (h: HexDef) => ({ x: (h.xPct - from.xPct) * 1500, y: (h.yPct - from.yPct) * 2240 });
    const cost = (h: HexDef) => way(h).x * dx + way(h).y * dy + 2 * (Math.abs(way(h).x * dy) + Math.abs(way(h).y * dx));
    goTo(spaces.filter((h) => way(h).x * dx + way(h).y * dy > 1).sort((a, b) => cost(a) - cost(b))[0]);
  };
  useEffect(() => {
    if (isTv) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups and dialogs have their own keys.
      if (covering || hotkeysOpen || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const key = e.key.toLowerCase();
      const run = (what: () => void) => { e.preventDefault(); what(); };
      if (setup.isAnimating && (key === 'escape' || key === ' ')) return run(setup.skip);
      if (key === 'escape') return inspect ? setInspect(null) : pick ? setPick(null) : setShown([]);
      if (key === '?') return setHotkeysOpen(true);
      if (key === 'g') return setRulesOpen(true);
      if (key === 'c') return toggleCutscenes();
      if (key === 'm' || key === 'l') {
        const next = key === 'm' ? 'missions' : 'log';
        setSide(next);
        return setPage(page === next ? 'map' : next);
      }
      if (key === '+' || key === '=') return stage.zoomBy(1.3);
      if (key === '-') return stage.zoomBy(1 / 1.3);
      if (key === '0') return stage.showAll();
      if (!canAct || doubling) return;
      const target = e.target instanceof Element ? e.target : null;
      if (key === 'i' && pick) return setInspect(inspect === pick ? null : pick);
      if (tiles[Number(key) - 1] && tiles.length > 1) return setHand(Number(key) - 1);
      const arrow = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
      if (arrow) return run(() => towards(arrow[0]!, arrow[1]!));
      // Tab still leads through the buttons beside the map.
      if (key === 'tab' && (!target || target === document.body || target.closest('.rb-map'))) {
        const at = spaces.findIndex((h) => h.id === pick);
        return run(() => goTo(spaces[(at + (e.shiftKey ? spaces.length - 1 : 1) + (at < 0 && e.shiftKey ? 1 : 0)) % spaces.length]));
      }
      if (key === 'enter' && pick && !e.repeat && !target?.closest('button:not(.rb-hex-btn), a, summary')) run(place);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---- Words ----
  const passing = shared && playing && !active.ai && seat !== active.id;
  const tvGone = sharedBoard && !isTv && lan.hostGone;
  const now = setup.isAnimating ? 'The match begins. Everybody draws a tile.'
    : !playing && counted ? wonLine(game, you)
    : passing ? `${active.name} is next.`
    : me?.standIn && playing ? 'The computer plays for you.'
    : `${online && seat === null && !isTv && playing ? 'You are watching. ' : ''}${nowLine(game, you ?? seat, { canAct, picked: pick !== null })}`;
  const news = newest ? newsFor(game, seat, you) : [];
  const line = (
    <TurnLine theme="forest" className="rb-line" mine={canAct} last={lan.error ?? (!desk && shownPage === 'log' ? null : news)}>
      {tvGone && <em className="rb-host-gone">The big screen is gone. The game goes on here.</em>}
      {now}
    </TurnLine>
  );

  const menu = (
    <GameMenu
      theme="forest" seed={game.seed} guide={guide} onRules={() => setRulesOpen(true)} playing={playing}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount, url: role.inviteUrl } : null}
      infoItems={[{ id: 'map', icon: <MapIcon size={14} />, label: `The map of ${map.name}` }]}
      actions={[
        ...(onTakeSeat ? [{ id: 'seat', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onTakeSeat }] : []),
        ...(beside ? [] : [{ id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <WandSparkles size={15} />, keepOpen: true, onClick: toggleCutscenes }]),
        { id: 'rules', label: desk ? 'All the rules (G)' : 'All the rules', icon: <BookOpen size={15} />, onClick: () => setRulesOpen(true) },
        ...(desk || isTv ? [{ id: 'hotkeys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setHotkeysOpen(true) }] : []),
      ]}
      onNewGame={onNewGame} onBackHome={onBackHome}
    />
  );

  const missions = <MissionsPanel game={game} seat={seat} you={you ?? seat} doubling={doubling ? { picked: double, onPick: setDouble } : null} onShow={showOnMap} />;
  const points = <PointsPanel game={game} seat={seat} you={you} counted={counted} />;
  const inspected = inspect ? map.hexes.find((h) => h.id === inspect) : undefined;
  const card = inspected && <SpaceCard game={game} hex={inspected} me={you} onClose={() => setInspect(null)} />;
  const othersLast = newest && newest.seat !== seat ? newest.hexId : null;
  const dock = me && (
    <RebirthDock
      clan={me.clan} tiles={tiles} selected={hand} onSelect={setHand} canAct={canAct} preview={preview} note={note}
      done={!playing ? 'All tiles are placed.' : me.ai ? 'You can take over again at any time.' : tiles.length === 0 ? 'You have placed all your tiles.' : legal.size === 0 && !doubling ? 'No space is left for this tile.' : null}
      onPlace={place} onCancel={() => setPick(null)} onInfo={() => setInspect(pick)}
      doubling={doubling ? { picked: double, onDouble: () => { act({ type: 'pick-double-mission', missionId: double }); setPage('map'); }, onSkip: () => setAskSkip(true) } : null}
      onMap={shownPage === 'map' ? undefined : () => setPage('map')}
      zoom={shownPage === 'map' && !stage.whole ? { zoomed: stage.zoomed, onToggle: stage.toggle } : undefined}
      onMore={stage.views > 1 ? stage.nextView : undefined}
      onLast={othersLast && shownPage === 'map' && !(desk && stage.whole) ? () => setShown([othersLast]) : undefined}
    />
  );
  const totals = counted ? new Map(computeFinalScores(game).scores.map((s) => [s.seat, s.total])) : null;
  const again = lan.lobby?.again ?? [];
  const againNames = online && !isTv && lan.controlledPlayerId && !again.includes(lan.clientId)
    ? game.players.filter((p) => { const owner = lan.seatOwners[String(p.id)]; return Boolean(owner && again.includes(owner)); }).map((p) => p.name)
    : [];

  return (
    <div className={isTv ? 'rb-tv' : 'rb-shell'} data-layout={desk ? 'desk' : 'phone'} data-page={shownPage} data-over={!playing || undefined} style={isTv ? undefined : { backgroundImage: `linear-gradient(#071a1c66, #071a1c99), url(${REBIRTH_DELUXE_ASSETS.celticSeaBg})` }}>
      <div className="rb-notes">
        {!isTv && online && <ConnectionNote connected={lan.connected} unsent={lan.unsent} />}
        <AwayNote
          lan={lan} seats={game.players.map((p) => ({ id: String(p.id), name: p.name, standIn: p.standIn }))}
          // A phone that lost the connection itself must not say that somebody else is gone.
          waitingFor={playing && lan.connected && active.id !== seat ? String(active.id) : null}
          onStandIn={(id, on) => mutateShared((s) => applyAction(s, { type: 'stand-in', seat: Number(id), on }), () => true, true)}
        />
      </div>
      {isTv ? (
        <RebirthTvTable game={game} totals={totals} mapProps={{ ...mapProps, legal: new Set(), ghost: null, pick: null }} roomId={lan.roomId!} connected={lan.connected} menu={menu} showJoin={showJoin} onShowJoin={setShowJoin} />
      ) : (
        <>
          <header className="rb-top">
            {desk ? <strong className="rb-title">Rebirth<small>{map.name}</small></strong> : (
              <button type="button" className="rb-chips" onClick={() => setPage(page === 'points' ? 'map' : 'points')} aria-label={`Points: ${game.players.map((p) => `${p.name} ${totals?.get(p.id) ?? p.score}`).join(', ')}`}>
                {game.players.map((p) => (
                  <span key={p.id} data-turn={(playing && p === active) || undefined} data-glide-spot={`supply-${p.id}`} style={{ '--cc': CLAN_META[p.clan].color } as React.CSSProperties}>
                    <img src={tileArt(p.clan, 'back')} alt="" />
                    <b>{totals?.get(p.id) ?? p.score}</b>
                    <small>{p.id === you ? 'You' : p.name}</small>
                  </span>
                ))}
              </button>
            )}
            {desk && line}
            {menu}
          </header>
          {!desk && line}
          <main className="rb-board" data-off={shownPage !== 'map' || undefined}>{stage.frame}</main>
          {desk ? (
            <>
              <aside className="rb-side is-left">
                <nav aria-label="Beside the map">
                  <button type="button" aria-current={side === 'missions' ? 'page' : undefined} onClick={() => setSide('missions')}>Missions</button>
                  <button type="button" aria-current={side === 'log' ? 'page' : undefined} onClick={() => setSide('log')}>So far</button>
                </nav>
                <div className="rb-scroll">{side === 'missions' ? missions : <LogPanel game={game} you={you} />}</div>
                {card}
                <div className="rb-zoom" role="group" aria-label="The map">
                  <button type="button" className="rb-icon-btn" disabled={!stage.zoomed} onClick={() => stage.zoomBy(1 / 1.3)} aria-label="Make the map smaller" title="Smaller (-)"><Minus size={18} /></button>
                  <button type="button" className="rb-icon-btn" onClick={() => stage.zoomBy(1.3)} aria-label="Make the map larger" title="Larger (+)"><Plus size={18} /></button>
                  <button type="button" className="rb-btn" disabled={!stage.zoomed} onClick={stage.showAll} title="All of it (0)"><Maximize2 size={16} aria-hidden="true" /> Whole map</button>
                </div>
              </aside>
              <aside className="rb-side is-right">
                <div className="rb-scroll">{points}</div>
                {dock}
              </aside>
            </>
          ) : (
            <>
              {shownPage !== 'map' && (
                <div className="rb-page rb-scroll" key={shownPage}>{shownPage === 'missions' ? missions : shownPage === 'points' ? points : <LogPanel game={game} you={you} />}</div>
              )}
              {dock}
              <nav className="rb-tabs" aria-label="Pages">
                {PAGES.map(([id, label, Icon]) => (
                  <button key={id} type="button" aria-current={page === id ? 'page' : undefined} data-call={(call === id && page !== id) || undefined} onClick={() => { setInspect(null); setPage(id); }}>
                    <Icon size={18} aria-hidden="true" /> {label}
                  </button>
                ))}
              </nav>
              {card}
            </>
          )}
        </>
      )}

      <SetupStageToast setup={setup} />
      <Moment
        // Over is over: "Max starts!" must not come back after the last tile.
        id={lastRound || !playing ? 'last' : begun ? 'start' : 'setup'} theme="forest" hold={setup.isAnimating || covered || scenes.busy}
        title={lastRound ? 'The last round!' : active.id === you ? 'You start!' : `${game.players[0]!.name} starts!`}
        text={lastRound ? 'Everybody has one more tile. Then castles, unfinished settlements and secret missions are counted.'
          : game.players.length === 2 ? 'With two players, the dark, covered spaces are out of play. The most points win.' : 'Everybody places one tile each turn. The most points win.'}
      />
      <Moment
        id={lan.hostGone ? 'gone' : 'there'} theme="forest" hold={!sharedBoard || isTv || covered}
        title={lan.hostGone ? 'The big screen is gone' : 'The big screen is back'} text={lan.hostGone ? 'The game goes on here.' : 'What happens is told there again.'}
      />

      {cover}
      {showingFinal && (
        <div ref={finalWrapRef} style={{ display: 'contents' }}>
          <RebirthFinal
            game={game} matchId={matchId} you={you} tv={isTv}
            next={(
              <div className="tc-next rb-next-wrap">
                {againNames.length > 0 && <p className="rb-again-who" role="status">{listNames(againNames)} {againNames.length === 1 ? 'wants' : 'want'} to play again.</p>}
                <NextGame lan={lan} seats={game.players.map((p) => ({ id: String(p.id), name: p.name }))} onLocal={onAgain} theme="forest" tv={isTv} />
              </div>
            )}
          />
        </div>
      )}
      {scenes.move && (
        <RebirthScene
          game={game} move={scenes.move} me={you} secretOf={seat} beside={beside} ms={scenes.ms} peeking={peeking} onPeek={() => setPeeking(!peeking)}
          onDisable={() => setCutscenesEnabled(false)} onClose={() => { setPeeking(false); scenes.close(); }}
        />
      )}
      {askSkip && (
        <AskFirst title="Double no mission?" yes="Double none" no="Go back" theme="forest" onNo={() => setAskSkip(false)} onYes={() => { act({ type: 'pick-double-mission', missionId: null }); setPage('map'); }}>
          You get this choice only once in the match.
        </AskFirst>
      )}
      {rulesOpen && <RebirthRules mapId={game.mapId} onClose={() => setRulesOpen(false)} />}
      {hotkeysOpen && <RebirthHotkeys tv={isTv} onClose={() => setHotkeysOpen(false)} />}
    </div>
  );
};
