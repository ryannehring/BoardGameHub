import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeftRight, BookOpen, Check, Eye, Gauge, Hourglass, Keyboard, Lock, RotateCcw, ScrollText, Sparkles, Square, Swords, UserPlus, X } from 'lucide-react';
import type { TargetVfxState } from '../../hub/animations';
import { readingMs } from '../../hub/autoCloseCutscenes';
import { HotkeysGuideModal } from '../../hub/CombatCutsceneShell';
import { GameMenu } from '../../hub/GameMenu';
import { CoachTip, useFirstTimeTips } from '../../hub/partyCoach';
import { generateCryptoSeed } from '../../hub/random';
import { AwayNote, Moment, useHandOver, useTableTurn } from '../../hub/tableCoach';
import { NextGame } from '../../hub/tableRoom';
import { holdTaps } from '../../hub/taps';
import { useAwaySeats, useSlowStep } from '../../hub/useAwaySeats';
import type { useLanRoom } from '../../hub/useLanRoom';
import { useModalFocusTrap } from '../../hub/useModalFocusTrap';
import { SetupStageToast, useSetupChoreography } from '../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../hub/useTabletopPreferences';
import { useIsPhone } from '../../hub/useViewport';
import { BuildDock } from './components/BuildDock';
import { CardRow } from './components/CardRow';
import { ChoiceDialog, choicesFor } from './components/ChoiceDialog';
import { EndWindow } from './components/EndWindow';
import { FighterPanel } from './components/FighterPanel';
import { FightScene, FightVitals, StoryButtons } from './components/FightScene';
import { ALL_FIGHT_CARDS } from './fighters';
import { TAG_TEAM_GUIDE } from './guide';
import { TagTeamHelpCard, type HelpTarget } from './TagTeamHelpCard';
import {
  askRematch, capital, chooseFey, chooseKnowledgeMove, commitBuildChoice, fightMoment, getAutoFightStatus, goOn, isFightRoundFinished, seatToChoose, setAutoFight,
  setStandIn, swapStartingOrder, tellNews, waitsForAll,
} from './tagTeamEngine';
import { endReason, endTitle, fighterOf, whose } from './tell';
import { TT_CUTOUT_ASSETS } from './ttCutoutAssets';
import type { ClashStep, TagTeamState } from './types';
import { useTelling } from './useTelling';
import { SIDES, TAG_TEAM_HOTKEYS, TAG_TEAM_SETUP_WAVES, type Side } from './viewHelpers';

/** With Autoplay: time to look at the result before the next two cards. */
const AUTOPLAY_MS = 2600;
/** The last blow stays on the screen for a moment before the result covers it. */
const LAST_BLOW_MS = 2200;
/** A laptop that is closed counts as connected for a long time. After this, the computer may play for its owner, too. */
const LONG_WAIT_MS = 90_000;
/** The same button twice in a row was one tap. */
const DOUBLE_TAP_MS = 400;

const HITS: Partial<Record<ClashStep['kind'], TargetVfxState>> = { attack: 'hit', block: 'blocked', direct: 'direct', heal: 'heal', power: 'power', special: 'special', ko: 'ko' };
const PACES = [{ speed: 1, name: 'normal' }, { speed: 0.7, name: 'slow' }, { speed: 1.6, name: 'quick' }] as const;
const CARD_WORDS = ['No cards', 'One card', 'Two cards', 'Three cards', 'Four cards', 'Five cards', 'Six cards', 'Seven cards', 'Eight cards', 'Nine cards', 'Ten cards'];

interface TagTeamTableProps {
  state: TagTeamState;
  lan: ReturnType<typeof useLanRoom<TagTeamState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who looks on would like to play. */
  onSit?: () => void;
}

