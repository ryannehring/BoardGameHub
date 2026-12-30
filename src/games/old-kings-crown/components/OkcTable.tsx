import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Crown, Gavel, Keyboard, Lightbulb, Map as MapIcon, Milestone, ScrollText, Sparkles, UserPlus, X } from 'lucide-react';
import { readingMs } from '../../../hub/autoCloseCutscenes';
import { HotkeysGuideModal, type HotkeySpec } from '../../../hub/CombatCutsceneShell';
import { FinalCount } from '../../../hub/finalCount';
import { GameMenu } from '../../../hub/GameMenu';
import { CoachTip, useFirstTimeTips, useMatchMemory, type FirstTimeTips } from '../../../hub/partyCoach';
import { TableDialog } from '../../../hub/TableDialog';
import { AskFirst, AwayNote, Moment, TurnLine, useHandOver, useTableTurn } from '../../../hub/tableCoach';
import { NextGame } from '../../../hub/tableRoom';
import { holdTaps } from '../../../hub/taps';
import { useAwaySeats } from '../../../hub/useAwaySeats';
import type { useLanRoom } from '../../../hub/useLanRoom';
import { listNames } from '../../../hub/words';
import { SetupStageToast, useSetupChoreography } from '../../../hub/useSetupChoreography';
import { isTypingInInput, useCutscenesPreference } from '../../../hub/useTabletopPreferences';
import { PHONE_LANDSCAPE_QUERY, useMediaQuery } from '../../../hub/useViewport';
import { computerToMove, playComputerStep } from '../ai';
import { ALL_KINGDOM_CARDS, COMMAND_WORDS, COUNCIL_IDS, FACTION_CARDS, FACTIONS, LOCATIONS, REGION_IDS, REGIONS } from '../data';
import { applyOkcAction } from '../engine';
import { OKC_GUIDE } from '../guide';
import { influenceOf, nextStep, powerFor, usablePowers, whyNot, type Power } from '../powers';
import {
  atPlace,
  count,
  councilName,
  getCardLore,
  getCardVotes,
  getCouncilVotes,
  getEffectiveCardDef,
  inRegion,
  named,
  placedCards,
  playerHasKingdom,
  priceOf,
  titleOf,
  whoMustAct,
} from '../rules';
import { badgeLetters, finalRows, momentOf, newsFor, stageName, tieReason, turnLine, wordsFor, type Words } from '../tell';
import type { CardInstance, CouncilId, LocationId, OkcAction, OkcState, RegionId, Step } from '../types';
import { Badge, badgeImage, cardImage, colorOf, Seal, showIt, type InspectTarget } from './OkcBits';
import { OkcCouncils } from './OkcCouncils';
import { OkcDock, type DockButton } from './OkcDock';
import { OkcInspect, OkcPlace } from './OkcInspect';
import { OkcMap, type MapTargets } from './OkcMap';
import { OkcRealm } from './OkcRealm';
import { OkcRoad } from './OkcRoad';
import { OkcRules } from './OkcRules';
import { bidSceneMs, BidScene, ClashScene, clashSceneMs } from './OkcScenes';
import { OkcSheet } from './OkcSheet';

const HOTKEYS: HotkeySpec[] = [
  { keys: ['1', '–', '9'], label: 'Pick a hand card, or put it back' },
  { keys: ['Enter'], label: 'The yellow button' },
  { keys: ['G'], label: 'Rules and all cards' },
  { keys: ['L'], label: 'What happened so far' },
  { keys: ['C'], label: 'Turn the scenes on or off' },
  { keys: ['P'], label: 'Look at the board during a scene' },
  { keys: ['Esc'], label: 'Close, or choose again' },
  { keys: ['?'], label: 'This list' },
];

/** Each line stays long enough to be read. */
const SETUP_LINE_MS = 1100;
const SETUP_WAVES = [
  { id: 'map', label: 'Three regions, each with two places', delayMs: 0 },
  { id: 'road', label: 'Four Kingdom cards lie on the Great Road', delayMs: SETUP_LINE_MS },
  { id: 'hand', label: 'Everybody gets six cards', delayMs: 2 * SETUP_LINE_MS },
];

/** For each step of a computer player: long enough for a piece to travel, and for the eye to go with it. */
const SMALL_STEP_MS = 1300;
/** After something that is told in the line, there is time to read it. */
const TOLD_STEP_MS = 2200;
/** Several people share a device: whoever has moved sees what came of it, before the cover comes. */
const SEE_RESULT_MS = 2200;

const TABS = [
  { id: 'map', label: 'Map', Icon: MapIcon },
  { id: 'road', label: 'Road', Icon: Milestone },
  { id: 'councils', label: 'Councils', Icon: Gavel },
  { id: 'realm', label: 'Realm', Icon: Crown },
  { id: 'log', label: 'Log', Icon: ScrollText },
] as const;
type Tab = (typeof TABS)[number]['id'];

/** Where it happens in this part of the year. */
const homeOf = (state: OkcState): Tab =>
  state.phase === 'spring_bids' || state.phase === 'spring_resolve_bids' ? 'road' : state.phase === 'autumn_actions' ? 'councils' : 'map';

const shortRegion = (id: RegionId) => REGIONS.find((r) => r.id === id)!.name.replace('The ', '');

/** Something chosen on this screen. It is over as soon as `step` changes. */
function useChoice<T>(step: string, start: T): [T, (next: T) => void] {
  const [choice, setChoice] = useState({ step, value: start });
  return [choice.step === step ? choice.value : start, (value) => setChoice({ step, value })];
}

/** A power that is being used: the picks so far, step by step, and what is picked in this step. */
interface Using { id: string; trail: string[][][]; now: string[] }
const begin = (id: string): Using => ({ id, trail: [[]], now: [] });

