import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Keyboard, ScrollText, Sparkles, UserPlus } from 'lucide-react';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { CombatCutsceneModal, HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { FinalCount } from '../../hub/finalCount';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { AwayNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../hub/tableCoach';
import { NextGame } from '../../hub/tableRoom';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone } from '../../hub/useViewport';
import { playComputer } from './ai';
import { FS_ASSETS } from './assets';
import { CAVE_DEFS, WINTER_IMAGES } from './data';
import { activePlayer, applyForestAction } from './engine';
import { Forest } from './ForestShuffleForest';
import { Clearing, Hand, Kinds, PlayBar, Players, Shown, WinterPill, handCount, type Showing } from './ForestShuffleParts';
import { ForestShufflePhone } from './ForestShufflePhone';
import { CardSheet, CaveSheet, LogSheet, RulesSheet, WinterSheet, type Look } from './ForestShuffleSheets';
import { FOREST_GUIDE } from './guide';
import { Points } from './pieces';
import { scoreForest } from './scoring';
import { bigNews, finalRows, newsFor, nowText, winterText } from './tell';
import type { ForestAction, ForestLogEntry, ForestPlayer, ForestShuffleState } from './types';
import { idOf, pileOf, usePlay } from './usePlay';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1–9', '0'], label: 'Look at a card in your hand, or mark it to pay' },
  { keys: ['D'], label: 'Draw a card from the deck' },
  { keys: ['Enter'], label: 'Plant what you have paid for, or use the marked cards' },
  { keys: ['Esc'], label: 'Close, or choose again' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['P'], label: 'Look at the board while a scene is on' },
  { keys: ['?'], label: 'This list' },
];

/** Each line stays long enough to be read. */
const SETUP_LINE_MS = 1300;
const SETUP_WAVES = [
  { id: 'clearing', label: 'The deck is shuffled, with three winter cards near its end', delayMs: 0 },
  { id: 'hand', label: 'Everybody gets 6 cards', delayMs: SETUP_LINE_MS },
];

/** Long enough to follow what was done, before a computer player goes on. A card that was played wants to be looked at. */
const DRAW_MS = 1700;
const PLAY_MS = 2800;
/** The computer players do not wait forever for somebody who leaves a scene open. */
const SCENE_MS = 9000;
const WINTER_MS = 7000;
/** A card that somebody has played stays large for this long. */
const SHOW_MS = 4000;
/** The second half of a double tap would do the same thing again. */
const TWICE_MS = 500;

/** Somebody has joined or left meanwhile, but the table still waits for the same thing. */
const sameMoment = (then: ForestShuffleState, now: ForestShuffleState): boolean => {
  const waitsFor = (s: ForestShuffleState) => JSON.stringify([s.phase, s.turn, s.again, s.drawsThisTurn, s.nextUid, s.pending, activePlayer(s).hand, activePlayer(s).isAi]);
  return waitsFor(then) === waitsFor(now);
};

const isMove = (entry: ForestLogEntry): boolean => entry.playerId !== 'system' && Boolean(entry.cards);

