import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, Bird, BookOpen, Check, ChevronDown, ChevronUp, Eye, FastForward, Layers, MapPin,
  Map as MapIcon, Maximize2, Minus, Play, Plus, RefreshCw, ScrollText, Star, Turtle, X, Zap,
} from 'lucide-react';
import type { PanZoomHandle, PanZoomRect } from '../../../hub/PanZoomStage';
import { useFreshScreen } from '../../../hub/partyCoach';
import { GuideButton } from '../../../hub/tableCoach';
import { getIslandLayout } from '../engine/boards';
import {
  countMovable, getEffectiveDefend, getMaxCardPlays, getMaxEnergyPerTurn, getPlayerElements, hasReclaimOneUnlocked,
  isSacredSite, meetsElementThreshold, pushCounts, ravageAttack, unsetAnyElements,
} from '../engine/coreOps';
import { ALL_POWERS } from '../engine/powers';
import { spiritInnates, SPIRITS } from '../engine/spirits';
import type { ElementType, GameState, InnatePowerDef, LandState, MovableTokenType, PlayerState } from '../engine/types';
import { SPIRIT_ISLAND_GUIDE } from '../guide';
import { logWords } from '../logWords';
import { handCardCommand, innateCommand, powerRangeLabel, powerTargetLabel, type HandCardAction } from '../powerPresentation';
import {
  cardAtTable, landEffects, landKind, ritualBlocker, ROMAN, shortLandName, tableBadges,
} from '../tableRules';
import {
  blightCosts, canPlayMore, count, finishWarning, isPowersPhase, ownerOf, stepAction, stepNow, usablePowers, type Line,
} from '../tableTalk';
import { SPIRIT_ISLAND_DELUXE_ASSETS } from '../spiritIslandCutoutAssets';
import { workshopCardArt } from '../workshopArt';
import { choiceCard } from './ActionModal';
import type { CardInspection } from './CardReader';
import { LandFacts, landTitle, LogList } from './Drawers';
import { ElementIcon, TERRAIN_META } from './ElementIcon';
import { GrowthSteps } from './GrowthPicker';
import { drawIsland, withOceans } from './islandCartography';
import { marksFor, PHONE_MAP_UNIT, targetsFor, type LandMark } from './IslandMap';
import { SpiritBoardDetails, trackBenefit, type BoardPage } from './SpiritBoardDetails';
import { InvaderTrack, IslandSheet, landsMarked, LookUp } from './IslandSheet';
import { SpiritCardArt } from './SpiritCardArt';
import { SpiritPortrait } from './SpiritPortrait';
import { STEP_GUARD_MS, stepKey } from './SteamFlowBar';
import './spiritTableau.css';
import './spiritPhone.css';

const TOK = SPIRIT_ISLAND_DELUXE_ASSETS.tokens;
type Pile = 'hand' | 'played' | 'discard';
type Sheet = 'lands' | 'land' | 'log' | 'island' | null;

export interface SpiritPhoneTableProps {
  /** The island is on a TV: this phone shows the cards, and the map only opens to pick or check a land. */
  handheld?: boolean;
  state: GameState;
  /** The spirit this phone acts for online, or null for somebody who only looks on. */
  seatId: string | null;
  /** The player this phone calls "you", or null when it plays for several and says their names. */
  you: string | null;
  online: boolean;
  /** What is happening, and what the reader does now. */
  line: Line;
  /** The open choice can be made here. */
  mayChoose: boolean;
  /** Something is still being shown, on the TV or on this phone. */
  wait: boolean;
  /** This phone chooses for somebody whose phone is gone. */
  onStopHelping?: () => void;
  onTakeSeat?: () => void;
  /** A first-time tip that belongs to this moment. */
  tip: React.ReactNode;
  menu: React.ReactNode;
  onRules: () => void;
  toast: React.ReactNode;
  board: (stage: React.Ref<PanZoomHandle>, onTapLand: (landId: string) => void) => React.ReactNode;
  peeking: boolean;
  onEndPeek: () => void;
  pushType: MovableTokenType;
  onPushType: (type: MovableTokenType) => void;
  onSelectLand: (landId: string) => void;
  onConfirmLand: (landId: string) => void;
  onGather: (landId: string, type: MovableTokenType) => void;
  onTrack: (track: 'energy' | 'plays') => void;
  onShadowsReach: () => void;
  onCancelTarget: () => void;
  /** Declines an optional choice of land. */
  onSkipLand: () => void;
  onFinishPush: () => void;
  onFinishGather: () => void;
  onInspect: (item: CardInspection) => void;
  onInspectCard: (playerId: string, cardId: string) => void;
  onSelectPlayer: (index: number) => void;
  onGrowth: (playerId: string, growthId: string) => void;
  onReady: (playerId: string) => void;
  onFinishPowers: () => void;
  onStepInvader: () => void;
  /** Lets the Invaders' steps run by themselves. Only without a room. */
  auto?: { on: boolean; toggle: () => void };
  onInnate: (playerId: string, innateId: string) => void;
  onAnyElement: (playerId: string) => void;
  onRitual: () => void;
  onCardAction: (playerId: string, cardId: string, action: HandCardAction) => void;
  onReclaimOne: (playerId: string) => void;
}

