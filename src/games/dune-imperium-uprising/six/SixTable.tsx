import React, { useEffect, useMemo, useState } from 'react';
import { Info, ScrollText, Swords, ZoomIn, ZoomOut } from 'lucide-react';
import { HotkeysGuideModal, type HotkeySpec } from '../../../hub/CombatCutsceneShell';
import { isTypingInInput } from '../../../hub/useTabletopPreferences';
import { useIsPhonePortrait, useIsTouch } from '../../../hub/useViewport';
import { DIU_TOKEN_ASSETS } from '../assets';
import { SEAT_COLORS, cardImg, conflictImg, contractImg, intrigueImg, leaderImg } from './assets';
import { PersonalBoard, SixBoard } from './SixBoard';
import { CombatCutscene, Dialog, InspectDialog, OptionList, PromptDialog, TEAM_NAMES, type Inspect } from './SixDialogs';
import { CARDS, CONFLICTS, CONTRACTS, INTRIGUES, LEADERS, SPACES, SPACE_IDS, cardText } from './data';
import {
  SEATS, TOKEN_NAMES, alliesOf, checkSend, isCommander, marketFor, nameOf, revealPreview, startPlots, strengthOf, teamOf, waitingSeat,
} from './engine';
import type { PostId, PromptOption, Seat, SixAction, SixState, SpaceId } from './types';

export const SIX_HOTKEYS: HotkeySpec[] = [
  { keys: ['1–9'], label: 'Select a hand card, or pick an option in a choice' },
  { keys: ['←', '→', 'Tab'], label: 'Move between the spaces the selected card can use' },
  { keys: ['Enter'], label: 'Send an Agent to the marked space, or end your turn' },
  { keys: ['P'], label: 'Peek at the board during a choice or combat summary' },
  { keys: ['H'], label: 'Hide or show your hand' },
  { keys: ['M'], label: 'Open the Imperium Row' },
  { keys: ['L'], label: 'Open the log' },
  { keys: ['G'], label: 'Open the six-player rules' },
  { keys: ['+', '-', '0'], label: 'Zoom the board in, out or back to fit' },
  { keys: ['Esc'], label: 'Close a window or clear the selection' },
  { keys: ['?'], label: 'Show these keys' },
];

type Tab = 'board' | 'market' | 'contracts' | 'commanders' | 'log';
export interface SixTableProps {
  s: SixState;
  /** The seat whose hand is shown. Null for a spectator. */
  me: Seat | null;
  canAct: boolean;
  isAi: (seat: Seat) => boolean;
  dispatch: (a: SixAction) => void;
  error: string | null;
  toast: string | null;
  menu: React.ReactNode;
  cutscenes: boolean;
  onCutscenes: (on: boolean) => void;
  onCutsceneOpen: (open: boolean) => void;
  onTakeSeat?: (seat: Seat) => void;
  onNewGame: () => void;
  rulesOpen: boolean;
  setRulesOpen: (open: boolean) => void;
  keysOpen: boolean;
  setKeysOpen: (open: boolean) => void;
}

/** Short enough for the player strip. */
const SHORT: Record<string, string> = { muaddib: "Muad'Dib", shaddam: 'Shaddam', staban: 'Staban', amber: 'Amber', gurney: 'Gurney', margot: 'Margot', irulan: 'Irulan', feyd: 'Feyd', jessica: 'Jessica' };
const shortName = (s: SixState, seat: Seat) => { const p = s.players[seat]!; return p.name === LEADERS[p.leader].name ? SHORT[p.leader]! : p.name; };
const who = (s: SixState, seat: Seat | null, me: Seat | null) => (seat == null ? 'Table' : seat === me ? 'You' : nameOf(s, seat));

