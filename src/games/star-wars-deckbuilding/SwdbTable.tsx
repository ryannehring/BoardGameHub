import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Film, Keyboard, Library, Play as PlayIcon, ScrollText, Trophy, Undo2, UserPlus } from 'lucide-react';
import { HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory } from '../../hub/partyCoach';
import { AskFirst, AwayNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../hub/tableCoach';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography, type SetupWave } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone, useIsTouch } from '../../hub/useViewport';
import { numberWord } from '../../hub/words';
import { computerStep } from './ai';
import { FactionEmblem, ForceMeter, SignsKey, type CardAction } from './Cards';
import { baseImageUrl, cardImageUrl, getBaseDef, getCardDef } from './data';
import { cardsWord, endTurn, getOpponent, getPlayer, hasForce, hasMaxForce, isSimpleAutoPlayCard, playAllSimpleCards, playCard, setStandIn } from './engine';
import { settingsFactions } from './factions';
import { swdbGuide } from './guide';
import { SwdbHelp, type Help, type RulesPage } from './SwdbHelp';
import { SwdbQuestion } from './SwdbQuestion';
import { SwdbResult } from './SwdbResult';
import { SwdbScene } from './SwdbScene';
import { LogSheet, PileSheet } from './SwdbSheets';
import { EnemyZone, GalaxyZone, OwnZone, useTrail, type PileKind } from './SwdbZones';
import { SWDB_CUTOUT_ASSETS } from './swdbCutoutAssets';
import { leftToDo, newsFor, nowLine, onTurnIn, personIn, tell, type Reader } from './tell';
import type { Faction, StarWarsDeckState } from './types';
import { usePlay, type Act, type Readable } from './usePlay';
import { useStory } from './useStory';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '9'], label: 'Play that card from your hand' },
  { keys: ['A'], label: 'Play all cards that give no choice' },
  { keys: ['E'], label: 'End your turn' },
  { keys: ['H'], label: 'Hide or show your hand' },
  { keys: ['P'], label: 'Look at the table while a scene or a question is open' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['G'], label: 'All the rules, bases and cards' },
  { keys: ['C'], label: 'Attack scenes on or off' },
  { keys: ['Esc'], label: 'Close, or choose the attackers again' },
  { keys: ['?'], label: 'This list' },
];

/** The computer waits until its last step has been read, but the match does not stand still while somebody on this device looks at something else. */
const COMPUTER_MIN_MS = 1400;
const COMPUTER_MAX_MS = 2200;
const COMPUTER_ANYWAY_MS = 15000;
/** Without a scene the last blow is only seen on the table. */
const LAST_MOVE_MS = 2000;

/** Whoever has to decide now. A question can go to the side that is not on turn. */
const askedIn = (state: StarWarsDeckState): Faction => state.prompt?.faction ?? state.activeFaction;

interface SwdbTableProps {
  state: StarWarsDeckState;
  lan: ReturnType<typeof useLanRoom<StarWarsDeckState>>;
  /** Two people share this device, and do not want to show each other their cards. */
  handOver: boolean;
  /** Without a room: the same two once more. */
  onAgain: () => void;
  onNewGame: () => void;
  /** Somebody who watches wants to play after all. */
  onTakeSeat?: () => void;
  onBackHome: () => void;
}