/** Height of the button row above the island (see .si-ph-stage). */
const MAP_TOOLS_PX = 48;
/** After a choice the button row is new. Long enough that a tap meant for the old one does nothing. */
const CHOICE_GUARD_MS = 500;

const shortLand = (land: LandState) => shortLandName(land.id);
const cap = (text: string) => text[0].toUpperCase() + text.slice(1);

const FLAG_TEXT: Record<LandMark['kind'], string> = {
  inner: 'Inner land', ravage: 'Ravage', build: 'Build', blocked: 'Build stopped', defend: 'Defend', skip: 'Invaders do nothing',
  wilds: 'Wilds', disease: 'Disease', beasts: 'Beasts', strife: 'Strife',
};

function LandFlags({ marks }: { marks: LandMark[] }) {
  return <>{marks.map(mark => (
    <em key={mark.kind} className={'si-ph-flag is-' + mark.kind}>{FLAG_TEXT[mark.kind] ?? mark.label}{mark.value ? ' ' + mark.value : ''}</em>
  ))}</>;
}

/** Everything standing in a land, as counts. */
function LandTokens({ state, land }: { state: GameState; land: LandState }) {
  const units = (['city', 'town', 'explorer'] as const)
    .map(type => ({ type, count: land.invaders.filter(unit => unit.type === type).length }))
    .filter(unit => unit.count > 0);
  const empty = !units.length && !land.dahan && !land.blight && !state.players.some(p => land.presence[p.id] > 0);
  return <span className="si-ph-tokens">
    {units.map(({ type, count }) => <span key={type}><img src={TOK[type]} alt={cap(type)} />{count}</span>)}
    {land.dahan > 0 && <span><img src={TOK.dahan} alt="Dahan" />{land.dahan}</span>}
    {land.blight > 0 && <span><img src={TOK.blight} alt="Blight" />{land.blight}</span>}
    {state.players.filter(p => land.presence[p.id] > 0).map(p => (
      <span key={p.id} className="si-ph-presence" aria-label={`${p.name} Presence ${land.presence[p.id]}`}>
        <i style={{ background: p.color }} />{land.presence[p.id]}{isSacredSite(p, land) && <Star size={10} aria-label="Sacred Site" />}
      </span>
    ))}
    {empty && <span className="is-empty">Empty</span>}
  </span>;
}

function LandName({ land }: { land: LandState }) {
  return <b className="si-ph-land-name"><i style={{ background: TERRAIN_META[land.terrain].fill }} />{shortLand(land)}</b>;
}

/** What this land's Ravage would do with the Defend it has right now. */
function ravageLine(state: GameState, land: LandState): string {
  const attack = ravageAttack(state, land);
  const stopped = Math.min(attack, getEffectiveDefend(state, land));
  return `${attack} damage${stopped ? `, ${stopped} stopped` : ''}, ${attack - stopped >= 2 && !land.preventBlight ? 'adds Blight' : 'no Blight'}`;
}

function PhoneCard({ state, player, cardId, readOnly, wait, onInspect, onAction }: {
  state: GameState; player: PlayerState; cardId: string; readOnly: boolean; wait: boolean;
  onInspect: () => void; onAction: (action: HandCardAction) => void;
}) {
  const printed = ALL_POWERS[cardId];
  if (!printed) return null;
  const command = handCardCommand(state, player, printed, readOnly);
  const card = cardAtTable(state, printed);
  const art = workshopCardArt(card.name) ?? card.imageUrl;
  const speed = command.usesSlowAsFast ? 'fast' : card.speed;
  const bonus = card.threshold && (player.thresholdCards?.includes(cardId) ||
    meetsElementThreshold(getPlayerElements(player), card.threshold.elements));
  return <article className="si-ph-card" data-speed={speed} data-ready={Boolean(command.kind)}>
    <button type="button" className="si-ph-card-face" onClick={onInspect} aria-label={`Read ${card.name}`}>
      <span className="si-ph-card-art">
        {!art && card.spiritId && <SpiritCardArt id={card.spiritId} />}
        {art && <svg viewBox="161 148 496 302" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <image href={art} width="700" height="980" preserveAspectRatio="none" />
        </svg>}
        <b className="si-ph-cost">{card.cost}</b>
        {bonus ? <em className="si-ph-bonus"><Check size={12} />Bonus</em> : null}
        <span className="si-ph-card-els">{card.elements.map((el, i) => <ElementIcon key={el + i} element={el} size={15} />)}</span>
      </span>
      <strong>{card.name}</strong>
      <span className="si-ph-card-stats">
        {speed === 'fast' ? <Bird size={13} /> : <Turtle size={13} />}{cap(speed)}{card.target.targetType === 'land' ? ` · Range ${powerRangeLabel(card.target)}` : ''}
      </span>
      <span className="si-ph-card-target">{powerTargetLabel(card.target)}</span>
    </button>
    <button type="button" className="si-ph-card-act" disabled={!command.kind || wait}
      onClick={() => command.kind && onAction(command.kind)}>{command.label}</button>
  </article>;
}