/** What the last button of a power says. */
function goWord(id: string, power: Power): string {
  const [kind, what] = id.split(':');
  switch (kind) {
    case 'road': return `Take ${power.name}`;
    case 'steal': return power.name;
    case 'place': return `Take ${atPlace(what as LocationId)}`;
    case 'buy': return `Buy it for ${priceOf(id.slice(4))} Lore`;
    case 'cmd': return COMMAND_WORDS[what as keyof typeof COMMAND_WORDS]?.word ?? 'Use it';
    case 'council': return what === 'secrets' ? 'Put it there' : 'Bring them back';
    case 'q': return 'Done';
    default: return 'Use it';
  }
}

interface OkcTableProps {
  state: OkcState;
  lan: ReturnType<typeof useLanRoom<OkcState>>;
  onNewGame: () => void;
  onBackHome: () => void;
  /** Somebody who only watches wants to play after all. */
  onSit?: () => void;
}

export const OkcTable: React.FC<OkcTableProps> = ({ state: live, lan, onNewGame, onBackHome, onSit }) => {
  const { cutscenesEnabled, setCutscenesEnabled, toggleCutscenes } = useCutscenesPreference('old-kings-crown');
  const tips = useFirstTimeTips('old-kings-crown');
  const wide = useMediaQuery('(min-width: 1240px) and (min-height: 600px)');
  const middle = useMediaQuery('(min-width: 900px) and (min-height: 600px)') && !wide;
  const side = useMediaQuery(PHONE_LANDSCAPE_QUERY);
  const layout = wide ? 'wide' : middle ? 'middle' : side ? 'side' : 'phone';
  const { seed } = live;

  // ---- Scenes. A page that has just been opened starts with the next one. ----
  const [seenBids, setSeenBids] = useMatchMemory('okc.seenBids', seed, live.bidReport?.id ?? 0);
  const [seenClash, setSeenClash] = useMatchMemory('okc.seenClash', seed, live.clashReport?.id ?? 0);
  const [told, setTold] = useState(0);
  const [peeking, setPeeking] = useState(false);
  const clash = live.clashReport && live.clashReport.id > seenClash && live.clashReport.round === live.round ? live.clashReport : null;
  const bids = !clash && live.bidReport && live.bidReport.id > seenBids && live.bidReport.round === live.round && live.phase.startsWith('spring') ? live.bidReport : null;
  const scene = cutscenesEnabled && live.phase !== 'game_over' ? (clash ?? bids) : null;
  const closeScene = () => {
    setPeeking(false);
    if (bids) setSeenBids(bids.id);
    if (clash) setSeenClash(clash.id);
  };
  // whoever turns them on again starts with the next one
  useEffect(() => { if (!cutscenesEnabled && (clash || bids)) closeScene(); }, [cutscenesEnabled, clash?.id, bids?.id]);
  /** Until the scene has told the result, the table behind it stays as it was. */
  const before = useRef(live);
  if (!scene || told === scene.id) before.current = live;
  const state = before.current;

  // ---- Who is at this device ----
  const online = Boolean(lan.roomId);
  const playing = state.phase !== 'game_over';
  const persons = state.players.filter((p) => !p.isAi || p.standIn);
  const shared = !online && persons.length > 1;
  const acting = whoMustAct(state);
  const actor = shared ? acting.map((id) => persons.find((p) => p.id === id)).find((p) => p && !p.isAi) ?? null : null;
  const secret = shared && playing && (
    state.phase === 'spring_bids' || state.phase === 'spring_region_cards' || Boolean(state.questions?.some((q) => ['raided', 'necropolis', 'tourney', 'spy', 'innkeeper'].includes(q.kind)))
  );
  const secretKey = secret ? `${seed} ${state.round} ${state.phase} ${state.questions?.[0]?.id ?? ''}` : 'open';
  const [seenResult, setSeenResult] = useState(secretKey);
  useEffect(() => {
    if (seenResult === secretKey) return;
    const timer = window.setTimeout(() => setSeenResult(secretKey), secret ? SEE_RESULT_MS : 0);
    return () => window.clearTimeout(timer);
  }, [secretKey, seenResult, secret]);
  const next = secret && (seenResult !== secretKey || scene) ? null : actor;
  const handOver = useHandOver(next && { id: next.id, name: next.name }, secret, 'temple', secretKey);
  const meId = online ? lan.controlledPlayerId : shared ? handOver.holder : persons[0]?.id ?? null;
  const me = state.players.find((p) => p.id === meId) ?? null;
  /** "You" is only clear on a device of one's own. */
  const youId = shared ? null : meId;
  const words = wordsFor(state.players, youId);
  const mine = Boolean(playing && me && !me.isAi && acting.includes(me.id));
  useTableTurn({ mine, online, name: 'The Old King’s Crown' });

  // ---- What is chosen on this screen ----
  const step = [state.round, state.phase, state.currentClashIndex, state.tieRound ?? 0, me?.id].join(' ');
  const question = mine ? state.questions?.find((q) => q.playerId === me!.id) : undefined;
  /** Other buttons lie under the finger from now on. */
  const asked = mine ? `${step} ${question?.id ?? ''}` : '';
  useLayoutEffect(() => { if (asked) holdTaps(); }, [asked]);
  const [pickedUid, setPicked] = useChoice<string | null>(step, null);
  const [laid, setLaid] = useChoice<Partial<Record<RegionId, string>>>(step, {});
  const [place, setPlace] = useChoice<LocationId | null>(step, null);
  const [order, setOrder] = useChoice<RegionId[]>(step, []);
  const [handOpen, setHandOpen] = useChoice(step, false);
  const [using, setUsing] = useChoice<Using | null>(`${step} ${question?.id ?? ''}`, null);
  const [listOpen, setListOpen] = useChoice<'powers' | 'buy' | null>(step, null);
  const [asking, setAsking] = useChoice<'keep' | 'autumn' | null>(step, null);
  const picked = me?.hand.find((c) => c.uid === pickedUid) ?? null;

  const [inspect, setInspect] = useState<InspectTarget | null>(null);
  const [placeInfo, setPlaceInfo] = useState<LocationId | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [hotkeysOpen, setHotkeysOpen] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const viewed = state.players.find((p) => p.id === viewing) ?? me ?? state.players[0];

  const home = homeOf(state);
  const [tab, setTab] = useState<Tab>(home);
  useEffect(() => { setTab(home); }, [home, state.round]);
  /** On a wide screen the road and the councils share a column. It turns to where something is to be done. */
  const column = useRef<HTMLDivElement>(null);
  useEffect(() => { if (wide && home !== 'map') showIt(column.current?.children[home === 'councils' ? 1 : 0], 'start'); }, [home, wide, mine]);

  /** Nobody has moved yet: the table is laid out in front of everybody. */
  const fresh = live.round === 1 && live.phase === 'spring_bids' && live.players.every((p) => !p.bidCard);
  const setupAnim = useSetupChoreography({ matchKey: String(seed), waves: SETUP_WAVES, enabled: fresh, settleDurationMs: SETUP_LINE_MS });
  const covered = Boolean((scene && !peeking) || inspect || placeInfo || rulesOpen || logOpen || hotkeysOpen || asking || handOver.cover);

  const travel = { board: `${seed} ${layout} ${shared ? me?.id : ''}`, hold: Boolean(scene && !peeking) || Boolean(handOver.cover) };

  // ---- Moves ----
  const { mutateShared, runsComputers } = lan;
  const act = (action: OkcAction) => mutateShared(
    (now) => tryIt(now, action),
    // The step may be over by the time this arrives: then it must not count for the next one.
    (then, now) => now.round === then.round && now.phase === then.phase && now.currentClashIndex === then.currentClashIndex && (now.tieRound ?? 0) === (then.tieRound ?? 0),
  );
  const use = (id: string) => {
    setListOpen(null);
    setPicked(null);
    setUsing(begin(id));
  };

  // ---- The power, the place or the question that is open now ----
  const asks: Using | null = question ? (using?.id === `q:${question.id}` ? using : begin(`q:${question.id}`)) : mine ? using : null;
  const flow = asks && me ? flowOf(state, me, asks, words) : null;
  /** Where there is no choice, only the button is left to tap. */
  const forced = flow?.step && flow.step.kind !== 'option' && flow.step.min > 0 && flow.step.choices.length <= flow.step.min;
  const open = asks && forced ? { ...asks, now: flow.step!.choices.map((c) => c.id) } : asks;
  const goOn = (picks: string[]) => {
    if (!open || !flow || !me) return;
    const all = flow.step ? [...flow.picks, picks] : flow.picks;
    const after = flow.after(all);
    if (after.step) {
      setUsing({ id: open.id, trail: [...open.trail, all], now: [] });
      return;
    }
    if (open.id.startsWith('govern:')) act({ type: 'AUTUMN_GOVERN', playerId: me.id, cardUid: open.id.slice(7), council: picks[0] as CouncilId });
    else if (open.id === 'journey') act({ type: 'AUTUMN_JOURNEY', playerId: me.id, cardUid: picks[0] });
    else act({ type: 'USE_POWER', playerId: me.id, power: open.id, picks: after.picks });
    setUsing(null);
    setPicked(null);
  };

  // ---- What the map asks for ----
  const phase = state.phase;
  const free = mine && !question && !flow;
  /** Whose things can be used on this screen. */
  const owner = me && !me.isAi ? me : null;
  const need = me ? Math.min(3, me.hand.length) : 0;
  const pickNow = (id: string) => {
    if (!open || !flow?.step) return;
    const { max } = flow.step;
    setUsing({ ...open, now: open.now.includes(id) ? open.now.filter((x) => x !== id) : max === 1 ? [id] : [...open.now, id].slice(-max) });
  };
  const targets: MapTargets | null = flow?.step && (flow.step.kind === 'region' || flow.step.kind === 'place')
    ? { kind: flow.step.kind, ids: flow.step.choices.map((c) => c.id), picked: open!.now, label: 'Choose this one', onTap: pickNow }
    : !free ? null
    : phase === 'spring_heralds' ? { kind: 'place', ids: Object.keys(LOCATIONS), picked: place ? [place] : [], label: '', onTap: (id) => setPlace(id === place ? null : (id as LocationId)) }
    : phase === 'spring_region_cards' && picked ? { kind: 'region', ids: REGION_IDS, picked: REGION_IDS.filter((r) => laid[r] === picked.uid), label: 'Lay it here', onTap: (id) => layCard(id as RegionId) }
    : phase === 'summer_clash_order' && order.length < 3 ? { kind: 'region', ids: REGION_IDS.filter((r) => !order.includes(r)), picked: [], label: `Battle ${order.length + 1}`, onTap: (id) => fightNext(id as RegionId) }
    : phase === 'summer_claim_reward' ? { kind: 'place', ids: REGIONS.find((r) => r.id === state.clashOrder![state.currentClashIndex])!.locations, picked: [], label: '', onTap: (id) => use(`place:${id}`) }
    : null;
  function layCard(region: RegionId) {
    if (!picked) return;
    const rest = Object.fromEntries(Object.entries(laid).filter(([r, uid]) => uid !== picked.uid && r !== region));
    setLaid(laid[region] === picked.uid ? rest : { ...rest, [region]: picked.uid });
    setPicked(null);
  }
  /** After two regions the third one is clear. */
  function fightNext(region: RegionId) {
    const so = [...order, region];
    setOrder(so.length === 2 ? [...so, REGION_IDS.find((r) => !so.includes(r))!] : so);
  }
  /** Three cards for three regions; with fewer cards the player chooses the regions. */
  const laidCount = Object.values(laid).filter(Boolean).length;

  // ---- The buttons under the map ----
  const usable = free && me ? usablePowers(state, me) : [];
  const useful = usable.filter((id) => !/^(road|steal|place|q):/.test(id));
  const buys = useful.filter((id) => id.startsWith('buy:'));
  const powers = useful.filter((id) => !id.startsWith('buy:'));
  const buttons: DockButton[] = [];
  if (free && me) {
    const strongest = [...me.hand].sort((a, b) => getEffectiveCardDef(b).strength - getEffectiveCardDef(a).strength).slice(0, 3);
    if (['spring_actions', 'summer_clash_day', 'autumn_actions'].includes(phase) && !picked) {
      const direct = wide ? 3 : 1;
      if (powers.length <= direct) for (const id of powers) buttons.push({ id, label: powerFor(state, me, id)!.name, onTap: () => use(id) });
      else buttons.push({ id: 'powers', label: `Use a power (${powers.length})`, onTap: () => setListOpen('powers') });
      if (buys.length) buttons.push({ id: 'buy', label: `Spend ${me.lore} Lore`, onTap: () => setListOpen('buy') });
    }
    switch (phase) {
      case 'spring_bids':
        buttons.push({ id: 'bid', go: true, off: !picked, label: picked ? `Bid ${named(picked)}` : 'Tap the card you want to bid', onTap: () => picked && act({ type: 'SUBMIT_BID', playerId: me.id, cardUid: picked.uid }) });
        break;
      case 'spring_resolve_bids':
        if (!wide && tab !== 'road') buttons.push({ id: 'road', go: true, label: 'Choose a Kingdom card', onTap: () => setTab('road') });
        break;
      case 'spring_heralds':
        buttons.push({ id: 'herald', go: true, off: !place, label: place ? `Send your Herald to ${atPlace(place)}` : 'Tap a place on the map', onTap: () => place && act({ type: 'PLACE_HERALD', playerId: me.id, location: place }) });
        break;
      case 'spring_region_cards':
        // on a phone the three regions do not fit on the screen together
        if (picked) {
          for (const r of REGION_IDS) buttons.push({ id: r, go: true, label: shortRegion(r), onTap: () => layCard(r) });
          break;
        }
        if (laidCount < need) buttons.push({ id: 'fill', label: 'Fill in my 3 strongest', onTap: () => { setLaid(Object.fromEntries(strongest.map((c, i) => [REGION_IDS[i], c.uid]))); setPicked(null); } });
        else buttons.push({ id: 'again', label: 'Start again', onTap: () => { setLaid({}); setPicked(null); } });
        buttons.push({ id: 'lay', go: true, off: laidCount < need, label: laidCount < need ? `${laidCount} of ${need} laid` : need === 1 ? 'Confirm this card' : `Confirm these ${need} cards`, onTap: () => act({ type: 'SUBMIT_REGION_CARDS', playerId: me.id, assignments: laid }) });
        break;
      case 'spring_actions':
        buttons.push({ id: 'end', go: true, label: 'End my spring turn', onTap: () => act({ type: 'PASS_STEP', playerId: me.id }) });
        break;
      case 'summer_clash_order':
        if (order.length) buttons.push({ id: 'again', label: 'Start again', onTap: () => setOrder([]) });
        if (order.length < 3) for (const r of REGION_IDS.filter((x) => !order.includes(x))) buttons.push({ id: r, go: true, label: shortRegion(r), onTap: () => fightNext(r) });
        else buttons.push({ id: 'order', go: true, label: 'Start the battles', onTap: () => act({ type: 'SET_CLASH_ORDER', playerId: me.id, order: order as [RegionId, RegionId, RegionId] }) });
        break;
      case 'summer_clash_day':
        buttons.push({ id: 'pass', go: true, label: 'Pass', onTap: () => act({ type: 'PASS_STEP', playerId: me.id }) });
        break;
      case 'summer_clash_tiebreak':
        buttons.push({ id: 'none', label: 'Add nothing', onTap: () => act({ type: 'SUBMIT_TIEBREAK', playerId: me.id, cardUid: null }) });
        buttons.push({ id: 'add', go: true, off: !picked, label: picked ? `Add ${named(picked)}` : 'Tap a hand card', onTap: () => picked && act({ type: 'SUBMIT_TIEBREAK', playerId: me.id, cardUid: picked.uid }) });
        break;
      case 'summer_claim_reward':
        for (const l of REGIONS.find((r) => r.id === state.clashOrder![state.currentClashIndex])!.locations) buttons.push({ id: l, go: true, label: `${LOCATIONS[l].name}: ${influenceOf(state, me, l)} Influence`, onTap: () => use(`place:${l}`) });
        break;
      case 'autumn_actions': {
        if (picked) {
          const votes = getCardVotes(state, me, picked);
          const lore = getCardLore(state, me, picked);
          buttons.push({ id: 'govern', go: true, off: me.governedThisRound || votes < 1, label: me.governedThisRound ? 'One card a year to a council' : votes < 1 ? 'No vote for a council' : `To a council: ${count(votes, 'vote')}`, onTap: () => setUsing(begin(`govern:${picked.uid}`)) });
          buttons.push({ id: 'journey', go: true, off: me.journeyedThisRound || lore < 1, label: me.journeyedThisRound ? 'One journey a year' : lore < 1 ? 'No Lore from a journey' : `On a journey: ${lore} Lore`, onTap: () => act({ type: 'AUTUMN_JOURNEY', playerId: me.id, cardUid: picked.uid }) });
          break;
        }
        if (!me.journeyedThisRound && playerHasKingdom(me, 'kg_adventuring_party') && placedCards(state, me.id).some(({ rc }) => getCardLore(state, me, rc.card) > 0)) {
          buttons.push({ id: 'journey', label: 'A journey from the map', onTap: () => setUsing(begin('journey')) });
        }
        const could = me.hand.some((c) => getCardVotes(state, me, c) > 0 || getCardLore(state, me, c) > 0);
        buttons.push({ id: 'end', go: true, label: 'End my autumn turn', onTap: () => (could && !me.governedThisRound && !me.journeyedThisRound ? setAsking('autumn') : act({ type: 'PASS_STEP', playerId: me.id })) });
      }
    }
  }

  // ---- Computer players. One device moves them: the host's, or another one while the host is gone. ----
  const lastTold = useRef(live.log[live.log.length - 1]?.id ?? 0);
  const lastReport = useRef(Math.max(live.bidReport?.id ?? 0, live.clashReport?.id ?? 0));
  const waitUntil = useRef(0);
  const computerMoves = live.phase !== 'game_over' && computerToMove(live) !== null && runsComputers && !setupAnim.isAnimating && (online || !(covered || scene));
  useEffect(() => {
    // The others read a new scene as well, and nobody knows when they are done.
    const newest = Math.max(live.bidReport?.id ?? 0, live.clashReport?.id ?? 0);
    if (online && newest > lastReport.current) {
      const everyone = wordsFor(live.players, null);
      const waitMs = newest === live.clashReport?.id && live.clashReport
        ? clashSceneMs(live.clashReport, live, everyone)
        : live.bidReport
          ? bidSceneMs(live.bidReport, live, everyone)
          : 0;
      waitUntil.current = Date.now() + waitMs;
    }
    lastReport.current = newest;
    const line = live.log[live.log.length - 1];
    const isNews = Boolean(line && line.id > lastTold.current);
    lastTold.current = line?.id ?? 0;
    if (!computerMoves) return;
    const timer = window.setTimeout(() => {
      // Chosen from the newest table: another device may have moved in the meantime.
      mutateShared((now) => (computerToMove(now) ? playComputerStep(now) : now), undefined, true);
    }, Math.max(isNews ? Math.max(TOLD_STEP_MS, Math.min(4200, readingMs(line!.text))) : SMALL_STEP_MS, waitUntil.current - Date.now()));
    return () => window.clearTimeout(timer);
  }, [live, computerMoves, mutateShared, online]);

  // The cards of the people here come into a hand sooner or later. Then their pictures are there at once.
  useEffect(() => {
    const seats = [...live.players].sort((a, b) => Number(b.id === meId) - Number(a.id === meId));
    for (const p of seats) {
      for (const c of Object.values(FACTION_CARDS)) if (c.faction === p.faction) Object.assign(new Image(), { fetchPriority: 'low', src: cardImage(c.id) });
    }
  }, [seed]);

  // ---- The big moments ----
  const [begun, setBegun] = useMatchMemory('okc.begun', seed, !fresh);
  useEffect(() => { if (!begun) setBegun(true); }, [begun]);
  const moment = momentOf(state, words);
  const [counted, setCounted] = useMatchMemory('okc.counted', seed, false);
  const countRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (live.phase !== 'game_over' || counted) return;
    const el = countRef.current;
    if (!el) return;
    const check = () => {
      if (el.querySelector('.fc-root[data-over], .fc-back')) setCounted(true);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-over'] });
    return () => observer.disconnect();
  }, [live.phase, counted, setCounted]);

  // ---- Keyboard ----
  const goButton = buttons.filter((b) => b.go && !b.off);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Scenes and dialogs of the hub have their own keys.
      if (scene || hotkeysOpen || handOver.cover || document.querySelector('dialog[open]') || (!playing && !counted)) return;
      const key = e.key.toLowerCase();
      if (key === 'escape') {
        if (listOpen) setListOpen(null);
        else if (using && !question) setUsing(null);
        else if (picked) setPicked(null);
        else if (place) setPlace(null);
      } else if (key === '?') setHotkeysOpen(true);
      else if (key === 'g') setRulesOpen(true);
      else if (key === 'l') setLogOpen(true);
      else if (key === 'c') toggleCutscenes();
      else if (/^[1-9]$/.test(key) && me && picking && !flow) {
        const card = me.hand[Number(key) - 1];
        if (card) setPicked(card.uid === pickedUid ? null : card.uid);
      } else if (key === 'enter' && goButton.length === 1 && !flow && !listOpen) {
        if (e.target instanceof Element && e.target.closest('button, a, summary')) return;
        e.preventDefault();
        goButton[0].onTap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // ---- The parts of the table ----
  const picking = free && ['spring_bids', 'spring_region_cards', 'summer_clash_tiebreak', 'autumn_actions'].includes(phase);
  const away = useAwaySeats(lan.here, lan.seatOwners);
  const waitsFor = acting.filter((id) => id !== meId);
  const tip = (id: string, title: string, text: string) => mine && !question && (
    !wide && !middle
      ? <PhoneTip tips={tips} id={id} title={title}>{text}</PhoneTip>
      : <div className="tc-theme okc-tip" data-theme="temple"><CoachTip tips={tips} id={id} title={title}>{text}</CoachTip></div>
  );
  const menu = (
    <GameMenu
      theme="temple" seed={seed} guide={OKC_GUIDE} playing={playing} onRules={() => setRulesOpen(true)}
      lan={online ? { roomId: lan.roomId, connected: lan.connected, unsent: lan.unsent, clientsCount: lan.clientsCount } : null}
      actions={[
        ...(onSit && playing ? [{ id: 'sit', label: 'Take a seat', icon: <UserPlus size={15} />, onClick: onSit }] : []),
        { id: 'cutscenes', label: `Cutscenes: ${cutscenesEnabled ? 'ON' : 'OFF'}`, icon: <Sparkles size={15} />, keepOpen: true, onClick: toggleCutscenes },
        { id: 'rules', label: 'Rules and all cards', icon: <BookOpen size={15} />, onClick: () => setRulesOpen(true) },
        { id: 'log', label: 'What happened so far', icon: <ScrollText size={15} />, onClick: () => setLogOpen(true) },
        ...(wide ? [{ id: 'hotkeys', label: 'Keys (?)', icon: <Keyboard size={15} />, onClick: () => setHotkeysOpen(true) }] : []),
      ]}
      onNewGame={online ? undefined : onNewGame} onBackHome={onBackHome}
    />
  );
  const eager = state.players.filter((p) => p.id !== meId && lan.lobby?.again?.includes(lan.seatOwners[p.id])).map((p) => p.name);
  const news = !playing ? (counted && eager.length ? `${listNames(eager)} ${eager.length > 1 ? 'want' : 'wants'} to play again.` : null) : newsFor(state, meId, words);
  const line = (
    <TurnLine theme="temple" className="okc-line" mine={mine} last={lan.error ?? news}>
      <em>Year {state.round} of {state.maxRounds} · {stageName(state)}</em>
      {turnLine(state, meId, words, { shared, counted, laid: laidCount, ordered: order.length, powers: powers.length > 0, buys: buys.length > 0, steals: usable.some((id) => id.startsWith('steal:')), place: place ? atPlace(place) : undefined, card: picked ?? undefined, question: question && flow?.power.name, using: Boolean(flow && !question) })}
    </TurnLine>
  );
  const letters = badgeLetters(state.players.map((p) => p.name));
  const chips = (
    <ol className="okc-chips" aria-label="The players, in turn order">
      {state.orderTrack.map((id) => {
        const p = state.players.find((x) => x.id === id)!;
        return (
          <li key={id} data-glide-spot={`chip-${id}`}>
            <button
              type="button" style={colorOf(p.faction)} data-acts={(playing && acting.includes(id)) || undefined} data-me={id === youId || undefined} aria-label={`${words.name(id)}, ${p.influence} Influence. Show the realm.`}
              onClick={() => { setViewing(id); if (!wide) setTab('realm'); }}
            >
              <Badge letters={letters[state.players.indexOf(p)]} people={p.faction} />
              <span>{words.name(id)}</span>
              <Seal n={p.influence} />
            </button>
          </li>
        );
      })}
    </ol>
  );
  /** Beside the map where there is room, so that all three regions stay on the screen. */
  const mapTip =
    phase === 'spring_heralds' ? tip('herald', 'Your Herald', 'Everybody sees where it stands. It only helps if you win the battle there and take that very place.')
    : phase === 'spring_region_cards' ? tip('lay', 'Three hidden cards', 'A strong card in one region is missing in another. Nobody sees them before the battle.')
    : phase === 'spring_actions' ? tip('supporters', 'Supporters', 'Each is 1 strength in the first battle of its region. In winter those on the map are lost, and the Council of Oaths brings them back.')
    : phase === 'summer_clash_day' && tip('day', 'The day of a battle', 'All cards lie open, and you may still use a power here. When everybody has passed, night falls: Deadly cards kill first, and then the strength is counted.');
  const laidCards = Object.fromEntries(Object.entries(laid).flatMap(([r, uid]) => { const c = me?.hand.find((x) => x.uid === uid); return c ? [[r, c]] : []; }));
  const look = (target: InspectTarget) => setInspect(target);
  const panels: Record<Tab, React.ReactNode> = {
    map: (
      <div className={`okc-map-panel ${setupAnim.waveClass('map')}`} key="map">
        {!wide && !middle && mapTip}
        <OkcMap
          state={state} me={me} words={words} targets={targets} laid={laidCards} order={order} placing={free && phase === 'spring_actions'} open={!shared || secret || handOpen}
          onSupporter={(region, by) => me && act(by > 0 ? { type: 'PLACE_SUPPORTERS', playerId: me.id, region, count: 1 } : { type: 'TAKE_BACK_SUPPORTER', playerId: me.id, region })}
          onLook={look} onPlace={setPlaceInfo} travel={travel}
        />
      </div>
    ),
    road: (
      <div className={setupAnim.waveClass('road')} key="road">
        <OkcRoad
          state={state} me={me} words={words} choosing={free && phase === 'spring_resolve_bids'} onUse={use} onKeep={() => setAsking('keep')} onLook={look} travel={travel}
          tip={phase === 'spring_bids' && tip('bid', 'Which card should you bid?', 'A strong one chooses first. But if you take a Kingdom card, your bid card is gone from your hand, and you miss it in this summer’s battles.')}
        />
      </div>
    ),
    councils: (
      <OkcCouncils
        key="councils" state={state} me={me} words={words} card={free && phase === 'autumn_actions' && !me!.governedThisRound ? picked : null} onUse={use} onLook={look} travel={travel}
        onSend={(council) => me && picked && act({ type: 'AUTUMN_GOVERN', playerId: me.id, cardUid: picked.uid, council })}
        tip={phase === 'autumn_actions' && tip('autumn', 'What is autumn for?', 'A card in a council works for you every year. A card on a journey is lost, but it brings Lore for the strong cards in your realm.')}
      />
    ),
    realm: <OkcRealm key="realm" state={state} player={viewed} me={owner} words={words} travel={travel} onView={setViewing} onUse={use} onLook={look} />,
    log: <OkcLog key="log" state={state} words={words} />,
  };
  const dots: Partial<Record<Tab, boolean>> = {
    map: Boolean(targets) || (free && phase === 'spring_actions' && me!.supportersReady > 0),
    road: free && phase === 'spring_resolve_bids',
    councils: free && phase === 'autumn_actions' && ((picked !== null && !me!.governedThisRound && getCardVotes(state, me!, picked) > 0) || powers.some((id) => id.startsWith('council:'))),
    realm: useful.some((id) => !id.startsWith('council:') && !id.startsWith('cmd:')),
  };
  const shownTab = middle && tab === 'map' ? 'realm' : tab;
  const tabs = (
    <nav className="okc-tabs" aria-label="Parts of the table">
      {TABS.filter((t) => !(middle && t.id === 'map')).map(({ id, label, Icon }) => (
        <button key={id} type="button" aria-pressed={shownTab === id} data-dot={dots[id] || undefined} onClick={() => { setTab(id); if (id === 'realm') setViewing(null); }}><Icon size={18} aria-hidden="true" />{label}</button>
      ))}
    </nav>
  );
  const handClosed = shared && !secret && !handOpen && me && mine && picking ? { label: `${me.name}: show my hand`, onOpen: () => setHandOpen(true) } : null;
  const showsHand = me && playing && (!shared || secret || handOpen) ? me.hand : null;
  const dock = flow && open ? (
    <OkcSheet
      state={state} words={words} title={flow.power.name} text={flow.power.text} step={flow.step} now={open.now} go={flow.go}
      last={!flow.step || (open.now.length >= flow.step.min && flow.after([...flow.picks, open.now]).step === null)}
      onNow={(now) => setUsing({ ...open, now })} onNext={goOn}
      onBack={open.trail.length > 1 ? () => setUsing({ id: open.id, trail: open.trail.slice(0, -1), now: [] }) : undefined}
      onClose={question ? undefined : () => setUsing(null)}
    />
  ) : listOpen && me ? (
    <section className="okc-sheet" role="group" aria-label={listOpen === 'buy' ? 'Spend your Lore' : 'Use a power'}>
      <header>
        <h2>{listOpen === 'buy' ? `Spend your ${me.lore} Lore` : 'What do you want to use?'}</h2>
        <button type="button" onClick={() => setListOpen(null)} aria-label="Close"><X size={22} /></button>
      </header>
      <div className="okc-sheet-body okc-list">
        {(listOpen === 'buy' ? buys : powers).map((id) => {
          const power = powerFor(state, me, id)!;
          return <button key={id} type="button" onClick={() => use(id)}><strong>{power.name}{id.startsWith('buy:') && `: ${priceOf(id.slice(4))} Lore`}</strong><span>{power.text}</span></button>;
        })}
      </div>
    </section>
  ) : (
    <OkcDock
      hand={showsHand} closed={handClosed} picked={pickedUid} picking={picking} buttons={buttons} travel={travel}
      tags={Object.fromEntries(Object.entries(laid).map(([r, uid]) => [uid, shortRegion(r as RegionId)]))}
      onPick={(uid) => setPicked(uid === pickedUid ? null : uid)} onLook={(card) => setInspect({ kind: 'card', card })}
    />
  );

  return (
    <div className="okc-table" data-layout={layout}>
      <AwayNote
        lan={lan} seats={live.players} waitingFor={live.phase === 'game_over' ? null : waitsFor.find((id) => away.has(id)) ?? waitsFor[0] ?? null}
        onStandIn={(playerId, on) => mutateShared((now) => tryIt(now, { type: 'STAND_IN', playerId, on }), () => true, true)}
      />
      <header className="okc-top">
        {wide && <strong>The Old King’s Crown</strong>}
        {chips}
        {menu}
      </header>
      {line}
      {wide ? (
        <main>
          <div ref={column}>{panels.road}{panels.councils}</div>
          <div>{panels.map}</div>
          <div>{mapTip}{panels.realm}</div>
        </main>
      ) : middle ? (
        <main>
          <div>{panels.map}</div>
          <div>{mapTip}{tabs}<div key={shownTab}>{panels[shownTab]}</div></div>
        </main>
      ) : (
        <>
          {tabs}
          <main key={tab}>{panels[tab]}</main>
        </>
      )}
      <div className={`okc-bottom ${setupAnim.waveClass('hand')}`} data-over={!playing || undefined}>{dock}</div>

      <SetupStageToast setup={setupAnim} />
      <Moment id={begun ? moment.id : 'setup'} theme="temple" hold={setupAnim.isAnimating || covered || !playing} title={moment.title} text={moment.text} />
      {handOver.cover}

      {scene && clash === scene && (
        <ClashScene report={clash!} state={live} words={words} peeking={peeking} onPeek={() => setPeeking((v) => !v)} onTold={() => setTold(clash!.id)} onClose={closeScene} onOff={() => setCutscenesEnabled(false)} />
      )}
      {scene && bids === scene && (
        <BidScene report={bids!} state={live} words={words} peeking={peeking} onPeek={() => setPeeking((v) => !v)} onTold={() => setTold(bids!.id)} onClose={closeScene} onOff={() => setCutscenesEnabled(false)} />
      )}

      {asking === 'keep' && me?.bidCard && (
        <AskFirst title="Take nothing this year?" yes="Take nothing" theme="temple" onNo={() => setAsking(null)} onYes={() => { setAsking(null); act({ type: 'KEEP_BID', playerId: me.id }); }}>
          {titleOf(me.bidCard)} comes back to your hand. The next bids are only next spring.
        </AskFirst>
      )}
      {asking === 'autumn' && me && (
        <AskFirst title="End your autumn turn?" yes="End my turn" theme="temple" onNo={() => setAsking(null)} onYes={() => { setAsking(null); act({ type: 'PASS_STEP', playerId: me.id }); }}>
          You have sent no card to a council and none on a journey yet. {state.round === state.maxRounds ? 'This is the last autumn.' : 'Your hand cards stay with you for next year.'}
        </AskFirst>
      )}
      {inspect && <OkcInspect target={inspect} state={state} me={owner} onUse={use} onClose={() => setInspect(null)} />}
      {placeInfo && <OkcPlace place={placeInfo} onClose={() => setPlaceInfo(null)} />}
      {rulesOpen && <OkcRules people={me?.faction} onClose={() => setRulesOpen(false)} />}
      {logOpen && (
        <TableDialog label="What happened so far" onDismiss={() => setLogOpen(false)} maxWidth={620} className="bgh-dialog tc-dialog">
          <header>
            <h2>What happened so far</h2>
            <button type="button" className="tc-close" onClick={() => setLogOpen(false)} aria-label="Close: What happened so far"><X size={22} /></button>
          </header>
          <OkcLog state={state} words={words} />
        </TableDialog>
      )}
      {hotkeysOpen && <HotkeysGuideModal title="Keys" shortcuts={HOTKEYS} onClose={() => setHotkeysOpen(false)} />}

      {live.phase === 'game_over' && live.winnerId && (() => {
        const finalLetters = badgeLetters(live.players.map((p) => p.name));
        return (
          <div ref={countRef} className="okc-count" onClick={() => { if (!counted) setCounted(true); }}>
            <FinalCount
              match={seed}
              players={live.players.map((p, i) => ({
                id: p.id,
                name: p.name,
                color: FACTIONS[p.faction].color,
                image: badgeImage(finalLetters[i], FACTIONS[p.faction].color),
              }))}
              rows={finalRows(live)} winners={[live.winnerId]} reason={tieReason(live, words)} meId={youId} theme="temple"
              next={<NextGame lan={lan} seats={live.players} onLocal={onNewGame} theme="temple" />}
            />
          </div>
        );
      })()}
    </div>
  );
};