export const SixTable: React.FC<SixTableProps> = (props) => {
  const { s, me, canAct, isAi, dispatch, error, toast, menu, cutscenes, onCutscenes, onCutsceneOpen, onTakeSeat, onNewGame, rulesOpen, setRulesOpen, keysOpen, setKeysOpen } = props;
  const phone = useIsPhonePortrait();
  const touch = useIsTouch();
  const [uid, setUid] = useState<string | null>(null);
  const [focus, setFocus] = useState(0);
  const [tab, setTab] = useState<Tab>(phone ? 'board' : 'market');
  const [zoom, setZoom] = useState(1);
  const [handOpen, setHandOpen] = useState(true);
  const [peek, setPeek] = useState(false);
  const [inspect, setInspect] = useState<Inspect | null>(null);
  const [plotUid, setPlotUid] = useState<string | null>(null);
  const [sendTo, setSendTo] = useState<SpaceId | null>(null);
  const [seenCombat, setSeenCombat] = useState<string | null>(s.combat?.id ?? null);

  const p = me != null ? s.players[me]! : null;
  const q = s.prompt;
  const myPrompt = canAct && q && q.seat === me ? q : null;
  const starting = canAct && !q && s.phase === 'turns' && s.active === me;
  const inline = myPrompt && (myPrompt.kind === 'menu' || myPrompt.kind === 'reveal' || myPrompt.kind === 'post');
  const modal = myPrompt && !inline ? myPrompt : null;
  const wait = waitingSeat(s);
  const tap = touch ? 'Tap' : 'Click';

  const showCombat = cutscenes && s.combat && s.combat.id !== seenCombat ? s.combat : null;
  useEffect(() => { onCutsceneOpen(!!showCombat); }, [showCombat, onCutsceneOpen]);
  useEffect(() => { setPeek(false); }, [q?.id, s.combat?.id]);
  useEffect(() => { setUid(null); setSendTo(null); setFocus(0); setPlotUid(null); }, [s.turn?.seat, s.turn?.kind, me]);
  useEffect(() => { if (tab === 'board' && !phone) setTab('market'); }, [phone, tab]);
  // Buying happens in the market, so show it when your Reveal turn starts.
  useEffect(() => { if (myPrompt?.kind === 'reveal') setTab('market'); }, [myPrompt?.kind]);
  useEffect(() => { if (phone && myPrompt?.kind === 'post') setTab('board'); }, [phone, myPrompt?.kind]);

  const legal = useMemo<SpaceId[]>(() => (starting && uid && me != null ? SPACE_IDS.filter((x) => checkSend(s, me, uid, x).ok) : []), [s, starting, uid, me]);
  const legalSet = useMemo(() => new Set(legal), [legal]);
  const posts = useMemo(() => new Set<PostId>(myPrompt?.kind === 'post' ? myPrompt.options.flatMap((o) => (o.post ? [o.post] : [])) : []), [myPrompt]);
  const focusSpace = legal.length ? legal[focus % legal.length]! : null;
  const plots = useMemo(() => (starting && me != null ? startPlots(s, me) : []), [s, starting, me]);
  const preview = useMemo(() => (starting && me != null ? revealPreview(s, me) : null), [s, starting, me]);

  const choose = (id: string) => { if (me != null) dispatch({ type: 'choose', seat: me, id }); };
  const variants = (space: SpaceId): { a: SixAction; label: string; detail: string }[] => {
    if (me == null || !uid) return [];
    const c = checkSend(s, me, uid, space);
    if (!c.ok) return [];
    return c.tokens.flatMap((t) => (c.infiltrate.length ? c.infiltrate : [undefined]).map((recall) => ({
      a: { type: 'send' as const, seat: me, uid, space, token: t.token, ...(t.ally != null ? { ally: t.ally } : {}), ...(recall ? { recall } : {}) },
      label: t.ally != null ? `${t.token === 'sm' ? 'Swordmaster' : TOKEN_NAMES[t.token]}: activate ${nameOf(s, t.ally)}` : t.token === 'sm' ? 'Send your Swordmaster' : 'Send an Agent',
      detail: [t.token === 'sm' ? 'You can send the Swordmaster only once per game.' : '', recall ? `Recall your Spy to enter the occupied space.` : ''].filter(Boolean).join(' '),
    })));
  };
  const send = (space: SpaceId) => {
    const v = variants(space);
    if (!v.length) return setInspect({ kind: 'space', id: space });
    if (v.length === 1 && !v[0]!.detail) { setUid(null); return dispatch(v[0]!.a); }
    setSendTo(space);
  };
  const onSpace = (id: SpaceId) => (legalSet.has(id) ? send(id) : setInspect({ kind: 'space', id }));
  const endTurn = myPrompt?.options.find((o) => o.id === 'end' && !o.disabled);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.metaKey || e.ctrlKey || e.altKey || showCombat) return;
      const k = e.key.toLowerCase();
      const stop = () => { e.preventDefault(); e.stopPropagation(); };
      if (e.key === 'Escape') {
        stop();
        if (peek) setPeek(false);
        else if (keysOpen) setKeysOpen(false);
        else if (rulesOpen) setRulesOpen(false);
        else if (inspect) setInspect(null);
        else if (plotUid) setPlotUid(null);
        else if (sendTo) setSendTo(null);
        else setUid(null);
        return;
      }
      if (e.key === '?') { stop(); return setKeysOpen(!keysOpen); }
      if (k === 'g') { stop(); return setRulesOpen(!rulesOpen); }
      if (k === 'p' && modal) { stop(); return setPeek(!peek); }
      if (inspect || keysOpen || rulesOpen || plotUid) return;
      if (k === 'l') { stop(); return setTab(tab === 'log' ? (phone ? 'board' : 'market') : 'log'); }
      if (k === 'm') { stop(); return setTab('market'); }
      if (k === 'h') { stop(); return setHandOpen(!handOpen); }
      if (k === '+' || k === '=') { stop(); return setZoom(Math.min(3, zoom + 0.25)); }
      if (k === '-') { stop(); return setZoom(Math.max(1, zoom - 0.25)); }
      if (k === '0') { stop(); return setZoom(1); }
      const n = /^[1-9]$/.test(k) ? Number(k) : 0;
      if (sendTo) {
        const v = variants(sendTo)[n - 1];
        if (v) { stop(); setSendTo(null); dispatch(v.a); }
        return;
      }
      if (modal && !peek) {
        const o = n ? modal.options[n - 1] : undefined;
        if (o && !o.disabled) { stop(); choose(o.id); }
        return;
      }
      if (myPrompt) {
        if (e.key === 'Enter' && endTurn && !(document.activeElement instanceof HTMLButtonElement)) { stop(); choose('end'); }
        return;
      }
      if (!starting || !p) return;
      if (n && p.hand[n - 1]) { stop(); setUid(uid === p.hand[n - 1]!.uid ? null : p.hand[n - 1]!.uid); setFocus(0); return; }
      if (legal.length && (k === 'arrowright' || k === 'arrowdown' || k === 'tab')) { stop(); return setFocus((focus + (e.shiftKey ? legal.length - 1 : 1)) % legal.length); }
      if (legal.length && (k === 'arrowleft' || k === 'arrowup')) { stop(); return setFocus((focus + legal.length - 1) % legal.length); }
      if (e.key === 'Enter' && focusSpace && uid) { stop(); send(focusSpace); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  // ---- Pieces of the page ----
  const directive = s.phase === 'over' ? 'The game is over'
    : starting ? (uid ? (legal.length ? `${tap} a lit space for ${CARDS[p!.hand.find((c) => c.uid === uid)?.id ?? '']?.name ?? 'this card'}` : 'This card can’t send an Agent anywhere now')
      : p!.agents.length ? `Your turn: choose a card to send an Agent, or reveal` : 'You have no Agents left: take your Reveal turn')
    : myPrompt ? myPrompt.title
    : wait != null ? `${nameOf(s, wait)} ${isAi(wait) ? 'is playing' : 'is deciding'}…` : '';

  const actions = (
    <section className={`dsx-actions ${canAct ? 'is-mine' : ''}`} aria-label="Your options">
      <div className="dsx-directive"><i style={{ background: SEAT_COLORS[wait ?? 0] }} /><strong>{directive}</strong>{error && canAct && <em role="alert">{error}</em>}</div>
      {starting && (
        <>
          {s.turn?.ally != null && <p className="dsx-note">{nameOf(s, s.turn.ally)} is activated this turn.</p>}
          {uid && legal.length > 0 && <div className="dsx-chips">{legal.map((x) => <button key={x} type="button" className={x === focusSpace ? 'is-focus' : ''} onClick={() => send(x)}>{SPACES[x].name}</button>)}</div>}
          <div className="dsx-buttons">
            {(isCommander(me!) ? (s.turn?.ally != null ? [s.turn.ally] : alliesOf(me!)) : [null]).map((a) => (
              <button key={a ?? 'x'} type="button" className="diu-btn is-primary" onClick={() => dispatch({ type: 'reveal', seat: me!, ...(a != null ? { ally: a } : {}) })}>
                {a != null ? `Reveal for ${nameOf(s, a)}` : 'Reveal'} <small>{preview!.persuasion} persuasion, {preview!.swords} sword{preview!.swords === 1 ? '' : 's'}</small>
              </button>
            ))}
          </div>
        </>
      )}
      {inline && (
        <>
          {myPrompt.text && <p className="dsx-note">{myPrompt.text}</p>}
          <OptionList compact options={myPrompt.options.filter((o) => !o.id.startsWith('buy:'))} onPick={choose} onInspect={setInspect} />
        </>
      )}
      {modal && peek && <p className="dsx-note">You are peeking at the board.</p>}
      {s.final && <Result s={s} onNewGame={onNewGame} />}
      {me == null && s.phase !== 'over' && <p className="dsx-note">You are watching.</p>}
    </section>
  );

  const seats = (
    <section className="dsx-seats" aria-label="Players">
      {[0, 2, 4, 3, 5, 1].map((seat) => {
        const x = s.players[seat]!;
        return (
          <div key={seat} className={`dsx-seat ${wait === seat ? 'is-active' : ''} ${seat === me ? 'is-me' : ''} ${x.revealed ? 'is-done' : ''}`} style={{ ['--seat' as string]: SEAT_COLORS[seat] }}>
            <button type="button" onClick={() => setInspect({ kind: 'player', seat })} aria-label={`${x.name}, ${TEAM_NAMES[x.team]}, ${x.vp} Victory Points`}>
              <img className="dsx-face" src={leaderImg(x.leader, x.reverendMother)} alt="" />
              <span className="dsx-seat-top"><strong>{seat === me ? 'You' : shortName(s, seat)}</strong><b>{x.vp} VP</b></span>
              <span className="dsx-seat-res"><Res k="solari" n={x.solari} /><Res k="spice" n={x.spice} /><Res k="water" n={x.water} /></span>
              <span className="dsx-seat-sub">
                {seat === s.first ? '1st · ' : ''}{x.commander ? 'Commander' : `⚔ ${strengthOf(s, seat)}`}
                {' · '}{x.revealed ? 'revealed' : `${x.agents.length} Agent${x.agents.length === 1 ? '' : 's'}`}{x.intrigues.length ? ` · ${x.intrigues.length} Intrigue` : ''}
              </span>
            </button>
            {onTakeSeat && me == null && isAi(seat) && <button type="button" className="diu-btn is-compact" onClick={() => onTakeSeat(seat)}>Take seat</button>}
          </div>
        );
      })}
    </section>
  );

  const buy = (id: string): PromptOption | undefined => (myPrompt?.kind === 'reveal' ? myPrompt.options.find((o) => o.id === `buy:${id}`) : undefined);
  const viewer = me ?? 0;
  const offers = marketFor(s, viewer);
  const shelf = (title: string, list: { id: string; card: string; cost: number }[], note?: string) => (
    <div className="dsx-shelf"><h3>{title}{note && <small>{note}</small>}</h3>
      <div className="dsx-cards">{list.map((o) => {
        const b = buy(o.id);
        return (
          <div key={o.id} className={`dsx-card ${b && !b.disabled ? 'is-legal' : ''}`}>
            <button type="button" className="dsx-card-art" onClick={() => setInspect({ kind: 'card', id: o.card })} aria-label={`Read ${CARDS[o.card]!.name}`}><img src={cardImg(o.card)} alt={CARDS[o.card]!.name} loading="lazy" /></button>
            {b && <button type="button" className="dsx-buy" disabled={!!b.disabled} title={b.disabled} onClick={() => choose(b.id)}>Acquire · {o.cost}</button>}
          </div>
        );
      })}</div>
    </div>
  );
  const reserve = offers.filter((o) => o.where === 'Reserve');
  const aside = offers.filter((o) => o.where === 'Set aside');
  const market = (
    <>
      {shelf('Imperium Row', offers.filter((o) => o.where === 'Imperium Row'))}
      {aside.length > 0 && shelf('Set aside with Manipulate', aside)}
      {s.throne.length > 0 && shelf('Throne Row', s.throne.map((c) => ({ id: c.uid, card: c.id, cost: CARDS[c.id]!.cost })), teamOf(viewer) === 'shaddam' ? 'Only your team can acquire these' : "Only Shaddam's team can acquire these")}
      {shelf('Reserve', reserve, `${s.prepareTheWay} and ${s.spiceMustFlow} left`)}
    </>
  );
  const contractBtn = (id: string, key: string, done = false) => <button key={key} type="button" className={done ? 'is-done' : ''} onClick={() => setInspect({ kind: 'contract', id })}><img src={contractImg(id)} alt={CONTRACTS[id]!.name} /></button>;
  const contracts = (
    <>
      <div className="dsx-shelf"><h3>Face-up contracts<small>{s.contractDeck.length} left</small></h3><div className="dsx-contracts">{s.contracts.length ? s.contracts.map((c) => contractBtn(c.id, c.uid)) : <p>None left. Taking a contract gives 2 Solari.</p>}</div></div>
      {s.sardaukarContracts.length > 0 && <div className="dsx-shelf"><h3>Sardaukar contracts<small>Only Shaddam can take these</small></h3><div className="dsx-contracts">{s.sardaukarContracts.map((c) => contractBtn(c.id, c.uid))}</div></div>}
      {p && <div className="dsx-shelf"><h3>Your contracts<small>{p.completed.length} completed</small></h3><div className="dsx-contracts">{p.contracts.length + p.completed.length ? <>{p.contracts.map((c) => contractBtn(c.id, c.uid))}{p.completed.map((c) => contractBtn(c.id, c.uid, true))}</> : <p>You have none yet.</p>}</div></div>}
    </>
  );
  const commanders = ([0, 3] as const).map((seat) => <div key={seat} className="dsx-shelf"><h3>{nameOf(s, seat)}<small>Only this Commander can use these spaces</small></h3><PersonalBoard s={s} seat={seat} legal={legalSet} focus={focusSpace} onSpace={onSpace} /></div>);
  const logView = <ol className="dsx-log">{[...s.log].reverse().map((l) => <li key={l.id}><small>R{l.round}</small><b style={{ color: l.seat == null ? undefined : SEAT_COLORS[l.seat] }}>{who(s, l.seat, me)}</b> {l.text}</li>)}</ol>;

  const board = (
    <div className="dsx-board-frame">
      <div className="dsx-board-scroll"><div style={{ width: `${zoom * 100}%` }}>
        <SixBoard s={s} legal={legalSet} focus={focusSpace} posts={posts} onSpace={onSpace} onPost={choose} onConflict={() => s.conflict && setInspect({ kind: 'conflict', id: s.conflict })} onContract={(id) => setInspect({ kind: 'contract', id })} />
      </div></div>
      {toast && <div className="dsx-toast" role="status">{toast}</div>}
      <div className="dsx-zoom">
        <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom - (phone ? 0.75 : 0.25)))}><ZoomOut size={14} /></button>
        <button type="button" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom(Math.min(3, zoom + (phone ? 0.75 : 0.25)))}><ZoomIn size={14} /></button>
      </div>
    </div>
  );
  const tabs: [Tab, string][] = [...(phone ? [['board', 'Board'] as [Tab, string]] : []), ['market', 'Market'], ['contracts', 'Contracts'], ['commanders', 'Commanders'], ['log', 'Log']];
  const personalLegal = legal.some((x) => SPACES[x].owner);
  const panel = (
    <section className="dsx-panel">
      <div className="dsx-tabs" role="tablist">{tabs.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={`${tab === id ? 'is-active' : ''} ${id === 'commanders' && personalLegal ? 'is-lit' : ''}`} onClick={() => setTab(id)}>{id === 'log' ? <ScrollText size={13} /> : null}{label}</button>)}</div>
      <div className={`dsx-panel-body is-${tab}`}>{tab === 'board' && phone ? board : tab === 'contracts' ? contracts : tab === 'commanders' ? commanders : tab === 'log' ? logView : market}</div>
      {phone && toast && tab !== 'board' && <div className="dsx-toast" role="status">{toast}</div>}
    </section>
  );

  const plotInfo = plotUid ? p?.intrigues.find((c) => c.uid === plotUid) : null;
  const plotStart = plotUid ? plots.find((x) => x.card.uid === plotUid) : null;
  const plotMenu = plotUid ? myPrompt?.options.find((o) => o.id === `plot:${plotUid}`) : null;
  const hand = p && (
    <section className={`dsx-hand ${handOpen ? '' : 'is-tucked'}`} aria-label="Your hand">
      <div className="dsx-hand-head">
        <button type="button" onClick={() => setHandOpen(!handOpen)} aria-expanded={handOpen}>{handOpen ? 'Hide hand' : `Show hand (${p.hand.length})`}</button>
        <span>Deck {p.deck.length} · Discard {p.discard.length} · In play {p.play.length} · Spies {p.spies}</span>
      </div>
      {handOpen && (
        <div className="dsx-hand-row">
          {p.hand.map((c, i) => {
            const usable = starting && SPACE_IDS.some((x) => checkSend(s, me!, c.uid, x).ok);
            return (
              <div key={c.uid} className={`dsx-card ${uid === c.uid ? 'is-selected' : ''} ${usable ? 'is-legal' : ''}`}>
                <button type="button" className="dsx-card-art" aria-pressed={uid === c.uid} aria-label={`${CARDS[c.id]!.name}. ${cardText(c.id)}`} onClick={() => { if (starting) { setUid(uid === c.uid ? null : c.uid); setFocus(0); } else setInspect({ kind: 'card', id: c.id }); }}><img src={cardImg(c.id)} alt="" />{starting && i < 9 && !touch && <kbd>{i + 1}</kbd>}</button>
                <button type="button" className="dsx-i" aria-label={`Read ${CARDS[c.id]!.name}`} onClick={() => setInspect({ kind: 'card', id: c.id })}><Info size={13} /></button>
              </div>
            );
          })}
          {p.intrigues.map((c) => {
            const ok = plots.some((x) => x.card.uid === c.uid && !x.reason) || !!myPrompt?.options.some((o) => o.id === `plot:${c.uid}`);
            return <div key={c.uid} className={`dsx-card is-intrigue ${ok ? 'is-legal' : ''}`}><button type="button" className="dsx-card-art" aria-label={`Intrigue card: ${INTRIGUES[c.id]!.name}`} onClick={() => setPlotUid(c.uid)}><img src={intrigueImg(c.id)} alt="" /></button></div>;
          })}
          {!p.hand.length && !p.intrigues.length && <p className="dsx-note">Your hand is empty.</p>}
        </div>
      )}
    </section>
  );
  const conflict = s.conflict ? CONFLICTS[s.conflict]! : null;

  return (
    <div className={`dsx-table ${phone ? 'is-phone' : ''}`}>
      <header className="dsx-bar">
        <strong className="dsx-brand">Dune: Uprising</strong>
        <span>Round {s.round}/9</span>
        <span className="dsx-hide-s">{s.phase === 'combat' ? 'Combat' : s.phase === 'endgame' ? 'Endgame' : s.phase === 'over' ? 'Game over' : conflict?.name ?? ''}</span>
        <span className="dsx-teams"><b style={{ color: SEAT_COLORS[0] }}>{teamVp(s, 0)}</b> : <b style={{ color: SEAT_COLORS[3] }}>{teamVp(s, 3)}</b> VP</span>
        {p && <span className="dsx-mine"><Res k="solari" n={p.solari} /><Res k="spice" n={p.spice} /><Res k="water" n={p.water} /></span>}
        <span className="dsx-menu">{menu}</span>
      </header>
      {phone ? <>{seats}{panel}{actions}{hand}</> : (
        <main className="dsx-main">
          <div className="dsx-left">
            {board}
            {conflict && (
              <button type="button" className="dsx-under" onClick={() => setInspect({ kind: 'conflict', id: conflict.id })}>
                <img src={conflictImg(conflict.id)} alt="" />
                <span><strong><Swords size={13} /> {conflict.name}</strong><em>{SEATS.filter((x) => strengthOf(s, x) > 0).sort((a, b) => strengthOf(s, b) - strengthOf(s, a)).map((x) => `${nameOf(s, x)} ${strengthOf(s, x)}`).join(' · ') || 'Nobody has units here yet'}</em></span>
              </button>
            )}
          </div>
          <div className="dsx-side">{actions}{seats}{panel}{hand}</div>
        </main>
      )}

      {modal && !inspect && !showCombat && !rulesOpen && !keysOpen && <PromptDialog s={s} q={modal} peek={peek} onPeek={() => setPeek(!peek)} onPick={choose} onInspect={setInspect} />}
      {sendTo && (
        <Dialog title={`Send to ${SPACES[sendTo].name}`} onClose={() => setSendTo(null)}>
          <OptionList keys onInspect={setInspect} options={variants(sendTo).map((v, i) => ({ id: String(i), label: v.label, detail: v.detail }))} onPick={(i) => { const v = variants(sendTo)[Number(i)]!; setSendTo(null); setUid(null); dispatch(v.a); }} />
        </Dialog>
      )}
      {plotInfo && (
        <InspectDialog s={s} target={{ kind: 'intrigue', id: plotInfo.id }} onInspect={setInspect} onClose={() => setPlotUid(null)} actions={
          plotMenu ? <button type="button" className="diu-btn is-primary" onClick={() => { setPlotUid(null); choose(plotMenu.id); }}>Play card</button>
            : plotStart && !plotStart.reason ? plotStart.allies.map((a) => <button key={a ?? 'x'} type="button" className="diu-btn is-primary" onClick={() => { setPlotUid(null); dispatch({ type: 'intrigue', seat: me!, uid: plotInfo.uid, ...(a != null && s.turn?.ally == null ? { ally: a } : {}) }); }}>{a != null && s.turn?.ally == null ? `Play and activate ${nameOf(s, a)}` : 'Play card'}</button>)
              : <span className="dsx-note">{plotStart?.reason ?? (INTRIGUES[plotInfo.id]!.plot ? 'Play it during your own turn.' : INTRIGUES[plotInfo.id]!.combat ? 'Play it during combat.' : 'Play it at the end of the game.')}</span>
        } />
      )}
      {inspect && <InspectDialog s={s} target={inspect} onInspect={setInspect} onClose={() => setInspect(null)} actions={inspect.kind === 'space' && starting && me != null ? <SpaceCards s={s} me={me} space={inspect.id} onUse={(c) => { setInspect(null); setUid(c); const v = checkSend(s, me, c, inspect.id); if (v.tokens.length === 1 && !v.infiltrate.length && v.tokens[0]!.token !== 'sm') { setUid(null); dispatch({ type: 'send', seat: me, uid: c, space: inspect.id, token: v.tokens[0]!.token, ...(v.tokens[0]!.ally != null ? { ally: v.tokens[0]!.ally } : {}) }); } else setSendTo(inspect.id); }} /> : undefined} />}
      {rulesOpen && <InspectDialog s={s} target={{ kind: 'rules' }} onInspect={setInspect} onClose={() => setRulesOpen(false)} />}
      {keysOpen && <HotkeysGuideModal title="Keyboard" shortcuts={SIX_HOTKEYS} onClose={() => setKeysOpen(false)} />}
      {showCombat && <CombatCutscene s={s} r={showCombat} peek={peek} onPeek={() => setPeek(!peek)} onOff={() => onCutscenes(false)} onClose={() => setSeenCombat(showCombat.id)} />}
    </div>
  );
};