function InnateTile({ state, player, innate, readOnly, mine, wait, onOpen, onUse }: {
  state: GameState; player: PlayerState; innate: InnatePowerDef; readOnly: boolean; mine: boolean; wait: boolean; onOpen: () => void; onUse: () => void;
}) {
  const elements = getPlayerElements(player);
  const { canUse, label, speed } = innateCommand(state, player, innate, readOnly);
  return <article className="si-ph-card is-innate" data-speed={speed} data-ready={canUse}>
    <button type="button" className="si-ph-card-face" onClick={onOpen} aria-label={`Read innate power ${innate.name}`}>
      <small>{mine ? 'Always yours' : 'Always theirs'}</small>
      <strong>{innate.name}</strong>
      <span className="si-ph-card-stats">{speed === 'fast' ? <Bird size={13} /> : <Turtle size={13} />}{cap(speed)}{innate.target.targetType === 'land' ? ` · Range ${powerRangeLabel(innate.target)}` : ` · ${powerTargetLabel(innate.target)}`}</span>
      <span className="si-ph-tiers">
        {innate.tiers.slice(0, 4).map(tier => <span key={tier.tierIndex} data-met={meetsElementThreshold(elements, tier.elements)}>
          {Object.entries(tier.elements).map(([el, n]) => <React.Fragment key={el}>{n}<ElementIcon element={el as ElementType} size={15} /></React.Fragment>)}
        </span>)}
      </span>
    </button>
    <button type="button" className="si-ph-card-act" disabled={!canUse || wait} onClick={onUse}>{label}</button>
  </article>;
}

