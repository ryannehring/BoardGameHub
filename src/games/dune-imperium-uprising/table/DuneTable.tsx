import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Swords, ZoomIn, ZoomOut } from 'lucide-react';
import { HotkeysGuideModal, type HotkeySpec } from '../../../hub/CombatCutsceneShell';
import { CoachTip, useMatchMemory, type FirstTimeTips } from '../../../hub/partyCoach';
import { AskFirst, Moment, TurnLine, useTableTurn } from '../../../hub/tableCoach';
import { holdTaps } from '../../../hub/taps';
import { isTypingInInput } from '../../../hub/useTabletopPreferences';
import { useIsTouch, useMediaQuery } from '../../../hub/useViewport';
import { cardImg, conflictImg } from '../std/assets';
import { CARDS, CONFLICTS, INTRIGUES } from '../std/data';
import { StdBoard } from '../std/StdBoard';
import { PersonalBoard, SixBoard } from '../six/SixBoard';
import type { PostId } from '../six/types';
import { Choices, FightInfo, InspectWindow, PeekBar, Question, prizes, type Inspect } from './dialogs';
import { Ending } from './ending';
import {
  agentsLeft, canSend, colorOf, isLastRound, nameOf, onOwnBoard, pairFor, placesFor, playerAt, plotWays, plural, revealPreview, revealWays, small, spaceFacts, strengthOf, teamPoints, waysTo,
  type AnyAction, type AnyState, type Seat, type SpaceKey, type Way,
} from './facts';
import { FightScene } from './FightScene';
import { Contracts, Hand, Log, Market, Places, Res, Seats } from './parts';
import { fightNow, lastMove, newsFor, theirMove, yourMove } from './tell';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1–9'], label: 'Choose a card from your hand, or an answer to a question' },
  { keys: ['←', '→', 'Tab'], label: 'Go from one space to the next' },
  { keys: ['Enter'], label: 'Send your Agent to the marked space, or end your turn' },
  { keys: ['P'], label: 'Look at the board while a question is open' },
  { keys: ['H'], label: 'Hide or show your hand' },
  { keys: ['M'], label: 'The market' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['+', '-', '0'], label: 'Make the board larger or smaller, or show all of it' },
  { keys: ['Esc'], label: 'Close, or choose again' },
  { keys: ['?'], label: 'This list' },
];

/** Phones, and tablets that are held upright: one thing below the other. */
const STACKED = '(max-width: 720px) and (min-height: 501px), (max-width: 1000px) and (orientation: portrait)';
/** There is room below the square board. */
const ROOM_BELOW = '(max-width: 1250px) and (min-height: 600px)';
/** A question that follows from the player's own move waits until the pieces have arrived. */
const LANDING_MS = 900;
/** The same button twice within this time is a double tap. */
const TWICE_MS = 700;
const MOST_ZOOM = 3;

type Tab = 'board' | 'market' | 'fight' | 'contracts' | 'commanders' | 'log';

export interface DuneTableProps {
  s: AnyState;
  /** The seat whose cards are on the screen. Null for somebody who watches, and while a shared device changes hands. */
  me: Seat | null;
  canAct: boolean;
  watching: boolean;
  /** Several people use this device, so a result that everybody sees must not say "you". */
  shared: boolean;
  online: boolean;
  /** "Pass it to Rose" is on the screen. */
  covered: boolean;
  dispatch: (a: AnyAction) => void;
  error: string | null;
  menu: React.ReactNode;
  tips: FirstTimeTips;
  cutscenes: boolean;
  onCutscenesOff: () => void;
  /** The computer players wait: the fight is being told, or, without a room, something is being read. */
  onBusy: (busy: boolean) => void;
  /** Under the final result. */
  next: React.ReactNode;
  rulesOpen: boolean;
  onRules: (open: boolean) => void;
  keysOpen: boolean;
  onKeys: (open: boolean) => void;
}