/** The state after this action, or the same one when the game says no. */
function tryIt(now: OkcState, action: OkcAction): OkcState {
  try {
    return applyOkcAction(now, action);
  } catch {
    return now;
  }
}

interface Flow {
  power: Pick<Power, 'name' | 'text'>;
  step: Step | null;
  picks: string[][];
  go: string;
  /** Where these picks lead: to the next question, or to the end. */
  after: (picks: string[][]) => { step: Step | null; picks: string[][] };
}

function flowOf(state: OkcState, me: OkcState['players'][number], open: Using, words: Words): Flow | null {
  const picks = open.trail[open.trail.length - 1];
  const simple = (name: string, text: string, step: Step, go: string): Flow => ({ power: { name, text }, step, picks, go, after: (all) => ({ step: all.length ? null : step, picks: all }) });
  if (open.id.startsWith('govern:')) {
    const card = me.hand.find((c) => c.uid === open.id.slice(7));
    if (!card) return null;
    return simple(`${titleOf(card)} goes to a council`, `It has ${count(getCardVotes(state, me, card), 'vote')} there.`, {
      ask: 'To which council?', kind: 'council', min: 1, max: 1,
      choices: COUNCIL_IDS.map((id) => {
        const votes = state.players.map((p) => ({ id: p.id, n: getCouncilVotes(state, id, p.id) })).filter(({ n }) => n > 0);
        return { id, label: councilName(id), council: id, note: votes.length ? `Votes: ${votes.map((v) => `${words.low(v.id)} ${v.n}`).join(', ')}` : undefined };
      }),
    }, 'Send it there');
  }
  if (open.id === 'journey') {
    const cards = placedCards(state, me.id).filter(({ rc }) => getCardLore(state, me, rc.card) > 0);
    return simple(ALL_KINGDOM_CARDS.kg_adventuring_party.title, ALL_KINGDOM_CARDS.kg_adventuring_party.rulesText, {
      ask: 'Which card goes on a journey?', kind: 'card', min: 1, max: 1,
      choices: cards.map(({ rc, region }: { rc: { card: CardInstance }; region: RegionId }) => ({ id: rc.card.uid, label: titleOf(rc.card), card: rc.card, note: `${getCardLore(state, me, rc.card)} Lore, ${inRegion(region)}` })),
    }, 'Send it');
  }
  const power = powerFor(state, me, open.id);
  if (!power || (power.when !== 'question' && whyNot(state, me, open.id) !== null)) return null;
  return { power, ...nextStep(power, picks), go: goWord(open.id, power), after: (all) => nextStep(power, all) };
}