export function SpiritPhoneTable(props: SpiritPhoneTableProps) {
  const { state, seatId, you, online, mayChoose, peeking, onSelectLand } = props;
  const p = state.pending;
  const viewed = state.players[state.activePlayerIndex] ?? state.players[0];
  const me = online ? state.players.find(({ id }) => id === seatId) ?? null : viewed;
  const viewedIsMine = me?.id === viewed.id;
  const owner = ownerOf(state);
  const spirit = SPIRITS[viewed.spiritId];
  const handheld = Boolean(props.handheld);

  const stageRef = useRef<PanZoomHandle>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const wholeRef = useRef(true);
  const [pick, setPick] = useState<string | null>(null);
  const [gatherType, setGatherType] = useState<MovableTokenType | null>(null);
  const [growth, setGrowth] = useState<string | null>(null);
  const [pile, setPile] = useState<Pile>('hand');
  const [folded, setFolded] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [board, setBoard] = useState<BoardPage | null>(null);
  const [landFilter, setLandFilter] = useState<'all' | 'ravage' | 'build' | 'legal'>('all');
  const [finishAsked, setFinishAsked] = useState('');
  const [mapPeek, setMapPeek] = useState(false);
  const [mapHidden, setMapHidden] = useState(false);
  const landToShow = useRef<string | null>(null);

  // ------------------------------------------------------------------ the map
  const oceansInPlay = Boolean(state.lands[state.boards[0] + '-0']);
  const drawing = useMemo(() => {
    const island = drawIsland(getIslandLayout(state.boards));
    return oceansInPlay ? withOceans(island) : island;
  }, [state.boards, oceansInPlay]);

  const showWhole = useCallback(() => {
    wholeRef.current = true;
    stageRef.current?.reset();
    stageRef.current?.zoomBy(0.01);
  }, []);

  const showLands = useCallback((ids: string[], margin: number) => {
    const points = ids.flatMap(id => drawing.lands[id]?.points ?? []);
    const el = mapRef.current;
    if (!points.length || !el) return;
    const xs = points.map(pt => pt[0]), ys = points.map(pt => pt[1]);
    const x = Math.min(...xs) - margin, y = Math.min(...ys) - margin;
    const rect: PanZoomRect = {
      x: (x - drawing.bounds.x) * PHONE_MAP_UNIT, y: (y - drawing.bounds.y) * PHONE_MAP_UNIT,
      width: (Math.max(...xs) + margin - x) * PHONE_MAP_UNIT, height: (Math.max(...ys) + margin - y) * PHONE_MAP_UNIT,
    };
    const w = el.clientWidth, h = el.clientHeight - MAP_TOOLS_PX;
    const cover = Math.max(w / drawing.bounds.width, h / drawing.bounds.height) / PHONE_MAP_UNIT;
    // Too spread out to show together at a closer zoom: the whole island shows every one of them.
    if (ids.length > 1 && Math.min(w / rect.width, h / rect.height) < cover) return showWhole();
    wholeRef.current = false;
    stageRef.current?.focus(rect);
  }, [drawing, showWhole]);

  // ------------------------------------------------------------------ the open choice
  const mine = Boolean(p) && mayChoose;
  const targets = useMemo(() => (mine ? targetsFor(state) : null), [state, mine]);
  const legal = useMemo(() => (targets ? Object.keys(state.lands).filter(id => targets.ids.has(id)) : []), [targets, state.lands]);
  const chooser = owner ?? viewed;
  const moved = p && 'movedCount' in p ? p.movedCount : p?.type === 'place_presence' ? chooser.energyTrackRevealed + chooser.playsTrackRevealed : 0;
  const choiceKey = p ? [p.type, owner?.id, 'powerId' in p ? p.powerId : '', 'sourceLandId' in p ? p.sourceLandId : '', moved].join('|') : '';
  const legalKey = legal.join();
  const legalPick = pick && legal.includes(pick) ? pick : null;

  const landChoice = mine && !peeking && legal.length > 0;
  const mapShown = !handheld || (landChoice ? !mapHidden : mapPeek || (peeking && Boolean(p)));

  // The map grows and shrinks with the dock. Until the player moves it, keep the whole island in view.
  useLayoutEffect(() => {
    const el = mapRef.current;
    if (!mapShown || !el) return;
    const observer = new ResizeObserver(() => { if (wholeRef.current) showWhole(); });
    observer.observe(el);
    return () => {
      observer.disconnect();
      wholeRef.current = true;
    };
  }, [showWhole, mapShown]);

  useEffect(() => { setPick(null); setGatherType(null); setMapHidden(false); setMapPeek(false); }, [choiceKey]);
  // Once the choice is made, step back out from the land the map had moved to.
  const chosen = useRef(false);
  useEffect(() => {
    if (chosen.current && !p) showWhole();
    chosen.current = mine && Boolean(legalKey);
  }, [p, mine, legalKey, showWhole]);
  // A choice of a land brings its lands into view; later steps of it leave the map alone.
  useEffect(() => {
    if (!legalKey || !mine || !mapShown) return;
    const source = targets?.source;
    const frame = requestAnimationFrame(() => showLands(source ? [...legalKey.split(','), source] : legalKey.split(','), 8));
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legalKey, mine, p?.type, mapShown]);
  // A land picked from a list while the map was closed.
  useEffect(() => {
    const id = landToShow.current;
    landToShow.current = null;
    if (!id || !mapShown) return;
    const frame = requestAnimationFrame(() => showLands([id], 70));
    return () => cancelAnimationFrame(frame);
  }, [mapShown, showLands]);

  const powersPhase = isPowersPhase(state);
  // The cards of the moment lie open: also right after growing, when it is time to play them.
  useEffect(() => { setPile(powersPhase ? 'played' : 'hand'); setFolded(false); setFinishAsked(''); }, [powersPhase, state.phase, viewed.id, viewed.growthDone]);
  useEffect(() => { setGrowth(null); }, [viewed.id, state.turn]);

  const chooseLand = (id: string) => { setPick(id); onSelectLand(id); };
  const goToLand = (id: string) => {
    chooseLand(id);
    if (mapShown) return showLands([id], 70);
    landToShow.current = id;
    if (landChoice) setMapHidden(false); else setMapPeek(true);
  };
  const toggleMap = () => {
    if (landChoice) return setMapHidden(mapShown);
    setMapPeek(!mapShown);
    if (mapShown) setPick(null);
  };

  const picked = pick ? state.lands[pick] : null;
  const gatherChoices = p?.type === 'gather_tokens'
    ? legal.flatMap(id => p.allowedTypes.filter(type => countMovable(state.lands[id], type) > 0).map(type => ({ id, type })))
    : [];
  const pickedGather = gatherChoices.filter(choice => choice.id === legalPick);
  const gatherNow = pickedGather.find(choice => choice.type === gatherType) ?? pickedGather[0];
  const pushable = p?.type === 'push_tokens' ? pushCounts(state.lands[p.sourceLandId], p) : [];
  const pushTypes = pushable.map(({ type }) => type);
  const pushNow = pushTypes.includes(props.pushType) ? props.pushType : pushTypes[0];

  // ------------------------------------------------------------------ the line
  const invading = state.phase === 'invader_phase' && Boolean(state.invaderSubPhase);
  /** Somebody else's cards. During the Invaders' turn the lands are shown instead. */
  const visiting = Boolean(me) && !viewedIsMine && !invading && !state.winner;
  const line = p && peeking ? { title: 'The island', text: 'Your choice is still open.' }
    : visiting && !p ? { title: `${viewed.name}’s spirit`, text: `You can look at everything. ${viewed.name} plays these cards.` }
    : props.line;

  // ------------------------------------------------------------------ the big button
  interface Command { label: React.ReactNode; run?: () => void; tone?: 'go' | 'bad' }
  let main: Command | null = null;
  let side: Command | null = null;
  let note: string | null = null;
  const pickName = legalPick ? shortLandName(legalPick) : '';
  const onLand = (label: string, tone: Command['tone'] = 'go'): Command =>
    legalPick ? { label, tone, run: () => props.onConfirmLand(legalPick) } : { label: 'Tap a glowing land' };
  /** Asks once when something would be lost: the first tap brings the warning, the second does it. */
  const finish = (key: string, warning: string | null, label: string, run: () => void) => {
    if (!warning || finishAsked !== key) {
      main = { label, tone: 'go', run: warning ? () => setFinishAsked(key) : run };
      return;
    }
    note = warning;
    main = { label: 'Yes, finish', tone: 'bad', run };
    side = { label: 'Keep going', run: () => setFinishAsked('') };
  };
  const waiting: Command = { label: handheld ? 'Look at the TV' : 'Look at the island' };

  if (state.winner) main = null;
  else if (p && peeking) main = { label: <><Eye size={17} />Return to Choice</>, tone: 'go', run: props.onEndPeek };
  else if (!me) main = props.onTakeSeat ? { label: 'Take a seat', tone: 'go', run: props.onTakeSeat } : null;
  else if (props.wait) main = waiting;
  else if (p && !mine) main = { label: `Waiting for ${owner?.name ?? 'the others'}` };
  else if (p) {
    switch (p.type) {
      case 'place_presence': main = onLand(`Add Presence to ${pickName}`); break;
      case 'target_power':
        if (p.targetDef.targetType !== 'land') break;
        side = { label: 'Cancel', run: props.onCancelTarget };
        main = legal.length ? onLand(`Use on ${pickName}`) : { label: 'No land is close enough' };
        break;
      case 'push_tokens': case 'gather_tokens': {
        const done = p.type === 'push_tokens' ? props.onFinishPush : props.onFinishGather;
        const stop: Command = { label: p.movedCount ? 'Done' : 'Move nothing', run: done };
        if (!legal.length) main = { ...stop, tone: 'go' };
        else {
          if (!p.required) side = stop;
          main = p.type === 'push_tokens' ? onLand(`Move ${cap(pushNow)} to ${pickName}`)
            : gatherNow ? { label: `Move ${cap(gatherNow.type)} from ${pickName}`, tone: 'go', run: () => props.onGather(gatherNow.id, gatherNow.type) } : onLand('');
        }
        break;
      }
      case 'blight_cascade':
        main = onLand(`Add Blight to ${pickName}`, 'bad');
        note = legalPick && blightCosts(state, legalPick, you);
        break;
      case 'destroy_presence': main = onLand(`Give up Presence in ${pickName}`, 'bad'); break;
      default:
        if (p.type === 'choose_effect_land' && p.skipLabel) side = { label: p.skipLabel, run: props.onSkipLand };
        main = legal.length ? onLand(`Choose ${pickName}`) : null;
    }
  } else if (visiting) main = { label: 'Back to your spirit', run: () => props.onSelectPlayer(state.players.indexOf(me)) };
  else if (state.phase === 'spirit_phase') {
    const option = spirit.growthOptions.find(({ id }) => id === growth);
    if (!me.growthDone) main = option ? { label: `Grow: ${option.label}`, tone: 'go', run: () => props.onGrowth(me.id, option.id) } : { label: 'Pick one above' };
    else if (me.readyForNextPhase) main = { label: online ? 'Cancel Ready' : `Cancel Ready for ${me.name}`, run: () => props.onReady(me.id) };
    else finish(`${me.id}.${me.played.length}`, canPlayMore(state, me) ? `${you ? 'You' : me.name} can still play a card.` : null, 'Finish playing cards', () => props.onReady(me.id));
  } else if (props.wait) main = waiting;
  else if (powersPhase) {
    const warning = finishWarning(state, you);
    finish(`${stepKey(state)}.${warning}`, warning, state.phase === 'fast_powers' ? 'Finish fast powers' : 'Finish slow powers', props.onFinishPowers);
  } else if (invading) {
    main = { label: <><Play size={16} />{stepAction(state)}</>, tone: 'go', run: props.onStepInvader };
    if (props.auto) side = { label: <><FastForward size={16} />{props.auto.on ? 'Stop' : 'By itself'}</>, run: props.auto.toggle };
  }

  // While the Invaders act, everybody may tap on, also with the map open.
  const browsing = handheld && mapShown && !landChoice && !peeking && !invading && !props.wait;
  if (browsing) [main, side, note] = [{ label: 'Back to your cards', run: toggleMap }, null, null];
  else if (landChoice && !mapShown) [main, note] = [{ label: <><MapIcon size={17} />Choose on the map</>, tone: 'go', run: toggleMap }, null];

  // A tap that was meant for the button before this one must not press it.
  const freshStep = useFreshScreen(stepKey(state), STEP_GUARD_MS);
  const freshChoice = useFreshScreen(choiceKey + finishAsked, CHOICE_GUARD_MS);

  // ------------------------------------------------------------------ what else is in sight
  const canReclaim = viewedIsMine && state.phase === 'spirit_phase' && !p && hasReclaimOneUnlocked(viewed) &&
    !viewed.reclaimOneUsedThisTurn && viewed.discard.length > 0;
  const growthOpen = state.phase === 'spirit_phase' && !viewed.growthDone && viewedIsMine;
  const growing = growthOpen && pile === 'hand';
  const lands = Object.values(state.lands);
  const step = stepNow(state);
  const attack = step === 'ravage';
  const stepLands = attack ? landsMarked(state, 'ravage') : step === 'build' || step === 'immigration' ? landsMarked(state, 'build') : [];
  const fearEarned = Math.max(0, state.fearPoolMax - state.fearPool);
  /** A window with the choice lies over this screen. */
  const windowOpen = mine && !peeking && !legal.length && p?.type !== 'push_tokens' && p?.type !== 'gather_tokens' && !(p?.type === 'target_power' && p.targetDef.targetType === 'land');

  const card = p ? choiceCard(state) : null;
  const readCard = card ? () => props.onInspect(card)
    : p?.type === 'target_power' && p.sourceKind === 'innate' && owner?.id === viewed.id ? () => setBoard('innate') : null;

  const innates = pile === 'discard' ? [] : spiritInnates(viewed.spiritId).map(innate => ({
    speed: innateCommand(state, viewed, innate, !viewedIsMine).speed,
    tile: <InnateTile key={innate.id} state={state} player={viewed} innate={innate} readOnly={!viewedIsMine} mine={viewedIsMine} wait={props.wait}
      onOpen={() => setBoard('innate')} onUse={() => props.onInnate(viewed.id, innate.id)} />,
  }));
  const cards = viewed[pile].filter(id => ALL_POWERS[id]).map(id => ({
    speed: cardAtTable(state, ALL_POWERS[id]).speed,
    tile: <PhoneCard key={id} state={state} player={viewed} cardId={id} readOnly={!viewedIsMine} wait={props.wait}
      onInspect={() => props.onInspectCard(viewed.id, id)} onAction={action => props.onCardAction(viewed.id, id, action)} />,
  }));
  /** In a powers phase whatever works now comes first. */
  const later = ({ speed }: { speed: string }) => Number(speed !== (state.phase === 'fast_powers' ? 'fast' : 'slow'));
  const tiles = powersPhase ? [...innates, ...cards].sort((a, b) => later(a) - later(b)) : [...cards, ...innates];
  const ritual = powersPhase && state.scenario === 'terror' && Boolean(me);
  const noRitual = ritual ? ritualBlocker(state) : null;
  const anyElement = viewedIsMine && unsetAnyElements(viewed) > 0;
  const landChip = (id: string) => {
    const land = state.lands[id];
    return <button type="button" key={id} className="si-ph-chip" aria-pressed={legalPick === id} onClick={() => goToLand(id)}>
      <LandName land={land} /><LandTokens state={state} land={land} />
    </button>;
  };

  return <div className="si-ph" data-decision={landChoice || undefined} data-handheld={handheld || undefined} data-map={mapShown || undefined}>
    {/* Menu, island health, Fear and Terror */}
    <header className="si-ph-top">
      {props.menu}
      <button type="button" className="si-ph-status" onClick={() => setSheet('island')} aria-label="About the island: Blight, Fear, Terror and Invader cards">
        <span className="si-ph-turn"><small>Turn</small><b>{state.turn}</b></span>
        <span data-bad={state.isBlightedIsland || state.blightPool <= 2}><small>Blight left</small><b><img src={TOK.blight} alt="" />{state.blightPool}</b></span>
        <span><small>Fear</small><b><img src={TOK.fear} alt="" />{fearEarned}/{state.fearPoolMax}</b></span>
        {state.earnedFearCards.length > 0 && <span data-new><small>Fear cards</small><b>{state.earnedFearCards.length}</b></span>}
        <span><small>Terror</small><b>{ROMAN[state.terrorLevel]}</b></span>
        {tableBadges(state).filter(badge => badge.name !== 'Blitz').map(badge => <span key={badge.name}><small>{badge.name}</small><b>{badge.value}</b></span>)}
      </button>
      <span className="tc-theme" data-theme="forest"><GuideButton guide={SPIRIT_ISLAND_GUIDE} onRules={props.onRules} /></span>
    </header>
    <InvaderTrack state={state} className="si-ph-invaders" onOpen={() => setSheet('island')} />

    <div className="si-ph-say">
      <div className="si-ph-prompt" role="status" aria-live="polite">
        <div><strong>{line.title}</strong><span>{line.text}</span></div>
        {readCard && !peeking && <button type="button" onClick={readCard}><BookOpen size={16} />Card</button>}
        {handheld && !peeking && <button type="button" onClick={toggleMap}>
          {mapShown ? <Layers size={16} /> : <MapIcon size={16} />}{mapShown ? 'Cards' : 'Map'}
        </button>}
        {props.onStopHelping && <button type="button" className="si-ph-stop" onClick={props.onStopHelping} aria-label={`Stop choosing for ${me?.name ?? 'them'}`}>Stop</button>}
      </div>
      {props.tip && !windowOpen && <div className="si-ph-tip tc-theme" data-theme="forest">{props.tip}</div>}
    </div>

    {mapShown && <main className="si-ph-map" ref={mapRef} aria-label="Spirit Island tabletop"
      onPointerMove={event => { if (event.buttons) wholeRef.current = false; }}>
      {props.board(stageRef, chooseLand)}
      {props.toast}
      <div className="si-ph-mapbtns">
        <button type="button" aria-label="Zoom in" onClick={() => { wholeRef.current = false; stageRef.current?.zoomBy(1.5); }}><Plus size={19} /></button>
        <button type="button" aria-label="Zoom out" onClick={() => { wholeRef.current = false; stageRef.current?.zoomBy(1 / 1.5); }}><Minus size={19} /></button>
        <button type="button" aria-label="Show the whole island" onClick={showWhole}><Maximize2 size={17} /></button>
      </div>
      <div className="si-ph-maplinks">
        <button type="button" aria-label="Lands" onClick={() => { setLandFilter(legal.length ? 'legal' : 'all'); setSheet('lands'); }}><MapPin size={15} /><span>Lands</span></button>
        <button type="button" aria-label="Log" onClick={() => setSheet('log')}><ScrollText size={15} /><span>Log</span></button>
      </div>
      {picked && <div className="si-ph-landcard">
        <button type="button" onClick={() => { onSelectLand(picked.id); setSheet('land'); }}>
          <LandName land={picked} />
          <span className="si-ph-landcard-main">
            <small>{landKind(picked, TERRAIN_META[picked.terrain].label)}{landChoice && !legalPick ? ': you cannot choose it' : ''}</small>
            <LandTokens state={state} land={picked} />
          </span>
          <span className="si-ph-flags"><LandFlags marks={marksFor(state, picked)} />{landEffects(picked).slice(0, 1).map(effect => <em key={effect} className="si-ph-flag">{effect}</em>)}</span>
        </button>
        <button type="button" aria-label="Close land summary" onClick={() => setPick(null)}><X size={18} /></button>
      </div>}
    </main>}

    <section className="si-ph-dock" aria-label="Your actions">
      <div className="si-ph-dock-scroll">
      {landChoice && mapShown ? <>
        {p?.type === 'place_presence' && !p.fromDestroyed && <div className="si-ph-tracks" role="group" aria-label="Which row the piece comes from">
          {(['energy', 'plays'] as const).map(track => {
            const { energyTrack, playsTrack } = SPIRITS[chooser.spiritId];
            const next = track === 'energy' ? energyTrack[chooser.energyTrackRevealed] : playsTrack[chooser.playsTrackRevealed];
            return <button type="button" key={track} aria-pressed={p.selectedTrack === track} disabled={!next} onClick={() => props.onTrack(track)}>
              <b>{track === 'energy' ? <Zap size={14} /> : <Layers size={14} />}{track === 'energy' ? 'Energy row' : 'Card row'}</b>
              <small>{next ? `Then ${trackBenefit(next, track)}` : 'No piece left here'}</small>
            </button>;
          })}
        </div>}
        {p?.type === 'target_power' && p.canUseShadowsReach && <div className="si-ph-tracks">
          <button type="button" aria-pressed={p.useShadowsReach} onClick={props.onShadowsReach}>
            <b><Zap size={14} />Shadows of the Dahan: {p.useShadowsReach ? 'ON' : 'OFF'}</b><small>Pay 1 Energy to reach any land with Dahan</small>
          </button>
        </div>}
        {p?.type === 'push_tokens' && pushTypes.length > 0 && <div className="si-ph-tracks" role="group" aria-label="Piece to move">
          {pushable.map(({ type, count }) => <button type="button" key={type} aria-pressed={pushNow === type} onClick={() => props.onPushType(type)}>
            <b>{type in TOK && <img src={TOK[type as keyof typeof TOK]} alt="" />}{cap(type)} ×{count}</b>
          </button>)}
        </div>}
        {pickedGather.length > 1 && <div className="si-ph-tracks" role="group" aria-label="Piece to move">
          {pickedGather.map(({ type, id }) => <button type="button" key={type} aria-pressed={gatherNow?.type === type} onClick={() => setGatherType(type)}>
            <b>{type in TOK && <img src={TOK[type as keyof typeof TOK]} alt="" />}{cap(type)} ×{countMovable(state.lands[id], type)}</b>
          </button>)}
        </div>}
        <div className="si-ph-chips" aria-label="Lands you can choose">{legal.map(landChip)}</div>
      </> : (handheld ? mapShown : windowOpen) ? null : <>
        <div className="si-ph-seats">
          {state.players.map((player, index) => {
            const active = player.id === viewed.id;
            const ready = powersPhase && !p && usablePowers(state, player) > 0;
            return <button type="button" key={player.id} aria-pressed={active} style={{ '--spirit-color': player.color } as React.CSSProperties}
              aria-label={`${player.name}, ${SPIRITS[player.spiritId].name}. ${player.energy} Energy, ${count(player.hand.length, 'card')} in hand.${active ? ' Open the spirit board.' : ' Look at this spirit.'}`}
              onClick={() => (active ? setBoard(state.phase === 'spirit_phase' && !player.growthDone ? 'tracks' : 'innate') : props.onSelectPlayer(index))}>
              <span className="si-ph-face" data-ready={ready}><SpiritPortrait id={player.spiritId} />{player.readyForNextPhase && <Check size={12} />}</span>
              <span className="si-ph-seat-nums">
                <b><img src={TOK.energy} alt="" />{player.energy}{active && <small>+{getMaxEnergyPerTurn(player)}</small>}</b>
                <b><Layers size={12} />{active ? `${player.played.length}/${getMaxCardPlays(player)}` : player.hand.length}</b>
              </span>
              {active && <SeatElements player={player} />}
            </button>;
          })}
        </div>
        {(ritual || anyElement) && <div className="si-ph-tracks">
          {ritual && <button type="button" disabled={noRitual !== null || Boolean(p) || props.wait} onClick={props.onRitual}>
            <b>Ritual of Terror</b><small>{noRitual ?? 'Pay 3 Energy and give up 3 Presence.'}</small>
          </button>}
          {anyElement && <button type="button" disabled={Boolean(p) || props.wait} onClick={() => props.onAnyElement(viewed.id)}>
            <b>Choose an element</b><small>Your Presence row gives you one each turn.</small>
          </button>}
        </div>}
        {invading ? <div className="si-ph-forecast">
          {stepLands.map(land => <button type="button" key={land.id} className="si-ph-chip" onClick={() => goToLand(land.id)}>
            <LandName land={land} /><LandTokens state={state} land={land} />
            <small>{attack ? ravageLine(state, land) : (land.disease ?? 0) > 0 ? 'Disease stops them here' : 'They build here'}</small>
          </button>)}
          <h3>What has happened</h3>
          <ol>{state.log.filter(entry => !entry.message.startsWith('---')).slice(0, handheld ? 8 : 3).map((entry, i) => <li key={`${entry.id}_${i}`}>{logWords(entry.message)}</li>)}</ol>
        </div> : <>
          <div className="si-ph-piles" role="group" aria-label="Cards">
            {([['hand', 'Hand', viewed.hand.length], ['played', 'Played', viewed.played.length], ['discard', 'Used', viewed.discard.length]] as const).map(([key, label, count]) => (
              <button type="button" key={key} aria-pressed={pile === key} onClick={() => { setPile(key); setFolded(false); }}>
                {key === 'hand' && growthOpen ? 'Grow' : `${label} ${count}`}
              </button>
            ))}
            {canReclaim
              ? <button type="button" className="is-reclaim" disabled={props.wait} onClick={() => props.onReclaimOne(viewed.id)}><RefreshCw size={13} />Take 1 back</button>
              : growthOpen && viewed.hand.length > 0 &&
                <button type="button" onClick={() => props.onInspectCard(viewed.id, viewed.hand[0])}>See hand ({viewed.hand.length})</button>}
            {/* Beside a TV the cards have the whole phone, so there is nothing to make room for. */}
            {!handheld && !growing && <button type="button" className="is-fold" aria-label={folded ? 'Show the cards' : 'Hide the cards, for more of the map'} aria-expanded={!folded} onClick={() => setFolded(!folded)}>
              {folded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>}
          </div>
          {growing ? <div className="si-ph-growth">
            {spirit.growthOptions.map(option => <button type="button" key={option.id} aria-pressed={growth === option.id} onClick={() => setGrowth(option.id)}>
              <strong>{option.label}</strong>
              <GrowthSteps actions={option.actions} />
            </button>)}
          </div> : !folded && <div className="si-ph-cards" key={`${pile}.${state.phase}.${viewed.id}`}>
            {tiles.map(({ tile }) => tile)}
            {viewed[pile].length === 0 && <p>{pile === 'hand' ? 'No cards left in hand.' : pile === 'played' ? 'No cards played this turn.' : 'No used cards yet.'}</p>}
          </div>}
        </>}
      </>}
      </div>

      {note && <p className="si-ph-note" role="alert">{note}</p>}
      <div className="si-ph-cta" {...freshChoice} {...freshStep}>
        {side && <button type="button" className="is-side" onClick={side.run}>{side.label}</button>}
        {main && <button type="button" className="is-main" data-tone={main.tone} disabled={!main.run} onClick={main.run}>
          {main.label}{main.run && main.tone && !peeking && !invading && <ArrowRight size={17} />}
        </button>}
      </div>
    </section>

    {board && <SpiritBoardDetails state={state} player={viewed} readOnly={!viewedIsMine} page={board} onPage={setBoard}
      onChoose={id => { setBoard(null); props.onGrowth(viewed.id, id); }} onSelectTrack={props.onTrack}
      onUseInnate={innateId => props.onInnate(viewed.id, innateId)} onClose={() => setBoard(null)} />}

    {sheet === 'lands' && <LookUp title="Lands" onClose={() => setSheet(null)}>
      <div className="si-ph-piles">
        {([['all', 'All', lands.length], ['legal', 'Can choose', legal.length], ['ravage', 'Ravage', landsMarked(state, 'ravage').length], ['build', 'Build', landsMarked(state, 'build').length]] as const)
          .filter(([key]) => key !== 'legal' || legal.length > 0)
          .map(([key, label, count]) => <button type="button" key={key} aria-pressed={landFilter === key} onClick={() => setLandFilter(key)}>{label} {count}</button>)}
      </div>
      <div className="si-ph-landlist">
        {(landFilter === 'legal' ? legal.map(id => state.lands[id]) : landFilter === 'all' ? lands : landsMarked(state, landFilter))
          .slice().sort((a, b) => a.boardId.localeCompare(b.boardId) || a.landNumber - b.landNumber)
          .map(land => <button type="button" key={land.id} data-legal={legal.includes(land.id) || undefined} onClick={() => { setSheet(null); goToLand(land.id); }}>
            <LandName land={land} />
            <span className="si-ph-landcard-main">
              <small>{landKind(land, TERRAIN_META[land.terrain].label)}</small>
              <LandTokens state={state} land={land} />
            </span>
            <span className="si-ph-flags">{legal.includes(land.id) && <em className="si-ph-flag is-legal">Can choose</em>}<LandFlags marks={marksFor(state, land)} /></span>
          </button>)}
      </div>
    </LookUp>}

    {sheet === 'land' && state.selectedLandId && <LookUp title={landTitle(state.lands[state.selectedLandId])} onClose={() => setSheet(null)}>
      <LandFacts state={state} land={state.lands[state.selectedLandId]} />
    </LookUp>}

    {sheet === 'log' && <LookUp title="What has happened" onClose={() => setSheet(null)}>
      <LogList state={state} />
    </LookUp>}

    {sheet === 'island' && <IslandSheet state={state} onClose={() => setSheet(null)} onInspect={props.onInspect}
      onLand={id => { setSheet(null); goToLand(id); }} />}
  </div>;
}

function SeatElements({ player }: { player: PlayerState }) {
  const elements = getPlayerElements(player);
  const shown = (Object.keys(elements) as ElementType[]).filter(el => elements[el] > 0);
  return <span className="si-ph-elements">
    {shown.length ? shown.map(el => <span key={el}><ElementIcon element={el} size={16} />{elements[el]}</span>) : <em>{SPIRITS[player.spiritId].name}</em>}
  </span>;
}
