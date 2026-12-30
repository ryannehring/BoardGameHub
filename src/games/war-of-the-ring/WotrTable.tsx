import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { BookOpen, Keyboard, MapPin, ScrollText, Shield, Swords, Trophy, UserPlus } from 'lucide-react';
import { HotkeysGuideModal, type HotkeySpec } from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips } from '../../hub/partyCoach';
import { AwayNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../hub/tableCoach';
import { holdTaps } from '../../hub/taps';
import type { useLanRoom } from '../../hub/useLanRoom';
import { SetupStageToast, useSetupChoreography, type SetupWave } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone } from '../../hub/useViewport';
import { EVENT_CARD_BY_ID } from './cardsData';
import { wotrGuide, WotrRules, type RuleTopic } from './guide';
import { battleTitle, doing, lastPlaces, lineOf, newsSince, outcome, personIn, ringPlaces, say, tension, type Reader } from './story';
import type { ActionDie, Side, StoryEvent, WotrState } from './types';
import { usePlay, type Play } from './usePlay';
import { isOpen, useShow } from './useShow';
import { getAiActingSide, takeWotrAiStep } from './wotrAi';
import {
  capital, canAct, count, discardExcessCard, FACE_NAME, FP_NATIONS, getShadowEyesInHuntBox, getUnusedDice, nationName, otherSide, setStandIn, SHADOW_NATIONS, sideToAct,
} from './wotrEngine';
import { WotrMap, type MapFocus } from './WotrMap';
import { Counter, DieFace, loadDice, PICTURE } from './WotrPieces';
import { WotrResult } from './WotrResult';
import { Scene } from './WotrScenes';
import { byFace, CardSheet, LogSheet, PlaceInfo, PlacesSheet, POINTS_TO_WIN, pointsOf, RingSheet, SidesSheet, WarSheet, WhoSheet, type Sheet } from './WotrSheets';

const WAVES: readonly SetupWave[] = [
  { id: 'board', label: 'The map of Middle-earth is laid out', delayMs: 0 },
  { id: 'pieces', label: 'The armies take their places', delayMs: 440 },
  { id: 'tracks', label: 'The Fellowship gathers in Rivendell', delayMs: 1100 },
  { id: 'hands', label: 'Both sides draw their cards', delayMs: 1700 },
];

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '9'], label: 'Choose one of your dice' },
  { keys: ['Enter'], label: 'The yellow button' },
  { keys: ['Esc'], label: 'Close, or one step back' },
  { keys: ['P'], label: 'Look at the map while a scene is open' },
  { keys: ['+', '−', '0'], label: 'Closer, farther away, the whole map' },
  { keys: ['F'], label: 'Find a place' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['G'], label: 'All the rules' },
  { keys: ['C'], label: 'Cutscenes on or off' },
  { keys: ['?'], label: 'This list' },
];

const SIDES: readonly Side[] = ['fp', 'shadow'];

/** The eye has followed the last step by now. The next one of a computer player comes this much later. */
const COMPUTER_AFTER_MS = 900;
/** The computer decides something while everybody looks at a scene: time to read what it is about. */
const COMPUTER_IN_SCENE_MS = 2800;
/** The war does not stand still because somebody reads on the device that moves the computer. */
const COMPUTER_ANYWAY_MS = 20000;
/** Extra reading time online when the local human actively has an unread battle scene open. */
const COMPUTER_BATTLE_MS = 60000;

/** The player has to look at the own cards for this. */
function needsHand(state: WotrState): boolean {
  if (state.pendingHandDiscardSide) return true;
  if (state.pendingChoice) return state.pendingChoice.options.some((o) => o.id in EVENT_CARD_BY_ID);
  return state.phase === 'action_resolution' || state.battle?.step === 'choose_cards';
}