/** Keeps something that has just happened on the screen for a while. A page that has just been opened starts with the next one. */
function useForAWhile<T>(value: T | null, id: string | number): T | null {
  const [seen, setSeen] = useState(id);
  useEffect(() => {
    if (id === seen) return;
    const timer = window.setTimeout(() => setSeen(id), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [id, seen]);
  return id === seen ? null : value;
}

const NONE: readonly string[] = [];

/** The cards that came into this hand in the player's last turn. On a shared device, everybody finds their own again. */
function useFresh(me: ForestPlayer | null, log: readonly ForestLogEntry[]): readonly string[] {
  const owner = me?.id ?? '';
  const keys = pileOf(me?.hand ?? []).map((c) => c.key);
  const turn = [...log].reverse().find((entry) => entry.playerId === owner)?.turn ?? 0;
  const last = useRef<Record<string, { turn: number; keys: string[] }>>({});
  const [fresh, setFresh] = useState<Record<string, readonly string[]>>({});
  useEffect(() => {
    const before = last.current[owner] ?? { turn, keys };
    last.current[owner] = { turn, keys };
    const came = keys.filter((key) => !before.keys.includes(key));
    if (came.length > 0) setFresh((now) => ({ ...now, [owner]: [...(before.turn === turn ? (now[owner] ?? NONE).filter((key) => keys.includes(key)) : []), ...came] }));
  }, [owner, keys.join(' ')]);
  return fresh[owner] ?? NONE;
}

interface ForestShuffleTableProps {
  state: ForestShuffleState;
  lan: ReturnType<typeof useLanRoom<ForestShuffleState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const ForestShuffleTable: React.FC<ForestShuffleTableProps> = ({ state, lan, onNewGame, onBackHome, onSit }) => {
  const isPhone = useIsPhone();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('forest-shuffle');
  const [peeking, setPeeking] = useState(false);
  const tips = useFirstTimeTips('forest-shuffle');
  const { players, seed, log } = state;
  const playing = state.phase === 'playing';
  const active = activePlayer(state);

  // ---- Winter: a page that is loaded again does not show the old scenes ----
  const winter = [...log].reverse().find((entry) => entry.event === 'winter');
  const [seenWinter, setSeenWinter] = useMatchMemory('forest-shuffle.winter', seed, winter?.id ?? 0);
  const scene = winter && winter.id > seenWinter && cutscenesEnabled ? winter : null;
  const closeScene = () => {
    setPeeking(false);
    if (winter) setSeenWinter(winter.id);
  };

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const people = players.filter((p) => !p.isAi || p.standIn);
  const shared = !online && people.length > 1;
  const handOver = useHandOver(playing && !active.isAi && !scene ? active : null, shared, 'forest', seed);
  const meId = online ? lan.controlledPlayerId : shared ? handOver.holder : people[0]?.id ?? null;
  const me = players.find((p) => p.id === meId) ?? null;
  const mine = playing && active === me && !active.isAi;
  /** "You" is only clear on a device of one's own. */
  const youId = shared ? null : meId;
  const nameOf = (p: ForestPlayer) => (p.id === youId ? 'You' : p.name);
  useTableTurn({ mine, online, name: 'Forest Shuffle' });

  // ---- What is open ----
  const [look, setLook] = useState<Look | null>(null);
  const [open, setOpen] = useState<'rules' | 'log' | 'winter' | 'keys' | null>(null);
  const [caveOf, setCaveOf] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Somebody else's forest. A turn of one's own starts with one's own. */
  const watch = mine ? `turn ${state.turn}` : 'waiting';
  const [forestShown, setViewed] = useState({ watch, id: '' });
  const viewing = forestShown.watch === watch ? forestShown.id : '';
  const setViewing = (id: string) => setViewed({ watch, id });

  // ---- Moves ----
  const { mutateShared, runsComputers } = lan;
  const movedAt = useRef(0);
  const act = (...actions: ForestAction[]) => {
    if (performance.now() - movedAt.current < TWICE_MS) return;
    movedAt.current = performance.now();
    const run = (from: ForestShuffleState) => actions.reduce(applyForestAction, from);
    try {
      run(state);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That does not work now.');
      return;
    }
    setError(null);
    setViewing('');
    // The seat may be the computer's by the time this arrives, or it may still wait for exactly this.
    mutateShared((now) => {
      if (sameMoment(state, now)) return run(now);
      queueMicrotask(() => setError('The table changed before your move arrived. Please check the board and try again.'));
      return now;
    }, sameMoment);
  };
  const play = usePlay(state, me, mine, act);

  const fresh = useFresh(me, log);
  const nobodyMoved = log.every((entry) => entry.playerId === 'system');
  const setupAnim = useSetupChoreography({ matchKey: String(seed), waves: SETUP_WAVES, enabled: nobodyMoved, settleDurationMs: SETUP_LINE_MS });

  // ---- Computer players. One device moves them: the host’s, or another one while the host is gone. ----
  const computerMoves = playing && active.isAi && runsComputers && !setupAnim.isAnimating;
  const { turn: lastTurn = 0 } = log[log.length - 1] ?? {};
  const stepMs = scene ? SCENE_MS : log.slice(-6).some((entry) => entry.face && entry.turn === lastTurn) ? PLAY_MS : DRAW_MS;
  useEffect(() => {
    if (!computerMoves) return;
    // Chosen from the newest table: another device may have moved in the meantime.
    const timer = window.setTimeout(() => mutateShared((now) => (now.phase === 'playing' && activePlayer(now).isAi ? playComputer(now) : now), undefined, true), stepMs);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, stepMs, mutateShared]);

  // ---- What has just happened ----
  const move = [...log].reverse().find((entry) => isMove(entry) && entry.playerId !== meId);
  const theirs = useForAWhile(move ?? null, move?.id ?? 0);
  const mover = [...log].reverse().find((entry) => entry.playerId !== 'system')?.playerId;
  const mineNow = useForAWhile(fresh.length > 0 && (!shared || mover === meId) ? fresh : null, fresh.join(' '));
  const showing: Showing | null = theirs ? { title: theirs.playerName, cards: theirs.cards!, face: theirs.face }
    : mineNow ? { title: 'New in your hand', cards: mineNow.map(idOf), own: true } : null;

  const scores = new Map(scoreForest(state).map((s) => [s.playerId, s]));
  // Whoever only watches sees the forest where something has just come.
  const lastPlayed = [...log].reverse().find((entry) => entry.face)?.playerId;
  const viewed = (play.play && me) || (players.find((p) => p.id === viewing) ?? me ?? players.find((p) => p.id === lastPlayed) ?? active);
  /** The winner has been named here, so the rest of the table may say it as well. */
  const [counted, setCounted] = useMatchMemory('forest-shuffle.counted', seed, false);
  const [begun, setBegun] = useMatchMemory('forest-shuffle.begun', seed, !nobodyMoved);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  const big = bigNews(log, youId);
  const covered = Boolean((scene && !peeking) || look || open || caveOf || handOver.cover);
  const hold = Boolean((scene && !peeking) || setupAnim.isAnimating || handOver.cover);
  const momentId = big ? big.id : begun ? 'start' : 'setup';
  const momentTitle = big ? big.title : `${nameOf(players[0])} ${players[0].id === youId ? 'start' : 'starts'}!`;
  const momentText = big ? big.text : 'Grow the best forest before the third winter card comes up.';
  const momentHold = setupAnim.isAnimating || covered || !playing;
  const [seenMoment, setSeenMoment] = useState<string | number>(momentId);
  const momentOn = momentId !== seenMoment && !momentHold;
  const momentMs = 900 + readingMs(`${momentTitle} ${momentText}`);
  useEffect(() => {
    if (!momentOn) return;
    const timer = window.setTimeout(() => setSeenMoment(momentId), momentMs);
    return () => window.clearTimeout(timer);
  }, [momentOn, momentId, momentMs]);

  const countRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (playing || scene || counted) return;
    const root = countRef.current;
    if (!root) return;
    const check = () => {
      if (root.querySelector('[data-over], .fc-back')) setCounted(true);
    };
    check();
    const obs = new MutationObserver(check);
    obs.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-over'] });
    return () => obs.disconnect();
  }, [playing, scene, counted, setCounted]);

  // ---- Keyboard ----
  const onKey = (e: KeyboardEvent) => {
    if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey || scene || handOver.cover || document.querySelector('dialog[open]') || (!playing && !counted)) return;
    const key = e.key.toLowerCase();
    const card = /^\d$/.test(key) && me ? pileOf(me.hand)[(Number(key) + 9) % 10] : undefined;
    if (key === '?') setOpen(open === 'keys' ? null : 'keys');
    else if (key === 'escape') {
      if (open === 'keys') setOpen(null);
      else if (play.play || play.marked.length > 0) play.cancel();
      else setViewing('');
    } else if (open) return;
    else if (key === 'g') setOpen('rules');
    else if (key === 'l') setOpen('log');
    else if (key === 'd' && mine && play.whyNotTake === null) play.take();
    else if (card && play.marking?.zone === 'hand' && card.key !== play.play?.key) play.mark(card.key);
    else if (card) setLook({ zone: 'hand', key: card.key });
    else if (key === 'enter' && !(e.target instanceof Element && e.target.closest('button, a, summary'))) {
      if (play.play?.face === 'whole' && play.paid) play.placeAt();
      else if (play.marking && !play.play && play.marked.length > 0) play.useMarked();
    }
  };
  const latestKey = useRef(onKey);
  latestKey.current = onKey;
  useEffect(() => {
    const listen = (e: KeyboardEvent) => latestKey.current(e);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  // ---- The parts of the table ----
  const menu = (
    <GameMenu
      theme="forest" seed={seed} guide={FOREST_GUIDE} playing={playing} onRules={() => setOpen('rules')}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      actions={[
        ...(onSit && playing ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
        { id: 'log', label: 'What happened so far', icon: <ScrollText size={15} />, onClick: () => setOpen('log') },
        { id: 'rules', label: 'All the rules', icon: <BookOpen size={15} />, onClick: () => setOpen('rules') },
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        ...(isPhone ? [] : [{ id: 'keys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setOpen('keys') }]),
      ]}
      onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
    />
  );
  const problem = error ?? lan.error;
  const line = (
    <>
      <TurnLine theme="forest" className="fs-line" mine={mine} last={counted || play.play || play.step ? null : meId ? newsFor(log, meId, youId) : newsFor(log, null)[0]}>
        {nowText({ state, meId, mine, shared, counted, draft: play.draft })}
      </TurnLine>
      {problem && <p className="fs-problem" role="alert">{problem}</p>}
    </>
  );
  const tip = mine && !covered && !momentOn && (
    play.places ? tips.isNew('place') && (
      <CoachTip tips={tips} id="place" title="Which tree?">The number says how many points it brings there right now.</CoachTip>
    ) : play.play && !play.paid && tips.isNew('pay') ? (
      <CoachTip tips={tips} id="pay" title="Which cards do you give away?">Tap the ones you need least. They go to the clearing, and the others may take them.{play.bonusPossible ? ' The bright cards match its leaf for the bonus.' : ''}</CoachTip>
    ) : !play.play && !play.step && state.drawsThisTurn === 0 && tips.isNew('turn') ? (
      <CoachTip tips={tips} id="turn" title="Take cards, or play one">Tap a card to read what it does and what it costs. You pay with other cards from your hand.</CoachTip>
    ) : null
  );
  const tipBox = tip && <div className="tc-theme fs-tip" data-theme="forest">{tip}</div>;
  const shownBox = showing && !covered ? <Shown key={showing.cards.join()} {...showing} /> : null;
  const forest = (
    <Forest
      player={viewed} score={scores.get(viewed.id)!} board={`${seed}-${viewed.id}`} glideFrom={`seat-${viewed.id}`} play={play} mine={viewed === me} hold={hold}
      empty={viewed.id === youId ? 'Your forest is empty. Plant a tree first, or any card as a free sapling.' : `${viewed.name} has not planted anything yet.`}
      onOpen={(uid) => setLook({ zone: 'forest', playerId: viewed.id, uid })}
    />
  );
  const forestHead = (
    <header className="fs-forest-head">
      <h2>{viewed.id === youId ? 'Your forest' : `${viewed.name}’s forest`} <Points n={scores.get(viewed.id)!.total} /></h2>
      <button type="button" className="fs-cave" onClick={() => setCaveOf(viewed.id)}>
        <img src={(CAVE_DEFS.find((c) => c.id === viewed.caveId) ?? CAVE_DEFS[0]).image} alt="" /> Cave: {viewed.caveCards.length}
      </button>
      {me && viewed !== me && <button type="button" className="fs-btn" onClick={() => setViewing('')}>Back to your forest</button>}
      <Kinds score={scores.get(viewed.id)!} />
    </header>
  );
  const hand = me && <Hand state={state} me={me} play={play} fresh={fresh} hold={hold} numbered={!isPhone} onLook={setLook} />;
  const clearing = <Clearing state={state} play={play} hold={hold} onLook={setLook} />;
  const list = (onView: (id: string) => void, full: boolean) => (
    <Players state={state} scores={scores} meId={meId} nameOf={nameOf} viewedId={viewed.id} full={full} onView={onView} onLook={setLook} />
  );
  const winterPill = <WinterPill n={state.winterCount} onOpen={() => setOpen('winter')} />;
  const sceneWords = scene && winterText(scene.n ?? state.winterCount);
  const caveOwner = players.find((p) => p.id === caveOf);

  return (
    <div className="fs-root" style={{ backgroundImage: `linear-gradient(180deg, rgba(8, 18, 10, .35), rgba(8, 16, 10, .62)), url(${FS_ASSETS.tabletop})` }}>
      {isPhone ? (
        <ForestShufflePhone
          state={state} me={me} play={play} busy={covered || setupAnim.isAnimating} menu={menu} line={line} tip={tipBox} shown={shownBox} winter={winterPill}
          points={me && scores.get(me.id)!.total} hand={hand} clearing={clearing} forest={<>{forestHead}{forest}</>} players={(toForest) => list((id) => { setViewing(id); toForest(); }, true)}
        />
      ) : (
        <div className="fs-desk">
          <header className="fs-topbar">
            {winterPill}
            <div>{line}</div>
            <button type="button" className="fs-btn" onClick={() => setOpen('log')} aria-label="What happened"><ScrollText size={18} /> <span>What happened</span></button>
            {menu}
          </header>
          <main>
            <div className={setupAnim.waveClass('clearing')}>{clearing}</div>
            <section className="fs-forest">{forestHead}<div className="fs-scroll">{forest}</div></section>
          </main>
          <aside className="fs-rail">
            {list((id) => setViewing(id), false)}
            {tipBox}
            {shownBox}
          </aside>
          <footer className={`fs-dock ${setupAnim.waveClass('hand')}`}>
            {me ? <><header><b>{shared ? `${me.name}’s hand` : 'Your hand'}</b> <span>{handCount(me)}</span><PlayBar play={play} /></header>{hand}</> : <b className="fs-watching">{online ? 'You are watching' : ''}</b>}
          </footer>
        </div>
      )}

      <AwayNote
        lan={lan} seats={players} waitingFor={playing && active !== me ? active.id : null}
        onStandIn={(playerId, on) => mutateShared((now) => applyForestAction(now, { type: 'stand-in', playerId, on }), () => true, true)}
      />
      <SetupStageToast setup={setupAnim} />
      <Moment id={momentId} theme="forest" hold={momentHold} title={momentTitle} text={momentText} />

      {look && <CardSheet look={look} state={state} me={me} play={play} onLook={setLook} />}
      {open === 'rules' && <RulesSheet onClose={() => setOpen(null)} />}
      {open === 'log' && <LogSheet state={state} youId={youId} onLook={setLook} onClose={() => setOpen(null)} />}
      {open === 'winter' && <WinterSheet state={state} onClose={() => setOpen(null)} />}
      {open === 'keys' && <HotkeysGuideModal title="Keys" shortcuts={HOTKEYS} onClose={() => setOpen(null)} />}
      {caveOwner && <CaveSheet player={caveOwner} mine={caveOwner.id === youId} points={scores.get(caveOwner.id)!.kinds.cave} onClose={() => setCaveOf(null)} />}
      {handOver.cover}

      {scene && sceneWords && (
        <CombatCutsceneModal
          kicker="Winter is coming" title={sceneWords.title} subtitle={sceneWords.text} accentColor="#7dd3fc" autoCloseMs={WINTER_MS}
          peekBoard={peeking} onTogglePeek={() => setPeeking((on) => !on)} onClose={closeScene}
          onDisableCutscenes={() => { setCutscenesEnabled(false); closeScene(); }}
        >
          <div className="fs-winter">
            {WINTER_IMAGES.map((image, i) => <img key={image} src={i < (scene.n ?? 0) ? image : FS_ASSETS.cardBack} alt="" data-off={i >= (scene.n ?? 0) || undefined} data-now={i + 1 === scene.n || undefined} />)}
          </div>
        </CombatCutsceneModal>
      )}
      {!playing && !scene && (
        <div ref={countRef} className="fs-count">
          <FinalCount
            match={seed} players={players.map((p) => ({ id: p.id, name: p.name, color: p.color }))} rows={finalRows(state)} winners={state.winners} meId={youId} theme="forest"
            next={<NextGame lan={lan} seats={players} onLocal={onNewGame} theme="forest" />}
          />
        </div>
      )}
    </div>
  );
};