export const DuneTable: React.FC<DuneTableProps> = ({
  s, me, canAct, watching, shared, online, covered, dispatch, error, menu, tips, cutscenes, onCutscenesOff, onBusy, next, rulesOpen, onRules, keysOpen, onKeys,
}) => {
  const touch = useIsTouch();
  const stacked = useMediaQuery(STACKED);
  const roomBelow = useMediaQuery(ROOM_BELOW) && !stacked;

  // ---- The fight. Until the scene has told who won, the table stays as it was before. ----
  const fight = s.combat?.id ?? '';
  const [seenFight, setSeenFight] = useMatchMemory('bgh.dune.fight', s.seed, fight);
  const scene = cutscenes && fight !== '' && fight !== seenFight;
  useEffect(() => { if (!cutscenes && fight !== seenFight) setSeenFight(fight); }, [cutscenes, fight, seenFight]);
  const before = useRef(s);
  if (!scene) before.current = s;
  const v = scene ? before.current : s;

  // ---- Whose move it is ----
  const free = canAct && !scene;
  const myPrompt = free && v.prompt?.seat === me ? v.prompt : null;
  const starting = free && !v.prompt && v.phase === 'turns' && v.active === me;
  const inline = myPrompt && /^(menu|reveal|post)$/.test(myPrompt.kind) ? myPrompt : null;
  const modal = myPrompt && !inline ? myPrompt : null;
  const mine = Boolean(myPrompt) || starting;
  useTableTurn({ mine, online, name: 'Dune' });
  // Through somebody else's move buttons come where the board was: a tap meant for the board must not hit them.
  useEffect(() => holdTaps(), [mine]);
  const p = me != null ? playerAt(v, me) : null;

  const [openId, setOpenId] = useState(modal?.id ?? null);
  useEffect(() => {
    if (!modal) return;
    const timer = window.setTimeout(() => setOpenId(modal.id), lastMove(v) ? LANDING_MS : 0);
    return () => window.clearTimeout(timer);
  }, [modal?.id]);
  const question = modal && modal.id === openId ? modal : null;

  // ---- What is chosen on this screen ----
  const [uid, setUid] = useState<string | null>(null);
  const [focus, setFocus] = useState(0);
  const [tab, setTab] = useState<Tab>(stacked ? 'board' : 'market');
  const [zoom, setZoom] = useState(1);
  const [handOpen, setHandOpen] = useState(true);
  const [more, setMore] = useState(false);
  const [peek, setPeek] = useState(false);
  const [look, setLook] = useState<Inspect | null>(null);
  /** A card on the market that is being read. */
  const [offer, setOffer] = useState<string | null>(null);
  const [plot, setPlot] = useState<string | null>(null);
  const [asking, setAsking] = useState<Way | null>(null);
  const [hover, setHover] = useState<SpaceKey | null>(null);
  useEffect(() => { setUid(null); setFocus(0); setPlot(null); setAsking(null); setMore(false); setPeek(false); }, [v.step, me]);
  useEffect(() => { setPeek(false); }, [scene]);
  const reading = Boolean(look || plot || asking || rulesOpen || keysOpen);
  const busy = scene || !online && reading;
  useEffect(() => { onBusy(busy); }, [busy, onBusy]);

  const chosen = starting && uid ? p!.hand.find((c) => c.uid === uid) ?? null : null;
  const places = useMemo(() => (chosen ? placesFor(v, me!, chosen.uid) : []), [v, me, chosen]);
  const legal = useMemo(() => new Set(places), [places]);
  const focused = places.length && !touch ? places[focus % places.length]! : null;
  const posts = useMemo(() => new Set<PostId>(inline?.kind === 'post' ? inline.options.flatMap((o) => (o.post ? [o.post] : [])) : []), [inline]);
  const usable = useMemo(() => {
    const out = new Set<string>();
    if (starting) {
      for (const c of p!.hand) if (placesFor(v, me!, c.uid).length) out.add(c.uid);
      for (const c of p!.intrigues) if (!plotWays(v, me!, c.uid).reason) out.add(c.uid);
    }
    for (const o of myPrompt?.options ?? []) if (o.id.startsWith('plot:') && !o.disabled) out.add(o.id.slice(5));
    return out;
  }, [v, me, starting, myPrompt]);
  const canGo = starting && p!.hand.some((c) => usable.has(c.uid));
  const preview = useMemo(() => (starting ? revealPreview(v, me!) : null), [v, me, starting]);

  // On a phone the page shows where something has to be done, but only when it is this player's own turn.
  const place: Tab | null = inline?.kind === 'reveal' ? 'market' : stacked && (starting || inline) ? 'board' : null;
  useEffect(() => { if (place) setTab(place); }, [place, v.turn?.kind, uid !== null]);

  // ---- Moves ----
  const latest = useRef({ what: '', at: 0 });
  const go = (a: AnyAction) => {
    const what = JSON.stringify(a);
    if (what === latest.current.what && performance.now() - latest.current.at < TWICE_MS) return;
    latest.current = { what, at: performance.now() };
    setLook(null);
    setPlot(null);
    setAsking(null);
    setHover(null);
    // A frame that stays on the space would look like a place to go to.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    dispatch(a);
  };
  const choose = (id: string) => { if (me != null) go({ type: 'choose', seat: me, id }); };
  const onSpace = (id: SpaceKey) => {
    const ways = chosen ? waysTo(v, me!, chosen.uid, id) : [];
    // A finger cannot point at a space first, so there the window says what it costs and gives.
    if (!touch && ways.length === 1 && !ways[0]!.detail) return go(ways[0]!.action);
    setLook({ kind: 'space', id });
  };
  const onReveal = (w: Way) => (canGo ? setAsking(w) : go(w.action));
  const end = inline?.options.find((o) => o.id === 'end');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Open windows and the fight scene have keys of their own.
      if (isTypingInInput(e) || e.metaKey || e.ctrlKey || e.altKey || scene || covered || keysOpen || document.querySelector('dialog[open], .fc-root')) return;
      const k = e.key.toLowerCase();
      const done = () => { e.preventDefault(); e.stopPropagation(); };
      if (k === 'escape') { done(); return peek ? setPeek(false) : setUid(null); }
      if (k === 'p' && question) { done(); return setPeek(!peek); }
      if (k === '?') { done(); return onKeys(true); }
      if (k === 'g') { done(); return onRules(true); }
      if (k === 'l') { done(); return setTab(tab === 'log' ? (stacked ? 'board' : 'market') : 'log'); }
      if (k === 'm') { done(); return setTab('market'); }
      if (k === 'h') { done(); return setHandOpen(!handOpen); }
      if (k === '+' || k === '=') { done(); return setZoom(Math.min(MOST_ZOOM, zoom + 0.25)); }
      if (k === '-') { done(); return setZoom(Math.max(1, zoom - 0.25)); }
      if (k === '0') { done(); return setZoom(1); }
      const onButton = document.activeElement instanceof HTMLButtonElement;
      if (inline) {
        if (k === 'enter' && end && !end.disabled && !onButton) { done(); choose('end'); }
        return;
      }
      if (!starting) return;
      const card = /^[1-9]$/.test(k) ? p!.hand[Number(k) - 1] : undefined;
      if (card) { done(); setFocus(0); return setUid(uid === card.uid ? null : card.uid); }
      if (!places.length) return;
      const step = k === 'arrowright' || k === 'arrowdown' || k === 'tab' && !e.shiftKey ? 1 : k === 'arrowleft' || k === 'arrowup' || k === 'tab' ? places.length - 1 : 0;
      if (step) { done(); return setFocus((focus + step) % places.length); }
      if (k === 'enter' && focused) { done(); onSpace(focused); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  // The board keeps its middle when it grows, and its place while another tab is open.
  const scroller = useRef<HTMLDivElement>(null);
  const middle = useRef({ x: 0.5, y: 0 });
  const onScroll = ({ currentTarget: el }: React.UIEvent<HTMLElement>) => { middle.current = { x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth, y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight }; };
  useLayoutEffect(() => {
    const el = scroller.current;
    el?.scrollTo(middle.current.x * el.scrollWidth - el.clientWidth / 2, middle.current.y * el.scrollHeight - el.clientHeight / 2);
  }, [zoom, tab, stacked]);
  // Where somebody sends an Agent, everybody can look. A board that somebody has made larger only follows their own.
  const visited = v.turn?.space;
  const follow = Boolean(visited) && (zoom === 1 || v.turn!.seat === me);
  useEffect(() => {
    const el = scroller.current;
    const space = follow && el?.querySelector(`[data-space="${visited}"]`);
    if (!el || !space) return;
    const [view, at] = [el.getBoundingClientRect(), space.getBoundingClientRect()];
    if (at.top >= view.top && at.bottom <= view.bottom && at.left >= view.left && at.right <= view.right) return;
    el.scrollBy({
      left: at.left + at.width / 2 - view.left - view.width / 2, top: at.top + at.height / 2 - view.top - view.height / 2,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }, [visited, follow, inline?.id, tab]);

  // ---- What is going on ----
  const over = v.phase === 'over';
  const now = over ? 'The match is over.' : scene ? 'The fight is decided…' : mine ? yourMove(v, me!, { uid, touch }) : `${watching ? 'You are watching. ' : ''}${theirMove(v, me)}`;
  const news = over || scene ? [] : newsFor(v, me);
  // Three lines fit on a phone. If the first text needs two of them, there is one left for the news.
  const line = <TurnLine theme="industrial" className={`dsx-line ${now.length > (news.length > 1 ? 33 : 40) ? 'is-long' : ''}`} mine={mine} last={error ?? news}>{now}</TurnLine>;

  const conflict = v.conflict ? CONFLICTS[v.conflict]! : null;
  const fresh = !v.step;
  const [begun, setBegun] = useMatchMemory('bgh.dune.begun', v.seed, !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  const running = v.phase === 'turns' || v.phase === 'combat';
  const lastRound = isLastRound(v);
  const ending = lastRound || v.phase === 'endgame';
  const wasLast = useRef(0);
  if (lastRound) wasLast.current = v.round;
  const relief = running && !lastRound && wasLast.current === v.round;
  const momentId = useRef('');
  if (running) momentId.current = `${begun ? v.round : 'start'}${lastRound ? ' last' : relief ? ' on' : ''}`;
  const top = v.players.find((x) => x.vp >= 10);
  const starter = v.first === me ? 'You start.' : `${nameOf(v, v.first)} starts.`;
  const moment = (
    <Moment
      id={momentId.current} theme="industrial" hold={scene || covered || Boolean(look || plot || asking || question && !peek)}
      title={lastRound ? 'The last round!' : relief ? 'The match goes on' : `Round ${v.round}: ${conflict?.name ?? ''}`}
      text={lastRound ? `${top ? `${top.seat === me ? 'You have' : `${top.name} has`} ${top.vp} points.` : 'This is the last prize card.'} The match ends after this fight.`
        : relief ? 'Nobody has 10 points any more.' : `${starter} Everybody has five new cards.`}
    />
  );

  // ---- What this player can do ----
  const others = inline?.options.filter((o) => o !== end && !o.id.startsWith('buy:')) ?? [];
  /** There is still something to do before the turn ends. When the hand is revealed, that is buying cards. */
  const open = inline?.options.some((o) => !o.disabled && (inline.kind === 'reveal' ? o.id.startsWith('buy:') : o !== end && !o.id.startsWith('plot:')));
  const foldable = stacked && inline?.kind === 'reveal' && others.length > 1 && !end?.disabled;
  const actions = (starting || inline) && (
    <section className="dsx-actions" aria-label="What you can do">
      {chosen && stacked && (
        <div className="dsx-chosen">
          <button type="button" onClick={() => setLook({ kind: 'card', id: chosen.id })} aria-label={`Read ${CARDS[chosen.id]!.name}`}><img src={cardImg(chosen.id)} alt="" /><strong>{CARDS[chosen.id]!.name}</strong></button>
          <button type="button" className="dsx-btn" onClick={() => setUid(null)}>Another card</button>
        </div>
      )}
      {chosen && places.length > 0 && <Places s={v} ids={places} focus={focused} onSpace={onSpace} />}
      {starting && !chosen && (
        <div className="dsx-buttons">
          {revealWays(v, me!).map((w) => (
            <button key={w.label} type="button" className={`dsx-btn ${canGo ? '' : 'is-primary'}`} onClick={() => onReveal(w)}>
              <span>{w.label ? `Reveal ${w.label}` : canGo ? 'End my Agent turns: reveal' : 'Reveal my hand'}</span><small>{preview!.persuasion} persuasion, {plural(preview!.swords, 'sword')}</small>
            </button>
          ))}
        </div>
      )}
      {others.length > 0 && (!foldable || more) && (
        <>
          {inline?.kind === 'post' && inline.text && <p className="dsx-post-hint">{inline.text}</p>}
          <div className="dsx-others"><Choices compact options={others} onPick={choose} /></div>
        </>
      )}
      {end && (
        <div className="dsx-buttons">
          {foldable && <button type="button" className="dsx-btn dsx-more" aria-expanded={more} onClick={() => setMore(!more)}>{plural(others.length, 'more thing')} <ChevronDown size={18} aria-hidden="true" /></button>}
          <button type="button" className={`dsx-btn ${open ? '' : 'is-primary'}`} disabled={Boolean(end.disabled)} onClick={() => choose('end')}><span>End turn</span>{end.disabled && <small>{end.disabled}</small>}</button>
        </div>
      )}
    </section>
  );

  // ---- The parts of the table ----
  const zoomBy = (by: number) => setZoom(Math.max(1, Math.min(MOST_ZOOM, zoom + by * (touch ? 0.75 : 0.25))));
  const zoomButtons = (
    <span className="dsx-zoom">
      {zoom > 1 && <button type="button" aria-label="Make the board smaller" onClick={() => zoomBy(-1)}><ZoomOut size={18} /></button>}
      <button type="button" aria-label="Make the board larger" aria-disabled={zoom >= MOST_ZOOM} onClick={() => zoomBy(1)}><ZoomIn size={18} /></button>
    </span>
  );
  const lookAt = (i: Inspect) => { setOffer(null); setLook(i); };
  const spots = { legal, focus: focused, hold: scene, onSpace, onHover: (id: SpaceKey | null) => setHover(touch ? null : id) };
  const onBoard = { ...spots, posts, onPost: choose, onContract: (id: string) => lookAt({ kind: 'contract', id }), onConflict: () => lookAt({ kind: 'fight' }) };
  const ownBoards = v.mode === 'six' && ([0, 3] as const).map((seat) => (
    <div key={seat} className="dsx-shelf"><h3>{nameOf(v, seat)}<small>Only this Commander can go here</small></h3><PersonalBoard s={v} seat={seat} {...spots} /></div>
  ));
  const pointed = hover ? spaceFacts(v, hover) : null;
  const whyNot = hover && chosen && !legal.has(hover) ? canSend(v, me!, chosen.uid, hover).reason : null;
  const board = (
    <div className="dsx-board-frame">
      <div ref={scroller} className="dsx-board-scroll" onScroll={onScroll}>
        <div className="dsx-board-size" style={{ ['--zoom' as string]: zoom }}>
          {v.mode === 'six' ? <SixBoard s={v} {...onBoard} /> : <StdBoard s={v} {...onBoard} />}
          {stacked && ownBoards}
        </div>
      </div>
      {pointed && (
        <p className="dsx-pointed">
          <b>{pointed.name}</b> <em>{pointed.price || 'free'}</em> {pointed.text}{pointed.faction && ` 1 Influence with the ${pointed.faction}.`}{whyNot && <i> Not now: {whyNot}.</i>}
        </p>
      )}
    </div>
  );

  const hasContracts = v.mode === 'six' || v.choam;
  const contracts = <Contracts s={v} me={me} onLook={lookAt} />;
  const tabs: [Tab, string][] = stacked
    ? [['board', 'Board'], ['market', 'Market'], ['fight', 'Fight'], ...(hasContracts ? [['contracts', 'Contracts'] as [Tab, string]] : []), ...(v.mode === 'six' ? [['commanders', 'Commanders'] as [Tab, string]] : []), ['log', 'Log']]
    : [['market', 'Market'], ...(hasContracts ? [['contracts', 'Contracts'] as [Tab, string]] : []), ...(v.mode === 'six' ? [['commanders', 'Commanders'] as [Tab, string]] : []), ['log', 'Log']];
  const shown = tabs.some(([id]) => id === tab) ? tab : tabs[0]![0];
  const lit = !stacked && places.some((id) => onOwnBoard(v.mode, id));

  const tap = touch ? 'Tap' : 'Click';
  const tip = !free ? null
    : chosen ? null
    : canGo && tips.isNew('card') ? { id: 'card', title: 'Choose a card', text: 'The symbols on its left edge say where it can send an Agent. When you have chosen one, those spaces glow on the board.' }
    : starting && p!.intrigues.length && tips.isNew('intrigue') ? { id: 'intrigue', title: 'Your Intrigue card', text: `It is secret: nobody else sees it. ${tap} it to read it. A Plot card is for your own turn, a Combat card for the fight.` }
    : inline?.kind === 'reveal' && tips.isNew('buy') ? { id: 'buy', title: 'Buying cards', text: 'A card that you buy goes to your discard pile. You draw it in a later round. What is left of your persuasion is lost.' }
    : starting && p!.won.some((w) => !w.objective) && tips.isNew('pair') ? { id: 'pair', title: 'You have won a prize card', text: `Keep an eye on its picture: two cards with the same picture give 1 point. ${tap} your own name to see yours.` }
    : null;

  const tipBox = tip && <div className="dsx-tip tc-theme" data-theme="industrial"><CoachTip tips={tips} id={tip.id} title={tip.title}>{tip.text}</CoachTip></div>;
  const panel = (
    <section className="dsx-panel">
      <div className="dsx-tabs">
        <div role="tablist">
          {tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={shown === id} data-lit={id === 'commanders' && lit || undefined} onClick={() => setTab(id)}>{label}</button>)}
        </div>
        {stacked && shown === 'board' && zoomButtons}
      </div>
      <div className={`dsx-panel-body is-${shown}`} role="tabpanel">
        {shown === 'board' ? board : shown === 'contracts' ? contracts : shown === 'commanders' ? ownBoards : shown === 'log' ? <Log s={v} me={me} />
          : shown === 'fight' ? <FightInfo more s={v} me={me} onCard={() => conflict && lookAt({ kind: 'conflict', id: conflict.id })} />
          : <Market s={v} me={me} reveal={inline?.kind === 'reveal' ? inline : null} onBuy={choose} onLook={(id, of) => { setOffer(of); setLook({ kind: 'card', id }); }} />}
      </div>
      {!stacked && tipBox}
    </section>
  );

  const plotCard = plot ? p?.intrigues.find((c) => c.uid === plot) : undefined;
  const kinds = plotCard && INTRIGUES[plotCard.id]!;
  const plotOption = myPrompt?.options.find((o) => o.id === `plot:${plot}`);
  const plotNow = plotCard && starting ? plotWays(v, me!, plotCard.uid) : null;
  const plotActions = plotOption ? <button type="button" className="dsx-btn is-primary" disabled={Boolean(plotOption.disabled)} onClick={() => choose(plotOption.id)}>Play the card</button>
    : plotNow && !plotNow.reason ? plotNow.ways.map((w) => <button key={w.label} type="button" className="dsx-btn is-primary" onClick={() => go(w.action)}>{w.label}</button>)
    : <p className="dsx-note">{plotNow?.reason ?? (kinds?.plot ? 'You can play it in your own turn.' : kinds?.combat ? 'You can play it in the fight, when everybody has revealed.' : 'You can play it after the last round.')}</p>;

  const hand = p && !(inline?.kind === 'reveal' && !p.hand.length && !p.intrigues.length) && !(chosen && stacked) && (
    <section className="dsx-hand" aria-label="Your cards">
      {!stacked && (
        <div className="dsx-hand-head">
          <button type="button" onClick={() => setHandOpen(!handOpen)} aria-expanded={handOpen}>{handOpen ? 'Hide my hand' : `Show my hand (${p.hand.length})`}</button>
          <span>{p.deck.length} cards to draw · {p.discard.length} discarded · {plural(p.spies, 'Spy', 'Spies')} left</span>
        </div>
      )}
      {(handOpen || stacked) && (
        <Hand
          s={v} me={me!} usable={usable} choosing={starting} uid={uid} touch={touch} onLook={lookAt} onIntrigue={(c) => setPlot(c.uid)}
          onCard={(c) => { if (!starting) return lookAt({ kind: 'card', id: c.id }); setFocus(0); setUid(uid === c.uid ? null : c.uid); }}
        />
      )}
    </section>
  );

  /** The window of a space also sends the Agent. */
  const sendTo = (id: SpaceKey) => {
    if (!starting) return undefined;
    const cards = p!.hand.filter((c, i, all) => all.findIndex((x) => x.id === c.id) === i || c.uid === uid);
    const can = cards.map((c) => ({ c, ways: waysTo(v, me!, c.uid, id) })).filter((x) => x.ways.length);
    const own = can.filter((x) => x.c.uid === uid);
    const { price } = spaceFacts(v, id);
    const why = chosen ? !own.length && `${CARDS[chosen.id]!.name} cannot go here: ${small(canSend(v, me!, chosen.uid, id).reason ?? '')}.`
      : !can.length && `You cannot go here now. ${[...new Set(cards.map((c) => canSend(v, me!, c.uid, id).reason))].slice(0, 2).join('. ')}.`;
    return (
      <>
        {why && <p className="dsx-note">{why}</p>}
        {(own.length ? own : can).flatMap(({ c, ways }) => ways.map((w) => (
          <button key={`${c.uid} ${w.label}`} type="button" className="dsx-btn is-primary" onClick={() => go(w.action)}>
            <span>{w.label} with {CARDS[c.id]!.name}</span>{(price || w.detail) && <small>{[price && `You pay ${price}.`, w.detail].filter(Boolean).join(' ')}</small>}
          </button>
        )))}
      </>
    );
  };
  const buying = offer ? inline?.options.find((o) => o.id === `buy:${offer}`) : undefined;
  const lookActions = look?.kind === 'space' ? sendTo(look.id)
    : look?.kind === 'card' && buying ? <button type="button" className="dsx-btn is-primary" disabled={Boolean(buying.disabled)} onClick={() => choose(buying.id)}>{buying.disabled ?? `Buy it for ${CARDS[look.id]!.cost} persuasion`}</button>
    : undefined;

  const strengths = fightNow(v, me);
  const fightPair = Boolean(conflict && me != null && pairFor(v, me, conflict.id));
  const fightBox = conflict && (
    <button type="button" className="dsx-fight-box" onClick={() => lookAt({ kind: 'fight' })}>
      <img src={conflictImg(conflict.id)} alt="" />
      <span>
        <strong>The fight: {conflict.name}</strong>
        <em>{strengths || 'Nobody has sent troops yet'}</em>
        <small>1st prize: {prizes(v, conflict.id)[0]!.text}{fightPair ? '. The picture makes a pair for you: 1 point' : ''}</small>
      </span>
    </button>
  );
  const fightStrip = conflict && shown !== 'fight' && (
    <button type="button" className="dsx-fight-strip" onClick={() => setTab('fight')}>
      <Swords size={14} aria-hidden="true" />
      <strong>{conflict.name}</strong>
      <span>{strengths || 'No troops yet'}</span>
      {fightPair && <em className="dsx-pair-badge">+1 pair</em>}
    </button>
  );
  const seats = <Seats s={v} me={me} small={stacked} onPlayer={(seat) => lookAt({ kind: 'player', seat })} />;
  const swords = preview?.swords ?? 0;
  const windows = !covered && !scene;

  return (
    <div className={`dsx-table ${stacked ? 'is-stacked' : ''}`} data-six={v.mode === 'six' || undefined} data-now={inline?.kind}>
      <header className="dsx-bar">
        {!stacked && <strong className="dsx-brand">Dune: Uprising</strong>}
        <span className={ending ? 'is-last' : ''}>{over ? 'The end' : ending ? 'Last round' : `Round ${v.round}`}</span>
        {v.mode === 'six' && <span className="dsx-teams" aria-label="Points of the teams"><b style={{ color: colorOf('six', 0) }}>{teamPoints(v, 'muaddib')}</b> : <b style={{ color: colorOf('six', 3) }}>{teamPoints(v, 'shaddam')}</b></span>}
        {p && <span className="dsx-mine"><Res k="solari" n={p.solari} /><Res k="spice" n={p.spice} /><Res k="water" n={p.water} /></span>}
        {!stacked && zoomButtons}
        <span className="dsx-menu">{menu}</span>
      </header>
      {stacked ? <>{line}{seats}{fightStrip}{panel}{tipBox}{actions}{hand}</> : (
        <main className="dsx-main">
          <div className="dsx-left">{board}{roomBelow && fightBox}</div>
          <div className="dsx-side">{line}{actions}{!roomBelow && fightBox}{seats}{panel}{hand}</div>
        </main>
      )}
      {moment}

      {windows && question && !look && !rulesOpen && (peek ? <PeekBar title={question.title} onBack={() => setPeek(false)} />
        : <Question key={question.id} s={v} me={me!} q={question} touch={touch} onPick={choose} onPeek={() => setPeek(true)} />)}
      {windows && plotCard && <InspectWindow s={v} me={me} target={{ kind: 'intrigue', id: plotCard.id }} onInspect={lookAt} onClose={() => setPlot(null)} actions={plotActions} />}
      {windows && look && <InspectWindow key={JSON.stringify(look)} s={v} me={me} target={look} onInspect={lookAt} onClose={() => setLook(null)} actions={lookActions} />}
      {rulesOpen && <InspectWindow s={v} me={me} target={{ kind: 'rules' }} onInspect={lookAt} onClose={() => onRules(false)} />}
      {keysOpen && <HotkeysGuideModal title="Keys" shortcuts={HOTKEYS} onClose={() => onKeys(false)} />}
      {windows && asking && (
        <AskFirst title="Reveal your hand?" yes="Reveal now" no="Send an Agent first" theme="industrial" onNo={() => setAsking(null)} onYes={() => go(asking.action)}>
          You get {preview!.persuasion} persuasion to buy cards{swords > 0 && ` and ${plural(swords, 'sword')}${strengthOf(v, me!) > 0 ? ' for the fight' : ` (${swords === 1 ? 'it does' : 'they do'} not count, because you have no troops in the fight)`}`}. You still have {plural(agentsLeft(v, me!), 'Agent')} to send, and revealing ends that for this round.
        </AskFirst>
      )}
      {scene && (
        <FightScene
          key={fight} s={s} me={shared ? null : me} peek={peek} onPeek={() => setPeek(!peek)}
          onOff={onCutscenesOff} onClose={() => { setPeek(false); setSeenFight(fight); }}
        />
      )}
      {s.final && !scene && <Ending s={s} me={shared ? null : me} next={next} />}
    </div>
  );
};