export const TagTeamTable: React.FC<TagTeamTableProps> = ({ state, lan, onNewGame, onBackHome, onSit }) => {
  const isPhone = useIsPhone();
  const tips = useFirstTimeTips('tag-team');
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('tag-team');
  const { players } = state;
  const { mutateShared } = lan;
  const online = lan.roomId !== null;

  // ---- Who sits here ----
  const people = SIDES.filter((s) => !players[s].isAi);
  const shared = !online && people.length === 2;
  const me: Side | null = online ? SIDES.find((s) => players[s].id === lan.controlledPlayerId) ?? null : shared ? null : people[0] ?? null;
  /** The seats this device plays for right now. While the computer stands in, there is none. */
  const mine: readonly Side[] = shared ? SIDES : me === null || players[me].isAi ? [] : [me];
  const replaced = me !== null && players[me].isAi;
  const away = useAwaySeats(lan.here, lan.seatOwners);
  const gone = SIDES.filter((s) => !players[s].isAi && away.has(players[s].id));
  const other: Side = me === 1 ? 0 : 1;

  // ---- What this device shows ----
  const telling = useTelling(state);
  const { view, clash, player, step, playing, caughtUp, hp, power, hpBefore, powerBefore } = telling;
  const isMatchStart = state.round === 1 && state.fightTurnIndex === 0 && state.roundClashes.length === 0;
  const setup = useSetupChoreography({
    matchKey: String(state.seed), waves: TAG_TEAM_SETUP_WAVES, enabled: isMatchStart && state.phase === 'fight', settleDurationMs: 560,
  });
  const finished = state.winnerIndex !== null;
  const over = finished && caughtUp;
  const chooser = caughtUp && !setup.isAnimating ? seatToChoose(state) : null;
  const myChoice = chooser !== null && mine.includes(chooser) ? chooser : null;
  const fighting = state.phase === 'fight' && !finished;
  const building = state.phase === 'build' && caughtUp;
  const cardsNow = Math.min(...view.players.map((p) => p.fightDeck.length));
  const roundDone = isFightRoundFinished(state);
  const auto = getAutoFightStatus(state);

  // ---- Going on ----
  const moment = fightMoment(state);
  const ready = fighting && waitsForAll(state) && mine.length > 0 && mine.every((s) => state.ready?.[s]);
  const mayGoOn = fighting && caughtUp && chooser === null && seatToChoose(state) === null && mine.length > 0 && !ready && !setup.isAnimating;
  const next = useCallback((sides: readonly Side[]) => mutateShared((now) => goOn(now, sides, moment), () => true), [mutateShared, moment]);
  const turnOver = () => { if (mayGoOn) next([...mine, ...gone]); };
  // Nobody waits for somebody who has left.
  useEffect(() => { if (ready && gone.length > 0) next(gone); }, [ready, gone.length, next]);

  /** The bonuses of the new cards. */
  const news = (state.roundNews ?? []).map((n) => `${tellNews(n, capital(whose(state, n.side, me)))} `).join('');
  const roundTitle = `Round ${state.round}`;
  const roundText = `${state.round === 1 ? 'Two cards each. Knock out one fighter of the other team, and you win.' : `${CARD_WORDS[cardsNow] ?? `${cardsNow} cards`} each.`} ${news}`;
  const newRound = fighting && state.roundClashes.length === 0;
  // The button has come by itself: a tap that was meant for "Next step" must not hit it.
  useEffect(() => { if (mayGoOn) holdTaps(); }, [mayGoOn]);
  useEffect(() => {
    if (!mayGoOn || !auto.agreed) return;
    const timer = window.setTimeout(() => next([...mine, ...gone]), AUTOPLAY_MS + (newRound ? readingMs(`${roundTitle} ${roundText}`) : 0));
    return () => window.clearTimeout(timer);
  }, [mayGoOn, auto.agreed, next, newRound]);

  // ---- The new card ----
  const builds = (s: Side) => !players[s].isAi && !players[s].buildLocked && !players[s].crowWaiting;
  const turnToBuild = building ? mine.find(builds) ?? null : null;
  const { holder, cover } = useHandOver(
    shared && turnToBuild !== null ? { id: players[turnToBuild].id, name: players[turnToBuild].name } : null, shared && building, 'arena', `${state.seed}.${state.round}`,
  );
  const builder = turnToBuild !== null && (!shared || holder === players[turnToBuild].id) ? turnToBuild : null;
  const [draft, setDraft] = useState<{ pick: number | null; place: number | null }>({ pick: null, place: null });
  const buildKey = `${state.round}.${builder}`;
  const [draftFor, setDraftFor] = useState(buildKey);
  if (draftFor !== buildKey) {
    setDraftFor(buildKey);
    setDraft({ pick: null, place: null });
  }
  const draftCard = builder !== null && draft.pick !== null ? ALL_FIGHT_CARDS[players[builder].buildOptions[draft.pick]] : null;
  const lockIn = () => {
    if (builder === null || !draftCard || draft.place === null) return;
    const { place } = draft;
    mutateShared((now) => commitBuildChoice(now, builder, draftCard.id, place), (shown, now) => now.phase === 'build' && now.round === shown.round);
  };

  /** Whom the game waits for, if it is not this device. */
  const waitingFor = chooser !== null && chooser !== me ? chooser : building && me !== null && builder === null && !players[other].buildLocked ? other : null;
  const longWait = useSlowStep(online && mine.length > 0 && (ready || waitingFor !== null) ? moment : null, LONG_WAIT_MS);
  const standIn = (side: Side, on: boolean) => mutateShared((s) => setStandIn(s, side, on), () => true, true);

  const question = choicesFor(state);
  const answer = (id: string) => {
    if (myChoice === null) return;
    mutateShared((now) => (now.pendingFey ? chooseFey(now, myChoice, Number(id) as 0 | 1 | 2) : chooseKnowledgeMove(now, myChoice, id)));
  };
  const choiceTitle = chooser === null ? '' : state.pendingFey
    ? `${me === chooser ? 'Who' : `${players[chooser].name}, who`} of the Fey Folk comes ${isMatchStart ? 'first' : 'next'}?`
    : `${me === chooser ? 'Your Merlin' : `${players[chooser].name}’s Merlin`} learns something. Where does his marker go?`;

  // ---- The windows ----
  const [begun, setBegun] = useState(!isMatchStart);
  useEffect(() => setBegun(true), []);
  const [help, setHelp] = useState<HelpTarget | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  /** The turn whose scene was put aside to look at the table. */
  const [aside, setAside] = useState(0);
  const [choiceAside, setChoiceAside] = useState('');
  const choiceKey = chooser === null ? '' : `${moment}.${state.nextUid}`;
  const [scenesLink, setScenesLink] = useState(0);
  const inScene = Boolean(clash) && (playing || !caughtUp || (fighting && seatToChoose(state) === null) || finished);
  const [endDue, setEndDue] = useState(over);
  const [endShut, setEndShut] = useState(false);
  useEffect(() => {
    if (!over || endDue) return;
    const timer = window.setTimeout(() => setEndDue(true), LAST_BLOW_MS);
    return () => window.clearTimeout(timer);
  }, [over, endDue]);
  const endOpen = over && endDue && !endShut;
  const popUp = cutscenesEnabled && inScene && !(over && endDue);
  const sceneOpen = popUp && aside !== clash?.no;
  const peeking = popUp && !sceneOpen && playing;
  const choiceOpen = myChoice !== null && choiceAside !== choiceKey && !playing;

  const swappedAt = useRef(0);
  const swap = (side: Side) => {
    if (performance.now() - swappedAt.current < DOUBLE_TAP_MS) return;
    swappedAt.current = performance.now();
    mutateShared((now) => swapStartingOrder(now, side), () => true);
  };
  const maySwap = (side: Side) => mayGoOn && mine.includes(side) && isMatchStart;

  const waitsForMe = myChoice !== null || (building && builder !== null) || (mayGoOn && waitsForAll(state) && SIDES.some((s) => s !== me && state.ready?.[s]));
  useTableTurn({ mine: waitsForMe, online, name: 'Tag Team' });

  // On a phone the part that counts now is on top, and nobody has to look for it.
  const part = building ? 'build' : playing && !popUp ? 'turn' : newRound ? 'round' : 'rest';
  useLayoutEffect(() => {
    if (!isPhone || part === 'rest') return;
    const still = part !== 'turn' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: still ? 'instant' : 'smooth' });
  }, [isPhone, part, state.round, clash?.no]);

  // ---- What to say ----
  const otherName = players[other].name;
  /** What Merlin has learned, or who of the Fey Folk has come. */
  const chosen = state.log.find((e) => e.category === 'bonus' && (e.no ?? 0) === (state.clashCount ?? 0) && e.round === state.round);
  const lastChoice = chosen && !news ? `${chosen.message} ` : '';
  const names = `${players[0].name} against ${players[1].name}`;
  const nextCard = state.fightTurnIndex + 1;
  const goButton = (label: string, act: () => void, icon = <Swords size={19} aria-hidden="true" />) => (
    <button type="button" className="tt-go" onClick={act}>{icon} {label}</button>
  );
  const now = ((): { text: React.ReactNode; actions?: React.ReactNode; tone?: 'build' | 'wait' | 'over' } => {
    if (over) {
      return {
        text: <><b>{endTitle(state, me)}</b> {endReason(state, me)}</>, tone: 'over',
        actions: endShut ? goButton('Show the result', () => setEndShut(false), <Eye size={19} aria-hidden="true" />) : undefined,
      };
    }
    if (replaced) {
      return {
        text: 'You were away, so the computer plays for you.',
        actions: me !== null && goButton('I play again', () => standIn(me, false), <Check size={19} aria-hidden="true" />),
      };
    }
    if (playing && clash) {
      return { text: `Turn ${clash.turnNumber} of ${cardsNow}: ${fighterOf(view, 0, clash.p1FighterId, me)} against ${fighterOf(view, 1, clash.p2FighterId, me)}.`, tone: 'wait', actions: <StoryButtons telling={telling} /> };
    }
    if (!caughtUp) return { text: 'The next two cards are turned over.', tone: 'wait' };
    if (chooser !== null) {
      if (myChoice !== null) return { text: choiceTitle, actions: choiceOpen ? undefined : goButton('Choose now', () => setChoiceAside('')) };
      return { text: state.pendingFey ? `${players[chooser].name} chooses who of the Fey Folk comes ${isMatchStart ? 'first' : 'next'}.` : `${players[chooser].name} decides something for Merlin. After that you go on together.`, tone: 'wait' };
    }
    if (building) {
      if (builder !== null) {
        const eyes = players[builder === 0 ? 1 : 0].crowWaiting;
        const rival = players[builder === 0 ? 1 : 0].name;
        const text = draftCard && draft.place !== null ? `${draftCard.name} becomes your card ${draft.place + 1}. Lock it in, or tap another place.`
          : draftCard ? 'Now tap the place for it. Your other cards keep their order.'
          : draft.place !== null ? 'Now pick the card that goes there.'
          : eyes ? `Pick one of these three cards. ${rival}’s Morgan sees which one, but not where you put it.`
          : `Pick one of these three cards. ${rival} does not see which one.`;
        return { text, tone: 'build', actions: draftCard && draft.place !== null ? goButton('Lock it in', lockIn, <Lock size={18} aria-hidden="true" />) : undefined };
      }
      if (shared && turnToBuild !== null) {
        const otherLocked = players[turnToBuild === 0 ? 1 : 0].buildLocked;
        return {
          text: otherLocked ? `Your card is in. Now ${players[turnToBuild].name} picks one.` : `Pass the device to ${players[turnToBuild].name} to pick a card.`,
          tone: 'wait',
        };
      }
      if (me === null) return { text: `You are watching ${names}: each of them adds one new card.`, tone: 'wait' };
      return {
        text: players[me].crowWaiting ? `${otherName} picks first and shows you the card. Then you pick yours.` : `Your card is in. ${otherName} is ${gone.includes(other) ? 'away' : 'still choosing'}.`, tone: 'wait',
      };
    }
    if (setup.isAnimating) return { text: 'The fighters get ready.', tone: 'wait' };
    if (mine.length === 0) return { text: `${lastChoice}You are watching ${names}.`, tone: 'wait' };
    if (ready) return { text: roundDone ? `You are ready. Waiting for ${otherName}.` : `You are ready. Waiting for ${otherName}, who may still be reading.`, tone: 'wait' };
    if (auto.agreed) return { text: 'Autoplay: the cards turn over by themselves.', actions: <button type="button" onClick={() => wantAuto(false)}><Square size={16} aria-hidden="true" /> Stop</button> };
    const asks = !shared && auto.ready[other] ? `${otherName} would like Autoplay: the cards turn over by themselves. ` : !shared && me !== null && auto.ready[me] ? `You would like Autoplay. ${otherName} has to agree. ` : '';
    if (roundDone) return { text: `${asks}All cards are played. Next, ${shared || players[other].isAi ? 'both teams add' : 'each of you adds'} one new card.`, actions: goButton('Choose a new card', turnOver, <Sparkles size={19} aria-hidden="true" />) };
    const first = isMatchStart;
    return {
      text: first ? `${asks}${shared ? 'Everybody has two cards. Swap yours if you like' : 'These are your first two cards. Swap them if you like'}, then turn over card 1.`
        : newRound ? `${asks}${news || `Round ${state.round}: `}${news ? 'Tap' : 'tap'} to turn over card 1 of ${cardsNow}.`
        : `${asks}${lastChoice}Tap to turn over card ${nextCard} of ${cardsNow}.`,
      actions: (
        <>
          {first && me !== null && <button type="button" onClick={() => swap(me)}><ArrowLeftRight size={17} aria-hidden="true" /> Swap</button>}
          {goButton(`Turn over card ${nextCard}`, turnOver)}
        </>
      ),
    };
  })();
  function wantAuto(on: boolean) { mutateShared((s) => setAutoFight(s, mine, on), () => true); }
  const autoButton = mine.length > 0 && fighting && !auto.agreed && !ready && (
    <button type="button" className="tt-auto" aria-pressed={me !== null && auto.ready[me]} onClick={() => wantAuto(!(me !== null && auto.ready[me]))}>
      {me !== null && auto.ready[me] ? 'No Autoplay' : !shared && auto.ready[other] ? 'Autoplay: yes' : 'Autoplay'}
    </button>
  );
  const seeAgain = (clash || (finished && telling.lastClash)) && !playing && caughtUp && chooser === null && !building && (
    <button type="button" className="tt-small" onClick={() => { setAside(0); telling.replayLast(); }} aria-label="See this turn again"><RotateCcw size={18} aria-hidden="true" /></button>
  );
  const nowBar = (inside: boolean) => (
    <div className={inside ? 'tt-now is-inside' : 'tt-now'} data-tone={now.tone} role="status">
      {(!inside || !playing || replaced || lan.error) && (
        <p>{now.tone === 'wait' && !playing && !replaced && <Hourglass size={18} aria-hidden="true" />}<span>{(!replaced && lan.error) || now.text}</span></p>
      )}
      <div>
        {seeAgain}
        {mayGoOn && !newRound && !roundDone && autoButton}
        {longWait && !gone.includes(other) && <button type="button" onClick={() => standIn(other, true)}>Let the computer play for {otherName}</button>}
        {now.actions}
      </div>
    </div>
  );

  // ---- Keys ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.metaKey || e.ctrlKey || e.altKey || keysOpen || cover) return;
      const key = e.key.toLowerCase();
      const dialog = document.querySelector('dialog[open]');
      if (dialog && !choiceOpen) return;
      const act = (what: () => void) => { e.preventDefault(); what(); };
      if (setup.isAnimating && (key === 'escape' || key === ' ')) return act(setup.skip);
      if (choiceOpen) {
        const choice = question[Number(key) - 1];
        if (choice && !choice.no) act(() => answer(choice.id));
        else if (key === 'p') act(() => setChoiceAside(choiceKey));
        return;
      }
      if (key === 'escape') {
        if (logOpen) act(() => setLogOpen(false));
        else if (sceneOpen) act(() => setAside(clash?.no ?? 0));
        else if (popUp) act(() => setAside(0));
        else if (draft.place !== null || draft.pick !== null) act(() => setDraft(draft.place !== null ? { ...draft, place: null } : { pick: null, place: null }));
        return;
      }
      if (key === 'p' && popUp) return act(() => setAside(sceneOpen ? clash?.no ?? 0 : 0));
      if (key === '?') return act(() => setKeysOpen(true));
      if (key === 'c') return act(toggleCutscenes);
      if (key === 'l') return act(() => setLogOpen(!logOpen));
      if (key === 'g') return act(() => setHelp({ kind: 'rules' }));
      if (key === 'a' && mine.length > 0 && fighting) return act(() => wantAuto(!auto.agreed && !(me !== null && auto.ready[me])));
      if (builder !== null) {
        const pick = Number(key) - 1;
        if (players[builder].buildOptions[pick]) return act(() => setDraft({ ...draft, pick }));
        const last = players[builder].fightDeck.length;
        if (key === 'arrowleft') return act(() => setDraft({ ...draft, place: Math.max(0, (draft.place ?? last + 1) - 1) }));
        if (key === 'arrowright') return act(() => setDraft({ ...draft, place: Math.min(last, (draft.place ?? -1) + 1) }));
      }
      if (key === 'enter' || key === ' ') {
        // The button that has the focus does its own thing.
        if (e.target instanceof Element && e.target.closest('button, a, summary')) return;
        if (builder !== null) act(lockIn);
        else if (mayGoOn && !auto.agreed) act(turnOver);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---- The parts of the table ----
  const fallen = finished && (caughtUp || step?.kind === 'ko') ? (state.outcome?.fallen ?? []).map((f) => f.fighterId) : [];
  const onStage = !caughtUp && clash ? [clash.p1FighterId, clash.p2FighterId] : [];
  const teams = SIDES.map((side) => {
    const p = view.players[side];
    const coming = side === me && fighting && caughtUp && !roundDone ? ALL_FIGHT_CARDS[p.fightDeck[state.fightTurnIndex]?.cardId]?.fighterId : null;
    const note = players[side].standIn && players[side].isAi ? 'Computer plays'
      : gone.includes(side) ? 'Away'
      : building && side !== me && !shared ? (players[side].buildLocked ? 'Card is in' : players[side].crowWaiting ? 'Picks second' : 'Choosing')
      : fighting && caughtUp && waitsForAll(state) && state.ready?.[side] ? 'Ready'
      : p.doubleNextTurn ? 'Next card counts twice' : null;
    return (
      <section key={side} className="tt-team" data-side={side} aria-label={side === me ? 'Your team' : `${p.name}’s team`}>
        <header><h2>{side === me ? 'Your team' : `${p.name}’s team`}</h2>{note && <span>{note === 'Ready' && <Check size={15} aria-hidden="true" />}{note}</span>}</header>
        <div>
          {p.fighters.map((f, fi) => (
            <FighterPanel
              key={f.fighterId} fighter={f} player={p} turn={view.fightTurnIndex} hp={hp[side][fi]} power={power[side][fi]}
              hpChange={!sceneOpen && hpBefore ? hp[side][fi] - hpBefore[side][fi] : 0} powerChange={!sceneOpen && powerBefore ? power[side][fi] - powerBefore[side][fi] : 0} changeKey={step?.id}
              hit={!sceneOpen && step && step.kind !== 'reveal' && step.targetFighterId === f.fighterId ? HITS[step.kind] : undefined}
              mark={onStage.includes(f.fighterId) ? 'In the ring' : coming === f.fighterId ? 'Fights next' : undefined} out={fallen.includes(f.fighterId)}
              className={setup.waveClass('fighters', 'drop')} style={setup.itemStyle('fighters', side * 2 + fi, 110)} onHelp={setHelp}
            />
          ))}
        </div>
      </section>
    );
  });

  const rows = SIDES.map((side) => {
    const p = view.players[side];
    // The two starting cards are printed on the boards for everybody, only their order is a choice.
    const open = over || side === me || (shared && (isMatchStart || (building && holder === p.id)));
    if (building && (builder !== null || (shared && !open))) return null;
    return (
      <CardRow
        key={side} side={side} title={side === me ? 'Your cards' : `${p.name}’s cards`} slots={p.fightDeck} open={open} mine={side === me} turned={view.phase === 'fight' || finished ? view.fightTurnIndex : null} onStage={!caughtUp || finished}
        newUid={building && open && p.buildLocked ? [...p.fightDeck].sort((a, b) => Number(b.uid.replace(/\D/g, '')) - Number(a.uid.replace(/\D/g, '')))[0]?.uid : undefined}
        cardClass={setup.waveClass('decks', 'deal')} cardStyle={(i) => setup.itemStyle('decks', side * 2 + i, 80)} onHelp={setHelp}
      >
        {shared && maySwap(side) && <button type="button" onClick={() => swap(side)}><ArrowLeftRight size={16} aria-hidden="true" /> Swap</button>}
        <small>{p.buildDeck.length} more in the pile</small>
      </CardRow>
    );
  });

  const attacked = !playing && caughtUp && !finished ? clash?.steps?.find((s) => s.kind === 'attack' && s.actorSide !== s.targetSide) : undefined;
  const powerTip = attacked && (
    <CoachTip tips={tips} id="power" title="How hard an attack hits">
      An attack takes as much health as the attacker has Power. Look at the purple cubes next to the health.
    </CoachTip>
  );
  const scene = clash && <FightScene telling={telling} state={state} me={me} onHelp={setHelp} />;
  const scenesOff = () => {
    if (scenesLink !== clash?.no) return setScenesLink(clash?.no ?? 0);
    setCutscenesEnabled(false);
    setScenesLink(0);
  };
  // Whoever is replaced by the computer reads it in the line of the table.
  const seats = players.map(({ id, name, standIn, isAi }, side) => ({ id, name, standIn: standIn && isAi && side !== me }));
  const eager = online && me !== null && lan.lobby?.again?.includes(lan.seatOwners[players[other].id] ?? '') ? `${otherName} would like to play again with other fighters.` : null;

  return (
    <div className="tt-shell" data-phase={building ? 'build' : 'fight'} data-shared={shared || undefined} data-peek={peeking || undefined}>
      <header className="tt-top">
        <h1>Tag Team</h1>
        <p>Round {view.round}</p>
        <ol aria-label="This round">
          <li aria-current={!building && !over ? 'step' : undefined}>Fight</li>
          <li aria-current={building ? 'step' : undefined}>New card</li>
        </ol>
        <button type="button" onClick={() => setLogOpen(true)} aria-label="What happened so far"><ScrollText size={18} aria-hidden="true" /> <span>What happened</span></button>
        <GameMenu
          theme="arena" seed={state.seed} guide={TAG_TEAM_GUIDE} playing={!over} onRules={() => setHelp({ kind: 'rules' })}
          lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
          actions={[
            ...(onSit && !over ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
            { id: 'fight-scenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
            { id: 'pace', label: `Pace of the fights: ${PACES.find((p) => p.speed === player.speed)?.name}`, icon: <Gauge size={15} />, keepOpen: true, onClick: () => player.setSpeed(PACES[(PACES.findIndex((p) => p.speed === player.speed) + 1) % PACES.length].speed) },
            { id: 'rules', label: isPhone ? 'All the rules' : 'All the rules (G)', icon: <BookOpen size={15} />, onClick: () => setHelp({ kind: 'rules' }) },
            ...(isPhone ? [] : [{ id: 'keys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setKeysOpen(true) }]),
          ]}
          onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
        />
      </header>

      {nowBar(false)}

      <main className={`tt-table ${setup.waveClass('board')}`}>
        <div className="tt-teams">{teams}</div>
        <section className={`tt-ring ${setup.waveClass('stage', 'drop')}`} data-quiet={(builder === null && (popUp || !clash)) || undefined} data-wait-build={(building && builder === null) || undefined} aria-label={building ? 'Your new card' : 'The ring'}>
          {builder !== null ? (
            <BuildDock
              player={players[builder]} otherName={players[builder === 0 ? 1 : 0].name} pick={draft.pick} place={draft.place}
              onPick={(pick) => setDraft((d) => ({ ...d, pick }))} onPlace={(place) => setDraft((d) => ({ ...d, place }))} onHelp={setHelp}
            >
              <div className="tc-theme" data-theme="arena">
                <CoachTip tips={tips} id="order" title="Think of the next fight">
                  Your cards are turned over in this order, one after the other. {players[builder === 0 ? 1 : 0].name}’s cards keep their order, too: where did the big attack come?
                </CoachTip>
              </div>
            </BuildDock>
          ) : !building && clash && !sceneOpen ? (
            <div className="tt-inline">{isPhone && playing && <FightVitals telling={telling} me={me} onHelp={setHelp} fallen={fallen} />}{scene}{!cutscenesEnabled && <div className="tc-theme" data-theme="arena">{powerTip}</div>}</div>
          ) : (
            <div className="tt-quiet">
              {newRound && <img src={TT_CUTOUT_ASSETS.cardBackFighter} alt="" />}
              <p>
                {building ? <Hourglass size={34} aria-hidden="true" /> : <Swords size={34} aria-hidden="true" />}
                <strong>{building ? 'A new card for everybody' : over ? endTitle(state, me) : `Round ${view.round}`}</strong>
                {newRound && <span>First card against first card</span>}
              </p>
              {newRound && <img src={TT_CUTOUT_ASSETS.cardBackFighter} alt="" />}
            </div>
          )}
        </section>
        <div className="tt-rows">{rows}</div>
      </main>

      {peeking && (
        <div className="bgh-cs-peek-bar tt-peek" role="status">
          <span className="bgh-cs-peek-label"><Swords size={16} /> <strong>The fight goes on</strong></span>
          <button type="button" className="bgh-cs-btn is-primary" onClick={() => setAside(0)}><Eye size={17} /> Return to the fight <kbd className="bgh-cs-kbd">P</kbd></button>
        </div>
      )}
      {sceneOpen && clash && (
        <ScenePopUp
          title={`Round ${clash.round}, turn ${clash.turnNumber} of ${cardsNow}`} onPeek={() => setAside(clash.no ?? 0)}
          link={<button type="button" className="bgh-cs-link" onClick={scenesOff}>{scenesLink === clash.no ? 'Tap again for no more of these scenes. The menu brings them back.' : 'Turn these scenes off'}</button>}
          foot={nowBar(true)}
        >
          <FightVitals telling={telling} me={me} onHelp={setHelp} fallen={fallen} />
          {scene}
          <div className="tt-tip tc-theme" data-theme="arena">{powerTip}</div>
        </ScenePopUp>
      )}

      <AwayNote lan={lan} seats={seats} waitingFor={waitingFor === null ? null : players[waitingFor].id} onStandIn={(id, on) => standIn(players[0].id === id ? 0 : 1, on)} />
      <SetupStageToast setup={setup} />
      <Moment id={!begun || setup.isAnimating || state.phase !== 'fight' ? 'soon' : state.round} title={roundTitle} text={roundText} theme="arena" hold={!newRound || !caughtUp || Boolean(cover)} />

      {choiceOpen && chooser !== null && <ChoiceDialog key={choiceKey} state={state} side={chooser} title={choiceTitle} choices={question} onChoose={answer} onPeek={() => setChoiceAside(choiceKey)} />}
      {endOpen && (
        <EndWindow
          state={state} me={me} mine={mine.length > 0 ? mine : me !== null ? [me] : []} onLook={() => setEndShut(true)} eager={eager}
          onRematch={() => { const seed = generateCryptoSeed(); mutateShared((s) => askRematch(s, mine, seed), () => true); }}
          next={<NextGame lan={lan} seats={players} onLocal={onNewGame} theme="arena" />}
        />
      )}
      {logOpen && (
        <div className="tt-drawer-back" onClick={() => setLogOpen(false)}>
          <aside className="tt-drawer" role="dialog" aria-modal="true" aria-label="What happened so far" onClick={(e) => e.stopPropagation()}>
            <header><h2>What happened so far</h2><button type="button" onClick={() => setLogOpen(false)} aria-label="Close: What happened so far"><X size={22} /></button></header>
            <ol>
              {state.log.filter((e) => (e.no ?? 0) <= telling.told).map((e) => <li key={e.id} data-kind={e.category}>{e.message}</li>)}
            </ol>
          </aside>
        </div>
      )}
      {keysOpen && <HotkeysGuideModal title="Keys" shortcuts={TAG_TEAM_HOTKEYS} accentColor="#f97316" onClose={() => setKeysOpen(false)} />}
      {help && <TagTeamHelpCard target={help} onClose={() => setHelp(null)} />}
      {cover}
    </div>
  );
};

/** The fight in large, over the table. */
const ScenePopUp: React.FC<{ title: string; link: React.ReactNode; onPeek: () => void; foot: React.ReactNode; children: React.ReactNode }> = ({ title, link, onPeek, foot, children }) => {
  const box = useRef<HTMLDivElement>(null);
  useModalFocusTrap(true, box);
  return (
    <div className="bgh-cs-backdrop tt-pop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="bgh-cs-modal" ref={box}>
        <header>
          <div><h2>{title}</h2>{link}</div>
          <button type="button" className="bgh-cs-btn is-accent" onClick={onPeek}><Eye size={17} aria-hidden="true" /> Peek Board <kbd className="bgh-cs-kbd">P</kbd></button>
        </header>
        {children}
        <footer>{foot}</footer>
      </div>
    </div>
  );
};