/** Where something has happened. */
function placesOf(state: WotrState, event: StoryEvent): readonly string[] {
  switch (event.kind) {
    case 'act': case 'card': return event.at ?? [];
    case 'battle': return [event.battle.targetRegionId, event.battle.fromRegionId];
    case 'hunt': return event.hunt.foundIn ? [event.hunt.foundIn] : ringPlaces(state);
    default: return [];
  }
}

/** What a scene is about, without giving away how it ends. */
function aboutScene(state: WotrState, event: StoryEvent, reader: Reader): string {
  switch (event.kind) {
    case 'round': return `Round ${event.round} begins.`;
    case 'dice': return 'Both sides roll their dice.';
    case 'hunt': return 'The Eye searches for the Fellowship.';
    case 'battle': return `${battleTitle(state, event.battle, reader)}.`;
    case 'card': return say(state, `{${event.side}} [play|plays] “${EVENT_CARD_BY_ID[event.cardId]!.name}”.`, reader);
    default: return lineOf(state, event, reader);
  }
}

// ---- Dice and cards in the dock ----

/** Dice with the same face lie together. The full word stands under each. */
const DiceRow: React.FC<{ side: Side; dice: readonly ActionDie[]; label: string; play?: Play['dice']; onChoose?: (die: ActionDie) => void }> = ({ side, dice, label, play, onChoose }) => (
  <ul className={`wr-dice is-${side}${play ? '' : ' is-waiting'}`} aria-label={label}>
    {byFace(dice).map(({ face, dice: same }) => {
      const inside = <><DieFace side={side} face={face} />{same.length > 1 && <b>×{same.length}</b>}<span>{FACE_NAME[face]}</span></>;
      return (
        <li key={face}>
          {play && onChoose
            ? <button type="button" aria-pressed={play.chosen?.face === face} onClick={() => onChoose(same.includes(play.chosen!) ? play.chosen! : same[0]!)}>{inside}</button>
            : <div>{inside}</div>}
        </li>
      );
    })}
  </ul>
);

const Hand: React.FC<{ state: WotrState; side: Side; play: Play; onCard: (cardId: string) => void }> = ({ state, side, play, onCard }) => {
  const { hand, drawn = [] } = state.players[side];
  if (hand.length === 0) return <p className="wr-text is-quiet">No cards in the hand.</p>;
  return (
    <ul className={`wr-hand-list is-${side}`} aria-label="Your cards">
      {hand.map((id) => {
        const { name, eventIcon } = EVENT_CARD_BY_ID[id]!;
        const ready = play.diceFor(id).length > 0;
        return (
          <li key={id}>
            <button type="button" className={ready ? 'is-ready' : ''} onClick={() => onCard(id)} aria-label={`${name}: read this card${ready ? '. It can be played now' : ''}`}>
              <DieFace side={side} face={eventIcon} /><span>{name}</span>{drawn.includes(id) && <em>new</em>}
            </button>
          </li>
        );
      })}
    </ul>
  );
};

// ---- The table ----

interface WotrTableProps {
  state: WotrState;
  lan: ReturnType<typeof useLanRoom<WotrState>>;
  /** Two people share this device, and do not want to show each other their cards. */
  handOver: boolean;
  /** Without a room: once more, with the same sides or the other way round. */
  onAgain: (swap: boolean) => void;
  onNewGame: () => void;
  /** Somebody who watches wants to play after all. */
  onTakeSeat?: () => void;
  onBackHome: () => void;
}