const teamVp = (s: SixState, seat: Seat) => s.players.filter((p) => p.team === teamOf(seat)).reduce((n, p) => n + p.vp, 0);
const Res: React.FC<{ k: 'solari' | 'spice' | 'water'; n: number }> = ({ k, n }) => <span className="dsx-res" title={k === 'solari' ? 'Solari' : k}><img src={DIU_TOKEN_ASSETS[k]} alt={k} />{n}</span>;

/** Hand cards that can go to an inspected space, or the reason they can't. */
const SpaceCards: React.FC<{ s: SixState; me: Seat; space: SpaceId; onUse: (uid: string) => void }> = ({ s, me, space, onUse }) => {
  const list = s.players[me]!.hand.map((c) => ({ c, r: checkSend(s, me, c.uid, space) }));
  const ok = list.filter((x) => x.r.ok);
  if (!ok.length) return <span className="dsx-note">You can’t send an Agent here now. {[...new Set(list.map((x) => x.r.reason))].slice(0, 2).join('. ')}</span>;
  return <>{ok.map((x) => <button key={x.c.uid} type="button" className="diu-btn is-primary" onClick={() => onUse(x.c.uid)}>Send with {CARDS[x.c.id]!.name}</button>)}</>;
};

const Result: React.FC<{ s: SixState; onNewGame: () => void }> = ({ s, onNewGame }) => {
  const f = s.final!;
  return (
    <div className="dsx-result">
      <h2>{f.winners.length === 2 ? 'The teams share the victory' : `${TEAM_NAMES[f.winners[0]!]} wins`}</h2>
      <p>Decided by {f.decidedBy}.</p>
      <table><thead><tr><th>Team</th><th>VP</th><th>Spice</th><th>Solari</th><th>Water</th><th>Garrison</th></tr></thead><tbody>
        {(['muaddib', 'shaddam'] as const).map((t) => <tr key={t}><th>{TEAM_NAMES[t]}</th><td>{f.teams[t].vp}</td><td>{f.teams[t].spice}</td><td>{f.teams[t].solari}</td><td>{f.teams[t].water}</td><td>{f.teams[t].garrison}</td></tr>)}
      </tbody></table>
      <p>{s.players.map((p) => `${LEADERS[p.leader].name} ${p.vp}`).join(' · ')}</p>
      <button type="button" className="diu-btn is-primary" onClick={onNewGame}>New game</button>
    </div>
  );
};