/** Compact one-line tip toggle on narrow phones so cards, places, and lanes stay on screen. */
const PhoneTip: React.FC<{ tips: FirstTimeTips; id: string; title: string; children: React.ReactNode }> = ({ tips, id, title, children }) => {
  const [expanded, setExpanded] = useState(false);
  if (!tips.isNew(id)) return null;
  if (expanded) return <div className="tc-theme okc-tip" data-theme="temple"><CoachTip tips={tips} id={id} title={title}>{children}</CoachTip></div>;
  return (
    <div className="tc-theme okc-tip" data-theme="temple">
      <div className="okc-tip-bar" role="note">
        <button type="button" className="okc-tip-open" onClick={() => setExpanded(true)}>
          <Lightbulb size={16} aria-hidden="true" />
          <span>{title}</span>
        </button>
        <button type="button" className="okc-tip-dismiss" onClick={() => tips.gotIt(id)} aria-label={`Dismiss tip: ${title}`}>Got it</button>
      </div>
    </div>
  );
};

/** Everything that happened, the newest year first. */
const OkcLog: React.FC<{ state: OkcState; words: Words }> = ({ state, words }) => (
  <ol className="okc-log">
    {[...state.log].reverse().map((entry, i, all) => (
      <li key={entry.id} style={entry.faction && colorOf(entry.faction)}>
        {(all[i - 1]?.round !== entry.round || all[i - 1]?.season !== entry.season) && <h3>Year {entry.round}, {entry.season.toLowerCase()}</h3>}
        <span>{words.read(entry.text)}</span>
      </li>
    ))}
  </ol>
);