/** A running match, on whatever device it is shown. */
export const WotrTable: React.FC<WotrTableProps> = ({ state, lan, handOver, onAgain, onNewGame, onTakeSeat, onBackHome }) => {
  const isPhone = useIsPhone();
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('war-of-the-ring');
  const { players, seed } = state;
  const online = Boolean(lan.roomId);
  const over = state.winner !== null;

  useEffect(loadDice, []);

  // ---- Who is at this device ----
  const people = SIDES.filter((s) => !players[s].isAi || players[s].standIn);
  const shared = !online && people.length === 2;
  const secret = shared && handOver;
  const own: Side | null = online ? (lan.controlledPlayerId as Side | null) : shared ? null : people[0] ?? 'fp';
  const watching = online && own === null;
  /** "You" is only clear on a device of one's own. */
  const reader: Reader = own;

  // ---- What this screen has told already ----
  const { view, before, event, step, travel, settled, close } = useShow(state, { reader, shared, scenes: cutscenesEnabled });
  const [sceneIdle, setSceneIdle] = useState(false);
  const inScene = step === 'scene' && event !== null;
  /** A scene that waits for somebody, or a decision that nobody here has to make. */
  const idle = inScene && (sceneIdle || (!cutscenesEnabled && isOpen(event)));
  const ready = settled || idle;
  const [peekHand, setPeekHand] = useState<{ seed: number; phase: string; round: number; side: Side } | null>(null);
  const actor = sideToAct(state);
  const hidden = actor !== null && needsHand(state);
  const wantsHand = Boolean(secret && !hidden && actor !== null && peekHand?.seed === seed && peekHand.phase === state.phase && peekHand.round === state.round && peekHand.side === actor);
  const showHandOver = hidden || wantsHand;
  const { holder, cover } = useHandOver(secret && showHandOver && ready && !over && actor !== null ? { id: actor, name: players[actor].name } : null, secret, 'temple', String(seed));
  const passing = Boolean(secret && showHandOver && holder !== actor);
  const decides: Side | null = over ? null : shared ? (passing ? null : actor) : own !== null && canAct(state, own) && !players[own].isAi ? own : null;

  /** Nobody has done anything yet: the table is laid out in front of everybody. */
  const fresh = state.round === 1 && state.phase === 'fellowship_phase' && state.log.length === 1;
  const setup = useSetupChoreography({ matchKey: String(seed), waves: WAVES, enabled: fresh, settleDurationMs: 640 });
  const mine = decides !== null && ready && !setup.isAnimating;
  useTableTurn({ mine, online, name: 'War of the Ring' });
  // The dice become buttons by themselves.
  useLayoutEffect(() => { if (mine) holdTaps(); }, [mine]);

  // ---- Windows ----
  const [sheets, setSheets] = useState<readonly Sheet[]>([]);
  const [rules, setRules] = useState<RuleTopic | null>(null);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [place, setPlace] = useState<{ id: string; look: boolean } | null>(null);
  const [peeking, setPeeking] = useState(false);
  const [looking, setLooking] = useState(false);
  const sheet = sheets.at(-1) ?? null;
  const openSheet = useCallback((next: Sheet) => setSheets((now) => [...now, next]), []);
  const closeSheet = () => setSheets((now) => now.slice(0, -1));
  useEffect(() => setPeeking(false), [event?.id]);

  // ---- Moves ----
  const { mutateShared, runsComputers } = lan;
  const act = (move: (now: WotrState) => WotrState) => {
    const side = decides;
    if (!side) return;
    setPlace(null);
    mutateShared(
      // Somebody else may have to decide by the time this arrives.
      (now) => (canAct(now, side) && !now.players[side].isAi ? move(now) : now),
      (then, now) => now.round === then.round && now.phase === then.phase && now.battle?.round === then.battle?.round && canAct(now, side) &&
        getUnusedDice(now, side).length === getUnusedDice(then, side).length,
    );
  };
  const play = usePlay({ state, side: settled && !setup.isAnimating ? decides : null, act, onCard: (cardId) => setSheets([{ kind: 'card', cardId }]) });

  // ---- Scenes ----
  const covered = Boolean(cover || sheet || rules || hotkeysOpen);
  // A scene does not begin behind a window that somebody is reading. Once it has begun, it stays.
  const [begun, setBegun] = useState<number | null>(null);
  const waits = inScene && !setup.isAnimating && (cutscenesEnabled || event.kind === 'battle');
  if (waits && !covered && begun !== event.id) setBegun(event.id);
  const showScene = waits && begun === event.id;
  const closeScene = useCallback(() => { setPeeking(false); close(); }, [close]);

  // ---- The computer player. One device moves it: the host’s, or another one while the host is gone. ----
  const unreadBattle = showScene && event?.kind === 'battle' && !idle;
  const computerMoves = getAiActingSide(state) !== null && runsComputers && !setup.isAnimating && (online || (ready && !covered));
  const computerWaits = settled ? COMPUTER_AFTER_MS : idle ? COMPUTER_IN_SCENE_MS : unreadBattle ? COMPUTER_BATTLE_MS : COMPUTER_ANYWAY_MS;
  useEffect(() => {
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (getAiActingSide(now) ? takeWotrAiStep(now) : now), undefined, true);
    }, computerWaits);
    return () => window.clearTimeout(timer);
  }, [state, computerMoves, computerWaits, mutateShared]);

  // ---- Keyboard ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Pop-ups and scenes have their own keys.
      if ((showScene && !peeking) || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const key = e.key.toLowerCase();
      if (setup.isAnimating && (key === 'escape' || key === ' ')) {
        e.preventDefault();
        return setup.skip();
      }
      if (key === 'escape') return place ? setPlace(null) : play.back?.run();
      if (key === '?') return setHotkeysOpen(true);
      if (key === 'g') return setRules('win');
      if (key === 'l') return openSheet({ kind: 'log' });
      if (key === 'f') return openSheet({ kind: 'places' });
      if (key === 'c') return toggleCutscenes();
      if (key === 'enter' && !info && play.go && !play.go.off && !(e.target instanceof Element && e.target.closest('button, a, summary'))) {
        e.preventDefault();
        return play.go.run();
      }
      const die = play.dice && byFace(play.dice.list)[Number(key) - 1]?.dice[0];
      if (die) play.dice!.choose(die);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---- Words ----
  const told = event && !idle ? (inScene ? aboutScene(state, event, reader) : lineOf(state, event, reader)) : null;
  const end = over ? outcome(state, reader) : null;
  const line = setup.isAnimating ? 'One moment. The table is laid out.'
    : told ?? (end && settled ? end.title
    : ready && passing ? `${players[actor!].name} is next.`
    : play.active ? (shared ? `${players[decides!].name}: ${play.prompt}` : play.prompt)
    : mine ? (shared ? `${players[decides].name}, decide now.` : 'Now you decide.')
    : own && players[own].standIn ? 'The computer plays for you.'
    : `${watching ? 'You are watching. ' : ''}${doing(state)}`);
  const news = newsSince(view, reader);
  const turnLine = (
    <TurnLine theme="temple" className={`wr-line${lan.error ? ' is-wrong' : ''}`} mine={mine} last={lan.error ?? (told || fresh || (isPhone && play.picking) ? null : end ? end.reason : watching ? news.slice(0, 1) : news)}>{line}</TurnLine>
  );

  // ---- What lies on the table ----
  const handSide: Side | null = shared ? (passing || (!showHandOver && secret) ? null : actor) : own;
  const hand = handSide ? view.players[handSide].hand : [];
  const other: Side = own ? otherSide(own) : 'shadow';
  const { fellowship: f } = view;
  const eyes = getShadowEyesInHuntBox(view);
  const dice = (side: Side) => getUnusedDice(view, side);
  const diceSide = play.dice ? decides : own;
  const info = place && !play.picking ? place.id : null;
  const happens = event && (step === 'look' || step === 'travel' || peeking) ? placesOf(state, event) : [];
  const focus: MapFocus | null = event && happens.length > 0 ? { key: `event ${event.id}`, ids: happens }
    : play.focus ?? (place?.look ? { key: `place ${place.id}`, ids: [place.id] } : null);
  const latest = useMemo(() => lastPlaces(view, reader), [view, reader]);

  const onRegion = (id: string) => {
    if (play.onRegion(id)) return setPlace(null);
    setPlace(place?.id === id ? null : { id, look: false });
  };
  const card = sheet?.kind === 'card' ? sheet.cardId : null;
  const onPutAway = card && handSide && state.pendingHandDiscardSide === handSide && decides === handSide && hand.includes(card)
    ? () => act((s) => discardExcessCard(s, handSide, card)) : undefined;

  // ---- Tips for the first match ----
  const tips = useFirstTimeTips('war-of-the-ring');
  const atWar = own && (own === 'fp' ? FP_NATIONS : SHADOW_NATIONS).find((n) => view.politics[n].step === 0);
  const tip = !mine || !settled || info || play.picking || Boolean(play.back) ? null
    : state.phase === 'hunt_allocation' && tips.isNew('eyes') ? <CoachTip tips={tips} id="eyes" title="How many are good?">2 or 3 dice make the way dangerous. Each of them is one action less for you.</CoachTip>
    : !play.dice ? null
    : play.dice.chosen?.face === 'character' && decides === 'fp' && !f.revealed && tips.isNew('ring') ? <CoachTip tips={tips} id="ring" title="This die moves the Ring">One or two steps in each round bring it to Mount Doom in time. The second step in a round is easier to notice.</CoachTip>
    : play.dice.chosen ? null
    : tips.isNew('turns') ? <CoachTip tips={tips} id="turns" title="One die at a time">Tap a die to see all it can do. Tap a place on the map to see who stands there. Nothing happens before you say yes.</CoachTip>
    : atWar && tips.isNew('war') ? <CoachTip tips={tips} id="war" title={`${capital(nationName(atWar))}: at war`}>Now a Muster die can bring new troops there, and its armies can attack.</CoachTip>
    : null;

  const tipBox = tip && <div className="tc-theme wr-tip" data-theme="temple">{tip}</div>;

  const tense = tension(view, reader);
  const menu = (
    <GameMenu
      theme="temple" seed={seed} guide={wotrGuide} onRules={() => setRules('win')} playing={!over || !settled}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      infoItems={[{ id: 'round', icon: <Swords size={14} />, label: `Round ${view.round}: ${players.fp.name} against ${players.shadow.name}` }]}
      actions={[
        ...(onTakeSeat ? [{ id: 'seat', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onTakeSeat }] : []),
        { id: 'log', label: 'What happened so far', icon: <ScrollText size={15} />, onClick: () => openSheet({ kind: 'log' }) },
        { id: 'war', label: 'Nations and points', icon: <Shield size={15} />, onClick: () => openSheet({ kind: 'war' }) },
        { id: 'places', label: 'Find a place', icon: <MapPin size={15} />, onClick: () => openSheet({ kind: 'places' }) },
        { id: 'rules', label: 'All the rules', icon: <BookOpen size={15} />, onClick: () => setRules('win') },
        { id: 'cutscenes', label: 'Cutscenes', icon: <Swords size={15} />, badge: cutscenesEnabled ? 'ON' : 'OFF', keepOpen: true, onClick: toggleCutscenes },
        ...(isPhone ? [] : [{ id: 'hotkeys', label: 'Keys', icon: <Keyboard size={15} />, badge: '?', onClick: () => setHotkeysOpen(true) }]),
      ]}
      onNewGame={onNewGame} onBackHome={onBackHome}
    />
  );

  const status = (
    <header className="wr-status">
      <button type="button" className={`wr-stat is-ring ${setup.waveClass('tracks', 'drop')}`} onClick={() => openSheet({ kind: 'ring' })} aria-label={`The Fellowship. Corruption ${f.corruption} of 12. ${count(eyes, 'die', 'dice')} in the Hunt Box.`}>
        <Counter src={PICTURE.fellowship} back={f.revealed} />
        <span><b>{f.mordorStep !== null ? `Mordor ${f.mordorStep}/5` : f.revealed ? 'Found' : f.progress > 0 ? count(f.progress, 'step') : 'Hidden'}</b><small><i>Corruption </i>{f.corruption}/12</small></span>
        <span className="wr-eyes"><DieFace side="shadow" face="eye" /><b>{eyes}</b></span>
      </button>
      <button type="button" className={`wr-stat is-points ${setup.waveClass('tracks', 'drop')}`} onClick={() => openSheet({ kind: 'war' })} aria-label={`Points and nations. Free Peoples ${view.fpMilitaryVp} of 4, Shadow ${view.shadowMilitaryVp} of 10.`}>
        {SIDES.map((side) => <span key={side}><img src={PICTURE.crest[side]} alt="" /><b>{pointsOf(view, side)}/{POINTS_TO_WIN[side]}</b><small> points</small></span>)}
      </button>
      <button type="button" className={`wr-stat is-${other}`} onClick={() => openSheet({ kind: 'sides' })} aria-label={`Both sides: dice, cards and Rings`}>
        {own
          ? <span><b>{personIn(view, other, reader).name}</b><small>{count(dice(other).length, 'die', 'dice')}<i>, {count(view.players[other].hand.length, 'card')}</i></small></span>
          : <span><b>Both<i> sides</i></b><small>{dice('fp').length}<i> and </i><span className="wr-sep">–</span>{dice('shadow').length}<i> dice</i></small></span>}
      </button>
      <span className="wr-round">Round {view.round}</span>
      {menu}
    </header>
  );

  return (
    <div className={`wr-table${play.picking ? ' is-picking' : ''}${mine ? ' is-mine' : ''}`} data-side={own ?? undefined} style={{ backgroundImage: `url(${PICTURE.table})` }}>
      <AwayNote
        lan={lan} seats={SIDES.map((id) => ({ id, name: players[id].name, standIn: players[id].standIn }))} waitingFor={actor === own ? null : actor}
        onStandIn={(id, on) => mutateShared((s) => setStandIn(s, id as Side, on), () => true, true)}
      />
      {status}
      <main className={`wr-main ${setup.waveClass('board', 'slide')}`}>
        <WotrMap
          view={view} before={before} travel={travel} latest={latest} marks={play.marks} selected={info} focus={focus} phone={isPhone} hold={(showScene && !peeking) || Boolean(cover)}
          dealt={setup.waveClass('pieces', 'drop')} onRegion={onRegion} onFind={() => openSheet({ kind: 'places' })}
        />
      </main>
      <section className="wr-dock" aria-label="What happens now">
        {turnLine}
        <div className="wr-dock-body">
          {info ? (
            <PlaceInfo state={view} id={info} reader={reader} march={play.marchFrom(info)} onWho={(who) => openSheet({ kind: 'who', who })} onClose={() => setPlace(null)} />
          ) : (
            <>
              {diceSide && dice(diceSide).length > 0 && !play.picking && (
                <DiceRow side={diceSide} dice={dice(diceSide)} play={play.dice} label={play.dice ? 'Your dice. Choose one' : 'Your dice'} onChoose={(die) => { setPlace(null); play.dice?.choose(die); }} />
              )}
              {!over && (play.dice ? !play.dice.chosen : !play.active) && (decides || own ? [otherSide((decides ?? own)!)] : SIDES).map((side) => dice(side).length > 0 && (
                <div key={side} className="wr-theirs"><h3>Dice of {view.players[side].name}</h3><DiceRow side={side} dice={dice(side)} label={`Dice of ${view.players[side].name}`} /></div>
              ))}
              {play.note && <p className="wr-why" role="status">{play.note}</p>}
              {play.body}
            </>
          )}
          {tipBox}
        </div>
        {!info && (play.back || play.go) && (
          <footer className="wr-foot">
            {play.back && <button type="button" className="wr-btn" onClick={play.back.run}>{play.back.label}</button>}
            {play.go && <button type="button" className={`wr-btn is-go${play.go.danger ? ' is-danger' : ''}`} disabled={play.go.off} onClick={play.go.run}>{play.go.label}</button>}
          </footer>
        )}
        {over && settled && looking && <footer className="wr-foot"><button type="button" className="wr-btn is-go" onClick={() => setLooking(false)}><Trophy size={18} aria-hidden="true" /> Result</button></footer>}
      </section>
      <section className={`wr-hand ${setup.waveClass('hands', 'slide')}`} aria-label="Cards">
        {handSide ? <Hand state={view} side={handSide} play={play} onCard={(cardId) => openSheet({ kind: 'card', cardId })} />
          : <p className="wr-text is-quiet">{watching ? 'You are watching. The cards of both sides are hidden.' : 'The cards are covered.'}</p>}
        {secret && !handSide && !passing && actor !== null && !over && (
          <button type="button" className="wr-btn" onClick={() => setPeekHand({ seed, phase: state.phase, round: state.round, side: actor })}>
            Show {players[actor].name}’s cards
          </button>
        )}
        {watching && onTakeSeat && <button type="button" className="wr-btn" onClick={onTakeSeat}>Take a seat</button>}
      </section>

      <SetupStageToast setup={setup} />
      <Moment
        id={f.mordorStep === null ? 'outside' : 'mordor'} theme="temple" hold={f.mordorStep === null || covered || showScene}
        title="The Fellowship enters Mordor" text="Five steps to Mount Doom. From now on every step draws a Hunt tile."
      />
      <Moment id={tense ?? 'open'} theme="temple" hold={!tense || covered || showScene || over} title={tense ?? ''} />

      {sheet?.kind === 'ring' && <RingSheet state={view} reader={reader} onSheet={openSheet} onClose={closeSheet} />}
      {sheet?.kind === 'war' && <WarSheet state={view} reader={reader} onSheet={openSheet} onClose={closeSheet} />}
      {sheet?.kind === 'sides' && <SidesSheet state={view} reader={reader} onSheet={openSheet} onClose={closeSheet} />}
      {sheet?.kind === 'log' && <LogSheet state={view} reader={reader} onSheet={openSheet} onClose={closeSheet} />}
      {sheet?.kind === 'places' && (
        <PlacesSheet
          state={view} reader={reader} now={play.places} onSheet={openSheet} onClose={closeSheet}
          onPlace={(id) => { closeSheet(); if (play.places?.has(id)) play.onRegion(id); else setPlace({ id, look: true }); }}
        />
      )}
      {sheet?.kind === 'who' && <WhoSheet state={view} who={sheet.who} onClose={closeSheet} />}
      {card && <CardSheet state={view} play={play} cardId={card} hand={hand} onCard={(cardId) => setSheets([...sheets.slice(0, -1), { kind: 'card', cardId }])} onPutAway={onPutAway} onClose={closeSheet} />}

      {cover}
      {over && settled && !looking && !covered && <WotrResult state={state} reader={reader} lan={lan} onAgain={onAgain} onNewGame={onNewGame} onLook={() => setLooking(true)} />}
      {showScene && (
        <Scene
          state={state} event={event}
          frame={{ reader, decides, act, close: closeScene, quick: !cutscenesEnabled, onIdle: setSceneIdle, peeking, hidden: covered, onPeek: () => setPeeking((v) => !v), onDisable: () => setCutscenesEnabled(false) }}
        />
      )}
      {hotkeysOpen && <HotkeysGuideModal title="Keys" accentColor="#e8c170" shortcuts={HOTKEYS} onClose={() => setHotkeysOpen(false)} />}
      <WotrRules topic={rules} onClose={() => setRules(null)} />
    </div>
  );
};