/** A running match. */
export const SwdbTable: React.FC<SwdbTableProps> = ({ state, lan, handOver, onAgain, onNewGame, onTakeSeat, onBackHome }) => {
  const isPhone = useIsPhone();
  const isTouch = useIsTouch();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('star-wars-deckbuilding');
  const { mutateShared, runsComputers } = lan;
  const { players, seed, settings } = state;
  const online = Boolean(lan.roomId);
  const over = state.winner !== null;
  const asked = askedIn(state);

  // ---- Who is at this device ----
  const people = players.filter((p) => !p.isAI || p.standIn);
  const shared = !online && people.length === 2;
  const secret = shared && handOver;
  const own = online ? (lan.controlledPlayerId as Faction | null) : shared ? null : people[0]?.faction ?? 'rebel';
  /** "You" is only clear on a device of one's own. */
  const reader: Reader = own;

  const story = useStory(state, { scenes: cutscenesEnabled, mine: own, silent: shared });
  const told = story.fightsLeft === 0;
  const { holder, cover } = useHandOver(secret && told && !over ? { id: asked, name: getPlayer(state, asked).name } : null, secret, 'galactic', String(seed));
  const seat = !shared ? own : secret ? (holder as Faction | null) : asked;
  const near: Faction = seat ?? (shared ? asked : 'rebel');

  /** What may be shown now: the table does not give a scene away before it has been seen. */
  const toldState = useRef(state);
  if (told || toldState.current.seed !== seed) toldState.current = state;
  const view = toldState.current;

  // ---- What lies over the table ----
  const [help, setHelp] = useState<Help | null>(null);
  const [pile, setPile] = useState<PileKind | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  const [peeking, setPeeking] = useState(false);
  const [looking, setLooking] = useState(false);
  const [tucked, setTucked] = useState(false);
  const covered = Boolean(help || pile || logOpen || hotkeysOpen || ending || cover);

  // ---- The table is laid out in front of everybody ----
  const names = { empire: getPlayer(state, 'empire').name, rebel: getPlayer(state, 'rebel').name };
  const waves = useMemo<SetupWave[]>(() => {
    const [a, b] = players.map((p) => (p.activeBase ? getBaseDef(p.activeBase.defId).name : ''));
    return [
      { id: 'board', label: 'The table is laid out', delayMs: 0 },
      { id: 'bases', label: `The first bases: ${a} and ${b}`, delayMs: 260 },
      { id: 'tracks', label: `The Force starts with ${state.forceTrack > 0 ? names.rebel : names.empire}`, delayMs: 680 },
      { id: 'galaxy', label: 'Six cards come into the galaxy row', delayMs: 1060 },
      { id: 'hand', label: 'Both of you draw five cards', delayMs: 1680 },
    ];
  }, [seed]);
  const fresh = state.turn === 1 && state.recentEvents.length === 0 && !over;
  const setup = useSetupChoreography({ matchKey: String(seed), waves, enabled: fresh, settleDurationMs: 620 });
  const hold = setup.isAnimating || !told;

  // ---- Moves ----
  const [past, setPast] = useState<readonly StarWarsDeckState[]>([]);
  const act: Act = (move, undo = true) => {
    if (online) {
      mutateShared(
        // The turn may be over by the time this arrives: then it must not move for the other side.
        (now) => (askedIn(now) === seat && !getPlayer(now, askedIn(now)).isAI ? move(now) : now),
        (then, now) => now.turn === then.turn && now.prompt?.type === then.prompt?.type && askedIn(now) === askedIn(then),
      );
      return;
    }
    let next: StarWarsDeckState;
    try {
      next = move(state);
    } catch {
      return;
    }
    if (next === state) return;
    setPast(undo && next.canUndo && next.activeFaction === state.activeFaction ? [...past, state].slice(-16) : []);
    mutateShared(() => next);
  };
  const play = usePlay(view, { seat, near, canAct: told && !setup.isAnimating, act });
  const left = useMemo(() => leftToDo(view), [view]);
  useTableTurn({ mine: !over && seat !== null && asked === seat && !getPlayer(state, asked).isAI, online, name: 'Star Wars' });

  const finishTurn = () => {
    setEnding(false);
    act(endTurn, false);
  };
  /** Only for what would be lost: cards that were not played, and attack that can still hit something. */
  const wasted = left.toPlay > 0 || left.attacks;
  const tryEndTurn = () => (wasted ? setEnding(true) : finishTurn());

  // ---- The computer. One device moves it: the host’s, or another one while the host is gone. ----
  const computerMoves = !over && getPlayer(state, asked).isAI && runsComputers && !setup.isAnimating && (online || (told && !covered));
  const lastWords = state.log[0]?.text.length ?? 0;
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      setPast([]);
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (now.winner === null && getPlayer(now, askedIn(now)).isAI ? computerStep(now) : now), undefined, true);
    }, told ? Math.min(COMPUTER_MAX_MS, Math.max(COMPUTER_MIN_MS, 1100 + 20 * lastWords)) : COMPUTER_ANYWAY_MS);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, told, lastWords, mutateShared]);

  // ---- The end ----
  const [resultDue, setResultDue] = useState(over);
  useEffect(() => {
    if (!over || !told) return setResultDue(false);
    const timer = window.setTimeout(() => setResultDue(true), cutscenesEnabled ? 400 : LAST_MOVE_MS);
    return () => window.clearTimeout(timer);
  }, [over, told, seed]);
  // Whoever opens or reloads a finished match gets the result at once.
  const [cameLate] = useState(over);
  const showResult = over && told && !looking && (resultDue || cameLate);

  // ---- Keyboard ----
  const openRules = (page: RulesPage = 'turn') => setHelp({ page });
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Windows and scenes have their own keys.
      if (hotkeysOpen || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const key = e.key.toLowerCase();
      if (setup.isAnimating && (key === 'escape' || key === ' ')) {
        e.preventDefault();
        return setup.skip();
      }
      if (key === 'escape') return play.clearPicked();
      if (key === '?') return setHotkeysOpen(true);
      if (key === 'g') return openRules();
      if (key === 'l') return setLogOpen(true);
      if (key === 'c') return toggleCutscenes();
      if (key === 'h' && seat !== null) return setTucked(!tucked);
      if (play.wait !== null || seat === null) return;
      const { hand } = getPlayer(view, seat);
      if (key === 'e') return tryEndTurn();
      if (key === 'a' && hand.some((c) => isSimpleAutoPlayCard(getCardDef(c.defId)))) return act(playAllSimpleCards);
      const card = hand[Number(key) - 1];
      if (card) act((now) => playCard(now, card.uid));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---- The big moments ----
  const [begun, setBegun] = useMatchMemory('bgh.star-wars-deckbuilding.begun', String(seed), !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun, setBegun]);
  const first = onTurnIn(state, 1);
  const lastBase = players.filter((p) => p.destroyedBaseIds.length === settings.basesToWin - 1);

  // ---- Words ----
  const watching = online && own === null;
  const turnOf = shared && seat && !over ? `${getPlayer(view, seat).name}, it is your turn: ` : 'Your turn: ';
  const now = `${watching ? 'You are watching. ' : ''}${!over && own && getPlayer(state, own).standIn ? 'The computer plays for you.' : nowLine(view, seat, { count: play.picked.length, attack: play.attack }).replace(/^Your turn: /, turnOf)}`.replace('watching. It is', 'watching');
  const heard = lan.error ?? newsFor(view, reader);
  const done = play.wait === null && left.toPlay === 0 && !left.buys && !left.attacks && left.abilities.length === 0;

  // ---- The first time something comes up ----
  const tips = useFirstTimeTips('star-wars-deckbuilding');
  const calm = play.wait === null && !covered && seat !== null && !players.some((p) => p.standIn);
  const guards = getOpponent(view, near).capitalShips.length > 0;
  const TIPS: { id: string; when: boolean; title: string; text: React.ReactNode }[] = [
    { id: 'signs', when: left.toPlay > 0, title: 'What a card gives you', text: <><SignsKey compact />The signs on its left edge say it. Tap a card to play it, or the magnifier to read it.</> },
    { id: 'guard', when: guards && left.attack > 0 && left.toPlay === 0, title: 'A big ship is in the way', text: 'Big ships stay on the table. Destroy it first to hit the base again.' },
    { id: 'attack', when: !guards && left.attacks && left.toPlay === 0, title: 'What do you attack?', text: 'Hit the enemy base, or a row card with a red “Attack” button for its reward.' },
    { id: 'buy', when: left.buys && left.toPlay === 0, title: 'Buy cards for later', text: 'Cards you buy go to your discard pile. When your deck runs out, it shuffles back in.' },
    { id: 'force', when: seat !== null && state.turn > 2 && hasForce(view, seat) && !hasMaxForce(view, seat), title: 'The Force is with you', text: 'Its marker stands on your side. Your cards that say “If the Force is with you” do more now.' },
    { id: 'full', when: seat !== null && state.turn > 2 && hasMaxForce(view, seat), title: 'The Force is all the way with you', text: 'As long as it stays there, you get 1 extra resource at the start of each of your turns.' },
  ];
  const due = calm ? TIPS.find((t) => t.when && tips.isNew(t.id)) : undefined;
  // One tip at a time: after "Got it" the next one waits for a move.
  const lastTip = useRef({ id: '', at: -1 });
  const tip = due && due.id !== lastTip.current.id && lastTip.current.at === view.nextLogId ? undefined : due;
  if (tip) lastTip.current = { id: tip.id, at: view.nextLogId };

  const sides = settingsFactions(settings);
  const destroyed = (seatOf: Faction) => getOpponent(view, seatOf).destroyedBaseIds.length;
  const forceHolder = view.forceTrack === 0 ? null : `with ${personIn(view, view.forceTrack > 0 ? 'rebel' : 'empire', reader).low}`;
  const read = (what: Readable, actions?: readonly CardAction[]) => setHelp({ what, actions });
  const zone = { state: view, near, seat, reader, play, act, setup, trail: useTrail(view), board: `${seed} ${near}`, hold, onRead: (what: Readable) => read(what), onPile: setPile };

  /** The newest card that somebody else has moved, as a picture beside the line on a phone. */
  const lastEvent = view.recentEvents[view.recentEvents.length - 1];
  const theirs = isPhone && !shared && !play.mine && lastEvent && lastEvent.faction !== own ? lastEvent : null;
  const theirCard: Readable | null = theirs?.cardDefId ? { kind: 'card', def: getCardDef(theirs.cardDefId) } : theirs?.baseDefId ? { kind: 'base', def: getBaseDef(theirs.baseDefId) } : null;
  const news = isPhone ? undefined : story.news[story.news.length - 1];

  return (
    <div className="app-shell sw-table-shell" data-side={sides[near]} style={{ '--sw-tabletop-bg': `url(${SWDB_CUTOUT_ASSETS.tabletopBg})` } as React.CSSProperties}>
      <SetupStageToast setup={setup} />
      <header className="top-bar sw-flow-bar">
        <div className="sw-flow-left">
          <span className="sw-brand-title">Star Wars</span>
          <span className="turn-badge sw-turn-pill">Turn {view.turn}</span>
        </div>
        <div className={`sw-flow-center ${setup.waveClass('tracks', 'slide')}`}>
          <ForceMeter forceTrack={view.forceTrack} leftId={sides.empire} rightId={sides.rebel} holder={forceHolder} hold={hold} onExplain={() => openRules('force')} />
          <button
            type="button" className="sw-score-pips-bar" onClick={() => openRules('turn')} title={`Destroy ${settings.basesToWin} bases to win`}
            aria-label={`Bases destroyed: ${names.empire} ${destroyed('empire')}, ${names.rebel} ${destroyed('rebel')}, of ${settings.basesToWin}`}
          >
            <span className="sw-score-word">Bases destroyed</span>
            {(['empire', 'rebel'] as const).map((id) => (
              <span key={id} className={`sw-score-side is-${id}`}>
                <FactionEmblem affiliation={sides[id]} size={15} />
                <strong>{destroyed(id)}/{settings.basesToWin}</strong>
              </span>
            ))}
          </button>
        </div>
        <div className="sw-flow-right">
          {looking && <button type="button" className="fc-back sw-result-btn" onClick={() => setLooking(false)}><Trophy size={17} aria-hidden="true" /> Result</button>}
          <button type="button" className="sw-log-toggle-btn" onClick={() => setLogOpen(true)}><ScrollText size={15} aria-hidden="true" /> <span className="sw-log-toggle-label">What happened</span></button>
          <GameMenu
            theme="galactic" seed={seed} guide={swdbGuide(settings)} onRules={() => openRules()} playing={!over}
            lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
            infoItems={[{ id: 'goal', icon: <Trophy size={14} />, label: `${numberWord(settings.basesToWin)} bases win` }]}
            actions={[
              ...(onTakeSeat ? [{ id: 'seat', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onTakeSeat }] : []),
              { id: 'log', label: 'What happened so far', icon: <ScrollText size={15} />, onClick: () => setLogOpen(true) },
              ...(online ? [] : [{
                id: 'undo', label: 'Take the last step back', icon: <Undo2 size={15} />, disabled: past.length === 0 || play.wait !== null,
                onClick: () => { const before = past[past.length - 1]!; setPast(past.slice(0, -1)); mutateShared(() => before); },
              }]),
              { id: 'bases', label: 'All bases', icon: <BookOpen size={15} />, onClick: () => openRules('bases') },
              { id: 'cards', label: 'All cards', icon: <Library size={15} />, onClick: () => openRules('cards') },
              { id: 'cutscenes', label: 'Attack scenes', icon: <Film size={15} />, badge: cutscenesEnabled ? 'ON' : 'OFF', keepOpen: true, onClick: toggleCutscenes },
              ...(isTouch ? [] : [{ id: 'hotkeys', label: 'Keys', icon: <Keyboard size={15} />, badge: '?', onClick: () => setHotkeysOpen(true) }]),
            ]}
            onNewGame={onNewGame} onBackHome={onBackHome}
          />
        </div>
      </header>

      <div className="sw-action-ribbon">
        {theirCard && theirs && (
          <button type="button" className="sw-last-card" data-wide={theirCard.kind === 'base' || theirCard.def.type === 'capital-ship' || undefined} onClick={() => read(theirCard, [])} aria-label={`Read ${theirCard.def.name}`}>
            <img key={theirs.id} src={theirCard.kind === 'base' ? baseImageUrl(theirCard.def.id) : cardImageUrl(theirCard.def.id)} alt="" />
          </button>
        )}
        <TurnLine theme="galactic" className="sw-line" mine={seat !== null && askedIn(view) === seat && !over && !getPlayer(view, seat).isAI} last={heard}>{now}</TurnLine>
        {seat !== null && (
          <div className="sw-ribbon-right">
            <button type="button" className="btn btn-accent btn-sm sw-ribbon-play-btn" disabled={play.wait !== null || !getPlayer(view, near).hand.some((c) => isSimpleAutoPlayCard(getCardDef(c.defId)))} title={play.wait ?? undefined} onClick={() => act(playAllSimpleCards)}><PlayIcon size={13} aria-hidden="true" /> Play all <kbd className="sw-kbd">A</kbd></button>
            <button type="button" className={`btn btn-primary btn-sm sw-ribbon-end-btn ${done ? 'is-ready-pulse' : ''}`} disabled={play.wait !== null} title={play.wait ?? undefined} onClick={tryEndTurn}>End turn <kbd className="sw-kbd">E</kbd></button>
          </div>
        )}
      </div>

      <AwayNote
        lan={lan} seats={players.map((p) => ({ id: p.faction, name: p.name, standIn: p.standIn }))} waitingFor={over ? null : asked}
        onStandIn={(id, on) => mutateShared((now) => setStandIn(now, id as Faction, on), () => true, true)}
      />

      <div className="sw-arena-shell">
        <main className="sw-board-column">
          <EnemyZone {...zone} />
          <GalaxyZone {...zone} />
          <OwnZone {...zone} tucked={tucked} onTuck={() => setTucked(!tucked)} onEndTurn={tryEndTurn} done={done} isTouch={isTouch} />
        </main>
        {tip && <div className="sw-tip tc-theme" data-theme="galactic" data-tip={tip.id}><CoachTip key={tip.id} tips={tips} id={tip.id} title={tip.title}>{tip.text}</CoachTip></div>}
      </div>

      {news && !covered && (
        <div key={news.id} className="sw-news" role="status">
          {(news.cardDefId || news.baseDefId) && <img src={news.cardDefId ? cardImageUrl(news.cardDefId) : baseImageUrl(news.baseDefId!)} alt="" data-wide={news.baseDefId || getCardDef(news.cardDefId!).type === 'capital-ship' || undefined} />}
          <div>
            <strong>{tell(news.title, state, reader)}</strong>
            <p>{tell(news.detail, state, reader)}</p>
          </div>
        </div>
      )}

      <Moment
        id={begun ? 'start' : 'setup'} theme="galactic" hold={setup.isAnimating || covered}
        title={first === reader ? 'You begin!' : `${names[first]} begins!`} text={`Destroy ${numberWord(settings.basesToWin).toLowerCase()} enemy bases to win.`}
      />
      <Moment id={shared && !secret ? view.turn : 'own device'} theme="galactic" hold={!shared || secret || over || covered || !told} title={`${getPlayer(view, view.activeFaction).name}’s turn`} />
      <Moment
        id={lastBase.map((p) => p.faction).join()} theme="galactic" hold={lastBase.length === 0 || over || covered || !told}
        title={lastBase.length === 2 ? 'One more base decides it!' : `${lastBase[0]?.faction === reader ? 'This is your last base' : `The last base of ${lastBase[0]?.name ?? ''}`}!`}
        text={`Whoever destroys ${numberWord(settings.basesToWin).toLowerCase()} bases wins.`}
      />

      {view.prompt && view.prompt.faction === seat && told && !over && !getPlayer(view, seat).isAI && (
        <SwdbQuestion key={`${view.prompt.type} ${view.nextLogId}`} state={view} prompt={view.prompt} act={act} asks={shared ? getPlayer(view, seat).name : null} onRead={read} />
      )}
      <PileSheet pile={pile} state={view} near={near} reader={reader} onRead={(what) => read(what, [])} onClose={() => setPile(null)} />
      {logOpen && <LogSheet state={view} reader={reader} onClose={() => setLogOpen(false)} />}
      <SwdbHelp help={help} settings={settings} actionsFor={play.forReading} onChange={setHelp} />
      {ending && (
        <AskFirst title="End your turn?" yes="End turn" no="Keep playing" theme="galactic" onYes={finishTurn} onNo={() => setEnding(false)}>
          {left.toPlay > 0 && <p>You still have {cardsWord(left.toPlay)} in your hand. {left.toPlay === 1 ? 'It goes' : 'They go'} to the discard pile unused.</p>}
          {left.attacks && <p>You still have {left.attack} attack that can hit something. It is gone after this turn.</p>}
        </AskFirst>
      )}
      {hotkeysOpen && <HotkeysGuideModal title="Keys" accentColor="#fbbf24" shortcuts={HOTKEYS} onClose={() => setHotkeysOpen(false)} />}

      {cover}
      {story.fight && (
        <SwdbScene
          key={story.fight.id} state={state} event={story.fight} reader={reader} peeking={peeking} onPeek={() => setPeeking(!peeking)}
          onDisable={() => setCutscenesEnabled(false)} onClose={() => { setPeeking(false); story.closeFight(); }}
        />
      )}
      {showResult && <SwdbResult state={state} reader={reader} lan={lan} onLook={() => setLooking(true)} onAgain={onAgain} onNewGame={onNewGame} />}
    </div>
  );
};
