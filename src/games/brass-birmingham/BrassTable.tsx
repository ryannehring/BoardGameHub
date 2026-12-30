import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Beer, BookOpen, Factory, Keyboard, Maximize2, Minus, Plus, ScrollText, Sparkles, TrendingUp, UserPlus, Waypoints } from 'lucide-react';
import { HotkeysGuideModal } from '../../hub/CombatCutsceneShell';
import { FinalCount } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import type { PanZoomHandle } from '../../hub/PanZoomStage';
import { CoachTip, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { AwayNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../hub/tableCoach';
import { NextGame } from '../../hub/tableRoom';
import type { useLanRoom } from '../../hub/useLanRoom';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useMediaQuery } from '../../hub/useViewport';
import { playComputerStep } from './ai';
import { BRASS_ASSETS } from './assets';
import { BrassBoard } from './BrassBoard';
import { BrassHelpCard, type HelpPage } from './BrassHelpCard';
import { BrassBuild } from './components/BrassBuild';
import { BrassBeer, BrassDebt, BrassDevelop, BrassSale } from './components/BrassChoices';
import { BrassDock } from './components/BrassDock';
import { BrassHand } from './components/BrassHand';
import { BrassMarkets, coalPrice, ironPrice } from './components/BrassMarkets';
import { BrassLog, BrassStandings, BrassStock } from './components/BrassModals';
import { BrassNext } from './components/BrassNext';
import { BrassPlayers } from './components/BrassPlayers';
import { BrassScene } from './components/BrassScene';
import { cardNote } from './data';
import { applyAction, getActingPlayer, getPlayerNetworkLocations } from './engine';
import { BRASS_GUIDE } from './guide';
import { aboveStrip, focusOnLinks, focusOnTowns, frameOfTowns, frameOnPhone } from './mapLayout';
import { eraName, finalRows, newsFor, nowText, roundMoment, tieText, type ActionMode } from './tell';
import type { BrassAction, BrassState, CardDef } from './types';
import { useTurn, type Action } from './useTurn';
import { HOTKEYS } from './viewHelpers';

/** Phones, and a tablet that is held upright. */
const COMPACT = '(max-width: 720px), (max-height: 500px) and (orientation: landscape), (max-width: 1000px) and (orientation: portrait)';

/** For each step of a computer player: long enough for a piece to travel, and for the eye to go with it. */
const COMPUTER_STEP_MS = 1500;
/** After a step that opens a pop-up on the other screens, or that begins a round. */
const COMPUTER_WAITS = { round: 2500, scene: 7000, count: 11_000 };
/** Before the first step of the match: everybody looks at the table first. */
const COMPUTER_FIRST_MS = 4500;
/** Below the towns, for the buttons of the map. On a phone, the way back to the result comes on top of them. */
const TOOLS_STRIP = 48;
const RESULT_STRIP = 110;
/** The piece arrives first, and then the pop-up tells about it. */
const SCENE_AFTER_MS = 1000;

const TIPS: Partial<Record<ActionMode | 'rail', { title: string; text: string }>> = {
  idle: { title: 'First a card, then what to do', text: 'Every action costs a card. Tap one to see where it can build. For everything else, any card will do.' },
  build: { title: 'Green is where you can build', text: 'First a card with a green frame, then a green space. Its number is the whole price, with the coal and the iron it needs.' },
  network: { title: 'Canals join towns', text: 'Coal and goods travel along them, and everybody may use yours. When the canals end, yours bring points for what stands at their two ends.' },
  rail: { title: 'A railway needs coal', text: 'It comes from a mine that is linked to it, or through a merchant town. It is in the price already. With 1 beer you can build two at once.' },
  develop: { title: 'Old tiles are in the way', text: 'You always have to build the lowest level first. Take old tiles out, and the better ones come sooner.' },
  sell: { title: 'You need beer and a way to a buyer', text: 'Buildings with a yellow frame have both. A sold one turns over: you earn more every round, and it brings points.' },
  loan: { title: '£3 less every round from now on', text: 'If you owe more than you have at the end of a round, you must sell buildings. A loan helps most at the start.' },
  scout: { title: 'When your cards fit nowhere', text: 'With a joker for a city you can build in any city. With a joker for a building you can build anything where you already are.' },
};

type Panel = { kind: 'help'; page: HelpPage } | { kind: 'tiles'; of: string } | { kind: 'standings' } | { kind: 'log' } | { kind: 'keys' };

/** How large an element is on the screen, null until it is there. Up to `slack` px more or less in height are no news. */
function useSize(slack: number): [React.RefObject<HTMLDivElement | null>, { w: number; h: number } | null] {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize((old) => (old && old.w === el.clientWidth && Math.abs(old.h - el.clientHeight) <= slack ? old : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [slack]);
  return [ref, size];
}

interface BrassTableProps {
  state: BrassState;
  lan: ReturnType<typeof useLanRoom<BrassState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const BrassTable: React.FC<BrassTableProps> = ({ state, lan, onNewGame, onBackHome, onSit }) => {
  const compact = useMediaQuery(COMPACT);
  const wide = useMediaQuery('(min-width: 1121px)') && !compact;
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('brass-birmingham');
  const tips = useFirstTimeTips('brass-birmingham');
  const { players, seed, lastMove } = state;
  const playing = state.phase === 'playing';
  const acting = getActingPlayer(state);

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const people = players.filter((p) => !p.ai || p.standIn);
  const shared = !online && people.length > 1;
  const { holder, cover } = useHandOver(playing && !acting.ai ? { id: acting.id, name: acting.name } : null, shared, 'industrial', seed);
  const meId = online ? lan.controlledPlayerId : shared ? holder : people[0]?.id ?? null;
  const me = players.find((p) => p.id === meId) ?? null;
  const mine = playing && acting === me && !acting.ai;
  /** "You" is only clear on a device of one's own. */
  const youId = shared ? null : meId;
  useTableTurn({ mine, online, name: 'Brass: Birmingham' });
  const [counted, setCounted] = useMatchMemory('brass-birmingham.counted', seed, false);
  const setCountedRef = useRef(setCounted);
  setCountedRef.current = setCounted;
  const overRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (playing || counted) return;
    const el = overRef.current;
    if (!el) return;
    const check = () => {
      if (el.querySelector('[data-over], .fc-back')) setCountedRef.current(true);
    };
    check();
    const obs = new MutationObserver(check);
    obs.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-over'] });
    return () => obs.disconnect();
  }, [playing, counted]);

  // ---- Moves ----
  const { mutateShared, runsComputers } = lan;
  const act = (action: BrassAction) => mutateShared(
    // The turn may be over by the time this arrives: then it must not move for somebody else.
    (now) => {
      const who = getActingPlayer(now);
      return now.phase === 'playing' && who.id === meId && !who.ai ? applyAction(now, action) : now;
    },
    (then, now) => now.moves === then.moves && now.era === then.era && now.round === then.round && now.activeTurnIdx === then.activeTurnIdx && now.actionsTakenThisTurn === then.actionsTakenThisTurn,
  );
  const turn = useTurn(state, me, mine, act);
  const { mode, card, phrase, open } = turn;

  // ---- What lies on top of the table ----
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  const gift = mine && state.pendingGloucesterDevelop !== null;
  const debt = mine && Boolean(state.debts);
  const developing = mode === 'develop' && card !== null;
  const choosing = open !== null || gift || debt || developing;

  // Pop-ups about something big. A page that has just been opened starts with the next one.
  const event = state.lastCutscene;
  const [seenEvent, setSeenEvent] = useMatchMemory('brass-birmingham.scene', seed, event?.id ?? 0);
  const [dueEvent, setDueEvent] = useState(0);
  const [peeking, setPeeking] = useState(false);
  const isNews = Boolean(event && playing && cutscenesEnabled && event.id > seenEvent && !gift);
  useEffect(() => {
    if (event && event.id > seenEvent && (!cutscenesEnabled || (gift && event.kind === 'merchant-sale'))) {
      setSeenEvent(event.id);
    }
  }, [cutscenesEnabled, gift, event?.id, event?.kind, seenEvent]);
  useEffect(() => {
    if (!isNews) return;
    const timer = window.setTimeout(() => setDueEvent(event!.id), SCENE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [isNews, event?.id]);
  const scene = isNews && event!.id === dueEvent ? event : null;
  const closeScene = () => {
    setPeeking(false);
    setSeenEvent(dueEvent);
  };
  const covered = Boolean((scene && !peeking) || panel || choosing || cover);

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const computerMoves = playing && acting.ai && runsComputers && (online || (!covered && !isNews));
  const stop = lastMove?.stop;
  const wait = !lastMove ? COMPUTER_FIRST_MS : !stop ? COMPUTER_STEP_MS : online || stop === 'round' ? COMPUTER_WAITS[stop] : COMPUTER_STEP_MS;
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (now.phase === 'playing' && getActingPlayer(now).ai ? playComputerStep(now) : now), undefined, true);
    }, wait);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, wait, mutateShared]);

  // ---- The big moments ----
  const [begun, setBegun] = useMatchMemory('brass-birmingham.begun', seed, state.log.length > 1);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  const moment = roundMoment(state, youId);

  // ---- The map ----
  const map = useRef<PanZoomHandle>(null);
  // On a phone one more line of text makes the map lower. It must not jump each time.
  const [stage, size] = useSize(compact ? 50 : 0);
  const strip = compact && !playing ? RESULT_STRIP : TOOLS_STRIP;
  const frame = useMemo(() => size && (compact ? frameOnPhone : frameOfTowns)(size.w, size.h, strip), [size, compact, strip]);
  const letters = compact ? 19 : Math.round(2 * Math.max(11, Math.min(19, 13.5 / (frame?.scale ?? 1)))) / 2;
  const frameKey = frame && !compact ? [frame.bounds.width, frame.bounds.height].map(Math.round).join() : '';
  useEffect(() => { if (frameKey) map.current?.reset(); }, [frameKey]);
  const [showMine, setShowMine] = useState(false);
  const [showBeer, setShowBeer] = useState(false);
  const myPlaces = useMemo(() => (me && showMine ? getPlayerNetworkLocations(state, me.id) : null), [state, me, showMine]);
  const [pointed, setPointed] = useState<string | null>(null);
  const cardTown = (me?.hand.find((c) => c.id === pointed) ?? card)?.locationId ?? null;
  // What this page has found on the map when it was opened did not happen just now.
  const firstSeen = useRef(state.moves);
  const lively = state.moves !== firstSeen.current;

  /** On a small screen the map goes to where something happens, or can be done. */
  const focusRect = useMemo(() => {
    const where = () => {
      if (mode === 'network') return focusOnLinks([...turn.firstLinks.keys()]);
      if (mode === 'sell') return focusOnTowns(turn.sellable.map((o) => o.locationId));
      if (turn.free && card) return focusOnTowns(turn.builds.size ? [...turn.builds.values()].map((b) => b.locationId) : card.locationId ? [card.locationId] : []);
      if (!lastMove || lastMove.playerId === meId) return null;
      const towns = Object.keys(state.boardTiles).filter((id) => state.boardTiles[id].some((t) => t && (lastMove.tiles.includes(t.uid) || lastMove.flipped.includes(t.uid))));
      return towns.length ? focusOnTowns(towns) : focusOnLinks(lastMove.links);
    };
    const rect = compact && size ? where() : null;
    return rect && aboveStrip(rect, size!.w, size!.h, strip);
  }, [compact, size, strip, mode, card, turn.free, turn.firstLinks, turn.builds, lastMove, meId]);

  // On a phone the tips lie on the map: they come after the last move has been seen, and not while the map is needed.
  const [seenMoves, setSeenMoves] = useState(-1);
  useEffect(() => {
    if (!compact || !turn.free) return;
    const timer = window.setTimeout(() => setSeenMoves(state.moves ?? 0), 3000);
    return () => window.clearTimeout(timer);
  }, [compact, turn.free, state.moves]);
  const mapIsFree = mode === 'idle' ? !card && seenMoves === (state.moves ?? 0) : mode === 'build' ? !card : (mode !== 'network' && mode !== 'sell') || turn.chosen > 0 || (size !== null && size.h > 330);

  // ---- Taps on the map and on the cards ----
  const [target, setTarget] = useState<{ of: string; at: number }>({ of: '', at: -1 });
  const spots = turn.spots;
  const spotsOf = `${turn.moment} ${mode} ${card?.id ?? ''}`;
  const focused = target.of === spotsOf ? spots[target.at] ?? null : null;
  const onTown = (id: string, slotIndex: number | null) => {
    if (choosing || !turn.pickTown(id, slotIndex)) setPanel({ kind: 'help', page: { page: 'town', id } });
  };
  const aboutCard = ({ kind, locationId, industryMatch }: CardDef) => {
    if (kind === 'location' && locationId) setPanel({ kind: 'help', page: { page: 'town', id: locationId } });
    else setPanel({ kind: 'help', page: { page: 'buildings', type: industryMatch === 'cotton-manufacturer' ? 'cotton' : industryMatch } });
  };

  // ---- Keyboard ----
  const [handAway, setHandAway] = useState(false);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups and windows have their own keys.
      if (scene || cover || panel?.kind === 'keys' || document.querySelector('dialog[open], .bb-peek-bar') || (!playing && !counted)) return;
      const key = e.key.toLowerCase();
      const run = (what: () => void) => {
        e.preventDefault();
        what();
      };
      if (key === 'escape') return mode !== 'idle' ? run(turn.reset) : card ? run(() => turn.setCardId(null)) : undefined;
      if (key === '?') return run(() => setPanel({ kind: 'keys' }));
      if (key === 'g') return run(() => setPanel({ kind: 'help', page: { page: 'rules' } }));
      if (key === 'l') return run(() => setPanel({ kind: 'log' }));
      if (key === 't') return run(() => setPanel({ kind: 'standings' }));
      if (key === 'm' && me) return run(() => setPanel({ kind: 'tiles', of: me.id }));
      if (key === 'h') return run(() => setHandAway(!handAway));
      if (key === '+' || key === '=') return run(() => map.current?.zoomBy(1.25));
      if (key === '-') return run(() => map.current?.zoomBy(0.8));
      if (key === '0') return run(() => map.current?.reset());
      if (!me) return;
      if (/^[1-8]$/.test(key)) return me.hand[Number(key) - 1] ? run(() => turn.pickCard(me.hand[Number(key) - 1])) : undefined;
      if (!turn.free) return;
      const action = ({ b: 'build', n: 'network', d: 'develop', s: 'sell', o: 'loan', c: 'scout', x: 'pass' } as Record<string, Action>)[key];
      if (action) return run(() => turn.pickMode(action));
      const back = key === 'arrowleft' || key === 'arrowup' || (key === 'tab' && e.shiftKey);
      if ((back || key === 'arrowright' || key === 'arrowdown' || key === 'tab') && spots.length > 0) {
        const at = focused ? target.at : -1;
        return run(() => setTarget({ of: spotsOf, at: back ? (at <= 0 ? spots.length - 1 : at - 1) : (at + 1) % spots.length }));
      }
      if (key !== 'enter') return;
      // A button that has the focus is the one that is meant, unless the arrows have been used since.
      if (focused) {
        const [kind, id, slot] = focused.split(':');
        run(() => (kind === 'edge' ? turn.pickLink(id) : onTown(id, Number(slot))));
        setTarget({ of: '', at: -1 });
      } else if (turn.confirm && !turn.confirm.why && !(e.target instanceof Element && e.target.closest('button, a, summary'))) run(turn.confirm.onGo);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  });

  // ---- The parts of the table ----
  const help = (page: HelpPage) => setPanel({ kind: 'help', page });
  const menu = (
    <GameMenu
      theme="industrial" seed={seed} guide={BRASS_GUIDE} playing={playing} onRules={() => help({ page: 'rules' })}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      actions={[
        ...(onSit && playing ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'rules', label: compact ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => help({ page: 'rules' }) },
        wide
          ? { id: 'market', label: 'The market for coal and iron', icon: <TrendingUp size={15} />, onClick: () => help({ page: 'market' }) }
          : { id: 'standings', label: 'Standings', icon: <TrendingUp size={15} />, onClick: () => setPanel({ kind: 'standings' }) },
        compact
          ? { id: 'log', label: 'What happened', icon: <ScrollText size={15} />, onClick: () => setPanel({ kind: 'log' }) }
          : { id: 'keys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setPanel({ kind: 'keys' }) },
      ]}
      onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
    />
  );
  const watcher = meId === null && !shared;
  const news = newsFor(state, meId, youId);
  const line = (
    <TurnLine theme="industrial" className="bb-line" mine={mine} last={lan.error ?? (counted ? null : watcher ? news[0] ?? null : news)}>
      {nowText({ state, meId, mine, shared, mode, card: phrase, links: turn.linkNames, counted, chosen: turn.chosen, places: mode === 'network' ? turn.links.size : turn.builds.size })}
    </TurnLine>
  );
  const crowd = <BrassPlayers state={state} youId={youId} actingId={playing ? acting.id : null} compact={!wide} onPlayer={(of) => setPanel({ kind: 'tiles', of })} />;
  const tip = turn.free && !covered && !scene && (!compact || mapIsFree) ? TIPS[mode === 'network' && state.era === 'rail' ? 'rail' : mode] : undefined;
  const coach = tip && (
    <div className="bb-coach tc-theme" data-theme="industrial">
      <CoachTip key={mode} tips={tips} id={mode === 'network' ? state.era : mode} title={tip.title}>{tip.text}</CoachTip>
    </div>
  );
  const dock = me && playing && (
    <BrassDock state={state} turn={turn} youId={youId} compact={compact} busy={choosing} onAboutCard={() => card && aboutCard(card)} />
  );

  return (
    <div
      className="bb-shell" data-size={compact ? 'compact' : wide ? 'wide' : 'medium'} data-watching={!me || !playing || undefined} data-choosing={(mode !== 'idle' && !lan.error) || undefined}
      style={{ backgroundImage: `linear-gradient(180deg, rgba(14, 10, 7, 0.5), rgba(14, 10, 7, 0.72)), url(${BRASS_ASSETS.playmat})` }}
    >
      <AwayNote
        lan={lan} seats={players} waitingFor={playing && !acting.ai && acting.id !== meId ? acting.id : null}
        onStandIn={(playerId, on) => mutateShared((now) => applyAction(now, { type: 'stand-in', playerId, on }), () => true, true)}
      />
      <header className="bb-bar">
        {menu}
        <p className="bb-when"><b>{playing ? eraName(state) : 'The end'}</b> {playing && <span>round {state.round} of {state.maxRoundsPerEra}</span>}</p>
        {wide && line}
        {!compact && !wide && crowd}
        {wide ? <button type="button" className="bb-bar-button" onClick={() => setPanel({ kind: 'standings' })}><TrendingUp size={17} aria-hidden="true" /> Standings</button> : (
          <button type="button" className="bb-bar-button" onClick={() => help({ page: 'market' })} aria-label={`Market: the next coal costs £${coalPrice(state)}, the next iron £${ironPrice(state)}`}>
            <img src={BRASS_ASSETS.tokens.coal} alt="" />£{coalPrice(state)} <img src={BRASS_ASSETS.tokens.iron} alt="" />£{ironPrice(state)}
          </button>
        )}
        {!compact ? <button type="button" className="bb-bar-button" onClick={() => setPanel({ kind: 'log' })}><ScrollText size={17} aria-hidden="true" /> What happened</button> : (
          me
            ? <button type="button" className="bb-bar-button" onClick={() => setPanel({ kind: 'tiles', of: me.id })}><Factory size={17} aria-hidden="true" /> Tiles</button>
            : <button type="button" className="bb-bar-button" onClick={() => setPanel({ kind: 'log' })} aria-label="What happened"><ScrollText size={17} aria-hidden="true" /> Moves</button>
        )}
      </header>
      {compact && crowd}
      {!wide && line}
      {wide && (
        <aside className="bb-left">
          {crowd}
          <section className="bb-market"><h2>Market</h2><BrassMarkets state={state} /></section>
        </aside>
      )}
      <main ref={stage} className="bb-stage">
        {frame && (
          <BrassBoard
            state={state} compact={compact} letters={letters} mode={mode} builds={turn.builds} links={turn.links} chosenLinks={turn.edges} sales={turn.forSale} chosenSales={turn.sold}
            focused={focused} mine={myPlaces} beer={showBeer || mode === 'sell'} cardTown={cardTown} lively={lively} hold={Boolean(scene) && !peeking} mapRef={map} bounds={frame.bounds} focusRect={focusRect}
            onTown={(id) => onTown(id, null)} onSpace={onTown} onLink={turn.pickLink}
          />
        )}
        <div className="bb-tools" role="group" aria-label="The map">
          {me && <button type="button" aria-pressed={showMine} title="Where you have a building or a link" onClick={() => setShowMine(!showMine)}><Waypoints size={17} aria-hidden="true" /> My places</button>}
          <button type="button" aria-pressed={showBeer} title="Where there is beer" onClick={() => setShowBeer(!showBeer)}><Beer size={17} aria-hidden="true" /> Beer</button>
          {compact ? <button type="button" onClick={() => map.current?.zoomBy(0.01)}><Maximize2 size={16} aria-hidden="true" /> Whole map</button> : (
            <div>
              <button type="button" onClick={() => map.current?.zoomBy(1.25)} aria-label="Larger" title="Larger (+)"><Plus size={18} /></button>
              <button type="button" onClick={() => map.current?.zoomBy(0.8)} aria-label="Smaller" title="Smaller (-)"><Minus size={18} /></button>
              <button type="button" onClick={() => map.current?.reset()} aria-label="The whole map" title="The whole map (0)"><Maximize2 size={16} /></button>
            </div>
          )}
        </div>
        {compact && coach}
      </main>
      {me && (
        <div className="bb-hand" data-away={handAway || undefined}>
          {handAway && !compact ? <button type="button" className="bb-bar-button" onClick={() => setHandAway(false)}>Show your {me.hand.length} cards</button> : (
            <BrassHand
              hand={me.hand} chosen={mode === 'scout' ? turn.scouted : card ? [card.id] : []} works={turn.works} numbered={!compact} narrow={!wide} onCard={turn.pickCard} onInfo={aboutCard} onPoint={setPointed}
            />
          )}
        </div>
      )}
      {compact ? dock : me && playing && <aside className="bb-side"><BrassNext player={me} onAll={() => setPanel({ kind: 'tiles', of: me.id })} />{coach}{dock}</aside>}

      <Moment id={begun ? moment.id : 'setup'} title={moment.title} text={moment.text} theme="industrial" hold={covered || Boolean(scene) || isNews || !playing || Boolean(state.debts)} />

      {mine && open?.kind === 'build' && card && (
        <BrassBuild
          key={`${open.locationId} ${card.id}`} state={state} me={me!} youId={youId} card={card} locationId={open.locationId} slotIndex={open.slotIndex} otherCards={turn.cardsFor(open.locationId)}
          onCard={(other) => turn.setCardId(other.id)} onBuild={act} onClose={() => turn.openWindow(null)}
        />
      )}
      {mine && open?.kind === 'sale' && turn.sellable.filter((o) => `${o.locationId}:${o.slotIndex}` === open.key).map((option) => (
        <BrassSale key={open.key} state={state} me={me!} youId={youId} option={option} before={turn.sales} onSale={turn.addSale} onClose={() => turn.openWindow(null)} />
      ))}
      {mine && open?.kind === 'beer' && <BrassBeer state={state} me={me!} youId={youId} sources={turn.beerSources} onBeer={turn.takeBeer} onClose={() => turn.takeBeer(null)} />}
      {mine && developing && (
        <BrassDevelop
          state={state} me={me!} youId={youId} card={cardNote(card)} onNo={turn.reset}
          onDevelop={(industries, iron) => act({ type: 'develop', playerId: me!.id, cardId: card.id, industries, ...(iron && { ironSources: [iron] }) })}
        />
      )}
      {gift && (
        <BrassDevelop
          key={state.moves} state={state} me={me!} youId={youId} card={null} onNo={() => act({ type: 'resolve-gloucester-develop', playerId: me!.id, industryType: null })}
          onDevelop={([industryType]) => act({ type: 'resolve-gloucester-develop', playerId: me!.id, industryType })}
        />
      )}
      {debt && <BrassDebt key={state.moves} state={state} me={me!} onSell={act} />}

      {panel?.kind === 'help' && <BrassHelpCard state={state} me={me} youId={youId} start={panel.page} onClose={close} />}
      {panel?.kind === 'tiles' && <BrassStock state={state} player={players.find((p) => p.id === panel.of) ?? players[0]} youId={youId} onPlayer={(of) => setPanel({ kind: 'tiles', of })} onClose={close} />}
      {panel?.kind === 'standings' && <BrassStandings state={state} youId={youId} onPlayer={(of) => setPanel({ kind: 'tiles', of })} onClose={close} />}
      {panel?.kind === 'log' && <BrassLog state={state} youId={youId} onClose={close} />}
      {panel?.kind === 'keys' && <HotkeysGuideModal title="Keys" accentColor="#fbbf24" shortcuts={HOTKEYS} onClose={close} />}

      {scene && (
        <BrassScene
          key={scene.id} state={state} event={scene} youId={youId} onPeek={setPeeking} onClose={closeScene}
          onOff={() => {
            setCutscenesEnabled(false);
            closeScene();
          }}
        />
      )}
      {!playing && (
        <div ref={overRef} className="bb-over">
          <FinalCount
            match={seed} players={players.map((p, i) => ({ id: p.id, name: p.name, color: p.color, image: BRASS_ASSETS.portraits[i % 4] }))} rows={finalRows(state)} winners={state.winnerIds} reason={tieText(state)}
            meId={youId} theme="industrial" next={<NextGame lan={lan} seats={players} onLocal={onNewGame} theme="industrial" />}
          />
        </div>
      )}
      {cover}
    </div>
  );
};
